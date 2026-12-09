"""Build a dependency-free HTML for direct double-click viewing."""
from pathlib import Path
import re
root = Path(__file__).resolve().parent
dist = root / 'dist'
js = []
for name in ('field.js', 'math.js', 'shaders.js', 'hand-input.js', 'hand-camera.js', 'words.js', 'handwriting.js', 'planted.js', 'capsule.js', 'opening.js', 'kids.js', 'ascii-mirror.js', 'idle.js', 'poster.js', 'sound.js', 'main.js'):
    source = (dist / 'src' / name).read_text()
    source = re.sub(r'^import .*?;\n', '', source, flags=re.M)
    source = re.sub(r'\bexport (?=(const|class|function|async)\b)', '', source)
    js.append(source)
html = (dist / 'index.html').read_text()
words = dist / 'data' / 'words.json'
if words.exists():
    # Embed the lifecycle data so the double-click HTML works without fetch().
    js.insert(0, 'window.__LIVING_WORDS__=' + words.read_text(encoding='utf-8').replace('</', '<\\/') + ';')
html = re.sub(r'<link rel="stylesheet" href="\./style\.css(?:\?[^"]*)?">',
              lambda _: '<style>' + (dist / 'style.css').read_text() + '</style>', html)
html = re.sub(r'<script type="module" src="\./src/main\.js(?:\?[^"]*)?"></script>',
              lambda _: '<script type="module">\n' + '\n'.join(js) + '\n</script>', html)
(root / 'Living-Language-Sand.html').write_text(html)
print('Built Living-Language-Sand.html')
