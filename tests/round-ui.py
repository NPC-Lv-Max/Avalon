"""Exercise both input modes against the self-contained HTML using Playwright."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

source = Path(sys.argv[1] if len(sys.argv)>1 else 'Avalon-Round.html')
url = 'http://localhost/round.html'
errors = []

def run(browser, mobile, role, reduced=True, reject=False, stall=False):
    width,height = (375,812) if mobile else (1366,810)
    page=browser.new_page(viewport=dict(width=width,height=height),has_touch=mobile,
        is_mobile=mobile,reduced_motion='reduce' if reduced else 'no-preference')
    page.on('pageerror', lambda error:errors.append(str(error)))
    page.set_default_timeout(5000)
    page.route('**/*',lambda route: route.fulfill(path=source) if route.request.url==url else route.abort())
    page.goto(url, timeout=20000)
    assert page.evaluate("""async () => {await document.fonts.load('500 16px Text','ก');await document.fonts.load('700 26px Ink','ก');await document.fonts.ready;return [...document.fonts].every(f=>f.status==="loaded") && getComputedStyle(document.querySelector("#poses div")).backgroundImage.includes("data:image/png")}""")
    touch=page.context.new_cdp_session(page)
    def tap(selector):
        (page.tap if mobile else page.click)(selector)
    def state(phase):
        page.wait_for_function("phase => game.phase===phase && !busy",arg=phase)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors
    def pos(selector):
        box=page.locator(selector).first.bounding_box()
        return (box['x']+box['width']/2,box['y']+box['height']/2)
    def drag(selector,target):
        x,y=pos(selector)
        u,v=pos(target) if isinstance(target,str) else target
        if mobile:
            def event(t,x,y):
                touch.send('Input.dispatchTouchEvent',dict(type=t,touchPoints=[] if t=='touchEnd' else [dict(x=x,y=y)]))
            event('touchStart',x,y)
            for step in range(1,7):
                event('touchMove',x+(u-x)*step/6,y+(v-y)*step/6)
            event('touchEnd',u,v)
        else:
            page.mouse.move(x,y);page.mouse.down()
            page.mouse.move(u,v,steps=7);page.mouse.up()
    state('intro')
    tap('#guide');assert page.locator('.instruction').count()==5
    tap('#understood');state('intro')
    tap('#settings');page.select_option('#choose',role);tap('#restart')
    tap('#sound');tap('#sound')
    tap('.pile');state('flip')
    x,y=pos('#mycard')
    drag('#mycard',(x+80,y));state('role')
    tap('#next');state('nominate')
    assert page.locator('.token').count()==2
    assert page.locator('#next').count()==0
    tap('#private');tap('#close')
    drag('.token','.seat:nth-child(2) .socket')
    page.wait_for_function('game.team.length===2 && !busy')
    assert page.locator('.token').count()==1
    tap('[data-return="1"]');page.wait_for_function('game.team.length===1 && !busy')
    for n in [3,4]:
        drag('.token',f'.seat:nth-child({n}) .socket')
        page.wait_for_function('n=>game.team.includes(n-1)&&!busy',arg=n)
    assert page.locator('.token').count()==0
    tap('#next');state('size');tap('#back');state('nominate')
    tap('#next');tap('#large');state('vote')
    if page.locator('#recall').is_visible():
        tap('#recall');assert page.locator('dialog .speech').count()==2
        tap('#close')
    if role=='mage':
        tap('#vision');tap('#close');assert page.locator('#vision').count()==0
    if role=='assassin':
        tap('#mark');tap('[data-mark]')
    # Fix ballot outcomes only after the deal so both branches are repeatable.
    if reject or stall:
        page.evaluate('Math.random=()=>0.98')
        for _ in range(3 if stall else 1):
            tap('#no');state('verdict')
            if page.locator('.blade').count():
                drag('.blade','.seat:nth-child(2)');state('vote')
        if stall:
            tap('#next');state('finish')
            assert 'งดพิธี' in page.locator('h1').inner_text()
    if not stall:
        page.evaluate('Math.random=()=>0.01')
        drag('#yes','#stage');state('verdict')
        tap('#log');assert 'เห็นชอบ' in page.locator('dialog').inner_text();tap('#close')
        tap('#next');state('ritual')
        bad=role in ('shadow','assassin')
        assert page.locator('#curse').count()==int(bad)
        cmd='#curse' if bad else '#bless'
        drag(cmd,(30,100));state('ritual')
        drag(cmd,'.cup');state('reveal')
        tap('#center .card:last-child')
        page.wait_for_function('game.opened===1 && !busy')
        assert page.evaluate("document.querySelector('#center .card:last-child').getAttribute('aria-label') === (game.cards[2]==='curse'?'คำสาป':'พรแห่งแสง')")
        tap('#next');page.wait_for_function('game.opened===2 && !busy')
        tap('#next');state('finish')
        assert page.locator('#seal').count()==1
        tap('#disclose')
        assert page.locator('.identity .card').count()==5
        assert page.locator('.identity.traitor').count()==2
        tap('#close')
    assert page.locator('.ward i').count()==6
    energy = page.locator('.ward .lit').count()
    assert f'อีก {6-energy} พลังใน 4 คืน' in page.locator('#dock').inner_text()
    tap('#next');state('intro')
    assert not page.locator('.flight').count()
    print(width,role,'OK')
    page.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    run(browser,True,'assassin',False,True)
    run(browser,False,'mage')
    run(browser,True,'knight',stall=True)
    run(browser,False,'shadow',False)
    browser.close()
