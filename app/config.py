import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("THINKGRAPH_DATA_DIR", BASE_DIR / "data"))
DB_PATH = Path(os.getenv("THINKGRAPH_DB_PATH", BASE_DIR / "thinkgraph.db"))

REFERENCE_TODAY = "2026-12-12"
SENSITIVITY_OPEN_DAYS_THRESHOLD = int(os.getenv("SENSITIVITY_OPEN_DAYS_THRESHOLD", "7"))
PUBLIC_CLAIM_STALE_DAYS = int(os.getenv("PUBLIC_CLAIM_STALE_DAYS", "180"))

AUTO_MERGE_THRESHOLD = float(os.getenv("AUTO_MERGE_THRESHOLD", "0.85"))
PROPOSAL_MERGE_THRESHOLD = float(os.getenv("PROPOSAL_MERGE_THRESHOLD", "0.52"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

DEFAULT_SCORER_WEIGHTS = {
    "name_sim": 0.45,
    "pincode": 0.15,
    "domain": 0.20,
    "phone": 0.10,
    "city": 0.10,
}

WEIGHT_MIN = 0.02
WEIGHT_MAX = 0.70
WEIGHT_STEP = 0.03
