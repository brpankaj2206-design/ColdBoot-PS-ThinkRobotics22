import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from app.config import DB_PATH, DEFAULT_SCORER_WEIGHTS, REFERENCE_TODAY


SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS episodes (
    id TEXT PRIMARY KEY,
    source_system TEXT NOT NULL,
    source_record_id TEXT NOT NULL,
    raw_payload_json TEXT NOT NULL,
    simulated INTEGER NOT NULL DEFAULT 0,
    ingested_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    legal_entity TEXT NOT NULL,
    parent_name TEXT,
    parent_entity_id TEXT,
    gstin TEXT NOT NULL DEFAULT '',
    pan TEXT NOT NULL DEFAULT '',
    cin TEXT,
    state TEXT NOT NULL DEFAULT 'KA',
    city TEXT NOT NULL DEFAULT '',
    pincode TEXT NOT NULL DEFAULT '',
    sector TEXT NOT NULL DEFAULT 'Robotics OEM',
    owner_id TEXT,
    owner_name TEXT NOT NULL DEFAULT 'Unassigned',
    is_provisional INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS source_identities (
    id TEXT PRIMARY KEY,
    entity_id TEXT NOT NULL,
    episode_id TEXT NOT NULL,
    source TEXT NOT NULL,
    external_id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    normalised_name TEXT NOT NULL,
    gstin TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    email_domain TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT '',
    pincode TEXT NOT NULL DEFAULT '',
    match_basis TEXT NOT NULL,
    confidence REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'linked',
    simulated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (entity_id) REFERENCES entities(id),
    FOREIGN KEY (episode_id) REFERENCES episodes(id)
);

CREATE TABLE IF NOT EXISTS entity_links (
    id TEXT PRIMARY KEY,
    canonical_entity_id TEXT NOT NULL,
    merged_entity_id TEXT,
    source_identity_id TEXT NOT NULL,
    method TEXT NOT NULL,
    confidence REAL NOT NULL,
    match_evidence_json TEXT NOT NULL,
    flagged_by TEXT,
    flagged_at TEXT,
    flagged_reason TEXT,
    created_at TEXT NOT NULL,
    reversed_at TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    FOREIGN KEY (canonical_entity_id) REFERENCES entities(id)
);

CREATE TABLE IF NOT EXISTS do_not_merge (
    id TEXT PRIMARY KEY,
    entity_a_id TEXT NOT NULL,
    entity_b_id TEXT NOT NULL,
    entity_a_name TEXT NOT NULL,
    entity_b_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    created_by TEXT NOT NULL,
    reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
    id TEXT PRIMARY KEY,
    from_entity_id TEXT NOT NULL,
    to_entity_id TEXT NOT NULL,
    relation_type TEXT NOT NULL,
    edge_type TEXT NOT NULL DEFAULT 'confirmed',
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    ingested_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
    id TEXT PRIMARY KEY,
    citation_number INTEGER NOT NULL,
    account_id TEXT NOT NULL,
    source_identity_id TEXT,
    category TEXT NOT NULL,
    statement TEXT NOT NULL,
    predicate TEXT NOT NULL,
    object_value TEXT NOT NULL,
    claim_class TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'asserted',
    confidence REAL NOT NULL DEFAULT 0.9,
    confidence_label TEXT NOT NULL DEFAULT '',
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    ingested_at TEXT NOT NULL,
    superseded_at TEXT,
    superseded_by_claim_id TEXT,
    supersedes_claim_id TEXT,
    sources_json TEXT NOT NULL,
    conflict_alternative_json TEXT,
    verify_step TEXT,
    reasoning_citations_json TEXT,
    related_sku_id TEXT,
    history_json TEXT NOT NULL DEFAULT '[]',
    learned_from_feedback INTEGER NOT NULL DEFAULT 0,
    simulated INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (account_id) REFERENCES entities(id)
);

CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    family TEXT NOT NULL,
    series TEXT NOT NULL,
    status TEXT NOT NULL,
    price_inr INTEGER NOT NULL,
    specs TEXT NOT NULL,
    aliases_json TEXT NOT NULL,
    customer_part_maps INTEGER NOT NULL DEFAULT 0,
    datasheet_ref TEXT NOT NULL,
    reorder_interval_days INTEGER NOT NULL DEFAULT 90,
    lifecycle_next_json TEXT NOT NULL DEFAULT '[]',
    stage TEXT NOT NULL DEFAULT 'devkit'
);

CREATE TABLE IF NOT EXISTS compatibility_rules (
    id TEXT PRIMARY KEY,
    rule_code TEXT NOT NULL,
    source_sku_id TEXT NOT NULL,
    target_sku_id TEXT NOT NULL,
    relation TEXT NOT NULL,
    note TEXT NOT NULL,
    source_note TEXT NOT NULL,
    validated_by TEXT NOT NULL,
    validated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    sku_id TEXT NOT NULL,
    sku_name TEXT NOT NULL,
    category TEXT NOT NULL,
    qty INTEGER NOT NULL,
    order_date TEXT NOT NULL,
    source TEXT NOT NULL,
    amount_inr_lakhs REAL NOT NULL,
    claim_id TEXT NOT NULL,
    simulated INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS quotes (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    sku_summary TEXT NOT NULL,
    created_at TEXT NOT NULL,
    age_days INTEGER NOT NULL,
    status TEXT NOT NULL,
    amount_inr_lakhs REAL NOT NULL,
    claim_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_tickets (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    type TEXT NOT NULL,
    summary TEXT NOT NULL,
    opened_at TEXT NOT NULL,
    closed_at TEXT,
    age_days INTEGER NOT NULL,
    severity TEXT NOT NULL,
    status TEXT NOT NULL,
    owner TEXT NOT NULL,
    claim_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppression_overrides (
    account_id TEXT PRIMARY KEY,
    overridden_by TEXT NOT NULL,
    overridden_at TEXT NOT NULL,
    reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    name TEXT NOT NULL,
    title TEXT NOT NULL,
    role TEXT NOT NULL,
    email TEXT NOT NULL,
    channel TEXT NOT NULL,
    interactions_count INTEGER NOT NULL DEFAULT 1,
    last_interaction TEXT NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    ingested_ended_at TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    claim_id TEXT
);

CREATE TABLE IF NOT EXISTS proposals (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    confidence REAL NOT NULL,
    confidence_band TEXT NOT NULL,
    record_a_json TEXT NOT NULL,
    record_b_json TEXT NOT NULL,
    features_json TEXT NOT NULL,
    risk_note TEXT NOT NULL,
    impact_summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    target_claim_id TEXT,
    proposed_value TEXT,
    reason TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS signals (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    predicted_need TEXT NOT NULL,
    short_tag TEXT NOT NULL,
    confidence TEXT NOT NULL,
    freshness_days INTEGER NOT NULL,
    current_stage TEXT NOT NULL,
    next_stage TEXT NOT NULL,
    owned_stages_json TEXT NOT NULL,
    internal_claim_ids_json TEXT NOT NULL,
    public_claim_ids_json TEXT NOT NULL,
    hypothesis_text TEXT NOT NULL,
    compatible_rule_id TEXT NOT NULL,
    compatible_sku_ids_json TEXT NOT NULL,
    confirm_criteria TEXT NOT NULL,
    disprove_criteria TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    reject_reason TEXT
);

CREATE TABLE IF NOT EXISTS enquiries (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    simulated INTEGER NOT NULL DEFAULT 0,
    raw_company TEXT NOT NULL,
    summary TEXT NOT NULL,
    received_at TEXT NOT NULL,
    matched_account_id TEXT,
    match_confidence REAL NOT NULL,
    match_status TEXT NOT NULL,
    candidate_count INTEGER NOT NULL DEFAULT 1,
    history_snippet TEXT NOT NULL,
    handled INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS net_new_leads (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    org_type TEXT NOT NULL,
    state TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT '',
    parent_org TEXT,
    evidence_summary TEXT NOT NULL,
    evidence_date TEXT NOT NULL,
    citation_ref TEXT NOT NULL,
    relevance_reason TEXT NOT NULL,
    lookalike_account_id TEXT NOT NULL,
    dedup_status TEXT NOT NULL DEFAULT 'not-in-crm',
    checked_sources_count INTEGER NOT NULL DEFAULT 5,
    licence_note TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    dismiss_reason TEXT,
    related_proposal_id TEXT,
    simulated INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    account_id TEXT NOT NULL,
    account_name TEXT NOT NULL,
    assignee_name TEXT NOT NULL,
    due_date TEXT NOT NULL,
    kind TEXT NOT NULL,
    evidence_note TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    handed_off_from TEXT
);

CREATE TABLE IF NOT EXISTS saved_queries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    query_text TEXT NOT NULL,
    filters_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS feedback_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    object_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    actor TEXT NOT NULL,
    weight_delta_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scorer_weights (
    feature TEXT PRIMARY KEY,
    weight REAL NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    tier TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    object_ref TEXT NOT NULL,
    before_json TEXT NOT NULL,
    after_json TEXT NOT NULL,
    before_summary TEXT NOT NULL,
    after_summary TEXT NOT NULL
);
"""


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    path = db_path or DB_PATH
    conn = sqlite3.connect(str(path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path | None = None) -> None:
    with db_session(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        existing = conn.execute("SELECT COUNT(*) AS c FROM scorer_weights").fetchone()["c"]
        if existing == 0:
            for feat, w in DEFAULT_SCORER_WEIGHTS.items():
                conn.execute(
                    "INSERT INTO scorer_weights (feature, weight, updated_at) VALUES (?, ?, ?)",
                    (feat, w, REFERENCE_TODAY),
                )


def reset_db(db_path: Path | None = None) -> None:
    path = db_path or DB_PATH
    if path.exists():
        path.unlink()
    init_db(path)


def log_audit(
    conn: sqlite3.Connection,
    *,
    audit_id: str,
    timestamp: str,
    tier: str,
    actor: str,
    action: str,
    object_ref: str,
    before_obj: dict,
    after_obj: dict,
    before_summary: str,
    after_summary: str,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_log (
            id, timestamp, tier, actor, action, object_ref,
            before_json, after_json, before_summary, after_summary
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            audit_id,
            timestamp,
            tier,
            actor,
            action,
            object_ref,
            json.dumps(before_obj),
            json.dumps(after_obj),
            before_summary,
            after_summary,
        ),
    )
