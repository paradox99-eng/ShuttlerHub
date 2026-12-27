"""Exercise Phase 1 in Chromium with only local mocks and production CSP."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

headers = json.loads(Path("vercel.json").read_text())["headers"][0]["headers"]
policy = next(h["value"] for h in headers if h["key"] == "Content-Security-Policy")
server = ThreadingHTTPServer(("127.0.0.1",0), partial(SimpleHTTPRequestHandler,directory="dist"))
threading.Thread(target=server.serve_forever,daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--disable-webgl"])
    page = browser.new_page(viewport=dict(width=360,height=800),service_workers="block",reduced_motion="reduce")
    page.add_init_script("""window.setup=true; window.violations=[];
        document.addEventListener('securitypolicyviolation',e=>violations.push(e.violatedDirective))""")
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    def route(r):
        target = r.request.url
        if target.endswith('/supabase.js'):
            r.fulfill(path='tests/mock.js',content_type="application/javascript")
        elif target == url:
            html = Path("dist/index.html").read_text()
            html = html.replace('id="captcha" data-sitekey=""','id="captcha" data-sitekey="mock"')
            r.fulfill(body=html,content_type="text/html",headers={'Content-Security-Policy':policy})
        elif target.startswith('https://challenges.cloudflare.com/'):
            r.fulfill(content_type="application/javascript",body="""let cb;
              window.turnstile={render(el,opt){cb=opt.callback;return 0},
              reset(){},remove(){}};window.solve=token=>cb(token)""")
        elif target.startswith(url):
            r.continue_()
        else:
            r.abort()
    page.route("**/*",route)
    page.goto(url+"#matches")
    page.wait_for_selector("#live article")
    page.click("#login")
    page.fill("#email","club@example.org")
    page.click("#sendButton")
    assert page.evaluate("!window.sent")
    page.wait_for_function("!!window.solve")
    page.evaluate("solve('first')")
    page.click("#sendButton")
    page.fill("#otp","01234567")
    assert page.evaluate("sent.captchaToken==='first' && !sent.shouldCreateUser")
    page.evaluate("solve('second')")
    page.click("#verifyButton")
    page.wait_for_selector("#factorQR")
    assert page.evaluate("checked.captchaToken==='second'")
    assert not page.locator("body.managing").count()
    page.fill("#factorCode","000000")
    page.click("#factorSubmit")
    page.wait_for_selector('#authStatus[data-error=true]')
    assert not page.locator("body.managing").count()
    page.fill("#factorCode","123456")
    page.click("#factorSubmit")
    page.wait_for_selector("body.managing")
    page.wait_for_function("!document.querySelector('#factorQR').hasAttribute('src')")
    assert page.evaluate("violations") == []
    assert not errors, errors
    def idle(minutes):
        page.evaluate("""m => {
            localStorage.setItem("sh-admin-activity-mock",String(Date.now()-m*60000));
            window.dispatchEvent(new Event("focus"));
        }""",minutes)
    idle(31)
    assert page.locator("body.managing").count()
    assert not page.is_visible("#idleWarning")
    idle(355)
    page.wait_for_selector("#idleWarning")
    assert "5 minutes" in page.inner_text("#idleWarning")
    page.click("#idleWarning button")
    assert not page.is_visible("#idleWarning")
    assert page.evaluate("Date.now()-Number(localStorage.getItem('sh-admin-activity-mock')) < 10000")
    idle(359.5)
    assert "less than a minute" in page.inner_text("#idleWarning")
    with page.expect_navigation():
        idle(360)
    page.wait_for_selector("#live article")
    assert not page.locator("body.managing").count()
    # Resume a verified mock session while offline, then restore without OTP.
    page.add_init_script("window.resumeAdmin = true; window.networkDown = true")
    page.evaluate("localStorage.setItem('sh-admin-activity-mock',String(Date.now()-3600000))")
    page.reload()
    page.wait_for_selector('#login:text("Retry connection")')
    assert not page.locator("body.managing").count()
    assert not page.evaluate("window.logoutScope")
    page.evaluate("window.networkDown=false;window.dispatchEvent(new Event('online'))")
    page.wait_for_selector("body.managing")
    page.wait_for_selector("#live article")
    assert not page.evaluate("window.logoutScope")
    page.click("#login")
    page.wait_for_selector('#login:text("Admin login")')
    assert page.evaluate("window.logoutScope") == "local"
    assert not errors, errors
    browser.close()
server.shutdown()
print("CSP, CAPTCHA, authenticator and inactivity checks passed")
