import csv
import io
import json
import sqlite3
import uuid
from typing import Any

from fastapi import FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.config import DATA_DIR, DB_PATH, REFERENCE_TODAY, SENSITIVITY_OPEN_DAYS_THRESHOLD
from app.db import db_session, init_db, log_audit
from app.domain import (
    ROLE_LANES,
    apply_bounded_weight_update,
    derive_progression_stages,
    evaluate_sensitivity,
    execute_territory_query,
    get_claims_as_of,
    get_contacts_as_of,
    lookup_compatibility,
    parse_territory_query,
    row_to_claim_dict,
)
from app.ingestion import _insert_claim, ingest_all_seed_files, ingest_csv_rows
from app.seed import seed_database

app = FastAPI(title="ThinkGraph API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db(DB_PATH)
    with db_session(DB_PATH) as conn:
        count = conn.execute("SELECT COUNT(*) AS c FROM entities").fetchone()["c"]
    if count == 0:
        seed_database(DB_PATH, DATA_DIR)


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:6].upper()}"


def _require_steward(x_role: str | None) -> str:
    if (x_role or "").strip().lower() != "steward":
        raise HTTPException(
            status_code=403,
            detail={"error": "Steward role required (X-Role: steward) to approve or reverse merges."},
        )
    return "steward"


def _build_account_payload(conn: sqlite3.Connection, acct_row: sqlite3.Row) -> dict[str, Any]:
    aid = acct_row["id"]
    si_rows = conn.execute(
        "SELECT * FROM source_identities WHERE entity_id = ? ORDER BY created_at ASC", (aid,)
    ).fetchall()
    linked_identities = [
        {
            "id": s["id"],
            "source": s["source"],
            "externalId": s["external_id"],
            "displayName": s["display_name"],
            "matchBasis": s["match_basis"],
            "confidence": s["confidence"],
            "status": s["status"],
            "simulated": bool(s["simulated"]),
        }
        for s in si_rows
    ]

    claims = get_claims_as_of(conn, aid)
    categories = {c["category"] for c in claims}
    pub_claims = [c for c in claims if c["claimClass"] == "PUBLIC_EVIDENCE"]
    pub_sources = len({s["type"] for c in pub_claims for s in c["sources"]})
    pub_label = "High" if pub_sources >= 2 else ("Moderate" if pub_sources == 1 else "None")

    rel_rows = conn.execute(
        """
        SELECT r.*, e.name AS child_name, e.city AS child_city, e.gstin AS child_gstin
        FROM relationships r
        JOIN entities e ON e.id = r.to_entity_id
        WHERE r.from_entity_id = ?
        """,
        (aid,),
    ).fetchall()
    children = [
        {
            "id": r["to_entity_id"],
            "name": r["child_name"],
            "kind": "department",
            "city": r["child_city"],
            "gstin": r["child_gstin"],
            "edgeType": r["edge_type"],
            "ordersCount": 0,
            "openQuotesCount": 0,
            "revenueInrLakhs": 0,
            "linkedRecordsCount": 1,
        }
        for r in rel_rows
    ]

    has_funding = any(c["category"] == "funding" for c in pub_claims)
    has_hiring = any(c["category"] == "hiring" for c in pub_claims)

    return {
        "id": aid,
        "name": acct_row["name"],
        "legalEntity": acct_row["legal_entity"],
        "parentName": acct_row["parent_name"],
        "gstin": acct_row["gstin"],
        "pan": acct_row["pan"],
        "cin": acct_row["cin"],
        "state": acct_row["state"],
        "city": acct_row["city"],
        "sector": acct_row["sector"],
        "ownerId": acct_row["owner_id"],
        "ownerName": acct_row["owner_name"],
        "isProvisional": bool(acct_row["is_provisional"]),
        "coverageCount": len(categories),
        "coverageTotal": 6,
        "publicSourcesFound": pub_sources,
        "publicSourcesTotal": 4,
        "publicCoverageLabel": pub_label,
        "publicGapText": (
            f"Found {pub_sources}/4 simulated public feeds."
            if pub_sources > 0
            else "Zero verified public evidence found in 4 permitted sources."
        ),
        "linkedIdentities": linked_identities,
        "hierarchy": {
            "id": aid,
            "name": acct_row["parent_name"] or acct_row["name"],
            "kind": "legal-entity",
            "city": acct_row["city"],
            "gstin": acct_row["gstin"],
            "edgeType": "confirmed",
            "ordersCount": conn.execute("SELECT COUNT(*) AS c FROM orders WHERE account_id = ?", (aid,)).fetchone()["c"],
            "openQuotesCount": conn.execute("SELECT COUNT(*) AS c FROM quotes WHERE account_id = ? AND status = 'open'", (aid,)).fetchone()["c"],
            "revenueInrLakhs": 0,
            "linkedRecordsCount": len(linked_identities),
            "children": children,
        },
        "priorityConflicts": [
            c["statement"] for c in claims if c["trustState"] == "disputed"
        ],
        "sharedGoalPoints": [
            {
                "id": f"sg-{c['id']}",
                "text": c["statement"],
                "citationNumber": c["citationNumber"],
                "claimId": c["id"],
            }
            for c in claims[:3]
        ],
        "suggestedQuestions": [
            "Confirm production enclosure & thermal requirements before Q1 volume quote."
        ]
        if aid == "acct-acme"
        else [],
        "hasRecentFunding": has_funding,
        "hasRecentRoboticsHiring": has_hiring,
        "hiringRolesCount": 4 if aid == "acct-acme" else (3 if aid == "acct-vayu" else 0),
    }


def _build_signals_list(conn: sqlite3.Connection, account_id: str | None = None) -> list[dict[str, Any]]:
    sql = "SELECT * FROM signals"
    params: list[Any] = []
    if account_id:
        sql += " WHERE account_id = ?"
        params.append(account_id)
    rows = conn.execute(sql, params).fetchall()
    out = []
    for s in rows:
        sens = evaluate_sensitivity(conn, s["account_id"])
        compat = lookup_compatibility(conn, s["compatible_sku_ids_json"] and json.loads(s["compatible_sku_ids_json"])[0] or "")
        out.append(
            {
                "id": s["id"],
                "accountId": s["account_id"],
                "predictedNeed": s["predicted_need"],
                "shortTag": s["short_tag"],
                "confidence": s["confidence"],
                "freshnessDays": s["freshness_days"],
                "currentStage": s["current_stage"],
                "nextStage": s["next_stage"],
                "ownedStages": json.loads(s["owned_stages_json"]),
                "internalClaimIds": json.loads(s["internal_claim_ids_json"]),
                "publicClaimIds": json.loads(s["public_claim_ids_json"]),
                "hypothesisText": s["hypothesis_text"],
                "compatibleRuleId": s["compatible_rule_id"],
                "compatibleSkuIds": json.loads(s["compatible_sku_ids_json"]),
                "confirmCriteria": s["confirm_criteria"],
                "disproveCriteria": s["disprove_criteria"],
                "status": s["status"],
                "rejectReason": s["reject_reason"],
                "suppressed": sens["isSuppressed"],
                "sensitivity": sens,
                "compatibilityStatus": compat["status"],
                "class": "HYPOTHESIS",
                "confidence_state": "inferred",
                "simulated": False,
            }
        )
    return out


# ---------------- REQUEST MODELS ----------------
class ProposalRejectReq(BaseModel):
    reason: str = "Distinct legal entity"


class ProposalApproveReq(BaseModel):
    as_subsidiary: bool = False


class ReverseMergeReq(BaseModel):
    add_do_not_merge: bool = True
    actor: str = "Meera Krishnan"


class ClaimCorrectReq(BaseModel):
    proposed_value: str
    reason: str
    actor: str = "Meera Krishnan"
    approve_immediately: bool = True


class ClaimFlagReq(BaseModel):
    new_state: str = Field(pattern="^(disputed|stale)$")
    actor: str = "Meera Krishnan"


class FlagWrongMatchReq(BaseModel):
    linked_identity_id: str
    reason: str
    actor: str = "Meera Krishnan"


class AddContactReq(BaseModel):
    name: str
    title: str
    role: str
    email: str


class TerritoryParseReq(BaseModel):
    query: str


class TerritoryRunReq(BaseModel):
    filters: dict[str, Any]


class TerritoryAssignReq(BaseModel):
    account_ids: list[str]
    assignee_name: str
    title: str = "Territory follow-up"


class SavedQueryReq(BaseModel):
    name: str
    query_text: str
    filters: dict[str, Any] = Field(default_factory=dict)


class SignalRejectReq(BaseModel):
    reason: str
    actor: str = "Meera Krishnan"


class SignalEditReq(BaseModel):
    hypothesis_text: str


class OverrideReq(BaseModel):
    account_id: str
    reason: str
    actor: str = "Meera Krishnan"


class OpenTicketReq(BaseModel):
    account_id: str = "acct-acme"
    type: str = "RMA"
    summary: str = "RMA thermal issue open >7 days"
    age_days: int = 11
    severity: str = "P2"
    owner: str = "Karthik Nair"


class LeadDismissReq(BaseModel):
    reason: str = "Not relevant sector"


class TaskCreateReq(BaseModel):
    title: str
    account_id: str
    account_name: str
    assignee_name: str
    due_date: str = "2026-12-16"
    kind: str = "follow-up"
    evidence_note: str = ""


# ---------------- HEALTH & BOOTSTRAP ----------------
@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/bootstrap")
def bootstrap(as_of: str | None = None) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        acct_rows = conn.execute("SELECT * FROM entities WHERE status = 'active' ORDER BY created_at ASC").fetchall()
        accounts = [_build_account_payload(conn, r) for r in acct_rows]
        claims = get_claims_as_of(conn, as_of=as_of, include_superseded=True)

        contacts = [
            {
                "id": c["id"],
                "accountId": c["account_id"],
                "name": c["name"],
                "title": c["title"],
                "role": c["role"],
                "email": c["email"],
                "channel": c["channel"],
                "interactionsCount": c["interactions_count"],
                "lastInteraction": c["last_interaction"],
                "validFrom": c["valid_from"],
                "validTo": c["valid_to"],
                "ingestedEndedAt": c["ingested_ended_at"],
                "status": c["status"],
                "claimId": c["claim_id"],
            }
            for c in conn.execute("SELECT * FROM contacts").fetchall()
        ]
        orders = [
            {
                "id": o["id"],
                "accountId": o["account_id"],
                "skuId": o["sku_id"],
                "skuName": o["sku_name"],
                "category": o["category"],
                "qty": o["qty"],
                "date": o["order_date"],
                "source": o["source"],
                "amountInrLakhs": o["amount_inr_lakhs"],
                "claimId": o["claim_id"],
                "simulated": bool(o["simulated"]),
            }
            for o in conn.execute("SELECT * FROM orders ORDER BY order_date DESC").fetchall()
        ]
        quotes = [
            {
                "id": q["id"],
                "accountId": q["account_id"],
                "skuSummary": q["sku_summary"],
                "createdAt": q["created_at"],
                "ageDays": q["age_days"],
                "status": q["status"],
                "amountInrLakhs": q["amount_inr_lakhs"],
                "claimId": q["claim_id"],
            }
            for q in conn.execute("SELECT * FROM quotes").fetchall()
        ]
        tickets = [
            {
                "id": t["id"],
                "accountId": t["account_id"],
                "type": t["type"],
                "summary": t["summary"],
                "openedAt": t["opened_at"],
                "closedAt": t["closed_at"],
                "ageDays": t["age_days"],
                "severity": t["severity"],
                "status": t["status"],
                "owner": t["owner"],
                "claimId": t["claim_id"],
            }
            for t in conn.execute("SELECT * FROM support_tickets").fetchall()
        ]
        overrides = [
            {
                "accountId": o["account_id"],
                "overriddenBy": o["overridden_by"],
                "overriddenAt": o["overridden_at"],
                "reason": o["reason"],
            }
            for o in conn.execute("SELECT * FROM suppression_overrides").fetchall()
        ]
        signals = _build_signals_list(conn)
        enquiries = [
            {
                "id": e["id"],
                "source": e["source"],
                "simulated": bool(e["simulated"]),
                "rawCompany": e["raw_company"],
                "summary": e["summary"],
                "receivedAt": e["received_at"],
                "matchedAccountId": e["matched_account_id"],
                "matchConfidence": e["match_confidence"],
                "matchStatus": e["match_status"],
                "candidateCount": e["candidate_count"],
                "historySnippet": e["history_snippet"],
                "handled": bool(e["handled"]),
            }
            for e in conn.execute("SELECT * FROM enquiries ORDER BY received_at DESC LIMIT 10").fetchall()
        ]
        net_new_leads = [
            {
                "id": n["id"],
                "name": n["name"],
                "orgType": n["org_type"],
                "state": n["state"],
                "parentOrg": n["parent_org"],
                "evidenceSummary": n["evidence_summary"],
                "evidenceDate": n["evidence_date"],
                "citationRef": n["citation_ref"],
                "relevanceReason": n["relevance_reason"],
                "lookalikeAccountId": n["lookalike_account_id"],
                "dedupStatus": n["dedup_status"],
                "checkedSourcesCount": n["checked_sources_count"],
                "licenceNote": n["licence_note"],
                "status": n["status"],
                "dismissReason": n["dismiss_reason"],
                "relatedProposalId": n["related_proposal_id"],
                "simulated": bool(n["simulated"]),
            }
            for n in conn.execute("SELECT * FROM net_new_leads").fetchall()
        ]
        catalogue = [
            {
                "id": p["id"],
                "name": p["name"],
                "family": p["family"],
                "series": p["series"],
                "status": p["status"],
                "priceInr": p["price_inr"],
                "specs": p["specs"],
                "aliases": json.loads(p["aliases_json"]),
                "customerPartMaps": p["customer_part_maps"],
                "datasheetRef": p["datasheet_ref"],
                "reorderIntervalDays": p["reorder_interval_days"],
                "lifecycleNext": json.loads(p["lifecycle_next_json"]),
            }
            for p in conn.execute("SELECT * FROM products").fetchall()
        ]
        compatibility_rules = [
            {
                "id": r["id"],
                "sourceSkuId": r["source_sku_id"],
                "targetSkuId": r["target_sku_id"],
                "relation": r["relation"],
                "note": r["note"],
                "sourceDoc": r["source_note"],
                "validatedBy": r["validated_by"],
                "validatedAt": r["validated_at"],
            }
            for r in conn.execute("SELECT * FROM compatibility_rules").fetchall()
        ]
        merge_proposals = [
            {
                "id": p["id"],
                "kind": p["kind"],
                "confidence": p["confidence"],
                "confidenceBand": p["confidence_band"],
                "recordA": json.loads(p["record_a_json"]),
                "recordB": json.loads(p["record_b_json"]),
                "features": json.loads(p["features_json"]),
                "riskNote": p["risk_note"],
                "impactSummary": p["impact_summary"],
                "status": p["status"],
            }
            for p in conn.execute("SELECT * FROM proposals WHERE kind != 'correction'").fetchall()
        ]
        existing_merges = []
        for el in conn.execute("SELECT * FROM entity_links WHERE flagged_by IS NOT NULL OR status = 'reversed'").fetchall():
            si = conn.execute("SELECT * FROM source_identities WHERE id = ?", (el["source_identity_id"],)).fetchone()
            ent = conn.execute("SELECT * FROM entities WHERE id = ?", (el["canonical_entity_id"],)).fetchone()
            existing_merges.append({
                "id": el["id"],
                "mergedTitle": f"{ent['name'] if ent else el['canonical_entity_id']} + {si['display_name'] if si else el['source_identity_id']}",
                "mergedAt": el["created_at"],
                "method": el["method"],
                "confidence": el["confidence"],
                "flaggedBy": el["flagged_by"],
                "flaggedAt": el["flagged_at"],
                "flaggedReason": el["flagged_reason"],
                "recordsRestored": [si["external_id"]] if si else [],
                "claimsReattachingCount": 1,
                "undoEffect": "Splits the wrongly linked identity back to its own entity and re-attaches source claims.",
                "accountIdA": el["canonical_entity_id"],
                "accountNameA": ent["name"] if ent else el["canonical_entity_id"],
                "accountNameB": si["display_name"] if si else el["source_identity_id"],
                "gstinA": ent["gstin"] if ent else "",
                "gstinB": si["gstin"] if si else "",
                "cityA": f"{ent['city']}, {ent['state']}" if ent else "",
                "cityB": f"{si['city']}, {si['state']}" if si else "",
                "status": el["status"],
            })
        do_not_merge = [
            {
                "id": d["id"],
                "entityA": d["entity_a_name"],
                "entityB": d["entity_b_name"],
                "createdAt": d["created_at"],
                "createdBy": d["created_by"],
                "reason": d["reason"],
            }
            for d in conn.execute("SELECT * FROM do_not_merge").fetchall()
        ]
        saved_queries = [
            {
                "id": sq["id"],
                "name": sq["name"],
                "query": sq["query_text"],
            }
            for sq in conn.execute("SELECT * FROM saved_queries").fetchall()
        ]
        tasks = [
            {
                "id": t["id"],
                "title": t["title"],
                "accountId": t["account_id"],
                "accountName": t["account_name"],
                "assigneeName": t["assignee_name"],
                "dueDate": t["due_date"],
                "kind": t["kind"],
                "evidenceNote": t["evidence_note"],
                "completed": bool(t["completed"]),
                "handedOffFrom": t["handed_off_from"],
            }
            for t in conn.execute("SELECT * FROM tasks").fetchall()
        ]
        audit_log = [
            {
                "id": a["id"],
                "timestamp": a["timestamp"],
                "tier": a["tier"],
                "actor": a["actor"],
                "action": a["action"],
                "objectRef": a["object_ref"],
                "beforeSummary": a["before_summary"],
                "afterSummary": a["after_summary"],
            }
            for a in conn.execute("SELECT * FROM audit_log ORDER BY rowid DESC LIMIT 50").fetchall()
        ]
        return {
            "accounts": accounts,
            "claims": claims,
            "contacts": contacts,
            "orders": orders,
            "quotes": quotes,
            "tickets": tickets,
            "overrides": overrides,
            "signals": signals,
            "enquiries": enquiries,
            "netNewLeads": net_new_leads,
            "catalogue": catalogue,
            "compatibilityRules": compatibility_rules,
            "mergeProposals": merge_proposals,
            "existingMerges": existing_merges,
            "doNotMergeRules": do_not_merge,
            "savedQueries": saved_queries,
            "tasks": tasks,
            "auditLog": audit_log,
        }


# ---------------- 1. INGESTION ----------------
@app.post("/ingest/seed")
def ingest_seed() -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        return ingest_all_seed_files(conn, DATA_DIR)


@app.post("/ingest/csv")
async def ingest_csv(file: UploadFile = File(...), source_name: str = "CSV Upload") -> dict[str, Any]:
    content = (await file.read()).decode("utf-8")
    rows = list(csv.DictReader(io.StringIO(content)))
    with db_session(DB_PATH) as conn:
        return ingest_csv_rows(conn, rows, source_name, simulated=False)


# ---------------- 3. REVERSIBLE MERGE & PROPOSALS ----------------
@app.post("/proposals/{proposal_id}/approve")
def approve_proposal(
    proposal_id: str,
    body: ProposalApproveReq | None = None,
    x_role: str | None = Header(default=None),
) -> dict[str, Any]:
    _require_steward(x_role)
    as_sub = body.as_subsidiary if body else False
    with db_session(DB_PATH) as conn:
        prop = conn.execute("SELECT * FROM proposals WHERE id = ?", (proposal_id,)).fetchone()
        if not prop:
            raise HTTPException(status_code=404, detail={"error": f"Proposal {proposal_id} not found"})

        rec_a = json.loads(prop["record_a_json"])
        rec_b = json.loads(prop["record_b_json"])
        acct_a_id = rec_a.get("accountId")
        acct_b_id = rec_b.get("accountId")

        new_status = "edited-subsidiary" if as_sub else "approved"
        conn.execute("UPDATE proposals SET status = ? WHERE id = ?", (new_status, proposal_id))

        if acct_a_id and acct_b_id:
            if as_sub:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO relationships (id, from_entity_id, to_entity_id, relation_type, edge_type, valid_from, ingested_at)
                    VALUES (?, ?, ?, 'subsidiary', 'confirmed', ?, ?)
                    """,
                    (_uid("REL"), acct_a_id, acct_b_id, REFERENCE_TODAY, REFERENCE_TODAY),
                )
            else:
                conn.execute("UPDATE source_identities SET entity_id = ?, status = 'linked' WHERE entity_id = ?", (acct_a_id, acct_b_id))
                conn.execute("UPDATE claims SET account_id = ? WHERE account_id = ?", (acct_a_id, acct_b_id))
                conn.execute("UPDATE orders SET account_id = ? WHERE account_id = ?", (acct_a_id, acct_b_id))
                conn.execute("UPDATE entities SET status = 'merged' WHERE id = ?", (acct_b_id,))
                si = conn.execute("SELECT id FROM source_identities WHERE entity_id = ? ORDER BY created_at DESC LIMIT 1", (acct_a_id,)).fetchone()
                conn.execute(
                    """
                    INSERT INTO entity_links (id, canonical_entity_id, merged_entity_id, source_identity_id, method, confidence, match_evidence_json, created_at, status)
                    VALUES (?, ?, ?, ?, 'Steward Approved (Tier 2)', ?, ?, ?, 'active')
                    """,
                    (_uid("MRG"), acct_a_id, acct_b_id, si["id"] if si else "", prop["confidence"], prop["features_json"], REFERENCE_TODAY),
                )

        apply_bounded_weight_update(
            conn,
            event_id=_uid("FB"),
            event_type="approve_merge",
            object_id=proposal_id,
            reason=f"Approved {proposal_id} ({'subsidiary' if as_sub else 'merge'})",
            actor="steward",
        )
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 2",
            actor="Meera Krishnan (steward)",
            action=f"{'Linked as subsidiary' if as_sub else 'Approved merge'} for {proposal_id}",
            object_ref=proposal_id,
            before_obj={"status": prop["status"]},
            after_obj={"status": new_status},
            before_summary=f"Proposal {proposal_id} pending",
            after_summary=f"Proposal {proposal_id} {new_status}",
        )
        return {"status": new_status, "proposal_id": proposal_id}


@app.post("/proposals/{proposal_id}/reject")
def reject_proposal(proposal_id: str, body: ProposalRejectReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        prop = conn.execute("SELECT * FROM proposals WHERE id = ?", (proposal_id,)).fetchone()
        if not prop:
            raise HTTPException(status_code=404, detail={"error": f"Proposal {proposal_id} not found"})

        rec_a = json.loads(prop["record_a_json"])
        rec_b = json.loads(prop["record_b_json"])
        conn.execute("UPDATE proposals SET status = 'rejected', reason = ? WHERE id = ?", (body.reason, proposal_id))
        conn.execute(
            """
            INSERT INTO do_not_merge (id, entity_a_id, entity_b_id, entity_a_name, entity_b_name, created_at, created_by, reason)
            VALUES (?, ?, ?, ?, ?, ?, 'Steward', ?)
            """,
            (
                _uid("DNM"),
                rec_a.get("accountId", rec_a["name"]),
                rec_b.get("accountId", rec_b["name"]),
                rec_a["name"],
                rec_b["name"],
                REFERENCE_TODAY,
                body.reason,
            ),
        )
        apply_bounded_weight_update(
            conn,
            event_id=_uid("FB"),
            event_type="reject_merge",
            object_id=proposal_id,
            reason=body.reason,
            actor="steward",
        )
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 2",
            actor="Meera Krishnan",
            action=f"Rejected merge proposal {proposal_id} & saved Do-Not-Merge rule",
            object_ref=proposal_id,
            before_obj={"status": prop["status"]},
            after_obj={"status": "rejected", "do_not_merge": True},
            before_summary="Proposal pending",
            after_summary=f"Rejected ({body.reason}); Do-Not-Merge saved",
        )
        return {"status": "rejected", "proposal_id": proposal_id}


@app.post("/proposals/{proposal_id}/edit")
def edit_proposal(proposal_id: str, x_role: str | None = Header(default=None)) -> dict[str, Any]:
    return approve_proposal(proposal_id, ProposalApproveReq(as_subsidiary=True), x_role=x_role)


@app.post("/merges/{merge_or_entity_id}/reverse")
def reverse_merge(
    merge_or_entity_id: str,
    body: ReverseMergeReq | None = None,
    x_role: str | None = Header(default=None),
) -> dict[str, Any]:
    _require_steward(x_role)
    add_dnm = body.add_do_not_merge if body else True
    actor = body.actor if body else "Meera Krishnan"

    with db_session(DB_PATH) as conn:
        link = conn.execute(
            "SELECT * FROM entity_links WHERE id = ? OR canonical_entity_id = ? ORDER BY created_at DESC LIMIT 1",
            (merge_or_entity_id, merge_or_entity_id),
        ).fetchone()
        if not link:
            raise HTTPException(status_code=404, detail={"error": f"Merge link {merge_or_entity_id} not found"})
        if link["status"] == "reversed":
            return {"status": "reversed", "merge_id": link["id"]}

        si = conn.execute("SELECT * FROM source_identities WHERE id = ?", (link["source_identity_id"],)).fetchone()
        canon = conn.execute("SELECT * FROM entities WHERE id = ?", (link["canonical_entity_id"],)).fetchone()
        restored_entity_id = link["merged_entity_id"] or f"acct-split-{link['id']}"

        # Restore original entity if it was merged or create split entity
        existing_ent = conn.execute("SELECT id FROM entities WHERE id = ?", (restored_entity_id,)).fetchone()
        if existing_ent:
            conn.execute("UPDATE entities SET status = 'active' WHERE id = ?", (restored_entity_id,))
        elif si:
            conn.execute(
                """
                INSERT INTO entities (id, name, legal_entity, gstin, state, city, sector, owner_name, is_provisional, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'Industrial Automation', 'Unassigned', 0, 'active', ?)
                """,
                (
                    restored_entity_id,
                    si["display_name"].replace(" (Flagged Trap)", ""),
                    si["display_name"].replace(" (Flagged Trap)", ""),
                    si["gstin"],
                    si["state"] or "MH",
                    si["city"] or "Pune",
                    REFERENCE_TODAY,
                ),
            )

        if si:
            conn.execute(
                "UPDATE source_identities SET entity_id = ?, status = 'linked' WHERE id = ?",
                (restored_entity_id, si["id"]),
            )
            conn.execute(
                "UPDATE claims SET account_id = ? WHERE source_identity_id = ?",
                (restored_entity_id, si["id"]),
            )

        conn.execute(
            "UPDATE entity_links SET status = 'reversed', reversed_at = ? WHERE id = ?",
            (REFERENCE_TODAY, link["id"]),
        )

        if add_dnm and canon and si:
            conn.execute(
                """
                INSERT INTO do_not_merge (id, entity_a_id, entity_b_id, entity_a_name, entity_b_name, created_at, created_by, reason)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    _uid("DNM"),
                    canon["id"],
                    restored_entity_id,
                    canon["name"],
                    si["display_name"].replace(" (Flagged Trap)", ""),
                    REFERENCE_TODAY,
                    actor,
                    link["flagged_reason"] or "Reversed false merge",
                ),
            )

        apply_bounded_weight_update(
            conn,
            event_id=_uid("FB"),
            event_type="flag_wrong_match",
            object_id=link["id"],
            reason="Reversed false merge",
            actor=actor,
        )
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 2",
            actor=actor,
            action=f"Reversed merge {link['id']} and restored {restored_entity_id}",
            object_ref=link["id"],
            before_obj={"status": "active", "canonical": link["canonical_entity_id"]},
            after_obj={"status": "reversed", "restored_entity_id": restored_entity_id, "do_not_merge": add_dnm},
            before_summary=f"Linked under {link['canonical_entity_id']}",
            after_summary=f"Split into {restored_entity_id}; reversed_at={REFERENCE_TODAY}",
        )
        return {
            "status": "reversed",
            "merge_id": link["id"],
            "restored_entity_id": restored_entity_id,
            "reversed_at": REFERENCE_TODAY,
        }


@app.get("/merges/{merge_id}/lineage")
def merge_lineage(merge_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        link = conn.execute("SELECT * FROM entity_links WHERE id = ?", (merge_id,)).fetchone()
        if not link:
            raise HTTPException(status_code=404, detail={"error": "Merge not found"})
        return {
            "id": link["id"],
            "canonicalEntityId": link["canonical_entity_id"],
            "mergedEntityId": link["merged_entity_id"],
            "sourceIdentityId": link["source_identity_id"],
            "method": link["method"],
            "confidence": link["confidence"],
            "matchEvidence": json.loads(link["match_evidence_json"]),
            "status": link["status"],
            "createdAt": link["created_at"],
            "reversedAt": link["reversed_at"],
        }


# ---------------- 4. BI-TEMPORAL CLAIMS ----------------
@app.get("/entities/{entity_id}/claims")
def entity_claims(entity_id: str, as_of: str | None = None, include_superseded: bool = False) -> list[dict[str, Any]]:
    with db_session(DB_PATH) as conn:
        return get_claims_as_of(conn, entity_id, as_of=as_of, include_superseded=include_superseded)


@app.post("/claims/{claim_id}/correct")
def correct_claim(claim_id: str, body: ClaimCorrectReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        old = conn.execute("SELECT * FROM claims WHERE id = ?", (claim_id,)).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail={"error": f"Claim {claim_id} not found"})

        prop_id = _uid("COR")
        conn.execute(
            """
            INSERT INTO proposals (
                id, kind, confidence, confidence_band, record_a_json, record_b_json,
                features_json, risk_note, impact_summary, status, target_claim_id, proposed_value, reason, created_at
            ) VALUES (?, 'correction', 1.0, 'Steward', '{}', '{}', '[]', '', '', ?, ?, ?, ?, ?)
            """,
            (
                prop_id,
                "approved" if body.approve_immediately else "pending",
                claim_id,
                body.proposed_value,
                body.reason,
                REFERENCE_TODAY,
            ),
        )

        new_claim_id = None
        if body.approve_immediately:
            new_claim_id = _uid("CLM")
            old_hist = json.loads(old["history_json"] or "[]")
            new_hist = old_hist + [
                {
                    "value": old["object_value"],
                    "changedAt": REFERENCE_TODAY,
                    "changedBy": body.actor,
                    "reason": body.reason,
                }
            ]
            sources = [
                {
                    "id": _uid("SRC"),
                    "type": "Human Correction",
                    "recordRef": prop_id,
                    "authority": "high",
                    "fetchedAt": REFERENCE_TODAY,
                    "excerpt": body.reason,
                    "simulated": False,
                }
            ]
            max_cit = conn.execute("SELECT COALESCE(MAX(citation_number), 0) AS m FROM claims").fetchone()["m"]
            conn.execute(
                """
                INSERT INTO claims (
                    id, citation_number, account_id, source_identity_id, category, statement,
                    predicate, object_value, claim_class, status, confidence, confidence_label,
                    valid_from, valid_to, ingested_at, supersedes_claim_id, sources_json,
                    history_json, learned_from_feedback, simulated
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'asserted', 1.0, 'Verified by human correction', ?, NULL, ?, ?, ?, ?, 1, 0)
                """,
                (
                    new_claim_id,
                    int(max_cit) + 1,
                    old["account_id"],
                    old["source_identity_id"],
                    old["category"],
                    body.proposed_value,
                    old["predicate"],
                    body.proposed_value,
                    old["claim_class"],
                    REFERENCE_TODAY,
                    REFERENCE_TODAY,
                    claim_id,
                    json.dumps(sources),
                    json.dumps(new_hist),
                ),
            )
            conn.execute(
                "UPDATE claims SET superseded_at = ?, superseded_by_claim_id = ?, status = 'superseded' WHERE id = ?",
                (REFERENCE_TODAY, new_claim_id, claim_id),
            )
            apply_bounded_weight_update(
                conn,
                event_id=_uid("FB"),
                event_type="correction",
                object_id=claim_id,
                reason=body.reason,
                actor=body.actor,
            )
            log_audit(
                conn,
                audit_id=_uid("AUD"),
                timestamp=REFERENCE_TODAY,
                tier="Tier 2",
                actor=body.actor,
                action=f"Superseded claim {claim_id} with {new_claim_id}",
                object_ref=claim_id,
                before_obj={"statement": old["statement"], "status": old["status"]},
                after_obj={"new_claim_id": new_claim_id, "statement": body.proposed_value},
                before_summary=old["statement"],
                after_summary=f"Superseded by {new_claim_id}: {body.proposed_value}",
            )

        return {
            "proposal_id": prop_id,
            "new_claim_id": new_claim_id,
            "superseded_claim_id": claim_id if body.approve_immediately else None,
        }


@app.post("/claims/{claim_id}/flag")
def flag_claim(claim_id: str, body: ClaimFlagReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        old = conn.execute("SELECT * FROM claims WHERE id = ?", (claim_id,)).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail={"error": "Claim not found"})
        conn.execute("UPDATE claims SET status = ? WHERE id = ?", (body.new_state, claim_id))
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 2",
            actor=body.actor,
            action=f"Marked claim {claim_id} as {body.new_state}",
            object_ref=claim_id,
            before_obj={"status": old["status"]},
            after_obj={"status": body.new_state},
            before_summary=f"Status: {old['status']}",
            after_summary=f"Status: {body.new_state}",
        )
        return {"id": claim_id, "status": body.new_state}


@app.get("/claims/{claim_id}/evidence")
def claim_evidence(claim_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        row = conn.execute("SELECT * FROM claims WHERE id = ?", (claim_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail={"error": f"Claim {claim_id} not found"})
        return row_to_claim_dict(row)


# ---------------- 5 & 6. ACCOUNT, BRIEF, SENSITIVITY, BUYING GROUP, TIMELINE, SEARCH ----------------
@app.get("/entities/{entity_id}")
def get_entity(entity_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        row = conn.execute("SELECT * FROM entities WHERE id = ?", (entity_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail={"error": f"Entity {entity_id} not found"})
        return _build_account_payload(conn, row)


@app.get("/entities/{entity_id}/sensitivity")
def entity_sensitivity(entity_id: str, as_of: str | None = None) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        return evaluate_sensitivity(conn, entity_id, as_of=as_of)


@app.get("/entities/{entity_id}/brief")
def entity_brief(entity_id: str, as_of: str | None = None) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        ent = conn.execute("SELECT * FROM entities WHERE id = ?", (entity_id,)).fetchone()
        if not ent:
            raise HTTPException(status_code=404, detail={"error": f"Entity {entity_id} not found"})

        claims = get_claims_as_of(conn, entity_id, as_of=as_of)
        sensitivity = evaluate_sensitivity(conn, entity_id, as_of=as_of)

        internal = [
            {"claimIds": [c["id"]], "citationNumber": c["citationNumber"], "text": c["statement"], "claim": c}
            for c in claims
            if c["claimClass"] == "AUDITED_INTERNAL"
        ]
        public = [
            {"claimIds": [c["id"]], "citationNumber": c["citationNumber"], "text": c["statement"], "claim": c}
            for c in claims
            if c["claimClass"] == "PUBLIC_EVIDENCE"
        ]
        hypotheses = [
            {
                "claimIds": [c["id"]],
                "citationNumber": c["citationNumber"],
                "text": c["statement"],
                "reasoning": c.get("confidenceLabel", ""),
                "verifyStep": c.get("verifyStep") or "Verify with engineering stakeholder.",
                "claim": c,
            }
            for c in claims
            if c["claimClass"] == "INFERRED"
        ]

        gaps = []
        if not public:
            gaps.append("No verified public evidence found in 4 permitted sources.")
        if not internal:
            gaps.append("No internal ERP/CRM facts recorded prior to this As-Of date.")

        return {
            "accountId": entity_id,
            "asOf": as_of,
            "internal": internal,
            "public": public,
            "hypotheses": [] if sensitivity["isSuppressed"] else hypotheses,
            "suppressed": sensitivity["isSuppressed"],
            "sensitivity": sensitivity,
            "coverage_status": {
                "publicSourcesFound": len({s["type"] for c in public for s in c["claim"]["sources"]}),
                "publicSourcesTotal": 4,
            },
            "gaps": gaps,
        }


@app.get("/entities/{entity_id}/buying-group")
def entity_buying_group(entity_id: str, as_of: str | None = None) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        contacts = get_contacts_as_of(conn, entity_id, as_of=as_of)
        lanes = {role: [c for c in contacts if c["role"] == role] for role in ROLE_LANES}
        missing = [role for role in ROLE_LANES if not any(c["status"] == "active" for c in lanes[role])]
        stale = [c for c in contacts if c["status"] != "active"]
        return {
            "accountId": entity_id,
            "rolesMapped": len(ROLE_LANES) - len(missing),
            "totalRoles": len(ROLE_LANES),
            "missingRoles": missing,
            "lanes": lanes,
            "staleContacts": stale,
            "contacts": contacts,
        }


@app.post("/entities/{entity_id}/contacts")
def add_contact(entity_id: str, body: AddContactReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        cid = _uid("CNT")
        clm_id = _insert_claim(
            conn,
            claim_id=_uid("CLM-CNT"),
            account_id=entity_id,
            source_identity_id=None,
            category="buying-group",
            statement=f"Mapped {body.name} ({body.title}) into {body.role} buying committee lane.",
            predicate="buying_group_member",
            object_value=f"{body.name}:{body.role}",
            claim_class="INTERNAL",
            valid_from=REFERENCE_TODAY,
            ingested_at=REFERENCE_TODAY,
            sources=[{
                "id": _uid("SRC"),
                "type": "Zoho CRM",
                "recordRef": cid,
                "authority": "high",
                "fetchedAt": REFERENCE_TODAY,
                "excerpt": f"Added {body.name} ({body.email}) to {body.role}.",
                "simulated": False,
            }],
        )
        conn.execute(
            """
            INSERT INTO contacts (id, account_id, name, title, role, email, channel, interactions_count, last_interaction, valid_from, status, claim_id)
            VALUES (?, ?, ?, ?, ?, ?, 'Email', 1, ?, ?, 'active', ?)
            """,
            (cid, entity_id, body.name, body.title, body.role, body.email, REFERENCE_TODAY, REFERENCE_TODAY, clm_id),
        )
        return {"id": cid, "claimId": clm_id}


@app.get("/entities/{entity_id}/timeline")
def entity_timeline(entity_id: str, as_of: str | None = None) -> list[dict[str, Any]]:
    with db_session(DB_PATH) as conn:
        return get_claims_as_of(conn, entity_id, as_of=as_of, include_superseded=True)


@app.get("/compatibility/{sku_id}")
def get_compatibility(sku_id: str, target_sku_id: str | None = None) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        return lookup_compatibility(conn, sku_id, target_sku_id)


@app.get("/search")
def search(q: str = Query(default="")) -> dict[str, Any]:
    term = f"%{q.strip().lower()}%"
    with db_session(DB_PATH) as conn:
        entities = [
            _build_account_payload(conn, r)
            for r in conn.execute(
                """
                SELECT * FROM entities
                WHERE status = 'active'
                  AND (LOWER(name) LIKE ? OR LOWER(gstin) LIKE ? OR LOWER(pan) LIKE ? OR LOWER(city) LIKE ?)
                LIMIT 20
                """,
                (term, term, term, term),
            ).fetchall()
        ]
        contacts = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM contacts WHERE LOWER(name) LIKE ? OR LOWER(email) LIKE ? LIMIT 10",
                (term, term),
            ).fetchall()
        ]
        return {"accounts": entities, "contacts": contacts}


# ---------------- 7. TERRITORY ----------------
@app.post("/territory/parse")
def territory_parse(body: TerritoryParseReq) -> dict[str, Any]:
    return parse_territory_query(body.query)


@app.post("/territory/run")
def territory_run(body: TerritoryRunReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        return execute_territory_query(conn, body.filters)


@app.post("/territory/assign")
def territory_assign(body: TerritoryAssignReq) -> dict[str, Any]:
    created = []
    with db_session(DB_PATH) as conn:
        for aid in body.account_ids:
            ent = conn.execute("SELECT name FROM entities WHERE id = ?", (aid,)).fetchone()
            tid = _uid("TSK")
            conn.execute(
                """
                INSERT INTO tasks (id, title, account_id, account_name, assignee_name, due_date, kind, evidence_note, completed)
                VALUES (?, ?, ?, ?, ?, '2026-12-18', 'follow-up', 'Assigned from Territory Query', 0)
                """,
                (tid, body.title, aid, ent["name"] if ent else aid, body.assignee_name),
            )
            created.append(tid)
    return {"task_ids": created}


@app.get("/territory/saved")
def list_saved_queries() -> list[dict[str, Any]]:
    with db_session(DB_PATH) as conn:
        rows = conn.execute("SELECT * FROM saved_queries ORDER BY created_at DESC").fetchall()
        return [{"id": r["id"], "name": r["name"], "query": r["query_text"], "filters": json.loads(r["filters_json"])} for r in rows]


@app.post("/territory/saved")
def create_saved_query(body: SavedQueryReq) -> dict[str, Any]:
    qid = _uid("SQ")
    with db_session(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO saved_queries (id, name, query_text, filters_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (qid, body.name, body.query_text, json.dumps(body.filters), REFERENCE_TODAY),
        )
    return {"id": qid, "name": body.name, "query": body.query_text}


# ---------------- 8. LEADS ----------------
@app.get("/leads/expand")
def leads_expand() -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        all_sigs = [s for s in _build_signals_list(conn) if s["status"] != "rejected"]
        eligible = [s for s in all_sigs if not s["suppressed"]]
        held_back = [s for s in all_sigs if s["suppressed"]]
        return {"eligible": eligible, "held_back": held_back}


@app.get("/leads/netnew")
def leads_netnew() -> list[dict[str, Any]]:
    with db_session(DB_PATH) as conn:
        # Exclude any organisation that already exists as an active non-provisional entity
        existing_names = {
            r["name"].lower()
            for r in conn.execute("SELECT name FROM entities WHERE status = 'active' AND is_provisional = 0").fetchall()
        }
        rows = conn.execute("SELECT * FROM net_new_leads WHERE status != 'dismissed'").fetchall()
        out = []
        for n in rows:
            if n["name"].lower() in existing_names or n["dedup_status"] == "moved-to-expand":
                continue
            out.append({
                "id": n["id"],
                "name": n["name"],
                "orgType": n["org_type"],
                "state": n["state"],
                "parentOrg": n["parent_org"],
                "evidenceSummary": n["evidence_summary"],
                "evidenceDate": n["evidence_date"],
                "citationRef": n["citation_ref"],
                "relevanceReason": n["relevance_reason"],
                "lookalikeAccountId": n["lookalike_account_id"],
                "dedupStatus": n["dedup_status"],
                "checkedSourcesCount": n["checked_sources_count"],
                "licenceNote": n["licence_note"],
                "status": n["status"],
                "dismissReason": n["dismiss_reason"],
                "relatedProposalId": n["related_proposal_id"],
                "simulated": bool(n["simulated"]),
                "class": "PUBLIC",
                "confidence_state": "single_source",
            })
        return out


@app.post("/leads/{lead_id}/propose")
def propose_lead(lead_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        conn.execute("UPDATE net_new_leads SET status = 'crm-proposed' WHERE id = ?", (lead_id,))
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 3",
            actor="Meera Krishnan",
            action=f"Approved provisional CRM proposal for net-new lead {lead_id}",
            object_ref=lead_id,
            before_obj={"status": "open"},
            after_obj={"status": "crm-proposed"},
            before_summary="Net-new lead open",
            after_summary="Queued as provisional CRM proposal (no outreach sent)",
        )
        return {"id": lead_id, "status": "crm-proposed"}


@app.post("/leads/{lead_id}/dismiss")
def dismiss_lead(lead_id: str, body: LeadDismissReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        conn.execute("UPDATE net_new_leads SET status = 'dismissed', dismiss_reason = ? WHERE id = ?", (body.reason, lead_id))
        return {"id": lead_id, "status": "dismissed"}


# ---------------- 9. SIGNALS ----------------
@app.get("/signals")
def list_signals() -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        sigs = [s for s in _build_signals_list(conn) if s["status"] != "rejected"]
        return {
            "active": [s for s in sigs if not s["suppressed"]],
            "held_back": [s for s in sigs if s["suppressed"]],
            "signals": sigs,
        }


@app.get("/entities/{entity_id}/signals")
def entity_signals(entity_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        sigs = [s for s in _build_signals_list(conn, entity_id) if s["status"] != "rejected"]
        return {
            "active": [s for s in sigs if not s["suppressed"]],
            "held_back": [s for s in sigs if s["suppressed"]],
            "signals": sigs,
        }


@app.post("/signals/{signal_id}/accept")
def accept_signal(signal_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        sig = conn.execute("SELECT * FROM signals WHERE id = ?", (signal_id,)).fetchone()
        if not sig:
            raise HTTPException(status_code=404, detail={"error": "Signal not found"})
        ent = conn.execute("SELECT name, owner_name FROM entities WHERE id = ?", (sig["account_id"],)).fetchone()
        conn.execute("UPDATE signals SET status = 'accepted' WHERE id = ?", (signal_id,))
        tid = _uid("TSK")
        conn.execute(
            """
            INSERT INTO tasks (id, title, account_id, account_name, assignee_name, due_date, kind, evidence_note, completed)
            VALUES (?, ?, ?, ?, ?, '2026-12-16', 'follow-up', ?, 0)
            """,
            (
                tid,
                f"Verify {sig['short_tag']}: {sig['confirm_criteria']}",
                sig["account_id"],
                ent["name"] if ent else sig["account_id"],
                ent["owner_name"] if ent else "Meera Krishnan",
                f"Rule {sig['compatible_rule_id']}",
            ),
        )
        apply_bounded_weight_update(
            conn,
            event_id=_uid("FB"),
            event_type="accept_signal",
            object_id=signal_id,
            reason="Signal accepted",
            actor="Meera Krishnan",
        )
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 2",
            actor="Meera Krishnan",
            action=f"Accepted signal {signal_id} and created task {tid}",
            object_ref=signal_id,
            before_obj={"status": sig["status"]},
            after_obj={"status": "accepted", "task_id": tid},
            before_summary="Signal active",
            after_summary=f"Accepted; created task {tid}",
        )
        return {"id": signal_id, "status": "accepted", "task_id": tid}


@app.post("/signals/{signal_id}/reject")
def reject_signal(signal_id: str, body: SignalRejectReq) -> dict[str, Any]:
    if not body.reason.strip():
        raise HTTPException(status_code=400, detail={"error": "Rejection reason is required"})
    with db_session(DB_PATH) as conn:
        sig = conn.execute("SELECT * FROM signals WHERE id = ?", (signal_id,)).fetchone()
        if not sig:
            raise HTTPException(status_code=404, detail={"error": "Signal not found"})
        conn.execute("UPDATE signals SET status = 'rejected', reject_reason = ? WHERE id = ?", (body.reason, signal_id))
        deltas = apply_bounded_weight_update(
            conn,
            event_id=_uid("FB"),
            event_type="reject_signal",
            object_id=signal_id,
            reason=body.reason,
            actor=body.actor,
        )
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 2",
            actor=body.actor,
            action=f"Rejected signal {signal_id}: {body.reason}",
            object_ref=signal_id,
            before_obj={"status": sig["status"]},
            after_obj={"status": "rejected", "weight_deltas": deltas},
            before_summary="Signal active",
            after_summary=f"Rejected ({body.reason})",
        )
        return {"id": signal_id, "status": "rejected", "weight_deltas": deltas}


@app.post("/signals/{signal_id}/edit")
def edit_signal(signal_id: str, body: SignalEditReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        conn.execute("UPDATE signals SET hypothesis_text = ? WHERE id = ?", (body.hypothesis_text, signal_id))
        return {"id": signal_id, "hypothesisText": body.hypothesis_text}


# ---------------- 10 & 11. STEWARDSHIP, FEEDBACK & AUDIT ----------------
@app.get("/stewardship/feedback")
def stewardship_feedback() -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        events = [dict(r) for r in conn.execute("SELECT * FROM feedback_events ORDER BY rowid DESC").fetchall()]
        weights = {r["feature"]: r["weight"] for r in conn.execute("SELECT feature, weight FROM scorer_weights").fetchall()}
        return {"events": events, "scorer_weights": weights}


@app.post("/entities/{entity_id}/flag-wrong-match")
def flag_wrong_match(entity_id: str, body: FlagWrongMatchReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        si = conn.execute("SELECT * FROM source_identities WHERE id = ?", (body.linked_identity_id,)).fetchone()
        ent = conn.execute("SELECT * FROM entities WHERE id = ?", (entity_id,)).fetchone()
        if not si or not ent:
            raise HTTPException(status_code=404, detail={"error": "Entity or linked identity not found"})

        conn.execute("UPDATE source_identities SET status = 'under-review' WHERE id = ?", (body.linked_identity_id,))
        prop_id = _uid("PROP")
        rec_a = {"source": "Zoho CRM", "name": ent["name"], "gstin": ent["gstin"], "city": ent["city"], "email": "—", "accountId": entity_id}
        rec_b = {"source": si["source"], "name": si["display_name"], "gstin": si["gstin"] or "—", "city": si["city"], "email": si["email"] or "—"}
        conn.execute(
            """
            INSERT INTO proposals (id, kind, confidence, confidence_band, record_a_json, record_b_json, features_json, risk_note, impact_summary, status, reason, created_at)
            VALUES (?, 'flagged-wrong', ?, 'Flagged', ?, ?, '[]', ?, ?, 'pending', ?, ?)
            """,
            (prop_id, si["confidence"], json.dumps(rec_a), json.dumps(rec_b), body.reason, f"Flagged {si['display_name']} for unlinking.", body.reason, REFERENCE_TODAY),
        )
        apply_bounded_weight_update(
            conn,
            event_id=_uid("FB"),
            event_type="flag_wrong_match",
            object_id=body.linked_identity_id,
            reason=body.reason,
            actor=body.actor,
        )
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 2",
            actor=body.actor,
            action=f"Flagged wrong match {body.linked_identity_id} on {entity_id}",
            object_ref=body.linked_identity_id,
            before_obj={"status": si["status"]},
            after_obj={"status": "under-review", "proposal_id": prop_id},
            before_summary="Linked",
            after_summary=f"Under review (proposal {prop_id})",
        )
        return {"status": "under-review", "proposal_id": prop_id}


@app.get("/stewardship/queue")
def stewardship_queue() -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        props = [dict(r) for r in conn.execute("SELECT * FROM proposals WHERE status = 'pending'").fetchall()]
        dnm = [dict(r) for r in conn.execute("SELECT * FROM do_not_merge").fetchall()]
        return {"proposals": props, "do_not_merge": dnm}


@app.get("/stewardship/quality")
def stewardship_quality() -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        total_ent = conn.execute("SELECT COUNT(*) AS c FROM entities WHERE status = 'active'").fetchone()["c"]
        pending_props = conn.execute("SELECT COUNT(*) AS c FROM proposals WHERE status = 'pending' AND kind != 'correction'").fetchone()["c"]
        all_claims = get_claims_as_of(conn)
        open_conflicts = sum(1 for c in all_claims if c["trustState"] == "disputed")
        stale_claims = sum(1 for c in all_claims if c["trustState"] == "stale")
        return {
            "active_entities": total_ent,
            "duplicate_rate": round(pending_props / max(total_ent, 1), 3),
            "open_conflicts": open_conflicts,
            "stale_share": round(stale_claims / max(len(all_claims), 1), 3),
        }


@app.get("/audit")
def get_audit(object_id: str | None = None) -> list[dict[str, Any]]:
    with db_session(DB_PATH) as conn:
        if object_id:
            rows = conn.execute("SELECT * FROM audit_log WHERE object_ref LIKE ? ORDER BY rowid DESC", (f"%{object_id}%",)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM audit_log ORDER BY rowid DESC LIMIT 100").fetchall()
        return [dict(r) for r in rows]


# ---------------- 12. DEMO CONTROLS & ENQUIRIES / TASKS ----------------
@app.post("/demo/reset")
def demo_reset() -> dict[str, Any]:
    summary = seed_database(DB_PATH, DATA_DIR)
    return {"status": "reset", "summary": summary}


@app.post("/demo/open-ticket")
def demo_open_ticket(body: OpenTicketReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        tid = _uid("RMA")
        clm_id = _insert_claim(
            conn,
            claim_id=_uid("CLM-RMA"),
            account_id=body.account_id,
            source_identity_id=None,
            category="support",
            statement=f"{tid} opened ({body.age_days}d open): {body.summary}",
            predicate="support_ticket",
            object_value=f"{tid}:open",
            claim_class="INTERNAL",
            valid_from=REFERENCE_TODAY,
            ingested_at=REFERENCE_TODAY,
            sources=[{
                "id": _uid("SRC"),
                "type": "Support Desk",
                "recordRef": tid,
                "authority": "high",
                "fetchedAt": REFERENCE_TODAY,
                "excerpt": body.summary,
                "simulated": False,
            }],
        )
        conn.execute(
            """
            INSERT INTO support_tickets (id, account_id, type, summary, opened_at, closed_at, age_days, severity, status, owner, claim_id)
            VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 'open', ?, ?)
            """,
            (tid, body.account_id, body.type, body.summary, REFERENCE_TODAY, body.age_days, body.severity, body.owner, clm_id),
        )
        sens = evaluate_sensitivity(conn, body.account_id)
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 1",
            actor="Support Sync",
            action=f"Opened ticket {tid} on {body.account_id}",
            object_ref=tid,
            before_obj={"status": "none"},
            after_obj={"status": "open", "suppressed": sens["isSuppressed"]},
            before_summary="No ticket",
            after_summary=f"{tid} open ({body.age_days}d); suppressed={sens['isSuppressed']}",
        )
        return {"ticket_id": tid, "sensitivity": sens}


@app.post("/demo/close-ticket/{ticket_id}")
def demo_close_ticket(ticket_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        t = conn.execute("SELECT * FROM support_tickets WHERE id = ?", (ticket_id,)).fetchone()
        if not t:
            raise HTTPException(status_code=404, detail={"error": f"Ticket {ticket_id} not found"})
        next_status = "closed" if t["status"] == "open" else "open"
        closed_at = REFERENCE_TODAY if next_status == "closed" else None
        conn.execute("UPDATE support_tickets SET status = ?, closed_at = ? WHERE id = ?", (next_status, closed_at, ticket_id))
        sens = evaluate_sensitivity(conn, t["account_id"])
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 1",
            actor="Support Sync",
            action=f"{'Closed' if next_status == 'closed' else 'Re-opened'} {ticket_id}",
            object_ref=ticket_id,
            before_obj={"status": t["status"]},
            after_obj={"status": next_status, "suppressed": sens["isSuppressed"]},
            before_summary=f"Ticket {t['status']}",
            after_summary=f"Ticket {next_status}; suppressed={sens['isSuppressed']}",
        )
        return {"ticket_id": ticket_id, "status": next_status, "sensitivity": sens}


@app.post("/demo/override-suppression")
def override_suppression(body: OverrideReq) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO suppression_overrides (account_id, overridden_by, overridden_at, reason) VALUES (?, ?, ?, ?)",
            (body.account_id, body.actor, REFERENCE_TODAY, body.reason),
        )
        log_audit(
            conn,
            audit_id=_uid("AUD"),
            timestamp=REFERENCE_TODAY,
            tier="Tier 3",
            actor=body.actor,
            action=f"Overrode Do-Not-Pitch suppression on {body.account_id}",
            object_ref=body.account_id,
            before_obj={"overridden": False},
            after_obj={"overridden": True, "reason": body.reason},
            before_summary="Suppressed",
            after_summary=f"Override active: {body.reason}",
        )
        return evaluate_sensitivity(conn, body.account_id)


@app.delete("/demo/override-suppression/{account_id}")
def clear_override_suppression(account_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        conn.execute("DELETE FROM suppression_overrides WHERE account_id = ?", (account_id,))
        return evaluate_sensitivity(conn, account_id)


@app.post("/enquiries/{enquiry_id}/handle")
def handle_enquiry(enquiry_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        conn.execute("UPDATE enquiries SET handled = 1 WHERE id = ?", (enquiry_id,))
        return {"id": enquiry_id, "handled": True}


@app.post("/enquiries/{enquiry_id}/flag-mismatch")
def flag_enquiry_mismatch(enquiry_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        conn.execute("UPDATE enquiries SET matched_account_id = NULL, match_status = 'needs-review' WHERE id = ?", (enquiry_id,))
        return {"id": enquiry_id, "matchStatus": "needs-review"}


@app.post("/tasks")
def create_task(body: TaskCreateReq) -> dict[str, Any]:
    tid = _uid("TSK")
    with db_session(DB_PATH) as conn:
        conn.execute(
            """
            INSERT INTO tasks (id, title, account_id, account_name, assignee_name, due_date, kind, evidence_note, completed)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (tid, body.title, body.account_id, body.account_name, body.assignee_name, body.due_date, body.kind, body.evidence_note),
        )
    return {"id": tid, "title": body.title, "completed": False}


@app.post("/tasks/{task_id}/toggle")
def toggle_task(task_id: str) -> dict[str, Any]:
    with db_session(DB_PATH) as conn:
        row = conn.execute("SELECT completed FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail={"error": "Task not found"})
        nxt = 0 if row["completed"] else 1
        conn.execute("UPDATE tasks SET completed = ? WHERE id = ?", (nxt, task_id))
        return {"id": task_id, "completed": bool(nxt)}
