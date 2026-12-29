"""Build one offline HTML including the artwork, scripts, fonts and notices."""
import base64
from pathlib import Path
import re
import sys

base = Path(__file__).resolve().parents[1] / 'docs' / 'round'
out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('Avalon-Round.html')

def embed(match):
    prefix, name, suffix = match.groups()
    file = base / name
    kind = {'.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg'}[file.suffix]
    data = base64.b64encode(file.read_bytes()).decode('ascii')
    return f'{prefix}data:{kind};base64,{data}{suffix}'

html = (base / 'index.html').read_text()
html = re.sub(r'<link rel="stylesheet" href="([^"]+\.css)"\s*/?>',
              lambda m: '<style>' + (base / m[1]).read_text() + '</style>', html)
html, count = re.subn(r"""(src="|data-council="|url\(["'])([^"']+\.(?:webp|woff2|mp3))(["'])""", embed, html)
if count != 14:
    raise RuntimeError(f'Expected 10 images, 2 fonts and 2 soundtracks but embedded {count}')
html = re.sub(r'<script src="(.*?)"></script>',
              lambda m: '<script>\n' + (base / m[1]).read_text() + '\n</script>', html)
for file in sorted((base / 'fonts').glob('*OFL.txt')):
    html += f'\n<!-- {file.name}\n{file.read_text()} -->\n'
out.write_text(html)
print(out, out.stat().st_size)
