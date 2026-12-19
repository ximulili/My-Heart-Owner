"""Inline a built Heart preview. Its storage is separate from the running app."""
import re
import sys
from pathlib import Path

dist = Path(__file__).resolve().parents[1] / 'dist'
target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('Heart-V1.html')
html = (dist / 'index.html').read_text()
def script(match):
    js = (dist / match[1].removeprefix('./')).read_text()
    js = js.replace('</script', '<\\/script').replace('HeartV2', 'HeartV2ArtPreview')
    return '<script type="module">' + js + '</script>'
def style(match):
    css = (dist / match[1].removeprefix('./')).read_text()
    return '<style>' + css + '</style>'
html = re.sub(r'<script type="module"[^>]*src="([^"]+)"[^>]*></script>',script,html)
html = re.sub(r'<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>',style,html)
target.write_text(html)
