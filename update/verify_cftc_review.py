"""Validate a saved CFTC combined gold receipt against the source-review record."""
from __future__ import annotations

import argparse
from datetime import date, datetime
from decimal import Decimal
import hashlib
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


def verify(review_path: Path, root: Path) -> dict:
    review = json.loads(review_path.read_bytes())
    url = urlsplit(review["url"])
    query = parse_qs(url.query)
    if (url.scheme, url.netloc, url.path) != (
        "https", "publicreporting.cftc.gov", "/resource/kh3c-gbw2.json"
    ) or query.get("cftc_contract_market_code") != ["088691"]:
        raise ValueError("Expected the CFTC disaggregated futures and options combined gold source")

    evidence = (root / review["evidence"]).resolve()
    if not evidence.is_relative_to((root / "docs/reviews/evidence").resolve()):
        raise ValueError("Evidence path is outside the review evidence directory")
    payload = evidence.read_bytes()
    if hashlib.sha256(payload).hexdigest() != review["sha256"]:
        raise ValueError("Receipt SHA-256 mismatch")
    weekly = {}
    for row in json.loads(payload):
        if (row["cftc_contract_market_code"] != "088691" or
                row["contract_units"] != "(CONTRACTS OF 100 TROY OUNCES)"):
            raise ValueError("Unexpected contract or unit")
        period = datetime.fromisoformat(row["report_date_as_yyyy_mm_dd"]).date().isoformat()
        if period in weekly:
            raise ValueError("Duplicate report date")
        counts = [str(row[k]) for k in ("m_money_positions_long_all", "m_money_positions_short_all")]
        if not all(n.isascii() and n.isdecimal() for n in counts):
            raise ValueError("Positions must be nonnegative whole contracts")
        long, short = map(int, counts)
        net = long - short
        weekly[period] = (long, short, net, Decimal(net) * Decimal("0.00311034768"))
    for key in ("historicalCrossCheck", "currentCandidate"):
        point = review[key]
        actual = weekly[date.fromisoformat(point["asOf"]).isoformat()]
        if actual != (point["longContracts"], point["shortContracts"], point["netContracts"], Decimal(point["tonnes"])):
            raise ValueError(f"{key} does not match the receipt")
    candidate = review["currentCandidate"]
    if candidate["asOf"] != max(weekly):
        raise ValueError("Candidate is not the latest observation in the receipt")
    benchmark = review["historicalCrossCheck"]
    if abs(weekly[benchmark["asOf"]][3] - Decimal(str(review["publishedWgcTonnes"]))) > Decimal("0.5"):
        raise ValueError("Historical comparison exceeds WGC display precision")
    return {"verifiedWeeks": len(weekly), "asOf": candidate["asOf"],
            "netContracts": candidate["netContracts"], "tonnes": candidate["tonnes"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("review", type=Path)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    print(json.dumps(verify(args.review, args.root)))
