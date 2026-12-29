"""Play a complete online game in five independent browsers and one shared display."""
import re
import sys

from playwright.sync_api import expect, sync_playwright


base_url = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000').rstrip('/')
timeout = 20_000


def enter(page, action, name=None, code=None):
    page.goto(base_url + '/', wait_until='domcontentloaded')
    page.click('#' + action)
    if code:
        assert not page.locator('#entry #name').count()
        page.fill('#entry #code', code.lower())
        if action == 'join':
            page.click('#entry #enter')
            expect(page.locator('.invited')).to_contain_text(code)
    if name:
        page.fill('#entry #name', name)
        assert not page.locator('#entry #code').count()
    if action == 'create':
        page.click('#appearance [data-delta="1"]')
        expect(page.locator('#appearance')).to_contain_text('เวสเปอร์')
    with page.expect_response('**/api/' + action) as entry:
        page.click('#entry #enter')
    assert entry.value.ok, (action, entry.value.status)
    state = entry.value.json()['state']
    expect(page.locator('#roomCode')).to_have_text(state['code'])
    return state


def command(page, selector, kind):
    with page.expect_response('**/api/command') as reply:
        page.click(selector)
    response = reply.value
    assert response.request.post_data_json['type'] == kind, kind
    assert response.ok, (kind, response.status)
    if kind == 'leave':
        assert response.json()['left'] is True
        return
    return response.json()['state']


def inspect_public(replies):
    # Inspect actual HTTP replies, including intermediate polls during secret actions.
    phases = set()
    for response in replies:
        assert response.url.endswith('/api/watch'), response.url
        assert response.ok, response.status
        payload = response.json()
        assert 'ticket' not in payload and 'profile' not in payload
        state = payload['state']
        assert state['me'] is None and len(state['players']) == 5
        for player in state['players']:
            assert set(player) <= {'name', 'avatar', 'ready', 'online'}
        game = state['game']
        if not game:
            continue
        phases.add(game['phase'])
        assert not {'private', 'role', 'players', 'cards', 'pending', 'targets', 'votes'} & game.keys()
        assert all(h['open'] and len(h['votes']) == 5 for h in game['history'])
        assert all(set(m) <= {'leader', 'team', 'curses', 'success'} for m in game['missions'])
        if game['phase'] != 'finish':
            assert 'roles' not in game and 'mark' not in game and game['outcome'] is None
    assert phases == {'draw', 'deal', 'nominate', 'vote', 'ritual', 'mark', 'finish'}, phases


def play(browser):
    errors = []

    def new_page(mobile):
        viewport = dict(width=390, height=844) if mobile else dict(width=1366, height=820)
        page = browser.new_page(viewport=viewport, has_touch=mobile, is_mobile=mobile,
                                reduced_motion='reduce')
        page.set_default_timeout(timeout)
        page.on('pageerror', lambda error: errors.append(str(error)))
        return page

    players = [new_page(i % 2 == 0) for i in range(5)]
    monitor = new_page(False)
    replies = []
    monitor.on('response', lambda r: replies.append(r)
               if '/api/' in r.url and not r.url.endswith('/api/profile') else None)

    def phase(expected):
        for page in [monitor, *players]:
            expect(page.locator('#game')).to_have_attribute('data-phase', expected)
        assert not errors, errors
        assert not monitor.locator('#showRole, #propose, #yes, #offer, #bless, #finalAction, '
                                   '#guess, [data-target]').count()

    room = enter(players[0], 'create', 'ผู้เล่น 1')
    assert room['players'][0]['avatar'] == 3
    code = room['code']
    assert room['me'] == room['host'] == 0 and re.fullmatch('[A-Z2-9]{6}', code)
    for i, page in enumerate(players[1:], 1):
        if i == 1:
            page.goto(base_url + '/?room=' + code)
            expect(page.locator('.invited')).to_contain_text(code)
            page.fill('#name','   ')
            page.click('#enter')
            expect(page.locator('#entry')).to_be_visible()
            page.fill('#name','ผู้เล่น 2')
            page.click('#enter')
            expect(page.locator('#roomCode')).to_have_text(code)
        else:
            assert enter(page, 'join', f'ผู้เล่น {i+1}', code)['me'] == i
        command(page, '#ready', 'ready')
    assert enter(monitor, 'watch', code=code)['me'] is None
    players[0].click('#chat')
    players[0].fill('#message', '<b>ข้อความในห้อง</b>')
    command(players[0], '#chatForm button', 'chat')
    players[0].click('#close')
    monitor.click('#chat')
    expect(monitor.locator('#messages')).to_contain_text('<b>ข้อความในห้อง</b>')
    assert not monitor.locator('#chatForm').count()
    monitor.click('#close')
    command(players[0], '#begin', 'start')
    phase('draw')
    seats = []
    for i, page in enumerate(players):
        assert not page.locator('#role, #showRole').count()
        state = command(page, f'[data-pick="{4-i}"]', 'pick')
        seats.append(state['me'])
        if i<4:
            assert state['game']['private']=={'pick':4-i}
        if i==0:
            page.reload()
            expect(page.locator('.mine')).to_have_count(1)
            assert not page.locator('[data-pick]:enabled').count()
    phase('deal')
    assert sorted(seats) == list(range(5)) and seats[0] != 0
    by_seat = {seat: players[i] for i, seat in enumerate(seats)}

    roles = []
    for i, page in enumerate(players):
        page.click('#showRole')
        state = command(page, 'dialog #ack', 'ack')
        assert state['me'] == seats[i] and 'roles' not in state['game']
        roles.append(state['game']['private']['role'])
        if i == 0:
            expect(monitor.locator('#responses')).to_contain_text('รับทราบแล้ว 1 จาก 5')
            expect(page.locator('.cue')).to_have_text('รอเพื่อน')
    assert sorted(roles) == ['assassin', 'knight', 'knight', 'mage', 'shadow']

    for number, size in enumerate([2, 3, 2]):
        phase('nominate')
        leader = by_seat[number]
        for seat in range(size):
            leader.click(f'button.bt-seat[data-seat="{seat}"]')
        expect(leader.locator('.company [data-recall]')).to_have_count(size)
        if number == 0:
            leader.click('[data-recall="0"]')
            expect(leader.locator('#propose')).to_be_disabled()
            leader.click('button.bt-seat[data-seat="0"]')
        command(leader, '#propose', 'propose')
        phase('vote')
        for i, page in enumerate(players):
            state = command(page, '#yes', 'vote')
            if number == i == 0:
                expect(monitor.locator('#responses')).to_contain_text('ลงมติแล้ว 1 จาก 5')
                expect(players[1].locator('#responses .full')).to_have_count(1)
                expect(players[1].locator('.cue')).to_have_text('ตาคุณ')
                expect(monitor.locator('.company .miniature')).to_have_count(2)
                assert not monitor.locator('.bt-ballot').count()
                # An interrupted voter keeps their seat, clues and sealed vote.
                before = state['game']['private']
                assert before['submitted'] and before['role'] == roles[0]
                # A failed first sync after reload should retry without a new guest account.
                page.route('**/api/sync', lambda route: route.abort(), times=1)
                page.reload(wait_until='domcontentloaded')
                expect(page.locator('#network')).to_be_visible()
                expect(page.locator('#game')).to_have_attribute('data-phase', 'vote')
                restored = page.wait_for_event('response', predicate=lambda r: r.url.endswith('/api/sync'))
                after = restored.json()['state']
                assert after['me'] == seats[0] and after['game']['private'] == before
                assert after['game']['history'] == []
        phase('ritual')
        if number == 0:
            monitor.click('#mapOpen')
            expect(monitor.locator('#atlas')).to_be_visible()
            monitor.click('#close')
        for i, page in enumerate(players):
            assert not page.locator('#bless, #curse').count()
            assert page.locator('#offer').count() == int(seats[i] < size)
        for seat in range(size):
            page = by_seat[seat]
            i = players.index(page)
            page.click('#offer')
            assert page.locator('#curse').count() == int(roles[i] in ('shadow', 'assassin'))
            if number == 0 and seat == 0:
                page.evaluate("window.dispatchEvent(new Event('pagehide'))")
                assert not page.locator('#bless, #curse').count()
                page.click('#offer')
            command(page, '#bless', 'card')
            if number == seat == 0:
                expect(monitor.locator('#responses')).to_contain_text('ส่งไพ่แล้ว 1 จาก 2')
                expect(monitor.locator('.bt-cup')).to_have_attribute('data-sealed', '1')

    phase('mark')
    for i, page in enumerate(players):
        assert not page.locator('[data-target], #guess').count()
        page.click('#finalAction')
        if roles[i] != 'assassin':
            assert not page.locator('[data-target]:visible, #guess:visible').count()
    assassin = players[roles.index('assassin')]
    assassin.click(f'button[data-target="{seats[roles.index("mage")]}"]')
    result = command(assassin, '#guess', 'guess')['game']
    assert result['outcome'] == 'assassination'
    assert result['roles'] == [roles[seats.index(seat)] for seat in range(5)]
    phase('finish')
    inspect_public(replies)
    for page in players:
        assert not page.locator('dialog[open]').count()
        expect(page.locator('.reward')).to_contain_text('บราม')
    assert not monitor.locator('.reward').count()
    command(players[1], '#returnRoom', 'return')
    expect(players[0].locator('#roomCode')).to_have_text(code)
    players[0].click('#leave')
    command(players[0], '#confirmLeave', 'leave')
    players[0].click('#missions')
    expect(players[0].locator('[data-hero="1"] small')).to_have_text('ปลดล็อกแล้ว')
    players[0].click('[data-hero="1"]')
    players[0].click('.ward-action')
    assert not players[0].locator('[data-tint]').count()
    with players[0].expect_response('**/api/equip') as response:
        players[0].click('.ward-action')
    assert response.value.json()['profile']['avatar'] == 1
    players[0].reload()
    expect(players[0].locator('#profile')).to_contain_text('บราม')
    players[0].click('#dress')
    expect(players[0].locator('[data-hero="1"]')).to_have_attribute('aria-pressed', 'true')
    players[0].click('[data-hero="12"]')
    expect(players[0].locator('.ward-action')).to_be_disabled()
    print('Five independent players, monitor privacy, reload after vote and final guess OK')


with sync_playwright() as pw:
    expect.set_options(timeout=timeout)
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=[
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ])
    try:
        play(browser)
    finally:
        browser.close()
