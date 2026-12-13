import re
from typing import Tuple

LEGAL_SUFFIXES = {
    "private",
    "limited",
    "pvt",
    "ltd",
    "llp",
    "inc",
    "corp",
    "corporation",
    "company",
    "co",
    "llc",
}

ABBREVIATIONS = {
    "robo": "robotics",
    "auto": "automation",
    "sys": "systems",
    "tech": "technologies",
    "ind": "india",
    "labs": "lab",
    "ctr": "centre",
    "cnt": "centre",
    "inst": "institute",
    "iisc": "indian institute of science",
    "iitm": "iit madras",
}

FREE_EMAIL_DOMAINS = {
    "gmail.com",
    "yahoo.com",
    "yahoo.co.in",
    "outlook.com",
    "hotmail.com",
    "live.com",
    "rediffmail.com",
    "icloud.com",
    "protonmail.com",
    "proton.me",
}

GSTIN_STATE_CODES = {
    "07": "DL",
    "24": "GJ",
    "27": "MH",
    "29": "KA",
    "33": "TN",
    "36": "TG",
    "06": "HR",
    "09": "UP",
    "19": "WB",
}

GSTIN_REGEX = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")


def normalise_name(name: str) -> str:
    if not name:
        return ""
    cleaned = re.sub(r"[^a-zA-Z0-9\s]", " ", name.lower())
    tokens = [t for t in cleaned.split() if t]
    expanded: list[str] = []
    for tok in tokens:
        if tok in LEGAL_SUFFIXES:
            continue
        rep = ABBREVIATIONS.get(tok, tok)
        expanded.extend(rep.split())
    return " ".join(expanded)


def name_tokens(name: str) -> list[str]:
    norm = normalise_name(name)
    return [t for t in norm.split() if len(t) > 1]


def validate_gstin(gstin: str | None) -> Tuple[bool, str | None, str | None]:
    """Return (is_valid, state_abbr, pan_or_none)."""
    if not gstin:
        return False, None, None
    g = gstin.strip().upper()
    if not GSTIN_REGEX.match(g):
        return False, None, None
    state_code = g[:2]
    state_abbr = GSTIN_STATE_CODES.get(state_code)
    if not state_abbr:
        return False, None, None
    pan = g[2:12]
    return True, state_abbr, pan


def normalise_phone(phone: str | None) -> str:
    if not phone:
        return ""
    digits = re.sub(r"\D", "", phone)
    if len(digits) >= 10:
        return digits[-10:]
    return digits


def extract_email_domain(email: str | None) -> Tuple[str, bool]:
    """Return (domain, is_corporate_domain)."""
    if not email or "@" not in email:
        return "", False
    domain = email.strip().lower().split("@", 1)[1]
    if not domain or domain in FREE_EMAIL_DOMAINS:
        return domain, False
    return domain, True


def normalise_pincode(pincode: str | None) -> str:
    if not pincode:
        return ""
    digits = re.sub(r"\D", "", str(pincode))
    return digits[:6] if len(digits) >= 6 else digits
