"""Club feature checks using only local files and tests/mock.js."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import threading
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory="dist"))
threading.Thread(target=server.serve_forever,daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width":360,"height":840},reduced_motion="reduce",service_workers="block")
    errors = []
    page.on("pageerror",lambda error: errors.append(str(error)))
    def route(r):
        if r.request.url.endswith("/supabase.js"):
            r.fulfill(path="tests/mock.js",content_type="application/javascript")
        elif r.request.url.startswith(url):
            r.continue_()
        else:
            r.abort()
    page.route("**/*",route)
    page.set_default_timeout(45000)
    click = page.click
    page.goto(url+"#history")
    page.wait_for_selector("#history .complete")
    assert "Club court 2" in page.inner_text("#history .match-info")
    assert not page.locator('button:text-is("Rematch")').count()
    page.evaluate("""() => {
      const [live,old] = state.matches;
      const win = (n,k) => Array(k).fill(n);
      for (let i=1;i<=6;i++) state.matches.push({...old,id:'old'+i,
        name:'Earlier '+i,match_date:'2021-02-0'+i,team_b:['Other'],team_b_ids:['10']});
      state.matches.push({...old,id:'private',name:'Private only',published:false,team_b:['Hidden'],team_b_ids:['11']});
      state.matches.unshift({...live,id:'pairs',name:'Friday doubles',team_a:['Rohan','Arjun'],team_a_ids:['7','8'],team_b_ids:['1','9'],
        team_b:['Dev','Mira'],match_date:'2021-03-20',venue:'Club court 1',
        points:[...win(2,17),...win(1,21),...win(1,15),...win(2,21),...win(2,19),...win(1,21)]});
      reloadData();
    }""")
    page.wait_for_selector('#history article[data-match="pairs"]')
    click('nav [data-view=rankings]')
    assert 'Other' in page.inner_text('#rankings')
    click('#thisWeek')
    assert 'Other' not in page.inner_text('#rankings')
    assert 'Other' not in page.inner_text('#medals')
    assert 1 <= page.locator('#medals a').count() <= 3
    assert page.locator('#medals a').first.get_attribute('href') == page.locator('#rankings a').first.get_attribute('href')
    assert 'Hidden' not in page.inner_text('#rankings')
    click('#rankings a:text-is("Dev")')
    page.wait_for_selector('#playerResults .recent-result')
    assert page.url.endswith('#player/1')
    assert page.locator('#playerResults .recent-result').count()==5
    assert 'Private only' not in page.inner_text('#playerResults')
    click('#playerResults a:has-text("Friday doubles")')
    click('#sharedMatch button:text-is("Result image")')
    page.wait_for_selector('#resultDialog[open] img')
    page.wait_for_function('document.querySelector("#resultPreview").naturalWidth === 1080')
    assert page.evaluate('document.querySelector("#resultPreview").naturalHeight') == 1350
    with page.expect_download() as event:
        click('#saveResult')
    assert event.value.path().read_bytes().startswith(b'\x89PNG')
    if os.getenv("RESULT_SAMPLE"):
        event.value.save_as(os.environ["RESULT_SAMPLE"])
    click('#closeResult')
    page.evaluate("""() => {
      Object.defineProperty(navigator,"canShare",{value:p=>p.files[0].type==="image/png"});
      Object.defineProperty(navigator,"share",{value:p=>window.shared=p.files[0].name});
    }""")
    click('#sharedMatch button:text-is("Result image")')
    click('#sendResult')
    assert page.evaluate("window.shared") == "ShuttlerHub-result.png"
    click('#closeResult')
    click('#login')
    page.fill('#email','test@example.com')
    click('#sendButton')
    page.fill('#otp','01234567')
    click('#verifyButton')
    page.fill('#factorCode','123456')
    click('#factorSubmit')
    page.wait_for_selector('#sharedMatch button:text-is("Rematch")')
    click('#sharedMatch button:text-is("Rematch")')
    click('#decisionAccept')
    page.wait_for_selector('.score-overlay[open] .point-button')
    assert page.evaluate('state.matches[0].points') == []
    assert page.evaluate('state.matches[0].team_b_ids') == ['1','9']
    assert page.evaluate('state.matches[0].team_b') == ['Dev','Mira']
    assert page.evaluate('state.matches[0].venue') == 'Club court 1'
    page.keyboard.press('Escape')
    click('nav [data-view=create]')
    page.fill('#matchDate','2025-05-12')
    page.fill('#matchVenue','North hall')
    page.fill('#matchName','Practice')
    page.select_option('#a1','0')
    page.select_option('#b1','1')
    click('#create button')
    page.wait_for_selector('#live .match-info:has-text("North hall")')
    assert '12 May 2025' in page.inner_text('#live article:first-child .match-info')
    # A large public archive still searches past the last rendered card.
    page.evaluate("""() => {
      state.pageCap=67;
      const source=state.matches.find(m => m.id==='2');
      for(let i=0;i<1002;i++) state.matches.push({...source,id:'archive-'+i,
        name:'Archive '+i,created_at:'2020-01-01T00:00:00Z',team_b:['Rohan'],team_b_ids:['7']});
      state.matches.push({...source,id:'zz-final',name:'Oldest game',created_at:'2019-01-01T00:00:00Z',
        team_b:['Ziya'],team_b_ids:['3']});
      reloadData();
    }""")
    click('nav [data-view=history]')
    page.wait_for_selector('#moreResults')
    assert page.locator('#history article').count()==24
    click('#moreResults')
    assert page.locator('#history article').count()==48
    page.fill('#playerSearch','Ziya')
    page.wait_for_selector('#history article:has-text("Oldest game")')
    assert page.inner_text('#resultCount')=='1 result'
    click('nav [data-view=rankings]')
    click('#allTime')
    click('#rankings a:text-is("Ziya")')
    assert page.url.endswith('#player/3')
    page.wait_for_selector('#playerResults h2:text-is("Ziya")')
    assert 'Oldest game' in page.inner_text('#playerResults')
    click('nav [data-view=players]')
    click('[aria-label="Rename Ziya"]')
    page.fill('#newName','Zia')
    click('#renameForm button:text-is("Save name")')
    page.wait_for_selector('[aria-label="Rename Zia"]')
    page.evaluate('location.hash="player/3"')
    page.wait_for_selector('#playerResults h2:text-is("Zia")')
    assert 'Oldest game' in page.inner_text('#playerResults')
    assert not errors,errors
    browser.close()
server.shutdown()
print("Club feature checks passed")
