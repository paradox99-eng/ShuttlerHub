"""Verify static public documents and same-tab navigation without a live database."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import threading
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist"))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
origin = "https://shuttlerhub.vercel.app"
routes = {"/live/": "matches", "/results/": "history", "/rankings/": "rankings", "/tournaments/": "tournaments"}

def intercept(route):
    url = route.request.url
    if url.endswith("/supabase.js"):
        route.fulfill(path="tests/mock.js", content_type="application/javascript")
    elif url.startswith(base + "/"):
        route.continue_()
    else:
        route.abort()

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width, enabled in [(1280, False), (360, True)]:
        page = browser.new_page(viewport=dict(width=width, height=820), java_script_enabled=enabled,
                                service_workers="block", reduced_motion="reduce")
        page.set_default_timeout(6000)
        page.route("**/*", intercept)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        titles = set()
        for path, view in routes.items():
            assert page.goto(base + path).ok
            if enabled:
                page.wait_for_selector('nav [aria-current="page"][data-view="'+view+'"]')
            assert page.locator('[data-page="'+view+'"]').is_visible()
            assert page.locator('#overview').is_hidden()
            assert page.locator('link[rel="canonical"]').get_attribute("href") == origin + path
            assert page.locator('meta[property="og:url"]').get_attribute("content") == origin + path
            assert page.locator('meta[property="og:title"]').get_attribute("content") == page.title()
            assert page.locator('#si').count() == 0
            titles.add(page.title())
        assert len(titles) == 4
        if enabled:
            page.click('nav [data-view="matches"]')
            page.wait_for_selector('#live article')
            assert page.url == base + "/live/"
            page.click('a[data-route="history"]')
            page.wait_for_selector('#history article')
            page.go_back()
            page.wait_for_selector('#live article')
            page.go_forward()
            page.wait_for_selector('#history article')
            page.reload()
            page.wait_for_selector('#history article')
            page.click('.brand')
            page.wait_for_selector('#overview')
            assert page.url == base + "/"
            assert page.title() == "ShuttlerHub — Live badminton scores"
            page.goto(base + "/#tournaments")
            page.wait_for_selector('[data-page="tournaments"]')
        assert not errors, errors
        page.close()
    browser.close()
server.shutdown()
print("Static HTML, direct routes, history, reload and legacy links passed")
