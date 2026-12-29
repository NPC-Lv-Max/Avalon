"""Play complete offline games with real gestures and controlled bot decisions."""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright
from round_helpers import stack_card

source = Path(sys.argv[1] if len(sys.argv) > 1 else 'Avalon-Round.html')
url = 'http://localhost/round.html'


def run(browser, count, role, sizes, *, mobile=False, animate=False, curses=(), deadlock=False, miss=False):
    width, height = (375, 812) if mobile else (1366, 810)
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=mobile,
                            is_mobile=mobile, reduced_motion='no-preference' if animate else 'reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)
    page.route('**/*', lambda r: r.fulfill(path=source) if r.request.url == url else r.abort())
    page.goto(url, timeout=60000)
    assert page.evaluate("""async () => {
        await document.fonts.load('500 16px Text', 'ก');
        await document.fonts.load('700 26px Ink', 'ก');
        await document.fonts.ready;
        return [...document.fonts].every(f => f.status === 'loaded') &&
          getComputedStyle(document.querySelector('#ensemble .bt-actor'),'::after').backgroundImage.includes('data:image/webp');
    }""")
    touch = page.context.new_cdp_session(page)
    tap = page.tap if mobile else page.click

    def state(phase):
        page.wait_for_function("phase => game.phase === phase && !busy", arg=phase)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), phase
        assert not errors, errors

    def pos(selector):
        box = page.locator(selector).first.bounding_box()
        return (box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)

    def drag(selector, target):
        x, y = pos(selector)
        u, v = pos(target) if isinstance(target, str) else target
        if mobile:
            def event(kind, a, b):
                points = [] if kind == 'touchEnd' else [dict(x=a, y=b)]
                touch.send('Input.dispatchTouchEvent', dict(type=kind, touchPoints=points))
            event('touchStart', x, y)
            for step in range(1, 7):
                event('touchMove', x + (u-x) * step / 6, y + (v-y) * step / 6)
            event('touchEnd', u, v)
        else:
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(u, v, steps=7)
            page.mouse.up()

    state('intro')
    tap('#guide')
    assert page.locator('.instruction').count() > 0
    tap('#understood')
    tap(f'[data-count-choice="{count}"]')
    assert not page.locator('#choose, #settings').count()
    stack_card(page, role, count - 1)
    tap('#sound')
    tap('#sound')
    tap('#next')
    state('deal')
    assert not page.locator('#countPicker, #extras, #mycard, #private:visible').count()
    assert page.locator('[data-pick]').count() == count
    assert page.evaluate('game.players.every(role => role === null)')
    tap(f'[data-pick="{count-1}"]')
    state('flip')
    x, y = pos('#mycard')
    drag('#mycard', (x + 80, y))
    state('role')
    players = page.evaluate('game.players')
    assert len(players) == count and players[0] == role, players
    tap('#next')
    state('nominate')
    assert page.evaluate('game.team') == []
    assert page.locator('.token').count() == sizes[0]
    tap('#private')
    if role == 'mage':
        # In the default deck, the mage sees every traitor and no other bot.
        private_text = page.locator('#detail').inner_text()
        names = page.evaluate('count => Seating.practice(count).names', count)
        for name, player in zip(names[1:], players[1:]):
            assert (name in private_text) == (player in ('assassin', 'shadow')), name
    tap('#close')
    drag('.token', '.seat:nth-child(2) .socket')
    page.wait_for_function('game.team.includes(1) && !busy')
    assert page.locator('.token').count() == sizes[0] - 1
    tap('[data-return="1"]')
    page.wait_for_function('game.team.length === 0 && !busy')

    # The human leader can stay home. Later bot-led parties include the human.
    start = 1 if role == 'mage' else 0
    for i in range(start, start + sizes[0]):
        drag('.token', f'.seat:nth-child({i+1}) .socket')
        page.wait_for_function('i => game.team.includes(i) && !busy', arg=i)
    assert page.locator('.token').count() == 0
    tap('#next')
    state('vote')

    # Keep the random deal. Control only bot choices for reproducible outcomes.
    page.evaluate("""deadlock => {
        CouncilAI.ballot = (g, yes) => g.players.map((_, i) =>
            i === 0 ? yes : !deadlock || i <= g.players.length / 2);
        CouncilAI.propose = (g, n) => Array.from({length: n}, (_, i) => i);
        CouncilAI.contribute = (g, i) => {
            if (i === 0 || !g.team.includes(i)) throw Error('Unexpected bot contributor');
            return 'bless';
        };
    }""", deadlock)
    if deadlock:
        for attempt in range(5):
            assert page.evaluate('game.leader') == attempt
            tap('#no')
            state('verdict')
            assert page.evaluate('game.votes.filter(Boolean).length') == count // 2
            assert page.evaluate('game.rejections') == attempt + 1
            assert page.evaluate('game.missions.length') == 0
            if attempt < 4:
                drag('.blade', f'.seat:nth-child({attempt+2}) .socket')
                state('vote')
        tap('#next')
        state('finish')
        assert page.evaluate('game.outcome') == 'deadlock'
        assert page.evaluate('game.mark') is None

    for quest, size in enumerate(sizes if not deadlock else [], 1):
        state('vote')
        assert page.evaluate('game.leader') == quest - 1
        assert page.evaluate('game.players') == players
        assert page.evaluate('game.team.length') == size
        assert page.evaluate('game.requiredSize') == size
        assert page.evaluate('game.requiredCurses') == 1
        assert page.locator('#disclose').count() == 0
        if quest == 1 and page.locator('#recall').is_visible():
            tap('#recall')
            assert page.locator('dialog .speech').count() == 2
            tap('#close')
        assert page.locator('#vision').count() == 0
        drag('#yes', '#stage')
        state('verdict')
        assert page.evaluate('game.history.length') == quest
        assert page.locator('[data-mark]').count() == 0
        if quest == 1:
            tap('#log')
            assert 'เห็นชอบ' in page.locator('dialog').inner_text()
            tap('#close')
        tap('#next')
        state('ritual')
        assert page.evaluate('game.mark === null && game.outcome === null')
        assert page.locator('[data-mark]').count() == 0

        if role == 'mage' and quest == 1:
            assert not page.evaluate('game.team.includes(0)')
            assert page.locator('#bless, #curse').count() == 0
            tap('#next')
        else:
            assert page.evaluate('game.team.includes(0)')
            assert page.locator('#curse').count() == int(role in ('shadow', 'assassin'))
            command = '#curse' if quest in curses else '#bless'
            if quest == 1:
                drag(command, (30, 100))
                state('ritual')
            drag(command, '.cup')
        state('reveal')
        assert page.locator('#center .card').count() == size
        tap('#center .card:last-child')
        page.wait_for_function('game.opened === 1 && !busy')
        assert page.evaluate("""document.querySelector('#center .card:last-child').getAttribute('aria-label')
            === (game.cards.at(-1) === 'curse' ? 'ล้มเหลว' : 'สำเร็จ')""")
        for opened in range(2, size + 1):
            tap('#next')
            if opened < size:
                page.wait_for_function('n => game.opened === n && !busy', arg=opened)
        end = quest == len(sizes)
        guess = end and len(curses) < 3
        state('mark' if guess else 'finish' if end else 'result')
        assert page.evaluate('game.missions.length') == quest
        assert page.evaluate('game.missions.at(-1).curses') == int(quest in curses)
        expected = quest not in curses
        assert page.evaluate('game.missions.at(-1).success') == expected
        if guess:
            assert page.evaluate('game.mark === null && game.outcome === null && R.score(game).good === 3')
            assert page.locator('#disclose, #center .card').count() == 0
            assert page.locator('#center .blade').is_visible()
            if role == 'assassin':
                assert page.locator('#next').is_disabled()
                choices = page.eval_on_selector_all('[data-mark]', 'els => els.map(e => +e.dataset.mark)')
                assert set(choices) == {i for i, r in enumerate(players) if r in ('mage', 'knight')}
                target = players.index('knight' if miss else 'mage')
                # Changing the draft choice does not use the one allowed guess.
                tap(f'[data-mark="{next(i for i in choices if i != target)}"]')
                tap(f'[data-mark="{target}"]')
                assert page.evaluate('game.mark === null && game.outcome === null')
                assert page.locator('[data-mark][aria-pressed=true]').count() == 1
            else:
                assert page.locator('[data-mark]').count() == 0
            tap('#next')
            state('finish')
            assert page.evaluate('game.mark !== null && game.turn === "finished"')
            if role == 'assassin':
                assert page.evaluate('game.mark') == target
            assert page.locator('[data-mark]').count() == 0
        elif end:
            assert page.evaluate('game.mark') is None
        if quest < len(sizes):
            assert page.evaluate('game.outcome') is None
            assert page.locator('#disclose').count() == 0
            tap('#next')

    if not deadlock:
        outcome = page.evaluate('game.outcome')
        if role == 'assassin':
            assert outcome == ('escaped' if miss else 'assassination')
        elif len(sizes) == 3 and len(curses) == 3:
            assert outcome == 'sabotage'
        else:
            assert outcome in ('assassination', 'escaped')
        tap('#disclose')
        assert page.locator('.identity .card').count() == count
        assert page.locator('.identity.traitor').count() == sum(
            player in ('shadow', 'assassin') for player in players)
        tap('#close')
    tap('#next')
    state('intro')
    assert page.evaluate('game.missions.length === 0 && game.history.length === 0 && game.mark === null')
    assert not page.locator('.flight').count()
    print(width, count, role, 'OK')
    page.close()


def private_views(browser):
    """Exercise the actual optional deck controls and each private message."""
    page = browser.new_page(viewport=dict(width=390, height=844), reduced_motion='reduce')
    page.route('**/*', lambda r: r.fulfill(path=source) if r.request.url == url else r.abort())
    page.goto(url, timeout=60000)
    page.click('[data-count-choice="10"]')
    page.locator('#extras summary').click()
    for option in page.locator('.option input').all():
        option.check()
    names = page.evaluate('Seating.practice(10).names')
    for role, visible in {
        'mage': {'assassin', 'morgana', 'oberon'},
        'percival': {'mage', 'morgana'},
        'mordred': {'assassin', 'morgana'},
        'morgana': {'assassin', 'mordred'},
        'assassin': {'mordred', 'morgana'},
        'oberon': set(),
        'knight': set(),
    }.items():
        stack_card(page, role, 3)
        page.click('#next')
        page.click('[data-pick="3"]')
        page.click('#mycard')
        page.wait_for_function("game.phase === 'role' && !busy")
        players = page.evaluate('game.players')
        assert players[0] == role
        page.click('#private')
        text = page.locator('#detail').inner_text()
        for name, bot in zip(names[1:], players[1:]):
            assert (name in text) == (bot in visible), (role, bot, name, text)
        page.click('#close')
        page.click('#exitPractice')
        page.click('#restart')
    page.click('[data-count-choice="5"]')
    page.locator('#extras summary').click()
    assert page.locator('.option input:disabled').count() == 2
    assert page.locator('.option input:checked').count() == 2
    page.close()
    print('Private clues for the full optional deck and switching back to five seats OK')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    run(browser, 5, 'assassin', [2, 3, 2], mobile=True, animate=True)
    run(browser, 9, 'assassin', [3, 4, 4, 5], mobile=True, curses=(3,), miss=True)
    run(browser, 7, 'mage', [2, 3, 3])
    run(browser, 6, 'knight', [2], mobile=True, deadlock=True)
    run(browser, 10, 'shadow', [3, 4, 4, 5, 5], mobile=True, curses=(1, 4))
    run(browser, 8, 'shadow', [3, 4, 4], curses=(1, 2, 3))
    private_views(browser)
    browser.close()
