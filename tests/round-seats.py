"""Press the actual name and coin coordinates, including the leader's own seat."""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

source = Path(sys.argv[1] if len(sys.argv) > 1 else 'Avalon-Round.html')
url = 'http://localhost/round.html'


def check(browser, mobile, sizes):
    page = browser.new_page(viewport=dict(width=sizes[0][0], height=sizes[0][1]),
                            has_touch=mobile, is_mobile=mobile, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.route('**/*', lambda r: r.fulfill(path=source) if r.request.url == url else r.abort())
    page.goto(url, timeout=60000)
    tap = page.tap if mobile else page.click
    press = page.touchscreen.tap if mobile else page.mouse.click

    for count in range(5, 11):
        if count > 5:
            tap('#exitPractice')
            tap('#restart')
            tap(f'[data-count-choice="{count}"]')
        for selector, phase in [('#next', 'deal'), ('[data-pick="1"]', 'flip'), ('#mycard', 'role'), ('#next', 'nominate')]:
            tap(selector)
            page.wait_for_function('p => game.phase === p && !busy', arg=phase)
        assert page.locator('.seat').count() == count
        assert page.evaluate('game.team') == []

        for width, height in sizes:
            page.set_viewport_size(dict(width=width, height=height))
            page.evaluate('window.scrollTo(0,0)')
            page.evaluate('document.fonts.ready')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            for i in range(count):
                seat = page.locator('.seat').nth(i)
                name = seat.locator('strong').inner_text()
                # Check both directions. Adding a coin may change the hit area.
                for part in ('strong', '.socket'):
                    for expected in ([i], []):
                        box = seat.locator(part).bounding_box()
                        x = box['x'] + box['width'] / 2
                        y = box['y'] + box['height'] / 2
                        info = f'{width}px {count} players, {name} {part} at ({x:.0f},{y:.0f})'
                        assert 0 <= x < width and 0 <= y < height, info
                        press(x, y)
                        page.wait_for_function('!busy')
                        actual = page.evaluate('game.team')
                        assert not errors, errors
                        assert actual == expected, f'{info}: expected team {expected}, got {actual}'
            print(width, count, 'seat labels and sockets OK')
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    check(browser, True, [(320, 568), (390, 844), (844, 390)])
    check(browser, False, [(1366, 810)])
    browser.close()
