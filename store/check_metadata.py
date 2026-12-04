"""Check store listing text against App Store / Google Play limits.

Counts characters (not bytes) the way both consoles do for plain text.
Usage: python3 store/check_metadata.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "fastlane" / "metadata"
LIMITS = {
    "ios/en-US/name.txt": 30,
    "ios/en-US/subtitle.txt": 30,
    "ios/en-US/promotional_text.txt": 170,
    "ios/en-US/description.txt": 4000,
    "ios/en-US/keywords.txt": 100,
    "ios/en-US/release_notes.txt": 4000,
    "android/en-US/title.txt": 30,
    "android/en-US/short_description.txt": 80,
    "android/en-US/full_description.txt": 4000,
    "android/en-US/changelogs/default.txt": 500,
}
BANNED = re.compile(r"\b(unlock\w*|elevat\w*|game[- ]?changer|seamless\w*|leverag\w*|delv\w*)\b", re.I)


def main() -> int:
    errors = []
    for rel, limit in LIMITS.items():
        path = ROOT / rel
        if not path.exists():
            errors.append(f"missing {rel}")
            continue
        text = path.read_text(encoding="utf-8")
        n = len(text)
        print(f"{n:5}/{limit:<5} {rel}")
        if n == 0 or n > limit:
            errors.append(f"{rel}: {n} characters (limit {limit})")
        if BANNED.search(text):
            errors.append(f"{rel}: contains a banned buzzword: {BANNED.search(text).group(0)}")
    keywords = (ROOT / "ios/en-US/keywords.txt").read_text(encoding="utf-8")
    if ", " in keywords or keywords != keywords.strip():
        errors.append("keywords.txt: no spaces after commas, no surrounding whitespace")
    for e in errors:
        print(f"::error::{e}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
