"""Offline QR and sharing checks. Requires Playwright, Pillow, zxing-cpp and Chromium."""
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import expect, sync_playwright
from zxingcpp import read_barcode


docs = Path(__file__).resolve().parents[1] / 'docs'
# Mount the actual dialog without connecting to a live game or sharing outside this test.
markup = (docs / 'index.html').read_text().split('<script')[0] + """
<script src="/online/qr.js"></script><script src="/online/invite.js"></script>
<script>
  Invite.open('ABCD23', (title, html, kind) => {
    const dialog = document.querySelector('dialog');
    dialog.dataset.kind = kind;
    document.querySelector('#heading').textContent = title;
    document.querySelector('#detail').innerHTML = html;
    dialog.showModal();
  }, msg => document.querySelector('#notice').textContent = msg);
</script></body></html>"""


def intercept(route):
    path = urlsplit(route.request.url).path
    if path == '/':
        route.fulfill(body=markup, content_type='text/html')
    elif (docs / path.lstrip('/')).is_file():
        route.fulfill(path=docs / path.lstrip('/'))
    else:
        route.fulfill(status=404)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page()
    page.route('**/*', intercept)
    for base, width, height, hint in [
        ('http://127.0.0.1:3000', 320, 568, 'เครื่องนี้'),
        ('http://192.168.1.9:3000', 844, 390, 'Wi-Fi'),
        ('https://' + 'a' * 32 + '--3000--preview.chatgpt.site', 390, 844, 'เจ้าของ'),
        ('https://example.invalid', 1366, 768, 'แชท'),
    ]:
        page.set_viewport_size(dict(width=width, height=height))
        page.goto(base + '/?other=test#unrelated')
        expect(page.locator('.invite-actions small')).to_contain_text(hint)
        url = base + '/?room=ABCD23'
        expect(page.locator('#inviteUrl')).to_have_value(url)
        result = read_barcode(Image.open(BytesIO(page.locator('#inviteQr').screenshot())))
        assert result and result.text == url
        assert page.locator('dialog').evaluate('d => d.scrollWidth <= d.clientWidth')
        # Both share APIs below are simulated. No external share or clipboard write takes place.
        page.evaluate("""() => {
            Object.defineProperty(navigator, 'share', {configurable:true, value:async d=>window.shared=d});
            Object.defineProperty(navigator, 'clipboard', {value:{writeText:async s=>window.copied=s}});
        }""")
        page.click('#shareLink')
        assert page.evaluate('window.shared.url') == url
        page.click('#copyLink')
        assert page.evaluate('window.copied') == url
        page.evaluate("""() => {
            Object.defineProperty(navigator, 'share', {value:undefined});
            navigator.clipboard.writeText = async () => { throw Error() };
            document.execCommand = () => false;
        }""")
        page.click('#shareLink')
        expect(page.locator('#inviteUrl')).to_be_visible()
        expect(page.locator('#notice')).to_contain_text('แตะค้าง')
    browser.close()
    print('QR decoding, invite URL, privacy notices, sharing and manual copy fallback OK')
