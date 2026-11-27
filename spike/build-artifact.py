import re, sys, os
root = sys.argv[1]; out = sys.argv[2]
html = open(os.path.join(root, "pixi-spike.html"), encoding="utf-8-sig").read()
html = re.sub(r"<!doctype html>\s*<html[^>]*>", "", html, flags=re.I)
html = re.sub(r'<meta charset="utf-8">\s*<meta name="viewport"[^>]*>', "", html)
html = re.sub(r"<title>.*?</title>", "<title>Aftervolt Renderer Trial</title>", html)
css = open(os.path.join(root, "world.css"), encoding="utf-8-sig").read()
html = html.replace('<link rel="stylesheet" href="world.css">', "<style>\n" + css + "\n</style>")
def script(m):
    src = m.group(1)
    if src.endswith("pixi.min.js"):
        return '<script src="https://cdn.jsdelivr.net/npm/pixi.js@8.22.0/dist/pixi.min.js"></script>'
    code = open(os.path.join(root, src), encoding="utf-8-sig").read().replace("\r\n", "\n")
    assert "</script" not in code, src
    return "<script>\n" + code + "\n</script>"
html = re.sub(r'<script src="([^"]+)"></script>', script, html)
html = html.replace("</body>", "").replace("</html>", "")
open(out, "w", encoding="utf-8").write(html)
print(len(html) // 1024, "KB")
