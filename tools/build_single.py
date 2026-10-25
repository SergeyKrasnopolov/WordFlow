#!/usr/bin/env python3
"""Build one self-contained HTML file (CSS/JS inlined, audio as data: URIs).
Used for previews that cannot load sibling files, e.g. a published Claude artifact.
Usage: python3 tools/build_single.py out.html
"""
import base64, os, re, sys, json
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
rd = lambda p: open(os.path.join(root, p), encoding="utf-8").read()

def audio(m):
    raw = open(os.path.join(root, "audio", m.group(1)), "rb").read()
    return '"data:audio/mpeg;base64,' + base64.b64encode(raw).decode() + '"'

html = rd("index.html")
html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + rd("style.css") + "</style>")
data = re.sub(r'"audio/([\w.-]+\.mp3)"', audio, rd("data.js"))
html = html.replace('<script src="data.js"></script>', "<script>\n" + data + "</script>")
app = re.sub(r'"images/([\w.-]+\.svg)"', lambda m: '"data:image/svg+xml;base64,' + base64.b64encode(rd('images/'+m.group(1)).encode()).decode() + '"', rd("app.js"))
html = html.replace('<script src="app.js"></script>', "<script>\n" + app + "</script>")
for name in ("vendor/ts-fsrs.js", "study.js", "storage.js", "audio-player.js", "import-store.js"):
    html = html.replace('<script src="'+name+'"></script>', "<script>\n" + rd(name) + "</script>")
for name in ('audio-clips.js','audio-male-clips.js'):
    clips=re.sub(r'"audio/([\w./-]+\.mp3)"', audio, rd(name))
    html=html.replace('<script src="'+name+'"></script>', '<script>\n'+clips+'</script>')
# APKG dependencies are bundled but initialized only when the import dialog is used.
bundles = {name: rd(name) for name in ("anki-import.js", "import-ui.js", "vendor/jszip.min.js", "vendor/sql-asm.js")}
bundles["app.js"] = app
payload = json.dumps(bundles, ensure_ascii=True).replace("<", "\\u003c")
html = html.replace('<script src="bootstrap.js"></script>', '<script>window.WF_BUNDLED_SCRIPTS=' + payload + ';\n' + rd("bootstrap.js") + '</script>')
open(sys.argv[1] if len(sys.argv) > 1 else "single.html", "w", encoding="utf-8").write(html)

