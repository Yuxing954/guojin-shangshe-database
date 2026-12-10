"""Build the December 9 Choice dividend snapshot from the checked-in receipts."""
from pathlib import Path
import subprocess

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    subprocess.run(["node", "update/import-dividend-choice.cjs"], cwd=root, check=True)
