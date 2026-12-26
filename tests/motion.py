"""Run after npm run build. No production accounts or match writes."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist"))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"),
        args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    page = browser.new_page(viewport={"width": 360, "height": 810}, service_workers="block")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/supabase.js", lambda route: route.fulfill(path="tests/mock.js", content_type="application/javascript"))

    def visit(view):
        page.click(f'nav [data-view="{view}"]')

    def check_scene(model):
        page.wait_for_selector(f'[data-scene="{model}"].rendered canvas')
        assert page.locator("canvas").count() == 1
        assert page.evaluate("document.body.scrollWidth <= innerWidth")

    page.set_default_timeout(150000)
    page.add_init_script("localStorage.setItem('rally-paused', 'yes')")
    page.goto(url)
    check_scene("rally")
    assert page.get_attribute("canvas","data-renderer")=="3d"
    assert page.is_visible(".strip-score")
    for position in [.31,.58,.93]:
        page.evaluate("p=>scrollTo(0,innerHeight*1.5*p)",position)
        page.wait_for_timeout(220)
        check_scene("rally")
    assert page.locator("#pauseMotion").count() == 0
    assert not page.locator("html[data-still]").count()
    # The intro becomes inert near the end of the rally. Return to its visible start.
    page.evaluate("scrollTo(0,0)")
    page.wait_for_selector(".intro:not([inert]) #skipScores")
    page.click("#skipScores")
    assert page.locator("#featured").bounding_box()["y"]<260
    visit("rankings")
    check_scene("podium")
    visit("tournaments")
    check_scene("trophy")
    visit("history")
    page.click("#history .board-expand")
    check_scene("trophy")
    page.keyboard.press("Escape")
    visit("matches")
    page.click("#live .board-expand")
    page.click("dialog[open] summary")
    check_scene("service")
    assert page.get_attribute(".serve-map", "data-serve") == "1-1-doubles"
    page.keyboard.press("Escape")
    visit("home")
    check_scene("rally")
    page.emulate_media(reduced_motion="reduce")
    page.set_viewport_size({"width": 1440, "height": 900})
    assert page.locator("#pauseMotion").count() == 0
    page.add_init_script("""const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type,...args){
      return type==="webgl2" ? null : get.call(this,type,...args)
    }""")
    page.reload()
    page.wait_for_selector('canvas[data-renderer="2d"]')
    check_scene("rally")
    assert page.evaluate("document.documentElement.hasAttribute('data-still')")
    page.emulate_media(reduced_motion="no-preference")
    page.wait_for_selector("html:not([data-still])")
    page.reload()
    page.wait_for_selector('canvas[data-renderer="2d"]')
    assert page.is_visible("#featured article")
    assert not errors, errors
    browser.close()
server.shutdown()
print("Motion and fallback checks passed")
