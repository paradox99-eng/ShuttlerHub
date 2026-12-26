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
    page = browser.new_page(viewport={"width":360,"height":844}, service_workers="block")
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
    page.add_init_script("""sessionStorage.setItem('si-seen','1');
      window.flights=[];
      new MutationObserver(rs=>rs.forEach(r=>r.addedNodes.forEach(n=>{
        if(n.classList?.contains('tab-flight')) flights.push(n.dataset.direction);
      }))).observe(document,{childList:true,subtree:true});
      window.seed = size => {
        const ids = Array.from({length:4*size},(_,i)=>String(i));
        const cup={id:'cup',name:'ShuttlerHub Open',format:size===2?'doubles':'singles',
          published:true,best_of:1,entrant_ids:ids,entrants:ids.map(i=>state.players[i].name)};
        state.tournaments=[cup];
        const team=i=>ids.slice(i*size,(i+1)*size);
        window.fixture=(id,r,slot,a,b,n)=>({...cup,id,tournament_id:cup.id,bracket_round:r,bracket_slot:slot,
          team_a_ids:team(a),team_b_ids:team(b),team_a:team(a).map(i=>state.players[i].name),
          team_b:team(b).map(i=>state.players[i].name),points:[...Array(16).fill(2),...Array(n).fill(1)]});
        state.matches=[fixture('a',1,0,0,1,21),fixture('b',1,1,2,3,20)];
        reloadData();
      }""")
    page.set_default_timeout(10000)
    def aligned():
        page.wait_for_function("""()=>{
          const path=document.querySelector('.draw-tree .won');
          if(!path?.getTotalLength())return false;
          const end=path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
          const row=document.querySelector('.final-slot .draw-team').getBoundingClientRect();
          const card=document.querySelector('.final-slot').getBoundingClientRect();
          return Math.abs(end.x-card.left)<1 && Math.abs(end.y-row.top-row.height/2)<1
        }""")
    for size in (1,2):
        page.goto(url+f'?size={size}#tournaments')
        page.wait_for_function("!!window.reloadData")
        page.evaluate(f"seed({size})")
        page.wait_for_selector('.draw-tree .won')
        assert not page.locator('.drawing').count()
        assert page.evaluate('flights') == [], page.evaluate('flights')
        page.evaluate("document.querySelector('.draw-tree').scrollLeft=48")
        aligned()
        page.evaluate("state.matches[1].points.push(1);reloadData()")
        page.wait_for_selector('.drawing')
        assert page.evaluate("document.querySelector('.draw-tree').scrollLeft") > 0
        page.set_viewport_size({'width':844,'height':390})
        aligned()
        page.evaluate("state.matches.push(fixture('c',2,0,0,2,20));reloadData()")
        page.wait_for_selector('.final-slot button')
        page.evaluate("state.matches[2].points.push(1);reloadData()")
        page.wait_for_selector('.champion .arrival')
        assert page.evaluate('flights') == [], page.evaluate('flights')
        page.wait_for_timeout(1300)
        page.evaluate("state.tournaments[0].name='Updated';reloadData()")
        page.wait_for_selector('#cups h3:text("Updated")')
        assert page.locator('.won').count() == 3 and not page.locator('.drawing').count()
        page.click('nav [data-view=history]')
        page.click('nav [data-view=tournaments]')
        assert page.evaluate('flights') == ['1','-1']
        page.set_viewport_size({'width':360,'height':844})
        aligned()
    page.evaluate("const intro=document.createElement('div');intro.id='si';document.body.append(intro)")
    page.dispatch_event('nav [data-view=history]',"click")
    page.dispatch_event('nav [data-view=tournaments]',"click")
    assert page.evaluate('flights') == ['1','-1']
    page.evaluate("document.getElementById('si').remove()")
    page.emulate_media(reduced_motion="reduce")
    page.evaluate("seed(1)")
    page.wait_for_selector('.champion',state='detached')
    page.evaluate("state.matches[1].points.push(1);reloadData()")
    page.wait_for_selector('.won + .won')
    assert not page.locator('.drawing').count()
    page.click('nav [data-view=history]')
    assert page.evaluate('flights') == ['1','-1']
    assert not errors, errors
    browser.close()
server.shutdown()
print('Cup paths and page transitions passed')
