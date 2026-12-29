"""Build the standalone offline edition; no network or third-party build tools."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
ASSETS = SRC / "assets"

if len(sys.argv) == 3 and sys.argv[1] == "--extract-assets":
    prior = Path(sys.argv[2]).read_text(encoding="utf-8")
    scripts = re.findall(r"<script>(.*?)</script>", prior, re.S)
    engine = next(script for script in scripts if "The MIT License" in script and "ZeroStencilOp" in script)
    photos = re.search(r"const photos=(\[.*?\]),\$=q=>", prior, re.S)
    if not photos or photos[1].count("data:image/") != 8:
        raise SystemExit("Expected eight embedded campus photos in the previous edition")
    ASSETS.mkdir(exist_ok=True)
    (ASSETS / "three.min.js").write_text(engine, encoding="utf-8")
    (ASSETS / "photos.js").write_text("const photos=" + photos[1] + ";\n", encoding="utf-8")
elif len(sys.argv) != 1:
    raise SystemExit("Usage: python build.py [--extract-assets PATH_TO_PREVIOUS_HTML]")

def read(path):
    return (SRC / path).read_text(encoding="utf-8")

def safe_script(script):
    return re.sub(r"</script", lambda match: "<\\/" + match[0][2:], script, flags=re.I)

if len(sys.argv) == 1:
    html = read("shell.html")
    for token, content in {
        "STYLES": read("atlas.css"),
        "THREE": safe_script(read("assets/three.min.js")),
        "PHOTOS": safe_script(read("assets/photos.js")),
        "APP": safe_script("\n".join(read(name) for name in ("osm-data.js", "campus.js", "scene.js", "app.js"))),
    }.items():
        marker = f"<!-- {token} -->"
        if html.count(marker) != 1:
            raise SystemExit(f"Incorrect template marker: {marker}")
        html = html.replace(marker, content)
    output = ROOT / "index.html"
    output.write_text(html, encoding="utf-8", newline="\n")
    print(f"{output.name}: {output.stat().st_size:,} bytes")
