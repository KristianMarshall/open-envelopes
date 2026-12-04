# Side-by-side images of failing screenshots, for review before re-recording
# (AGENTS.md, "Rules for subagents"). Needs Python 3 with Pillow (installed
# on the dev machine; not a project dependency).
# Usage: python3 tests/scripts/side-by-side.py <test-results dir> <outdir>
# For each *-actual.png with an *-expected.png beside it, writes one image:
# expected | actual | diff, scaled to fit 2400px wide.
import sys, os, glob
from PIL import Image
root, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
for actual in sorted(glob.glob(os.path.join(root, "**", "*-actual.png"), recursive=True)):
    base = actual[: -len("-actual.png")]
    exp, diff = base + "-expected.png", base + "-diff.png"
    if not os.path.exists(exp):
        continue
    imgs = [Image.open(p).convert("RGB") for p in (exp, actual, diff) if os.path.exists(p)]
    h = max(i.height for i in imgs); w = sum(i.width for i in imgs) + 20 * (len(imgs) - 1)
    canvas = Image.new("RGB", (w, h), (255, 0, 255))
    x = 0
    for i in imgs:
        canvas.paste(i, (x, 0)); x += i.width + 20
    if w > 2400:
        canvas = canvas.resize((2400, int(h * 2400 / w)))
    name = os.path.relpath(base, root).replace(os.sep, "__")[-150:] + ".png"
    canvas.save(os.path.join(out, name))
    print(name)
