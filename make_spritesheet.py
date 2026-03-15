# /// script
# requires-python = ">=3.10"
# dependencies = ["Pillow"]
# ///
"""Create a spritesheet from images in a folder.

Usage:
    uv run make_spritesheet.py [folder] [--thumb-size 32] [--output spritesheet.png]
"""

import argparse
import math
import re
import sys
from pathlib import Path

from PIL import Image


def extract_index(filename: str) -> int:
    """Extract numeric index from filenames like 'img123-default.jpg'."""
    m = re.match(r"img(\d+)", filename)
    if m:
        return int(m.group(1))
    return -1


def main():
    parser = argparse.ArgumentParser(description="Create a spritesheet from a folder of images.")
    parser.add_argument("folder", nargs="?", default="only_drawings", help="Folder containing images")
    parser.add_argument("--thumb-size", type=int, default=32, help="Size of each thumbnail in px (square)")
    parser.add_argument("--output", default="spritesheet.png", help="Output filename")
    args = parser.parse_args()

    folder = Path(args.folder)
    thumb = args.thumb_size

    files = sorted(
        [f for f in folder.iterdir() if f.suffix.lower() in (".jpg", ".jpeg", ".png")],
        key=lambda f: extract_index(f.name),
    )

    n = len(files)
    if n == 0:
        print("No images found.", file=sys.stderr)
        sys.exit(1)

    cols = math.ceil(math.sqrt(n))
    rows = math.ceil(n / cols)

    print(f"{n} images, grid {cols}x{rows}, thumb {thumb}x{thumb}, output {cols * thumb}x{rows * thumb} px")

    sheet = Image.new("RGB", (cols * thumb, rows * thumb), color=(255, 255, 255))

    for i, f in enumerate(files):
        if i % 5000 == 0:
            print(f"  processing {i}/{n}...")
        try:
            img = Image.open(f)
            img.thumbnail((thumb, thumb))
            # center the (possibly non-square) thumbnail in its cell
            x = (i % cols) * thumb + (thumb - img.width) // 2
            y = (i // cols) * thumb + (thumb - img.height) // 2
            sheet.paste(img, (x, y))
        except Exception as e:
            print(f"  skipping {f.name}: {e}", file=sys.stderr)

    sheet.save(args.output)
    print(f"Saved {args.output} ({sheet.size[0]}x{sheet.size[1]})")


if __name__ == "__main__":
    main()
