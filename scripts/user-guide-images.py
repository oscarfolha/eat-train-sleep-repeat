"""Copy user guide screenshots into docs/user-guide/images/, resized and compressed.

Usage: python scripts/user-guide-images.py <folder>
The folder is the unzipped CI `maestro` artifact, or ~/.maestro/tests locally.
Maestro saves `takeScreenshot` images under <run>/<flow>/takeScreenshot/; the
script picks those (not the step screenshots of failures). The newest run wins.
Needs Pillow (`pip install pillow`).

Screenshots are 1080 px wide on the CI emulator; the guide uses 540 px wide,
256-colour PNGs (about 60-120 KB each).
"""

import sys
from pathlib import Path

from PIL import Image

WIDTH = 540
OUT = Path(__file__).resolve().parent.parent / "docs" / "user-guide" / "images"


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    shots = {}
    for path in sorted(src.rglob("*.png")):  # run folders are dated: newest last
        if "takeScreenshot" in path.parts:
            shots[path.name] = path
    for path in shots.values():
        im = Image.open(path).convert("RGB")
        height = round(im.height * WIDTH / im.width)
        im = im.resize((WIDTH, height), Image.LANCZOS)
        im = im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        target = OUT / path.name
        im.save(target, optimize=True)
        print(f"{target.relative_to(OUT.parent.parent.parent)}  {target.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
