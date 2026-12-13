import json
import re
import sqlite3
import urllib.request
from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field, ValidationError

from app.config import (
    GEMINI_API_KEY,
    PUBLIC_CLAIM_STALE_DAYS,
    REFERENCE_TODAY,
    SENSITIVITY_OPEN_DAYS_THRESHOLD,
    WEIGHT_MAX,
    WEIGHT_MIN,
    WEIGHT_STEP,
)
from app.db import log_audit

ROLE_LANES = ["Engineering", "R&D", "Operations", "Procurement", "Finance", "Management"]
PROGRESSION_STAGES = ["devkit", "carrier", "sensors", "enclosure", "production", "bulk", "fleet"]


class TerritoryFilterSchema(BaseModel):
    states: list[str] = Field(default_factory=lambda: ["KA", "TN", "MH", "TG"])
    categories: list[str] = Field(default_factory=lambda: ["Jetson", "LiDAR", "Carrier"])
    purchaseWindowMonths: int = Field(default=6, ge=1, le=36)
    requireFundingOrHiring: bool = True
    requireFunding: bool = False
    requireHiring: bool = False
    recentSignalDays: int = Field(default=90, ge=7, le=365)
    recentAmbiguousFlag: bool = True
    noOpenQuoteDays: int | None = 45
    excludeSuppressed: bool = True


def days_between(date_a: str, date_b: str) -> int:
    try:
        da = datetime.strptime(date_a[:10], "%Y-%m-%d")
        db = datetime.strptime(date_b[:10], "%Y-%m-%d")
        return (db - da).days
    except Exception:
        return 0


def map_claim_class_for_ui(db_class: str) -> str:
    if db_class in ("INTERNAL", "AUDITED_INTERNAL"):
        return "AUDITED_INTERNAL"
    if db_class in ("PUBLIC", "PUBLIC_EVIDENCE"):
        return "PUBLIC_EVIDENCE"
    return "INFERRED"


def compute_confidence_state(claim: dict[str, Any], reference_date: str = REFERENCE_TODAY) -> str:
    status = claim.get("status", "asserted")
    if status == "disputed":
        return "disputed"
    if status == "stale":
        return "stale"
    if claim.get("claim_class") in ("HYPOTHESIS", "INFERRED"):
        return "inferred"
    if claim.get("claim_class") in ("PUBLIC", "PUBLIC_EVIDENCE"):
        age = days_between(claim.get("valid_from", reference_date), reference_date)
        if age > PUBLIC_CLAIM_STALE_DAYS:
            return "stale"
    sources = json.loads(claim.get("sources_json") or "[]")
    if len(sources) >= 2:
        return "verified"
    if len(sources) == 1:
        auth = sources[0].get("authority", "medium")
        return "supported" if auth == "high" else "single-source"
    return "unknown"


def row_to_claim_dict(row: sqlite3.Row, as_of: str | None = None) -> dict[str, Any]:
    d = dict(row)
    ref_date = as_of or REFERENCE_TODAY
    conf_state = compute_confidence_state(d, ref_date)
    trust_state = conf_state
    sources = json.loads(d.get("sources_json") or "[]")
    history = json.loads(d.get("history_json") or "[]")
    conflict_alt = json.loads(d["conflict_alternative_json"]) if d.get("conflict_alternative_json") else None
    reasoning_cits = json.loads(d["reasoning_citations_json"]) if d.get("reasoning_citations_json") else None

    return {
        "id": d["id"],
        "citationNumber": d["citation_number"],
        "accountId": d["account_id"],
        "category": d["category"],
        "statement": d["statement"],
        "predicate": d["predicate"],
        "objectValue": d["object_value"],
        "claimClass": map_claim_class_for_ui(d["claim_class"]),
        "class": d["claim_class"],
        "trustState": trust_state,
        "confidence_state": conf_state.replace("-", "_"),
        "status": "stale" if conf_state == "stale" else d["status"],
        "validFrom": d["valid_from"],
        "validTo": d["valid_to"],
        "ingestedAt": d["ingested_at"],
        "supersededAt": d["superseded_at"],
        "supersededByClaimId": d.get("superseded_by_claim_id"),
        "supersedesClaimId": d.get("supersedes_claim_id"),
        "sources": sources,
        "confidenceLabel": d.get("confidence_label") or f"{int(d.get('confidence', 0.9)*100)}% confidence",
        "conflictAlternative": conflict_alt,
        "verifyStep": d.get("verify_step"),
        "reasoningCitations": reasoning_cits,
        "relatedSkuId": d.get("related_sku_id"),
        "history": history,
        "learnedFromFeedback": bool(d.get("learned_from_feedback")),
        "simulated": bool(d.get("simulated")) or any(bool(s.get("simulated")) for s in sources),
    }


def get_claims_as_of(
    conn: sqlite3.Connection,
    account_id: str | None = None,
    as_of: str | None = None,
    include_superseded: bool = False,
) -> list[dict[str, Any]]:
    sql = "SELECT * FROM claims"
    params: list[Any] = []
    if account_id:
        sql += " WHERE account_id = ?"
        params.append(account_id)
    sql += " ORDER BY citation_number ASC"
    rows = conn.execute(sql, params).fetchall()

    results = []
    for r in rows:
        if as_of:
            if r["ingested_at"] > as_of or r["valid_from"] > as_of:
                continue
            was_superseded = r["superseded_at"] is not None and r["superseded_at"] <= as_of
            if not include_superseded and was_superseded:
                continue
        else:
            if not include_superseded and r["superseded_at"] is not None:
                continue
        results.append(row_to_claim_dict(r, as_of))
    return results


def get_contacts_as_of(conn: sqlite3.Connection, account_id: str, as_of: str | None = None) -> list[dict[str, Any]]:
    rows = conn.execute("SELECT * FROM contacts WHERE account_id = ?", (account_id,)).fetchall()
    out = []
    for r in rows:
        if as_of and r["valid_from"] > as_of:
            continue
        status = r["status"]
        valid_to = r["valid_to"]
        if as_of and status == "left" and r["ingested_ended_at"] and r["ingested_ended_at"] > as_of:
            status = "active"
            valid_to = None
        out.append(
            {
                "id": r["id"],
                "accountId": r["account_id"],
                "name": r["name"],
                "title": r["title"],
                "role": r["role"],
                "email": r["email"],
                "channel": r["channel"],
                "interactionsCount": r["interactions_count"],
                "lastInteraction": r["last_interaction"],
                "validFrom": r["valid_from"],
                "validTo": valid_to,
                "ingestedEndedAt": r["ingested_ended_at"],
                "status": status,
                "claimId": r["claim_id"],
            }
        )
    return out


def evaluate_sensitivity(
    conn: sqlite3.Connection,
    account_id: str,
    as_of: str | None = None,
    threshold_days: int = SENSITIVITY_OPEN_DAYS_THRESHOLD,
) -> dict[str, Any]:
    rows = conn.execute("SELECT * FROM support_tickets WHERE account_id = ?", (account_id,)).fetchall()
    active_tickets = []
    for t in rows:
        if as_of:
            if t["opened_at"] > as_of:
                continue
            if t["closed_at"] and t["closed_at"] <= as_of:
                continue
        elif t["status"] != "open":
            continue
        active_tickets.append(dict(t))

    trigger = None
    for t in active_tickets:
        if t["severity"] == "P1" or (
            t["type"] in ("RMA", "Refund Dispute", "Delivery Delay") and t["age_days"] > threshold_days
        ):
            trigger = t
            break

    if not trigger:
        return {
            "isSuppressed": False,
            "isOverridden": False,
            "triggerTicket": None,
            "ruleLabel": None,
            "overrideInfo": None,
        }

    ov = conn.execute("SELECT * FROM suppression_overrides WHERE account_id = ?", (account_id,)).fetchone()
    if ov and not as_of:
        return {
            "isSuppressed": False,
            "isOverridden": True,
            "triggerTicket": _ticket_dict(trigger),
            "ruleLabel": f"{trigger['type']} {trigger['id']} open {trigger['age_days']}d (>{threshold_days}d)",
            "overrideInfo": {
                "accountId": ov["account_id"],
                "overriddenBy": ov["overridden_by"],
                "overriddenAt": ov["overridden_at"],
                "reason": ov["reason"],
            },
        }

    return {
        "isSuppressed": True,
        "isOverridden": False,
        "triggerTicket": _ticket_dict(trigger),
        "ruleLabel": f"{trigger['type']} {trigger['id']} open {trigger['age_days']}d (>{threshold_days}d)",
        "overrideInfo": None,
    }


def _ticket_dict(t: dict[str, Any] | sqlite3.Row) -> dict[str, Any]:
    return {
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


def derive_progression_stages(conn: sqlite3.Connection, account_id: str) -> tuple[list[str], str, str]:
    rows = conn.execute(
        """
        SELECT DISTINCT p.stage, o.category
        FROM orders o
        LEFT JOIN products p ON p.id = o.sku_id
        WHERE o.account_id = ?
        """,
        (account_id,),
    ).fetchall()
    owned = set()
    for r in rows:
        stage = (r["stage"] or "").lower()
        cat = (r["category"] or "").lower()
        if stage in PROGRESSION_STAGES:
            owned.add(stage)
        elif "jetson" in cat:
            owned.add("devkit")
        elif "carrier" in cat:
            owned.add("carrier")
        elif "lidar" in cat or "camera" in cat:
            owned.add("sensors")
        elif "enclosure" in cat:
            owned.add("enclosure")

    ordered_owned = [s for s in PROGRESSION_STAGES if s in owned]
    current_stage = ordered_owned[-1] if ordered_owned else "devkit"
    idx = PROGRESSION_STAGES.index(current_stage)
    next_stage = PROGRESSION_STAGES[min(idx + 1, len(PROGRESSION_STAGES) - 1)]
    return ordered_owned, current_stage, next_stage


def lookup_compatibility(conn: sqlite3.Connection, source_sku_id: str, target_sku_id: str | None = None) -> dict[str, Any]:
    if target_sku_id:
        row = conn.execute(
            """
            SELECT * FROM compatibility_rules
            WHERE (source_sku_id = ? AND target_sku_id = ?)
               OR (source_sku_id = ? AND target_sku_id = ?)
            """,
            (source_sku_id, target_sku_id, target_sku_id, source_sku_id),
        ).fetchone()
        if not row:
            return {"status": "no rule found", "rules": []}
        return {"status": "found", "rules": [dict(row)]}

    rows = conn.execute(
        "SELECT * FROM compatibility_rules WHERE source_sku_id = ? OR target_sku_id = ?",
        (source_sku_id, source_sku_id),
    ).fetchall()
    if not rows:
        return {"status": "no rule found", "rules": []}
    return {"status": "found", "rules": [dict(r) for r in rows]}


def parse_territory_query_rules(query_text: str) -> dict[str, Any]:
    lower = query_text.lower()

    state_map = {
        "KA": ["ka", "karnataka", "bengaluru", "bangalore"],
        "TN": ["tn", "tamil nadu", "chennai"],
        "MH": ["mh", "maharashtra", "pune", "mumbai"],
        "TG": ["tg", "telangana", "hyderabad"],
        "DL": ["dl", "delhi", "ncr"],
    }
    states = [
        code
        for code, kws in state_map.items()
        if any(re.search(rf"\b{re.escape(kw)}\b", lower) for kw in kws)
    ]
    if not states:
        states = ["KA", "TN", "MH", "TG"]

    categories = []
    for cat in ["Jetson", "LiDAR", "Carrier", "Camera", "Enclosure", "Actuator"]:
        if cat.lower() in lower:
            categories.append(cat)
    if not categories:
        categories = ["Jetson", "LiDAR", "Carrier"]

    months_match = re.search(r"(\d+)\s*(?:month|months|mo)\b", lower)
    purchase_window_months = int(months_match.group(1)) if months_match else (12 if "year" in lower else 6)

    days_match = re.search(r"(?:last|past|within)\s+(\d+)\s*(?:day|days|d)\b", lower)
    recent_signal_days = int(days_match.group(1)) if days_match else 90
    recent_ambiguous = ("recent" in lower) and not days_match

    require_funding = any(k in lower for k in ["fund", "series", "raised", "grant"])
    require_hiring = any(k in lower for k in ["hir", "job", "ros2", "engineer"])
    require_both = require_funding or require_hiring or True

    quote_match = re.search(r"(\d+)\s*(?:day|days|d)\b", lower) if "quote" in lower else None
    no_open_quote = None
    if "no open quote" in lower or "without open quote" in lower or "no quote" in lower:
        no_open_quote = int(quote_match.group(1)) if quote_match else 45

    exclude_suppressed = "include suppressed" not in lower

    assumptions = []
    if recent_ambiguous:
        assumptions.append(f"'recently' resolved to {recent_signal_days} days")
    if not days_match and not recent_ambiguous:
        assumptions.append(f"Signal lookback defaulted to {recent_signal_days} days")
    if no_open_quote is not None:
        assumptions.append(f"Excluding accounts with open quotes within {no_open_quote} days")

    return {
        "filters": {
            "states": states,
            "categories": categories,
            "purchaseWindowMonths": purchase_window_months,
            "requireFundingOrHiring": require_both,
            "requireFunding": require_funding and not require_hiring,
            "requireHiring": require_hiring and not require_funding,
            "recentSignalDays": recent_signal_days,
            "recentAmbiguousFlag": recent_ambiguous,
            "noOpenQuoteDays": no_open_quote,
            "excludeSuppressed": exclude_suppressed,
        },
        "assumptions": assumptions,
        "mode": "rules",
    }


def parse_territory_query(query_text: str) -> dict[str, Any]:
    if GEMINI_API_KEY:
        try:
            prompt = (
                "Convert the following B2B robotics sales territory query into a JSON object matching this schema:\n"
                "{states: list of 'KA'|'TN'|'MH'|'TG'|'DL', categories: list of 'Jetson'|'LiDAR'|'Carrier'|'Camera'|'Enclosure'|'Actuator', "
                "purchaseWindowMonths: int, requireFundingOrHiring: bool, requireFunding: bool, requireHiring: bool, "
                "recentSignalDays: int, recentAmbiguousFlag: bool, noOpenQuoteDays: int|null, excludeSuppressed: bool}.\n"
                f"Query: {query_text}\nReturn ONLY valid JSON."
            )
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={GEMINI_API_KEY}"
            req = urllib.request.Request(
                url,
                data=json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=6) as resp:
                body = json.loads(resp.read().decode("utf-8"))
                raw_text = body["candidates"][0]["content"]["parts"][0]["text"]
                raw_text = re.sub(r"^```json\s*|\s*```$", "", raw_text.strip())
                parsed = TerritoryFilterSchema.model_validate_json(raw_text)
                return {
                    "filters": parsed.model_dump(),
                    "assumptions": [f"Parsed via Gemini with schema validation (signal window {parsed.recentSignalDays}d)"],
                    "mode": "llm",
                }
        except (Exception, ValidationError):
            pass

    return parse_territory_query_rules(query_text)


def execute_territory_query(conn: sqlite3.Connection, pills: dict[str, Any]) -> dict[str, Any]:
    accounts = [dict(r) for r in conn.execute("SELECT * FROM entities WHERE status = 'active' AND is_provisional = 0").fetchall()]
    orders = [dict(r) for r in conn.execute("SELECT * FROM orders").fetchall()]
    quotes = [dict(r) for r in conn.execute("SELECT * FROM quotes").fetchall()]
    claims = get_claims_as_of(conn)

    matches = []
    exclusions = []
    data_gap_accounts = []
    exclusion_counts = {
        "open-quote": 0,
        "support-suppressed": 0,
        "geography": 0,
        "purchase": 0,
        "public-signal": 0,
    }
    owner_workload: dict[str, int] = {}

    states = pills.get("states") or []
    categories = pills.get("categories") or []
    purchase_window_months = int(pills.get("purchaseWindowMonths", 6))
    recent_signal_days = int(pills.get("recentSignalDays", 90))
    no_open_quote_days = pills.get("noOpenQuoteDays")
    exclude_suppressed = bool(pills.get("excludeSuppressed", True))

    for acct in accounts:
        aid = acct["id"]
        sens = evaluate_sensitivity(conn, aid)
        acct_orders = [o for o in orders if o["account_id"] == aid]
        acct_quotes = [q for q in quotes if q["account_id"] == aid]
        acct_claims = [c for c in claims if c["accountId"] == aid]

        # Check public coverage for not-evaluable / data-gap bucket
        pub_claims = [c for c in acct_claims if c["claimClass"] == "PUBLIC_EVIDENCE"]
        funding_claim = next((c for c in pub_claims if c["category"] in ("funding", "tender")), None)
        hiring_claim = next((c for c in pub_claims if c["category"] == "hiring"), None)

        if states and acct["state"] not in states:
            exclusion_counts["geography"] += 1
            exclusions.append({"accountId": aid, "accountName": acct["name"], "reason": "geography", "detail": f"State {acct['state']} outside {','.join(states)}"})
            continue

        max_days = purchase_window_months * 31
        matching_orders = [
            o for o in acct_orders
            if (not categories or o["category"] in categories)
            and days_between(o["order_date"], REFERENCE_TODAY) <= max_days
        ]
        if not matching_orders:
            exclusion_counts["purchase"] += 1
            exclusions.append({"accountId": aid, "accountName": acct["name"], "reason": "purchase", "detail": f"No {'/'.join(categories)} order in last {purchase_window_months} months"})
            continue

        if exclude_suppressed and sens["isSuppressed"]:
            exclusion_counts["support-suppressed"] += 1
            trig = sens["triggerTicket"]
            exclusions.append({"accountId": aid, "accountName": acct["name"], "reason": "support-suppressed", "detail": f"Suppressed: {trig['id']} open {trig['ageDays']}d"})
            continue

        if no_open_quote_days is not None:
            open_q = next((q for q in acct_quotes if q["status"] == "open" and q["age_days"] <= no_open_quote_days), None)
            if open_q:
                exclusion_counts["open-quote"] += 1
                exclusions.append({"accountId": aid, "accountName": acct["name"], "reason": "open-quote", "detail": f"Open quote {open_q['id']} ({open_q['age_days']}d old)"})
                continue

        if not pub_claims:
            data_gap_accounts.append({"accountId": aid, "accountName": acct["name"], "detail": "Zero public-signal coverage; cannot evaluate funding/hiring."})
            continue

        qualifying_pub = [
            c for c in [funding_claim, hiring_claim]
            if c and days_between(c["validFrom"], REFERENCE_TODAY) <= recent_signal_days
        ]
        if pills.get("requireFundingOrHiring", True) and not qualifying_pub:
            exclusion_counts["public-signal"] += 1
            exclusions.append({"accountId": aid, "accountName": acct["name"], "reason": "public-signal", "detail": f"No funding/hiring signal within {recent_signal_days}d"})
            continue

        latest_order = sorted(matching_orders, key=lambda o: o["order_date"], reverse=True)[0]
        reasons = [
            {"label": f"State: {acct['state']} ({acct['city']})", "claimId": None, "citationNumber": None},
            {"label": f"Purchased {latest_order['sku_name']} ({latest_order['order_date']})", "claimId": latest_order["claim_id"], "citationNumber": next((c["citationNumber"] for c in acct_claims if c["id"] == latest_order["claim_id"]), None)},
        ]
        for qc in qualifying_pub:
            reasons.append({"label": qc["statement"][:65], "claimId": qc["id"], "citationNumber": qc["citationNumber"]})

        open_q_any = next((q for q in acct_quotes if q["status"] == "open"), None)
        owner = acct["owner_name"]
        owner_workload[owner] = owner_workload.get(owner, 0) + 1

        matches.append({
            "rank": len(matches) + 1,
            "accountId": aid,
            "accountName": acct["name"],
            "state": acct["state"],
            "city": acct["city"],
            "ownerName": owner,
            "matchedCount": len(reasons),
            "totalConditions": len(reasons),
            "lastPurchaseLabel": f"{latest_order['sku_name']} ({latest_order['order_date']})",
            "publicSignalLabel": qualifying_pub[0]["statement"][:48] if qualifying_pub else "None",
            "quoteStatusLabel": f"{open_q_any['id']} ({open_q_any['age_days']}d)" if open_q_any else "No open quote",
            "sensitivity": sens,
            "reasons": reasons,
        })

    return {
        "matches": matches,
        "exclusions": exclusions,
        "exclusionCounts": exclusion_counts,
        "dataGapAccounts": data_gap_accounts,
        "notEvaluableCount": len(data_gap_accounts),
        "candidateCount": len(accounts),
        "ownerWorkload": owner_workload,
    }


def apply_bounded_weight_update(
    conn: sqlite3.Connection,
    *,
    event_id: str,
    event_type: str,
    object_id: str,
    reason: str,
    actor: str,
) -> dict[str, float]:
    """
    Bounded weight update rule:
    - On 'reject_signal', 'reject_merge', 'flag_wrong_match', 'correction':
      decrease 'name_sim' by WEIGHT_STEP (clamped >= WEIGHT_MIN) and increase 'domain' and 'pincode'
      by WEIGHT_STEP/2 (clamped <= WEIGHT_MAX) so exact identifiers carry more weight.
    - On 'accept_signal', 'approve_merge':
      increase 'name_sim' by WEIGHT_STEP/2 (clamped <= WEIGHT_MAX).
    """
    rows = conn.execute("SELECT feature, weight FROM scorer_weights").fetchall()
    weights = {r["feature"]: float(r["weight"]) for r in rows}
    deltas: dict[str, float] = {}

    if event_type in ("reject_merge", "flag_wrong_match", "reject_signal", "correction"):
        old_n = weights.get("name_sim", 0.45)
        new_n = round(max(WEIGHT_MIN, old_n - WEIGHT_STEP), 4)
        deltas["name_sim"] = round(new_n - old_n, 4)
        weights["name_sim"] = new_n

        for f in ("domain", "pincode"):
            old_v = weights.get(f, 0.15)
            new_v = round(min(WEIGHT_MAX, old_v + WEIGHT_STEP / 2), 4)
            deltas[f] = round(new_v - old_v, 4)
            weights[f] = new_v
    elif event_type in ("approve_merge", "accept_signal"):
        old_n = weights.get("name_sim", 0.45)
        new_n = round(min(WEIGHT_MAX, old_n + WEIGHT_STEP / 2), 4)
        deltas["name_sim"] = round(new_n - old_n, 4)
        weights["name_sim"] = new_n

    for feat, w in weights.items():
        conn.execute(
            "UPDATE scorer_weights SET weight = ?, updated_at = ? WHERE feature = ?",
            (w, REFERENCE_TODAY, feat),
        )

    conn.execute(
        """
        INSERT INTO feedback_events (id, event_type, object_id, reason, actor, weight_delta_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (event_id, event_type, object_id, reason, actor, json.dumps(deltas), REFERENCE_TODAY),
    )
    return deltas
