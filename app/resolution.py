import json
import sqlite3
from typing import Any
from rapidfuzz import fuzz

from app.config import AUTO_MERGE_THRESHOLD, PROPOSAL_MERGE_THRESHOLD, REFERENCE_TODAY
from app.db import log_audit
from app.normalise import (
    extract_email_domain,
    name_tokens,
    normalise_name,
    normalise_phone,
    normalise_pincode,
    validate_gstin,
)

HIERARCHY_KEYWORDS = {"lab", "department", "dept", "centre", "center", "plant", "division", "unit"}


def get_scorer_weights(conn: sqlite3.Connection) -> dict[str, float]:
    rows = conn.execute("SELECT feature, weight FROM scorer_weights").fetchall()
    return {r["feature"]: float(r["weight"]) for r in rows}


def is_do_not_merge(
    conn: sqlite3.Connection, entity_a_id: str, entity_b_id: str, name_a: str = "", name_b: str = ""
) -> bool:
    row = conn.execute(
        """
        SELECT 1 FROM do_not_merge
        WHERE (entity_a_id = ? AND entity_b_id = ?)
           OR (entity_a_id = ? AND entity_b_id = ?)
        """,
        (entity_a_id, entity_b_id, entity_b_id, entity_a_id),
    ).fetchone()
    if row:
        return True
    if name_a and name_b:
        na, nb = normalise_name(name_a), normalise_name(name_b)
        rows = conn.execute("SELECT entity_a_name, entity_b_name FROM do_not_merge").fetchall()
        for r in rows:
            ra, rb = normalise_name(r["entity_a_name"]), normalise_name(r["entity_b_name"])
            if (ra == na and rb == nb) or (ra == nb and rb == na):
                return True
    return False


def detect_hierarchy_relation(name_a: str, name_b: str) -> str | None:
    """Detect parent/department/branch hierarchy when one name contains the other + a unit keyword."""
    na = normalise_name(name_a)
    nb = normalise_name(name_b)
    if not na or not nb or na == nb:
        return None
    ta = set(na.split())
    tb = set(nb.split())
    if ta.issubset(tb) and (tb - ta) & HIERARCHY_KEYWORDS:
        return "parent_of"
    if tb.issubset(ta) and (ta - tb) & HIERARCHY_KEYWORDS:
        return "child_of"
    return None


def score_candidate_pair(
    record: dict[str, Any],
    candidate: dict[str, Any],
    weights: dict[str, float],
) -> tuple[float, list[dict[str, Any]], bool]:
    """
    Score a candidate entity against an incoming record.
    Returns (score, feature_contributions, hard_conflict).
    """
    rec_gstin = (record.get("gstin") or "").strip().upper()
    cand_gstin = (candidate.get("gstin") or "").strip().upper()
    rec_valid, _, rec_pan = validate_gstin(rec_gstin)
    cand_valid, _, cand_pan = validate_gstin(cand_gstin)

    # Hard GSTIN/PAN conflict: distinct valid GSTINs (different PANs) never auto-merge
    if rec_valid and cand_valid and rec_gstin != cand_gstin:
        if rec_pan != cand_pan:
            features = [
                {
                    "feature": "Name similarity",
                    "detail": f"{record.get('name', '')} vs {candidate.get('name', '')}",
                    "weight": round(
                        (fuzz.token_sort_ratio(normalise_name(record.get("name", "")), normalise_name(candidate.get("name", ""))) / 100.0)
                        * weights.get("name_sim", 0.45),
                        3,
                    ),
                },
                {
                    "feature": "GSTIN / PAN Check",
                    "detail": f"Conflict: {rec_gstin} != {cand_gstin}",
                    "weight": -0.90,
                },
            ]
            return 0.0, features, True

    # Exact GSTIN match -> deterministic 1.0
    if rec_valid and cand_valid and rec_gstin == cand_gstin:
        return (
            1.0,
            [{"feature": "Exact GSTIN", "detail": f"Matched {rec_gstin}", "weight": 1.0}],
            False,
        )

    rec_email = (record.get("email") or "").strip().lower()
    cand_email = (candidate.get("email") or "").strip().lower()
    rec_dom, rec_corp = extract_email_domain(rec_email)
    cand_dom, cand_corp = extract_email_domain(cand_email)

    # Exact verified corporate email match
    if rec_corp and cand_corp and rec_email and rec_email == cand_email:
        return (
            0.96,
            [{"feature": "Verified Email", "detail": f"Exact match {rec_email}", "weight": 0.96}],
            False,
        )

    na = normalise_name(record.get("name", ""))
    nb = normalise_name(candidate.get("name", ""))
    sim = fuzz.token_sort_ratio(na, nb) / 100.0 if (na and nb) else 0.0

    rec_pin = normalise_pincode(record.get("pincode"))
    cand_pin = normalise_pincode(candidate.get("pincode"))
    pin_match = 1.0 if (rec_pin and cand_pin and rec_pin == cand_pin) else 0.0

    dom_match = 1.0 if (rec_corp and cand_corp and rec_dom == cand_dom) else 0.0

    rec_phone = normalise_phone(record.get("phone"))
    cand_phone = normalise_phone(candidate.get("phone"))
    phone_match = 1.0 if (rec_phone and cand_phone and rec_phone == cand_phone) else 0.0

    # Corporate email domain + phone both matching is a deterministic high-confidence match
    if rec_corp and cand_corp and rec_dom == cand_dom and phone_match == 1.0:
        return (
            0.90,
            [
                {"feature": "Corporate Email Domain", "detail": f"Matched @{rec_dom}", "weight": 0.55},
                {"feature": "Phone", "detail": f"Matched {rec_phone}", "weight": 0.35},
            ],
            False,
        )

    rec_city = (record.get("city") or "").strip().lower()
    cand_city = (candidate.get("city") or "").strip().lower()
    city_match = 1.0 if (rec_city and cand_city and rec_city == cand_city) else 0.0

    w_name = weights.get("name_sim", 0.45)
    w_pin = weights.get("pincode", 0.15)
    w_dom = weights.get("domain", 0.20)
    w_phone = weights.get("phone", 0.10)
    w_city = weights.get("city", 0.10)

    total_w = w_name + w_pin + w_dom + w_phone + w_city
    if total_w <= 0:
        total_w = 1.0

    raw_score = (
        sim * w_name
        + pin_match * w_pin
        + dom_match * w_dom
        + phone_match * w_phone
        + city_match * w_city
    )
    # Normalize by active feature weights, keeping strong name+domain high
    score = min(0.99, round(raw_score / total_w + (0.15 if dom_match and sim > 0.6 else 0.0), 3))

    features = [
        {
            "feature": "Name Similarity",
            "detail": f"token_sort_ratio={sim:.2f} ('{na}' vs '{nb}')",
            "weight": round(sim * w_name, 3),
        },
        {
            "feature": "Email Domain",
            "detail": f"{rec_dom or 'none'} vs {cand_dom or 'none'}",
            "weight": round(dom_match * w_dom, 3),
        },
        {
            "feature": "Pincode",
            "detail": f"{rec_pin or 'none'} vs {cand_pin or 'none'}",
            "weight": round(pin_match * w_pin, 3),
        },
        {
            "feature": "Phone",
            "detail": f"{rec_phone or 'none'} vs {cand_phone or 'none'}",
            "weight": round(phone_match * w_phone, 3),
        },
        {
            "feature": "City",
            "detail": f"{rec_city or 'none'} vs {cand_city or 'none'}",
            "weight": round(city_match * w_city, 3),
        },
    ]
    return score, features, False


def find_blocking_candidates(conn: sqlite3.Connection, record: dict[str, Any]) -> list[dict[str, Any]]:
    """Block on GSTIN, non-free email domain, phone, name token, or pincode."""
    entities = conn.execute(
        """
        SELECT e.*,
               GROUP_CONCAT(DISTINCT si.email) AS emails,
               GROUP_CONCAT(DISTINCT si.email_domain) AS domains,
               GROUP_CONCAT(DISTINCT si.phone) AS phones,
               GROUP_CONCAT(DISTINCT si.pincode) AS pincodes
        FROM entities e
        LEFT JOIN source_identities si ON si.entity_id = e.id
        WHERE e.status = 'active'
        GROUP BY e.id
        """
    ).fetchall()

    rec_gstin = (record.get("gstin") or "").strip().upper()
    rec_dom, rec_corp = extract_email_domain(record.get("email"))
    rec_phone = normalise_phone(record.get("phone"))
    rec_pin = normalise_pincode(record.get("pincode"))
    rec_tokens = set(name_tokens(record.get("name", "")))

    candidates: list[dict[str, Any]] = []
    for row in entities:
        d = dict(row)
        cand_gstin = (d.get("gstin") or "").strip().upper()
        cand_domains = set((d.get("domains") or "").split(",")) - {""}
        cand_phones = set((d.get("phones") or "").split(",")) - {""}
        cand_pins = set((d.get("pincodes") or "").split(",")) - {""}
        if d.get("pincode"):
            cand_pins.add(normalise_pincode(d["pincode"]))
        cand_tokens = set(name_tokens(d.get("name", "")))

        blocked = False
        if rec_gstin and cand_gstin and rec_gstin == cand_gstin:
            blocked = True
        elif rec_corp and rec_dom in cand_domains:
            blocked = True
        elif rec_phone and rec_phone in cand_phones:
            blocked = True
        elif rec_pin and rec_pin in cand_pins:
            blocked = True
        elif rec_tokens and cand_tokens and (rec_tokens & cand_tokens):
            blocked = True

        if blocked:
            d["email"] = (d.get("emails") or "").split(",")[0] if d.get("emails") else ""
            d["phone"] = (d.get("phones") or "").split(",")[0] if d.get("phones") else ""
            candidates.append(d)

    return candidates


def resolve_incoming_record(
    conn: sqlite3.Connection,
    record: dict[str, Any],
    episode_id: str,
    actor: str = "Resolution Engine",
    auto_threshold: float = AUTO_MERGE_THRESHOLD,
    proposal_threshold: float = PROPOSAL_MERGE_THRESHOLD,
) -> dict[str, Any]:
    """
    Resolve an incoming source record against existing active entities.
    Returns dict with action: 'auto_linked' | 'proposed' | 'created_new', entity_id, proposal_id, link_id.
    """
    weights = get_scorer_weights(conn)
    candidates = find_blocking_candidates(conn, record)

    best_cand = None
    best_score = -1.0
    best_features: list[dict[str, Any]] = []
    best_conflict = False

    for cand in candidates:
        if is_do_not_merge(conn, cand["id"], record.get("external_id", ""), cand["name"], record.get("name", "")):
            continue
        score, features, conflict = score_candidate_pair(record, cand, weights)
        if conflict:
            # Record hard conflict? Keep separate, do not merge.
            continue
        if score > best_score:
            best_score = score
            best_cand = cand
            best_features = features
            best_conflict = conflict

    now = record.get("ingested_at") or REFERENCE_TODAY
    source_id = f"si-{episode_id}"
    rec_dom, _ = extract_email_domain(record.get("email"))
    rec_phone = normalise_phone(record.get("phone"))
    rec_pin = normalise_pincode(record.get("pincode"))
    rec_name = record.get("name", "Unknown Organisation")
    norm_name = normalise_name(rec_name)
    simulated = 1 if record.get("simulated") else 0

    if best_cand and best_score >= auto_threshold and not best_conflict:
        entity_id = best_cand["id"]
        match_basis = best_features[0]["feature"] if best_features else "Weighted Match"
        conn.execute(
            """
            INSERT INTO source_identities (
                id, entity_id, episode_id, source, external_id, display_name,
                normalised_name, gstin, email, email_domain, phone, city, state,
                pincode, match_basis, confidence, status, simulated, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'linked', ?, ?)
            """,
            (
                source_id,
                entity_id,
                episode_id,
                record["source"],
                record["external_id"],
                rec_name,
                norm_name,
                record.get("gstin", ""),
                record.get("email", ""),
                rec_dom,
                rec_phone,
                record.get("city", ""),
                record.get("state", ""),
                rec_pin,
                match_basis,
                best_score,
                simulated,
                now,
            ),
        )
        link_id = f"LNK-{episode_id}"
        conn.execute(
            """
            INSERT INTO entity_links (
                id, canonical_entity_id, merged_entity_id, source_identity_id,
                method, confidence, match_evidence_json, created_at, status
            ) VALUES (?, ?, NULL, ?, 'Auto (Tier 1)', ?, ?, ?, 'active')
            """,
            (link_id, entity_id, source_id, best_score, json.dumps(best_features), now),
        )
        log_audit(
            conn,
            audit_id=f"AUD-{episode_id}",
            timestamp=now,
            tier="Tier 1",
            actor=actor,
            action=f"Auto-linked {record['source']} record '{rec_name}' to {best_cand['name']}",
            object_ref=entity_id,
            before_obj={"entity_id": entity_id, "linked_count": "n"},
            after_obj={"entity_id": entity_id, "source_identity_id": source_id, "score": best_score},
            before_summary=f"Unlinked record {record['external_id']}",
            after_summary=f"Linked to {entity_id} ({match_basis}, {round(best_score*100)}%)",
        )
        return {
            "action": "auto_linked",
            "entity_id": entity_id,
            "source_identity_id": source_id,
            "link_id": link_id,
            "score": best_score,
            "features": best_features,
        }

    # Otherwise create a new entity for this record
    entity_id = record.get("preferred_entity_id") or f"acct-{episode_id}"
    valid_g, g_state, g_pan = validate_gstin(record.get("gstin"))
    state = record.get("state") or g_state or "KA"
    pan = record.get("pan") or g_pan or ""

    conn.execute(
        """
        INSERT INTO entities (
            id, name, legal_entity, parent_name, gstin, pan, cin,
            state, city, pincode, sector, owner_id, owner_name, is_provisional, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
        """,
        (
            entity_id,
            rec_name,
            record.get("legal_entity") or rec_name,
            record.get("parent_name"),
            (record.get("gstin") or "").strip().upper(),
            pan,
            record.get("cin"),
            state,
            record.get("city", ""),
            rec_pin,
            record.get("sector", "Robotics OEM"),
            record.get("owner_id"),
            record.get("owner_name", "Unassigned"),
            1 if record.get("is_provisional") else 0,
            now,
        ),
    )
    conn.execute(
        """
        INSERT INTO source_identities (
            id, entity_id, episode_id, source, external_id, display_name,
            normalised_name, gstin, email, email_domain, phone, city, state,
            pincode, match_basis, confidence, status, simulated, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Canonical Primary', 1.0, 'linked', ?, ?)
        """,
        (
            source_id,
            entity_id,
            episode_id,
            record["source"],
            record["external_id"],
            rec_name,
            norm_name,
            (record.get("gstin") or "").strip().upper(),
            record.get("email", ""),
            rec_dom,
            rec_phone,
            record.get("city", ""),
            state,
            rec_pin,
            simulated,
            now,
        ),
    )

    # Check hierarchy detection against existing entities
    for cand in candidates:
        rel = detect_hierarchy_relation(cand["name"], rec_name)
        if rel:
            from_id = cand["id"] if rel == "parent_of" else entity_id
            to_id = entity_id if rel == "parent_of" else cand["id"]
            conn.execute(
                """
                INSERT INTO relationships (id, from_entity_id, to_entity_id, relation_type, edge_type, valid_from, ingested_at)
                VALUES (?, ?, ?, 'parent_child', 'soft-link', ?, ?)
                """,
                (f"REL-{episode_id}", from_id, to_id, now, now),
            )
            break

    # Middle band -> create pending MergeProposal
    if best_cand and best_score >= proposal_threshold:
        prop_id = f"PROP-{episode_id}"
        rec_a = {
            "source": "Zoho CRM",
            "name": best_cand["name"],
            "gstin": best_cand.get("gstin") or "Pending",
            "city": f"{best_cand.get('city', '')}, {best_cand.get('state', '')}".strip(", "),
            "email": best_cand.get("email") or "—",
            "accountId": best_cand["id"],
        }
        rec_b = {
            "source": record["source"],
            "name": rec_name,
            "gstin": (record.get("gstin") or "Not provided"),
            "city": f"{record.get('city', '')}, {state}".strip(", "),
            "email": record.get("email") or "—",
            "accountId": entity_id,
        }
        conn.execute(
            """
            INSERT INTO proposals (
                id, kind, confidence, confidence_band, record_a_json, record_b_json,
                features_json, risk_note, impact_summary, status, created_at
            ) VALUES (?, 'ambiguous-match', ?, 'Ambiguous', ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (
                prop_id,
                best_score,
                json.dumps(rec_a),
                json.dumps(rec_b),
                json.dumps(best_features),
                "Middle-band similarity; verify legal entity & GSTIN before merging.",
                f"Links {rec_name} ({record['source']}) with {best_cand['name']}.",
                now,
            ),
        )
        return {
            "action": "proposed",
            "entity_id": entity_id,
            "proposal_id": prop_id,
            "score": best_score,
            "features": best_features,
        }

    return {
        "action": "created_new",
        "entity_id": entity_id,
        "source_identity_id": source_id,
        "score": best_score,
    }
