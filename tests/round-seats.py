"""Use real screen coordinates to catch overlapping table hit areas."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

source = Path(sys.argv[1] if len(sys.argv) > 1 else 'Avalon-Round.html')
url = 'http://localhost/round.html'


def check(browser, width, height):
    mobile = width < height
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=mobile,
                            is_mobile=mobile, reduced_motion='reduce')
    page.set_default_timeout(5000)
    page.route('**/*', lambda r: r.fulfill(path=source) if r.request.url == url else r.abort())
    page.goto(url, timeout=20000)
    for selector, phase in [('.pile', 'flip'), ('#mycard', 'role'), ('#next', 'nominate')]:
        (page.tap if mobile else page.click)(selector)
        page.wait_for_function('p => game.phase === p && !busy', arg=phase)

    page.evaluate('document.fonts.ready')
    press = page.touchscreen.tap if mobile else page.mouse.click
    for i in range(1, 5):
        seat = page.locator('.seat').nth(i)
        name = seat.locator('strong').inner_text()
        for part in ('strong', '.socket'):
            for expected in ([0, i], [0]):
                box = seat.locator(part).bounding_box()
                x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
                press(x, y)
                page.wait_for_function('!busy')
                actual = page.evaluate('game.team')
                assert actual == expected, (
                    f'{width}px {name} {part} at ({x:.0f},{y:.0f}): '
                    f'expected team {expected}, got {actual}')
    print(width, 'seat labels and sockets OK')
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    check(browser, 320, 568)
    check(browser, 390, 844)
    check(browser, 844, 390)
    check(browser, 1366, 810)
    browser.close()
