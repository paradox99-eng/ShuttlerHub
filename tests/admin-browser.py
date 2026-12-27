"""Exercise history-safe admin controls against tests/mock.js only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os, threading
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory="dist"))
threading.Thread(target=server.serve_forever,daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    p=b.new_page(has_touch=True,is_mobile=True,service_workers="block",reduced_motion="reduce",viewport=dict(width=390,height=844))
    p.set_default_timeout(60000)
    p.route("**/*",lambda r:r.fulfill(path="tests/mock.js",content_type="application/javascript") if r.request.url.endswith("/supabase.js") else r.continue_() if r.request.url.startswith(url) else r.abort())
    p.goto(url+"#matches")
    p.wait_for_selector("#live article")
    assert not p.locator('button:text-is("Edit match")').count()
    p.click('#login')
    p.fill('#email','test@example.com')
    p.click('#sendButton')
    p.fill('#otp','01234567')
    p.click('#verifyButton')
    p.fill('#factorCode','123456')
    p.click('#factorSubmit')
    p.click('#live button:text-is("Edit match")')
    p.fill('#editName','Practice final')
    p.fill('#editDate','2026-12-23')
    p.fill('#editVenue','North court')
    p.evaluate('state.matches[0].points.push(2)')
    p.click('#detailsForm button:text-is("Save changes")')
    p.wait_for_selector('#live h3:text-is("Practice final")')
    assert p.evaluate('state.matches[0].points.length===12 && state.matches[0].venue==="North court"')
    p.click('nav [data-view=players]')
    p.click('[aria-label="Archive Dev"]')
    p.click('#decisionAccept')
    p.wait_for_selector('[aria-label="Rename Dev"]',state='detached')
    p.click('#archive summary')
    p.click('#restoreList button')
    p.click('#decisionAccept')
    p.wait_for_selector('[aria-label="Rename Dev"]')
    p.click('nav [data-view=matches]')
    p.click('#live .delete-match')
    p.click('#decisionAccept')
    p.wait_for_selector('#live .empty')
    p.click('nav [data-view=players]')
    p.locator('#archive').evaluate("el=>el.open=true")
    p.click('#restoreList button')
    p.click('#decisionAccept')
    p.wait_for_selector('#restoreList button',state='detached')
    assert p.evaluate('!state.matches[0].archived_at && !state.matches[0].published && state.matches[0].points.length===12')
    assert p.evaluate('state.matches[1].team_a[0]==="Dev"')
    # Signing in must not disable the Home rally. Swipe on the canvas itself.
    p.click('nav [data-view=home]')
    p.wait_for_selector('body.managing .hero canvas')
    travel = "() => document.querySelector('#sequence').offsetHeight - document.querySelector('.hero').offsetHeight"
    assert p.evaluate(travel) == 0
    p.emulate_media(reduced_motion="no-preference")
    p.wait_for_selector("html:not([data-still])")
    p.evaluate("scrollTo(0,0)")
    assert p.evaluate(travel) > 0, "Signed-in home has no scroll travel"
    touch = p.context.new_cdp_session(p)
    def swipe(start, end):
        for i in range(11):
            touch.send("Input.dispatchTouchEvent", {
                "type": "touchStart" if i == 0 else "touchMove",
                "touchPoints": [{"x": 190, "y": start + (end-start)*i/10}]
            })
        p.wait_for_timeout(180)
        touch.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[]})
    swipe(550,210)
    p.wait_for_function("scrollY > 200 && document.querySelector('.intro').inert")
    assert abs(p.locator('.hero').bounding_box()['y'] - p.locator('header').bounding_box()['height']) < 3
    swipe(200,660)
    p.wait_for_function("scrollY === 0 && !document.querySelector('.intro').inert")
    p.click('#skipScores')
    assert p.locator('#featured').bounding_box()['y'] < 260
    b.close()
server.shutdown()
print("Admin safeguards passed")
