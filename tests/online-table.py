"""Exercise an animated ten-seat room with one UI, nine API peers and all special roles."""
import sys
import uuid
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000').rstrip('/')
names = ['อรุณ', 'ขุนเขา', 'เรน', 'แสงเหนือ', 'โอลีฟ', 'ข้าวหอม', 'คิม', 'ริน', 'เปรม', 'ไอริส']
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width': 1366, 'height': 820})
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.goto(base)
    page.click('#start')
    page.click('#create')
    page.fill('#name', names[0])
    page.click('#entry [data-capacity="10"]')
    page.click('#enter')
    code = page.locator('#roomCode').inner_text()
    peers = []

    def send(client, path, ticket='', **body):
        r = client.post(base + '/api/' + path, headers={'X-Seat': ticket}, data={'code': code, **body})
        assert r.ok, (r.status, r.json())
        return r.json()

    def action(seat, kind, **data):
        client, ticket = peers[seat - 1]
        info = send(client, 'sync', ticket)['state']
        return send(client, 'command', ticket, epoch=info['epoch'], step=(info['game'] or {}).get('step'),
                    type=kind, requestId=str(uuid.uuid4()), **data)['state']

    for name in names[1:]:
        client = pw.request.new_context()
        send(client, 'profile')
        joined = send(client, 'join', name=name)
        peers.append((client, joined['ticket']))
    expect(page.locator('.guest')).to_have_count(10)
    for name in ['mordred', 'oberon', 'morgana', 'percival']:
        with page.expect_response('**/api/command'):
            page.check(f'.extras input[value="{name}"]')
    for i in range(1, 10):
        action(i, 'ready', ready=True)
    assert len(page.locator('.extras input:checked').all()) == 4
    page.click('#begin')
    page.click('[data-pick="9"]')
    for i in range(1, 10):
        action(i, 'pick', card=i-1)
    page.click('#showRole')
    page.click('#ack')
    for i in range(1, 10):
        action(i, 'ack')
    page.wait_for_selector('button.bt-seat')
    for width, height in [(320, 568), (390, 844), (844, 390), (1366, 820)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.wait_for_timeout(170)
        assert page.evaluate('document.documentElement.scrollWidth') == width
        assert page.locator('.bt-seat').count() == 10
    page.locator('.bt-purse').drag_to(page.locator('[data-seat="0"]'))
    expect(page.locator('[data-seat="0"]')).to_have_attribute('aria-pressed', 'true')
    for i in (1, 2):
        page.click(f'.bt-seat[data-seat="{i}"]')
    page.wait_for_timeout(600)
    page.click('#propose')
    page.wait_for_selector('#yes')
    page.click('#yes')
    for i in range(1, 10):
        action(i, 'vote', yes=i > 2)
    page.wait_for_selector('#offer')
    page.click('#offer')
    page.click('#bless')
    expect(page.locator('#turn h1')).to_have_text('ส่งไพ่แล้ว')
    action(1, 'card', card='bless')
    result = action(2, 'card', card='bless')
    assert result['game']['missions'][0]['success']
    expect(page.locator('#recap')).to_contain_text('ด่าน 1 · สำเร็จ')
    assert not errors, errors
    print("10 seats, four extra roles, animated drag, vote, anonymous quest and mobile widths OK")
    browser.close()
