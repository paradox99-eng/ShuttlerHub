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
    p.add_init_script("window.secondLogin=new Date(Date.now()-300000).toISOString()")
    p.goto(url+"#matches")
    p.wait_for_selector("#live article")
    assert not p.is_visible("#accountOpen")
    p.click("#login")
    p.fill("#email","club@example.org")
    p.click("#sendButton")
    p.fill("#otp","01234567")
    p.click("#verifyButton")
    p.fill("#factorCode","123456")
    p.click("#factorSubmit")
    p.wait_for_selector("#deviceAlert")
    assert not p.is_visible("#deviceAlert .notice-progress")
    # The five-second dismissal also works without CSS motion.
    p.wait_for_selector("#deviceAlert",state="hidden",timeout=7500)
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    assert not p.is_visible("#deviceAlert")
    p.emulate_media(reduced_motion="no-preference")
    p.evaluate("window.secondLogin=new Date().toISOString();document.dispatchEvent(new Event('visibilitychange'))")
    bar = p.locator("#deviceAlert .notice-progress")
    bar.wait_for(state="visible")
    assert bar.evaluate("el=>getComputedStyle(el).animationDuration") == "5s"
    assert bar.evaluate("el=>getComputedStyle(el).animationTimingFunction") == "linear"
    p.click("#deviceAlert")
    assert not p.is_visible("#deviceAlert")
    p.emulate_media(reduced_motion="reduce")
    p.wait_for_selector("#deviceList li")
    assert p.locator("#deviceList li").count()==2
    assert "Friday doubles" in p.inner_text("#eventList")
    assert "Another session" in p.inner_text("#sessionNotice")
    assert "Backup due" in p.inner_text("#accountOpen")
    assert not p.is_visible("#confirmSaved")
    for width,height in [(390,844),(1366,900)]:
        p.set_viewport_size(dict(width=width,height=height))
        assert p.evaluate("account.scrollWidth<=account.clientWidth")
        if os.getenv("PREVIEW"):
            p.screenshot(path=f"/tmp/p3-security-{width}.png")
    p.evaluate("window.dispatchEvent(new ErrorEvent('error',{message:'sensitive detail'}))")
    assert "1 unexpected" in p.inner_text("#healthStatus")
    assert "sensitive" not in p.inner_text("#healthStatus")
    p.evaluate("window.incomplete=true; document.dispatchEvent(new Event('visibilitychange'))")
    p.wait_for_selector("#sessionNotice:text('completed 2FA')")
    p.evaluate("window.checkUnavailable=true")
    p.click("#deviceRefresh")
    p.wait_for_selector("#accountMessage:text('Device check failed')")
    p.evaluate("window.checkUnavailable=false; document.dispatchEvent(new Event('visibilitychange'))")
    p.wait_for_selector("#accountMessage:text('Device check failed')",state="hidden")
    p.click("#revokeOthers")
    p.click("#decisionAccept")
    p.wait_for_selector("#revokeOthers",state="hidden")
    assert p.locator("#deviceList li").count()==1
    assert p.is_visible("#account")
    assert not p.is_visible("#sessionNotice")
    with p.expect_download() as dl:
        p.click("#clubExport")
    assert "Backup due" in p.inner_text("#accountOpen")
    p.click("#confirmSaved")
    assert p.inner_text("#accountOpen")=="Security"
    assert "Last confirmed" in p.inner_text("#backupStatus")
    import json
    data=json.loads(dl.value.path().read_text())
    assert set(data)=={"players","tournaments","matches","format","created"}
    p.click("#recovery summary")
    p.set_input_files("#backupFile",dict(name="bad.json",mimeType="application/json",buffer=b'{}'))
    p.wait_for_selector("#accountMessage:text('Invalid club backup')")
    assert not p.is_visible("#clubRecover")
    p.set_input_files("#backupFile",str(dl.value.path()))
    p.click("#clubRecover")
    p.keyboard.press("Escape")
    assert p.evaluate("!window.recoverAttempts")
    p.click("#clubRecover")
    p.click("#decisionAccept")
    p.wait_for_selector("#accountMessage:text('empty club')")
    assert p.evaluate("window.recoverAttempts===1")
    p.click("#accountClose")
    p.click("#login")
    p.wait_for_selector("#accountOpen",state="hidden")
    assert p.locator("#eventList li").count()==0
    assert not p.inner_text("#healthStatus")
    b.close()
server.shutdown()
print("Account checks passed")
