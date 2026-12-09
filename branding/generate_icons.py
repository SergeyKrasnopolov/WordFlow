"""Generate installable WordFlow icons from the selected artwork.
The original tile is cropped and compressed for the repository; no external image fetch."""
import argparse
import base64
import hashlib
import io
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
raw = base64.b64decode((ROOT / "branding/wordflow-icon.jpg.b64").read_text().strip(), validate=True)
assert hashlib.sha256(raw).hexdigest() == "5360189b27bfe19b015f40aa42f3489aa9c2f11e5323af30ee9e95036bc117ac"
src = Image.open(io.BytesIO(raw)).convert("RGB")
assert src.size == (256, 256)
L = Image.Resampling.LANCZOS
BG = (239, 242, 251)

def square(size, fraction=1.0):
    out = Image.new("RGB", (size, size), BG)
    n = round(size * fraction)
    out.paste(src.resize((n,n), L), ((size-n)//2, (size-n)//2))
    return out

def save(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="PNG", optimize=True)
    with Image.open(path) as check:
        assert check.size == image.size
        check.verify()

def web(directory):
    for size in (192,512):
        save(square(size), directory / f"icon-{size}.png")
    save(square(512,.82), directory / "icon-maskable-512.png")

def android(res):
    for density, factor in (("mdpi",1),("hdpi",1.5),("xhdpi",2),("xxhdpi",3),("xxxhdpi",4)):
        n=round(48*factor)
        image=square(n).convert("RGBA")
        for name, circle in (("ic_launcher",False),("ic_launcher_round",True)):
            mask=Image.new("L",(n*4,n*4),0)
            draw=ImageDraw.Draw(mask)
            if circle:
                draw.ellipse((0,0,n*4-1,n*4-1),fill=255)
            else:
                draw.rounded_rectangle((0,0,n*4-1,n*4-1),radius=round(n*4*.23),fill=255)
            result=image.copy()
            result.putalpha(mask.resize((n,n),L))
            save(result,res / f"mipmap-{density}" / f"{name}.png")
        # Android adaptive icon: 108dp layer, visible central 72dp.
        # Keep the W fully inside the safe zone for circle/squircle masks.
        layer=round(108*factor)
        fg=Image.new("RGBA",(layer,layer),(0,0,0,0))
        tile=round(72*factor)
        fg.paste(src.resize((tile,tile),L),((layer-tile)//2,(layer-tile)//2))
        save(fg,res / f"drawable-{density}" / "wordflow_launcher_foreground.png")
    xml='<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/wordflow_launcher_bg" />\n    <foreground android:drawable="@drawable/wordflow_launcher_foreground" />\n</adaptive-icon>\n'
    values=res / "values/wordflow_launcher.xml"
    values.parent.mkdir(parents=True,exist_ok=True)
    values.write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="wordflow_launcher_bg">#EFF2FB</color></resources>\n')
    for name in ("ic_launcher","ic_launcher_round"):
        target=res / "mipmap-anydpi-v26" / (name+".xml")
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text(xml)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--web",type=Path)
    p.add_argument("--android",type=Path)
    args=p.parse_args()
    if args.web: web(args.web)
    if args.android: android(args.android)
    if not (args.web or args.android): p.error("specify an output")
