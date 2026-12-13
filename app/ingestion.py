import csv
import json
import sqlite3
from pathlib import Path
from typing import Any

from app.config import DATA_DIR, REFERENCE_TODAY
from app.domain import derive_progression_stages, lookup_compatibility
from app.normalise import extract_email_domain, normalise_phone, normalise_pincode, validate_gstin
from app.resolution import resolve_incoming_record


def _next_citation_num(conn: sqlite3.Connection) -> int:
    row = conn.execute("SELECT COALESCE(MAX(citation_number), 0) AS m FROM claims").fetchone()
    return int(row["m"]) + 1


def _insert_claim(
    conn: sqlite3.Connection,
    *,
    claim_id: str,
    account_id: str,
    source_identity_id: str | None,
    category: str,
    statement: str,
    predicate: str,
    object_value: str,
    claim_class: str,
    valid_from: str,
    ingested_at: str,
    sources: list[dict[str, Any]],
    valid_to: str | None = None,
    confidence: float = 0.92,
    confidence_label: str = "",
    verify_step: str | None = None,
    related_sku_id: str | None = None,
    simulated: bool = False,
) -> str:
    # Check for conflict on same entity + predicate (active, non-superseded claims)
    existing = conn.execute(
        """
        SELECT * FROM claims
        WHERE account_id = ? AND predicate = ? AND superseded_at IS NULL
        ORDER BY ingested_at DESC LIMIT 1
        """,
        (account_id, predicate),
    ).fetchone()

    if existing and existing["object_value"] != object_value and predicate in ("hq_city", "sector", "legal_entity"):
        # Mark existing as disputed and attach conflictAlternative
        alt = {
            "sourceName": sources[0]["type"] if sources else "Incoming Source",
            "value": object_value,
            "fetchedAt": ingested_at,
            "excerpt": sources[0]["excerpt"] if sources else statement,
        }
        conn.execute(
            "UPDATE claims SET status = 'disputed', conflict_alternative_json = ? WHERE id = ?",
            (json.dumps(alt), existing["id"]),
        )
        return existing["id"]

    cit_num = _next_citation_num(conn)
    conn.execute(
        """
        INSERT OR IGNORE INTO claims (
            id, citation_number, account_id, source_identity_id, category, statement,
            predicate, object_value, claim_class, status, confidence, confidence_label,
            valid_from, valid_to, ingested_at, sources_json, verify_step,
            related_sku_id, history_json, simulated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'asserted', ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)
        """,
        (
            claim_id,
            cit_num,
            account_id,
            source_identity_id,
            category,
            statement,
            predicate,
            object_value,
            claim_class,
            confidence,
            confidence_label or f"{int(confidence*100)}% confidence",
            valid_from,
            valid_to,
            ingested_at,
            json.dumps(sources),
            verify_step,
            related_sku_id,
            1 if simulated else 0,
        ),
    )
    return claim_id


def ingest_products_and_compatibility(conn: sqlite3.Connection, data_dir: Path = DATA_DIR) -> dict[str, Any]:
    prod_path = data_dir / "products.csv"
    compat_path = data_dir / "compatibility.csv"
    read_count = 0
    rejected: list[dict[str, str]] = []

    if prod_path.exists():
        with prod_path.open("r", encoding="utf-8") as f:
            for idx, row in enumerate(csv.DictReader(f), start=1):
                read_count += 1
                if not row.get("id") or not row.get("name"):
                    rejected.append({"row": f"products:{idx}", "reason": "Missing id or name"})
                    continue
                conn.execute(
                    """
                    INSERT OR REPLACE INTO products (
                        id, name, family, series, status, price_inr, specs, aliases_json,
                        customer_part_maps, datasheet_ref, reorder_interval_days, lifecycle_next_json, stage
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row["id"].strip(),
                        row["name"].strip(),
                        row.get("family", "Compute").strip(),
                        row.get("series", "Orin").strip(),
                        row.get("status", "Active").strip(),
                        int(row.get("price_inr") or 0),
                        row.get("specs", "").strip(),
                        json.dumps([a.strip() for a in (row.get("aliases") or "").split("|") if a.strip()]),
                        int(row.get("customer_part_maps") or 0),
                        row.get("datasheet_ref", "").strip(),
                        int(row.get("reorder_interval_days") or 90),
                        json.dumps([x.strip() for x in (row.get("lifecycle_next") or "").split("|") if x.strip()]),
                        row.get("stage", "devkit").strip(),
                    ),
                )

    if compat_path.exists():
        with compat_path.open("r", encoding="utf-8") as f:
            for idx, row in enumerate(csv.DictReader(f), start=1):
                read_count += 1
                if not row.get("rule_code") or not row.get("source_sku_id") or not row.get("target_sku_id"):
                    rejected.append({"row": f"compatibility:{idx}", "reason": "Missing rule_code or SKU"})
                    continue
                conn.execute(
                    """
                    INSERT OR REPLACE INTO compatibility_rules (
                        id, rule_code, source_sku_id, target_sku_id, relation,
                        note, source_note, validated_by, validated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row["rule_code"].strip(),
                        row["rule_code"].strip(),
                        row["source_sku_id"].strip(),
                        row["target_sku_id"].strip(),
                        row.get("relation", "compatible").strip(),
                        row.get("note", "").strip(),
                        row.get("source_note", "").strip(),
                        row.get("validated_by", "Ananya Iyer").strip(),
                        row.get("validated_at", "2026-10-01").strip(),
                    ),
                )
    return {"rows_read": read_count, "rejected": rejected}


def ingest_csv_rows(
    conn: sqlite3.Connection,
    rows: list[dict[str, Any]],
    source_name: str,
    simulated: bool = False,
) -> dict[str, Any]:
    rows_read = 0
    rejected: list[dict[str, str]] = []
    linked = 0
    proposed = 0
    created = 0

    for idx, row in enumerate(rows, start=1):
        rows_read += 1
        name = (row.get("name") or row.get("company_name") or "").strip()
        if not name:
            rejected.append({"row": idx, "reason": "Missing company name"})
            continue

        gstin = (row.get("gstin") or "").strip().upper()
        if gstin:
            valid_g, g_state, _ = validate_gstin(gstin)
            if not valid_g:
                rejected.append({"row": idx, "reason": f"Invalid GSTIN format or state code: {gstin}"})
                continue
        else:
            g_state = None

        ext_id = (row.get("external_id") or f"{source_name.upper()[:4]}-{idx}").strip()
        ep_id = f"EP-{source_name.replace(' ', '_')}-{ext_id}"
        ingested_at = (row.get("ingested_at") or REFERENCE_TODAY).strip()

        existing_ep = conn.execute("SELECT id FROM episodes WHERE id = ?", (ep_id,)).fetchone()
        if existing_ep:
            continue

        conn.execute(
            """
            INSERT INTO episodes (id, source_system, source_record_id, raw_payload_json, simulated, ingested_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (ep_id, source_name, ext_id, json.dumps(row), 1 if simulated else 0, ingested_at),
        )

        rec = {
            "source": source_name,
            "external_id": ext_id,
            "name": name,
            "legal_entity": row.get("legal_entity") or name,
            "parent_name": row.get("parent_name") or None,
            "gstin": gstin,
            "email": (row.get("email") or "").strip(),
            "phone": normalise_phone(row.get("phone")),
            "city": (row.get("city") or "").strip(),
            "state": (row.get("state") or g_state or "KA").strip(),
            "pincode": normalise_pincode(row.get("pincode")),
            "sector": (row.get("sector") or "Robotics OEM").strip(),
            "owner_id": row.get("owner_id") or None,
            "owner_name": row.get("owner_name") or "Unassigned",
            "preferred_entity_id": row.get("preferred_entity_id") or None,
            "ingested_at": ingested_at,
            "simulated": simulated,
        }
        res = resolve_incoming_record(conn, rec, ep_id)
        if res["action"] == "auto_linked":
            linked += 1
        elif res["action"] == "proposed":
            proposed += 1
        else:
            created += 1

        entity_id = res["entity_id"]
        src_obj = {
            "id": f"src-{ep_id}",
            "type": source_name,
            "recordRef": ext_id,
            "authority": "high" if source_name in ("Zoho CRM", "Storefront ERP") else "medium",
            "fetchedAt": ingested_at,
            "excerpt": row.get("excerpt") or f"{name} recorded in {source_name} ({ext_id})",
            "simulated": simulated,
        }

        if row.get("city"):
            _insert_claim(
                conn,
                claim_id=f"CLM-CITY-{ep_id}",
                account_id=entity_id,
                source_identity_id=res.get("source_identity_id"),
                category="location",
                statement=f"Headquarters / primary operating city recorded as {row['city']}, {rec['state']}.",
                predicate="hq_city",
                object_value=f"{row['city']}, {rec['state']}",
                claim_class="PUBLIC" if simulated else "INTERNAL",
                valid_from=row.get("valid_from") or ingested_at,
                ingested_at=ingested_at,
                sources=[src_obj],
                simulated=simulated,
            )

        if row.get("sku_id"):
            sku_id = row["sku_id"].strip()
            prod = conn.execute("SELECT name, family FROM products WHERE id = ?", (sku_id,)).fetchone()
            sku_name = prod["name"] if prod else row.get("sku_name", sku_id)
            cat = row.get("category") or (prod["family"] if prod else "Jetson")
            qty = int(row.get("qty") or 1)
            amt = float(row.get("amount_inr_lakhs") or 1.5)
            order_date = row.get("order_date") or ingested_at
            clm_id = _insert_claim(
                conn,
                claim_id=f"CLM-ORD-{ep_id}",
                account_id=entity_id,
                source_identity_id=res.get("source_identity_id"),
                category="purchase",
                statement=f"Purchased {qty}x {sku_name} ({sku_id}) via {source_name} for ₹{amt:.2f}L.",
                predicate="purchased_sku",
                object_value=f"{sku_id}:{qty}",
                claim_class="INTERNAL",
                valid_from=order_date,
                ingested_at=ingested_at,
                sources=[src_obj],
                related_sku_id=sku_id,
                simulated=simulated,
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO orders (
                    id, account_id, sku_id, sku_name, category, qty,
                    order_date, source, amount_inr_lakhs, claim_id, simulated
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"ORD-{ext_id}",
                    entity_id,
                    sku_id,
                    sku_name,
                    cat,
                    qty,
                    order_date,
                    "ERP" if "ERP" in source_name else ("GeM (Simulated)" if "GeM" in source_name else "Storefront"),
                    amt,
                    clm_id,
                    1 if simulated else 0,
                ),
            )

    return {
        "rows_read": rows_read,
        "rejected": rejected,
        "auto_linked": linked,
        "proposed": proposed,
        "created_new": created,
    }


def ingest_all_seed_files(conn: sqlite3.Connection, data_dir: Path = DATA_DIR) -> dict[str, Any]:
    summary: dict[str, Any] = {}
    summary["catalogue"] = ingest_products_and_compatibility(conn, data_dir)

    zoho_path = data_dir / "zoho_accounts.csv"
    if zoho_path.exists():
        with zoho_path.open("r", encoding="utf-8") as f:
            summary["zoho_accounts"] = ingest_csv_rows(conn, list(csv.DictReader(f)), "Zoho CRM", simulated=False)

    store_path = data_dir / "storefront_orders.csv"
    if store_path.exists():
        with store_path.open("r", encoding="utf-8") as f:
            summary["storefront_orders"] = ingest_csv_rows(conn, list(csv.DictReader(f)), "Storefront ERP", simulated=False)

    indiamart_path = data_dir / "indiamart_enquiries.json"
    if indiamart_path.exists():
        items = json.loads(indiamart_path.read_text(encoding="utf-8"))
        summary["indiamart_enquiries"] = ingest_csv_rows(conn, items, "IndiaMART (Simulated)", simulated=True)
        for item in items:
            enq_id = item.get("external_id") or f"ENQ-{len(item)}"
            # Look up entity via source_identity
            si = conn.execute(
                "SELECT entity_id, confidence FROM source_identities WHERE external_id = ?",
                (enq_id,),
            ).fetchone()
            conn.execute(
                """
                INSERT OR IGNORE INTO enquiries (
                    id, source, simulated, raw_company, summary, received_at,
                    matched_account_id, match_confidence, match_status, candidate_count, history_snippet, handled
                ) VALUES (?, 'IndiaMART', 1, ?, ?, ?, ?, ?, ?, 1, ?, 0)
                """,
                (
                    enq_id,
                    item.get("name", ""),
                    item.get("summary", item.get("excerpt", "")),
                    item.get("ingested_at", REFERENCE_TODAY),
                    si["entity_id"] if si else None,
                    si["confidence"] if si else 0.65,
                    "auto-matched" if (si and si["confidence"] >= 0.85) else "needs-review",
                    item.get("history_snippet", "Matched via IndiaMART simulated intake"),
                ),
            )

    gem_path = data_dir / "gem_enquiries.json"
    if gem_path.exists():
        items = json.loads(gem_path.read_text(encoding="utf-8"))
        summary["gem_enquiries"] = ingest_csv_rows(conn, items, "GeM (Simulated)", simulated=True)

    pub_path = data_dir / "public_evidence.json"
    if pub_path.exists():
        pub_items = json.loads(pub_path.read_text(encoding="utf-8"))
        pub_read = 0
        for idx, item in enumerate(pub_items, start=1):
            pub_read += 1
            ep_id = f"EP-PUB-{item['source_id']}"
            if conn.execute("SELECT 1 FROM episodes WHERE id = ?", (ep_id,)).fetchone():
                continue
            conn.execute(
                """
                INSERT INTO episodes (id, source_system, source_record_id, raw_payload_json, simulated, ingested_at)
                VALUES (?, ?, ?, ?, 1, ?)
                """,
                (ep_id, item["source_type"], item["source_id"], json.dumps(item), item["ingested_at"]),
            )
            if item.get("is_net_new"):
                # Run resolution check against existing entities
                res = resolve_incoming_record(
                    conn,
                    {
                        "source": item["source_type"],
                        "external_id": item["source_id"],
                        "name": item["org_name"],
                        "city": item.get("city", ""),
                        "state": item.get("state", "KA"),
                        "ingested_at": item["ingested_at"],
                        "is_provisional": True,
                        "simulated": True,
                    },
                    ep_id,
                )
                dedup = "not-in-crm"
                prop_id = None
                if res["action"] == "auto_linked":
                    dedup = "moved-to-expand"
                elif res["action"] == "proposed":
                    dedup = "possible-match"
                    prop_id = res.get("proposal_id")
                conn.execute(
                    """
                    INSERT OR IGNORE INTO net_new_leads (
                        id, name, org_type, state, city, parent_org, evidence_summary,
                        evidence_date, citation_ref, relevance_reason, lookalike_account_id,
                        dedup_status, checked_sources_count, licence_note, status, related_proposal_id, simulated
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5, ?, 'open', ?, 1)
                    """,
                    (
                        f"NN-{idx:03d}",
                        item["org_name"],
                        item.get("org_type", "Startup"),
                        item.get("state", "KA"),
                        item.get("city", ""),
                        item.get("parent_org"),
                        item["statement"],
                        item["valid_from"],
                        item["source_id"],
                        item.get("relevance_reason", "Public robotics signal matching Think Robotics ICP."),
                        item.get("lookalike_account_id", "acct-acme"),
                        dedup,
                        item.get("licence_note", "Synthetic sample public feed (SIMULATED)"),
                        prop_id,
                    ),
                )
            else:
                target_id = item.get("account_id")
                if not target_id:
                    continue
                src_obj = {
                    "id": item["source_id"],
                    "type": item["source_type"],
                    "recordRef": item["source_id"],
                    "authority": "medium",
                    "fetchedAt": item["ingested_at"],
                    "excerpt": item["excerpt"],
                    "licenceNote": item.get("licence_note", "Synthetic sample feed (SIMULATED)"),
                    "simulated": True,
                }
                _insert_claim(
                    conn,
                    claim_id=f"CLM-{item['source_id']}",
                    account_id=target_id,
                    source_identity_id=None,
                    category=item.get("category", "funding"),
                    statement=item["statement"],
                    predicate=item.get("predicate", "public_signal"),
                    object_value=item.get("object_value", item["statement"][:40]),
                    claim_class="PUBLIC",
                    valid_from=item["valid_from"],
                    ingested_at=item["ingested_at"],
                    sources=[src_obj],
                    simulated=True,
                )
        summary["public_evidence"] = {"rows_read": pub_read, "rejected": []}

    return summary
