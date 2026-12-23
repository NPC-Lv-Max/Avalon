"""Check the layered council and select each character by tapping their head."""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

source = Path(sys.argv[1] if len(sys.argv) > 1 else 'Avalon-Round.html')
url = 'http://localhost/round.html'


def check(page):
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.set_default_timeout(6000)
    page.route('**/*', lambda r: r.fulfill(path=source) if r.request.url == url else r.abort())
    page.goto(url, timeout=60000)

    for count in range(6, 10):
        if count > 6:
            page.tap('#exitPractice')
            page.tap('#restart')
        page.tap(f'[data-count-choice="{count}"]')
        for selector, phase in [('#next', 'deal'), ('[data-pick="1"]', 'flip'), ('#mycard', 'role'), ('#next', 'nominate')]:
            page.tap(selector)
            page.wait_for_function('p => game.phase === p && !busy', arg=phase)

        assert not errors, errors
        assert page.locator('#council, #wideCouncil').evaluate_all(
            'els => els.every(el => getComputedStyle(el).display === "none")'), count
        assert page.locator('.vacant').count() == 0, count
        assert page.locator('#ensemble .tabletop').count() == 1, count
        assert page.locator('#ensemble, #ensemble > div').evaluate_all("""els =>
            els.every(el => getComputedStyle(el).backgroundImage.includes('data:image/png'))""")
        actors = page.locator('#ensemble .actor')
        assert actors.count() == count, count
        ids = actors.evaluate_all('els => els.map(el => el.dataset.seat)')
        assert sorted(ids) == [str(i) for i in range(count)], ids
        heads = page.evaluate('n => Seating.layout(n).heads', count)
        assert len(heads) == count

        for width, height in [(320, 568), (390, 844), (568, 320), (844, 390), (1280, 800)]:
            page.set_viewport_size(dict(width=width, height=height))
            page.evaluate('window.scrollTo(0, 0)')
            page.evaluate('document.fonts.ready')
            assert page.locator('#ensemble .tabletop').is_visible()
            assert page.locator('#ensemble .actor:visible').count() == count
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            # The centre can still be clickable when part of a name is obscured.
            overlaps = page.locator('.seat strong, .seat .socket').evaluate_all("""els => {
                const boxes = els.map(el => el.getBoundingClientRect());
                const collisions = [];
                boxes.forEach((a, i) => boxes.forEach((b, j) => {
                    if (j > i && a.left < b.right && b.left < a.right &&
                        a.top < b.bottom && b.top < a.bottom)
                        collisions.push([els[i].parentNode.innerText, els[j].parentNode.innerText]);
                }));
                return collisions;
            }""")
            assert not overlaps, (width, count, overlaps)
            if width not in (320, 1280):
                continue
            press = page.touchscreen.tap if width == 320 else page.mouse.click
            for i, (left, top) in enumerate(heads):
                for expected in ([i], []):
                    # Recalculate after a selection in case the action panel moved.
                    box = page.locator('#stage').bounding_box()
                    x = box['x'] + box['width'] * left / 100
                    y = box['y'] + box['height'] * top / 100
                    info = f'{width}px, {count} players, seat {i} head at ({x:.0f},{y:.0f})'
                    assert 0 <= x < width and 0 <= y < height, info
                    press(x, y)
                    page.wait_for_function('!busy')
                    assert not errors, errors
                    team, chosen = page.evaluate("""() => [
                        game.team, [...document.querySelectorAll('#ensemble .actor.chosen')]
                            .map(el => Number(el.dataset.seat))
                    ]""")
                    assert team == chosen == expected, (info, expected, team, chosen)
            print(width, count, 'layers and head hits OK')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    check(browser.new_page(viewport=dict(width=320, height=568), has_touch=True,
                           is_mobile=True, reduced_motion='reduce'))
    browser.close()
