import pytest
from fastapi.testclient import TestClient

from app.config import DATA_DIR, DB_PATH
from app.db import db_session
from app.ingestion import ingest_csv_rows
from app.main import app
from app.seed import seed_database


@pytest.fixture(autouse=True)
def fresh_db():
    seed_database(DB_PATH, DATA_DIR)
    yield


def test_exact_gstin_auto_link():
    with db_session(DB_PATH) as conn:
        res = ingest_csv_rows(
            conn,
            [
                {
                    "external_id": "TEST-GST-1",
                    "name": "Acme Robotics Systems",
                    "gstin": "29ABCDE1234F1Z5",
                    "city": "Bengaluru",
                    "state": "KA",
                    "ingested_at": "2026-12-12",
                }
            ],
            "Test Feed",
        )
        assert res["auto_linked"] == 1
        assert res["created_new"] == 0
        si = conn.execute("SELECT entity_id FROM source_identities WHERE external_id = 'TEST-GST-1'").fetchone()
        assert si["entity_id"] == "acct-acme"


def test_same_name_different_gstin_stays_separate():
    with db_session(DB_PATH) as conn:
        ents = conn.execute(
            "SELECT id, gstin FROM entities WHERE name LIKE 'Zenith Robotics%' AND status = 'active'"
        ).fetchall()
        assert len(ents) == 2
        assert ents[0]["gstin"] != ents[1]["gstin"]


def test_do_not_merge_blocks_reproposal():
    client = TestClient(app)
    with db_session(DB_PATH) as conn:
        prop = conn.execute("SELECT id, record_b_json FROM proposals WHERE status = 'pending' LIMIT 1").fetchone()
        assert prop is not None
        prop_id = prop["id"]

    resp = client.post(f"/proposals/{prop_id}/reject", json={"reason": "Distinct legal entity"})
    assert resp.status_code == 200

    # Re-ingesting a record for Orbit Works Autonomous Lab must NOT propose merging it with acct-orbit
    with db_session(DB_PATH) as conn:
        ingest_csv_rows(
            conn,
            [
                {
                    "external_id": "TEST-DNM-1",
                    "name": "Orbit Works Autonomous Lab",
                    "city": "Chennai",
                    "state": "TN",
                    "pincode": "600113",
                    "ingested_at": "2026-12-12",
                }
            ],
            "GeM (Simulated)",
            simulated=True,
        )
        props = conn.execute("SELECT record_a_json, record_b_json FROM proposals WHERE status = 'pending'").fetchall()
        for p in props:
            assert "OrbitWorks Automation" not in p["record_a_json"] or "Orbit Works Autonomous Lab" not in p["record_b_json"]


def test_merge_reversal_restores_records():
    client = TestClient(app)
    # Without X-Role: steward, reversal is forbidden
    forbidden = client.post("/merges/M-0392/reverse", json={"add_do_not_merge": True})
    assert forbidden.status_code == 403

    resp = client.post(
        "/merges/M-0392/reverse",
        json={"add_do_not_merge": True, "actor": "Meera Krishnan"},
        headers={"X-Role": "steward"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "reversed"

    with db_session(DB_PATH) as conn:
        restored = conn.execute("SELECT * FROM entities WHERE id = ?", (data["restored_entity_id"],)).fetchone()
        assert restored is not None
        assert restored["status"] == "active"
        dnm = conn.execute("SELECT COUNT(*) AS c FROM do_not_merge").fetchone()["c"]
        assert dnm >= 1


def test_as_of_before_and_after_learned_date():
    client = TestClient(app)
    # Rohan Kulkarni left 2026-03-10, learned 2026-04-06 (+27d)
    before = client.get("/entities/acct-acme/buying-group?as_of=2026-03-20").json()
    rohan_before = next(c for c in before["contacts"] if c["name"] == "Rohan Kulkarni")
    assert rohan_before["status"] == "active"

    after = client.get("/entities/acct-acme/buying-group?as_of=2026-04-10").json()
    rohan_after = next(c for c in after["contacts"] if c["name"] == "Rohan Kulkarni")
    assert rohan_after["status"] == "left"

    # Claims as_of before Series A ingested (2026-11-05) vs after
    claims_before = client.get("/entities/acct-acme/claims?as_of=2026-11-01").json()
    assert not any("Series A" in c["statement"] for c in claims_before)
    claims_after = client.get("/entities/acct-acme/claims?as_of=2026-11-10").json()
    assert any("Series A" in c["statement"] for c in claims_after)


def test_conflict_marked_disputed():
    client = TestClient(app)
    claims = client.get("/entities/acct-acme/claims").json()
    hq_claims = [c for c in claims if c["predicate"] == "hq_city"]
    assert len(hq_claims) >= 1
    disputed = [c for c in hq_claims if c["trustState"] == "disputed"]
    assert len(disputed) >= 1
    assert disputed[0]["conflictAlternative"] is not None


def test_sensitivity_suppresses_and_releases_signals():
    client = TestClient(app)
    sigs_suppressed = client.get("/entities/acct-acme/signals").json()
    assert len(sigs_suppressed["held_back"]) >= 1
    assert len(sigs_suppressed["active"]) == 0

    # Close RMA-4821 -> signal returns to active
    close_resp = client.post("/demo/close-ticket/RMA-4821")
    assert close_resp.status_code == 200
    assert close_resp.json()["sensitivity"]["isSuppressed"] is False

    sigs_released = client.get("/entities/acct-acme/signals").json()
    assert len(sigs_released["active"]) >= 1
    assert len(sigs_released["held_back"]) == 0


def test_territory_counts_reconcile():
    client = TestClient(app)
    parsed = client.post("/territory/parse", json={"query": "Show companies in KA or TN that bought Jetson recently"}).json()
    assert parsed["mode"] in ("rules", "llm")
    run_res = client.post("/territory/run", json={"filters": parsed["filters"]}).json()
    total = len(run_res["matches"]) + len(run_res["exclusions"]) + run_res["notEvaluableCount"]
    assert total == run_res["candidateCount"]


def test_net_new_never_overlaps_expand():
    client = TestClient(app)
    expand = client.get("/leads/expand").json()
    net_new = client.get("/leads/netnew").json()
    expand_ids = {s["accountId"] for s in expand["eligible"] + expand["held_back"]}
    net_new_names = {n["name"].lower() for n in net_new}

    with db_session(DB_PATH) as conn:
        for aid in expand_ids:
            row = conn.execute("SELECT name FROM entities WHERE id = ?", (aid,)).fetchone()
            if row:
                assert row["name"].lower() not in net_new_names


def test_brief_citations_and_hypothesis_isolation():
    client = TestClient(app)
    brief = client.get("/entities/acct-vayu/brief").json()
    for item in brief["internal"] + brief["public"] + brief["hypotheses"]:
        assert len(item["claimIds"]) >= 1
    for item in brief["internal"] + brief["public"]:
        assert item["claim"]["claimClass"] != "INFERRED"
        assert item["claim"]["class"] != "HYPOTHESIS"
