"""Copy user guide screenshots into docs/user-guide/images/, resized and compressed.

Usage: python scripts/user-guide-images.py <folder with Maestro screenshots>
(the `screenshots/` folder of the CI `maestro` artifact, or your local one).
Needs Pillow (`pip install pillow`).

Screenshots are 1080 px wide on the CI emulator; the guide uses 540 px wide,
256-colour PNGs (about 60-120 KB each). Every PNG in the folder is converted.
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
    for path in sorted(src.glob("*.png")):
        im = Image.open(path).convert("RGB")
        height = round(im.height * WIDTH / im.width)
        im = im.resize((WIDTH, height), Image.LANCZOS)
        im = im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        target = OUT / path.name
        im.save(target, optimize=True)
        print(f"{target.relative_to(OUT.parent.parent.parent)}  {target.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
