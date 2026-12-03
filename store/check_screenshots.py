"""Fail if any store screenshot is missing or has the wrong pixel size.

Reads the PNG header directly (no Pillow needed).
Usage: python3 store/check_screenshots.py <dir>
"""
import struct
import sys
from pathlib import Path

EXPECTED = {
    "ios-6.9": (1320, 2868),
    "ios-6.5": (1284, 2778),
    "ipad-13": (2064, 2752),
    "play-phone": (1080, 1920),
}
MIN_SHOTS = 4


def png_size(path: Path) -> tuple[int, int]:
    with path.open("rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path} is not a PNG")
    return struct.unpack(">II", head[16:24])


def main(root: Path) -> int:
    errors = []
    for folder, size in EXPECTED.items():
        shots = sorted((root / folder).glob("*.png"))
        if len(shots) < MIN_SHOTS:
            errors.append(f"{folder}: {len(shots)} screenshots, need at least {MIN_SHOTS}")
        for shot in shots:
            got = png_size(shot)
            status = "ok" if got == size else "WRONG"
            print(f"{status:5} {shot.relative_to(root)} {got[0]}x{got[1]}")
            if got != size:
                errors.append(f"{shot}: {got}, expected {size}")
    graphic = root / "play-feature-graphic.png"
    if graphic.exists():
        got = png_size(graphic)
        print(f"{'ok' if got == (1024, 500) else 'WRONG':5} {graphic.name} {got[0]}x{got[1]}")
        if got != (1024, 500):
            errors.append(f"feature graphic is {got}, expected (1024, 500)")
    for e in errors:
        print(f"::error::{e}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else "store-screenshots")))
