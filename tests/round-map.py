"""Exercise the offline quest map with real game transitions and repeatable bot choices."""
from pathlib import Path
import re
import sys

from playwright.sync_api import sync_playwright
from round_helpers import stack_card


source = Path(sys.argv[1] if len(sys.argv) > 1 else 'Avalon-Round.html')
url = 'http://localhost/round.html'


def check(page):
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.set_default_timeout(8000)
    page.route('**/*', lambda r: r.fulfill(path=source) if r.request.url == url else r.abort())
    page.goto(url, timeout=60000)
    page.evaluate("""() => {
        CouncilAI.ballot = (g, yes) => g.players.map(() => yes);
        CouncilAI.propose = (g, n) => Array.from({length: n}, (_, i) => i);
        CouncilAI.contribute = () => 'bless';
    }""")

    def step(selector, phase):
        page.tap(selector)
        page.wait_for_function('key => game.phase === key && !busy', arg=phase)
        assert not errors, errors

    def track(*states, rejected=0):
        expected = list(states) + ['upcoming'] * (5 - len(states))
        data = page.evaluate("""() => {
            const map = document.querySelector('#mapOpen');
            const stops = [...map.querySelectorAll('.waypoint')];
            return {
                states: stops.map(el => el.dataset.state),
                sizes: stops.map(el => Number(el.dataset.size)),
                track: [...document.querySelectorAll('#voteTrack [data-rejected]')]
                    .map(el => el.dataset.rejected),
                phase: map.querySelector('.journeyPhase').textContent.trim(),
                fits: document.documentElement.scrollWidth <= innerWidth
            };
        }""")
        assert data['states'] == expected, data
        assert data['sizes'] == sizes, data
        assert data['track'] == ['true'] * rejected + ['false'] * (5 - rejected), data
        assert data['fits'] and data['phase'], data
        return data['phase']

    def start(count):
        page.tap(f'[data-count-choice="{count}"]')
        stack_card(page, 'shadow', 2)
        step('#next', 'deal')
        step('[data-pick="2"]', 'flip')
        step('#mycard', 'role')
        step('#next', 'nominate')
        phase = track('current')
        for i in range(sizes[0]):
            step(f'.seat:nth-child({i+1})', 'nominate')
        step('#next', 'vote')
        assert track('current') != phase

    sizes = [2, 3, 3, 4, 4]
    start(7)
    step('#no', 'verdict')
    track('current', rejected=1)
    step('#next', 'vote')
    track('current', rejected=1)
    done = []
    for index, card in enumerate(['bless', 'curse', 'curse', 'curse']):
        step('#yes', 'verdict')
        track(*done, 'current')  # The rejection counter clears as soon as the team passes.
        step('#next', 'ritual')
        step('#' + card, 'reveal')
        if index == 0:
            page.tap('#mapOpen')
            assert 'ไพ่สำเร็จ' not in page.locator('#questDetail').inner_text()
            assert 'ไพ่ล้มเหลว' not in page.locator('#questDetail').inner_text()
            step('#close', 'reveal')
        for _ in range(sizes[index] - 1):
            step('#next', 'reveal')
        track(*done, 'current')  # Do not publish the result while a card is still face down.
        done.append('won' if card == 'bless' else 'lost')
        if index == 3:
            step('#next', 'finish')
            track(*done)
            break
        step('#next', 'result')
        result = track(*done, 'current')
        assert re.search('ผล|สำเร็จ|ล้มเหลว|ผ่าน|จบ', result), result
        step('#next', 'vote')
        assert track(*done, 'current') != result
        if index == 1:
            page.tap('#mapOpen')
            assert page.locator('#atlas [data-quest]').count() == 5
            reports = []
            for quest in (1, 2, 3, 4, 5):
                page.tap(f'#atlas [data-quest="{quest}"]')
                detail = page.locator('#questDetail').inner_text()
                assert re.search('[ก-๙]', detail), detail
                assert 'สมุนฝ่ายโจร' not in page.locator('#atlas').inner_text()
                assert page.locator('dialog').evaluate('el => el.scrollWidth <= el.clientWidth')
                reports.append(detail)
            assert len(set(reports[:3])) == 3, reports
            assert 'ไพ่ล้มเหลว 0 ใบ' in reports[0] and 'มติที่ 2' in reports[0]
            assert 'ไพ่ล้มเหลว 1 ใบ' in reports[1]
            assert '4 เสียง' in reports[2] and 'ยังไม่ถึงด่านนี้' in reports[3]
            step('#close', 'vote')
            track(*done, 'current')

    step('#next', 'intro')
    sizes = [3, 4, 4, 5, 5]
    start(10)
    for rejected in range(1, 6):
        step('#no', 'verdict')
        if rejected < 5:
            track('current', rejected=rejected)
            if rejected == 4:
                page.tap('#mapOpen')
                assert 'โจรชนะทันที' in page.locator('.voteReport').inner_text()
                step('#close', 'verdict')
            step('#next', 'vote')
    step('#next', 'finish')
    track('blocked', rejected=5)
    page.tap('#mapOpen')
    assert page.locator('#questDetail .mapBallot').count() == 5
    assert '0/3' in page.locator('.mapScore').inner_text()
    assert 'โจรชนะ' in page.locator('.voteReport').inner_text()
    step('#close', 'finish')
    step('#next', 'intro')

    # Three successes close the route but do not decide the winner. The
    # human is a minion here, so the bot assassin waits for the last step.
    start(10)
    for index in range(3):
        step('#yes', 'verdict')
        step('#next', 'ritual')
        step('#bless', 'reveal')
        for _ in range(sizes[index] - 1):
            step('#next', 'reveal')
        track(*(['won'] * index), 'current')
        if index < 2:
            step('#next', 'result')
            step('#next', 'vote')
    step('#next', 'mark')
    assert track('won', 'won', 'won') == 'ทายเมอร์ลิน'
    assert page.evaluate('game.mark === null && game.outcome === null')
    page.tap('#mapOpen')
    assert page.locator('#atlas [aria-current="step"]').count() == 0
    assert page.locator('#atlas [aria-pressed="true"]').get_attribute('data-quest') == '3'
    assert 'ไพ่สำเร็จ 4 ใบ' in page.locator('#questDetail').inner_text()
    assert 'ทายเมอร์ลิน' in page.locator('.voteReport').inner_text()
    assert 'ชนะ' not in page.locator('#atlas').inner_text()
    page.tap('#atlas [data-quest="4"]')
    assert 'จบภารกิจ' in page.locator('#questDetail').inner_text()
    step('#close', 'mark')
    step('#next', 'finish')
    assert 'ชนะ' in track('won', 'won', 'won')
    step('#next', 'intro')
    step('#next', 'deal')
    step('[data-pick="0"]', 'flip')
    step('#mycard', 'role')
    step('#next', 'nominate')
    track('current')
    print('Compact quest map, mission reports, rejected teams, completion and restart OK')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    check(browser.new_page(viewport=dict(width=320, height=568), has_touch=True,
                           is_mobile=True, reduced_motion='reduce'))
    browser.close()
