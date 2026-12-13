# ThinkGraph — Customer Knowledge Graph (Prototype)

ThinkGraph is a B2B customer knowledge graph for **Think Robotics** (Indian robotics hardware seller), built with a FastAPI + SQLite backend and a React + TypeScript + Vite frontend.

## Setup

### 1. Backend (Python 3.11+)
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.seed
```

### 2. Frontend (Node.js 20+)
```powershell
npm install
```

Set `VITE_API_BASE_URL` in `.env` if your backend runs on a non-default port (defaults to `http://localhost:8000`).

### 3. One-Command Start (Backend + Frontend)
```powershell
.\start.ps1
```
Or start them separately:
- Backend: `.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000`
- Frontend: `npm run dev` (serves on `http://localhost:3000`)

### 4. Run Tests
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

---

## What Is Simulated
All external feed inputs in `/data` are **synthetic sample files** read by the same ingestion pipeline a live feed would use:
- `data/indiamart_enquiries.json` (`simulated=true`)
- `data/gem_enquiries.json` (`simulated=true`)
- `data/public_evidence.json` (`simulated=true`, source IDs like `sample-news-014`, `sample-careers-009`, `sample-gem-003`)
- `data/zoho_accounts.csv`, `data/storefront_orders.csv`, `data/products.csv`, `data/compatibility.csv` (synthetic internal records)

Every simulated record carries `simulated: true`, is exposed by the API, and is marked with a visible `SIMULATED` label in the UI. There are no live external integrations or automated outreach endpoints.

---

## Entity Resolution Scoring & Bounded Weight-Update Formulas

### Resolution Scoring (`app/resolution.py`)
1. **Do-Not-Merge Check**: Pairs in `do_not_merge` are excluded before scoring.
2. **Hard GSTIN/PAN Conflict**: Two valid GSTINs with different PAN roots return score `0.0` (hard conflict, never auto-merged).
3. **Deterministic Exact Matches**:
   - Exact valid GSTIN match -> `1.0` (auto-link).
   - Verified corporate email exact match -> `0.96` (auto-link).
   - Corporate email domain + normalised 10-digit phone match -> `0.90` (auto-link).
4. **Weighted Similarity Score** (using `scorer_weights` table, defaults: `name_sim=0.45`, `domain=0.20`, `pincode=0.15`, `phone=0.10`, `city=0.10`):
   ```
   raw = sim(norm_name_a, norm_name_b) * w_name
       + pin_match * w_pin
       + domain_match * w_dom
       + phone_match * w_phone
       + city_match * w_city
   score = min(0.99, raw / sum(weights) + (0.15 if domain_match and sim > 0.6 else 0))
   ```
   - `score >= 0.85`: Auto-link (`Tier 1`) with `entity_links` and `audit_log`.
   - `0.52 <= score < 0.85`: Create `pending` merge proposal for human review.
   - `score < 0.52`: Keep separate entity.

### Bounded Weight Update (`app/domain.py`)
Weights are bounded to `[WEIGHT_MIN=0.02, WEIGHT_MAX=0.70]` with `WEIGHT_STEP=0.03`:
- On `reject_merge`, `flag_wrong_match`, `reject_signal`, or `correction`:
  - `name_sim = max(0.02, name_sim - 0.03)`
  - `domain = min(0.70, domain + 0.015)`
  - `pincode = min(0.70, pincode + 0.015)`
- On `approve_merge` or `accept_signal`:
  - `name_sim = min(0.70, name_sim + 0.015)`
Every update writes a `feedback_events` row with exact `weight_delta_json`.

---

## Endpoint-to-Screen Mapping

| Screen | Endpoints Used |
|---|---|
| Global / Bootstrap | `GET /bootstrap`, `GET /search?q=`, `POST /demo/reset` |
| HomeView | `GET /bootstrap`, `POST /enquiries/{id}/handle`, `POST /enquiries/{id}/flag-mismatch` |
| Account 360 (Brief, Timeline, Buying Group, Support) | `GET /entities/{id}`, `GET /entities/{id}/brief`, `GET /entities/{id}/claims?as_of=`, `GET /entities/{id}/buying-group?as_of=`, `POST /entities/{id}/contacts`, `POST /entities/{id}/flag-wrong-match`, `POST /demo/close-ticket/{id}`, `POST /demo/override-suppression`, `DELETE /demo/override-suppression/{id}` |
| EvidenceDrawer & CorrectionModal | `GET /claims/{id}/evidence`, `POST /claims/{id}/correct`, `POST /claims/{id}/flag` |
| TerritoryView | `POST /territory/parse`, `POST /territory/run`, `GET /territory/saved`, `POST /territory/assign` |
| LeadsView | `GET /leads/expand`, `GET /leads/netnew`, `POST /leads/{id}/propose`, `POST /leads/{id}/dismiss` |
| NextNeedView | `GET /signals`, `POST /signals/{id}/accept`, `POST /signals/{id}/edit`, `POST /signals/{id}/reject` |
| MergeReviewView | `GET /stewardship/queue`, `POST /proposals/{id}/approve`, `POST /proposals/{id}/reject`, `POST /merges/{id}/reverse` (requires `X-Role: steward`) |
