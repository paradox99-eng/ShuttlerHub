"""Run against the built app with in-memory scores only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import threading
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist"))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width":390,"height":844}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    def route(r):
        if r.request.url.endswith("/supabase.js"):
            r.fulfill(path="tests/mock.js", content_type="application/javascript")
        elif r.request.url.startswith(url):
            r.continue_()
        else:
            r.abort()
    page.route("**/*", route)
    # Record additions even when the browser completes an animation before a check.
    page.add_init_script("""window.events=[];
        new MutationObserver(records=>{
          for(const record of records)for(const n of record.addedNodes){
            if(n.classList?.contains('rally-lane')) events.push('serve'+n.dataset.side);
            if(n.classList?.contains('score-reel')) events.push('roll'+n.textContent);
          }
        }).observe(document,{subtree:true,childList:true})""")
    page.goto(url+"#match/1")
    page.wait_for_selector('#sharedMatch [data-streak="1"]')
    assert page.evaluate("events") == []
    page.reload()
    page.wait_for_selector('#sharedMatch [data-streak="1"]')
    assert page.evaluate("events") == []
    def update(js, selector):
        page.evaluate("events=[];"+js+";reloadData()")
        page.wait_for_selector("#sharedMatch "+selector)
        return page.evaluate("events")
    assert update("state.matches[0].name='Practice'",'h3:text-is("Practice")') == []
    assert update("state.matches[0].points.push(2)",'.score-team:nth-child(2) strong:text-is("1")') == ["roll1","serve2"]
    assert not page.locator('#sharedMatch [data-streak]').count()
    assert update("state.matches[0].points.push(2,2,2,2)",'[data-streak="2"]') == ["roll5","serve2"]
    assert update("state.matches[0].points.push(2)",'[data-streak="2"] strong:text-is("6")') == ["roll6","serve2"]
    assert update("state.matches[0].points.pop()",'.score-team:nth-child(2) strong:text-is("5")') == []
    page.emulate_media(reduced_motion="reduce")
    page.wait_for_selector('html[data-still]',state='attached')
    assert update("state.matches[0].points.push(1)",'strong:text-is("12")') == []
    assert not page.locator('#sharedMatch [data-streak]').count()
    assert not errors, errors
    browser.close()
server.shutdown()
print("Score motion checks passed")
