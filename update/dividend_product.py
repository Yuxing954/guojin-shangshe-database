"""Import dated Wind MCP receipts for the dividend tracking publication."""
from pathlib import Path
import subprocess
import sys

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: dividend_product.py WIND_RECEIPT_DIRECTORY (2026-12-09 release)")
    root = Path(__file__).resolve().parents[1]
    subprocess.run(["node", str(root / "update/import-dividend-wind.cjs"),
                    str(Path(sys.argv[1]).resolve())], cwd=root, check=True)
