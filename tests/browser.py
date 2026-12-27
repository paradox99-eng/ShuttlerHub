import http.server,threading
threading.Thread(target=http.server.HTTPServer(("127.0.0.1",8080),__import__("functools").partial(http.server.SimpleHTTPRequestHandler,directory="dist")).serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
w=sync_playwright().start()
browser=w.chromium.launch(executable_path=__import__('os').getenv('CHROMIUM_PATH'))
p=browser.new_page(viewport={'width':390,'height':840},service_workers='block',reduced_motion='reduce')
p.set_default_timeout(20000)
errors=[]
p.add_init_script("""
window.locks = 0;
Object.defineProperty(navigator, 'wakeLock', { value: {
  async request(type) {
    if (type !== 'screen') throw Error(type);
    const lock = new EventTarget();
    window.locks++;
    lock.release = async () => {
      window.locks--;
      lock.dispatchEvent(new Event('release'));
    };
    return lock;
  }
}});
""")
p.on('pageerror',lambda e: errors.append(str(e)))
p.route('**/supabase.js',lambda r:r.fulfill(path='tests/mock.js',content_type='application/javascript',headers={'access-control-allow-origin':'*'}))
p.goto('http://127.0.0.1:8080/')
p.wait_for_timeout(250)
def resize(n):p.set_viewport_size({'width':n,'height':900})
click=p.click
# Public links work for spectators, including direct visits and live changes.
resize(320)
p.wait_for_selector('#featured .score')
assert " ".join(p.inner_text("#featuredTitle").split()) == "Who's playing now?"
assert p.locator("#scoreStrip .strip-score").bounding_box()["y"] < 800
click("#skipScores")
assert p.locator("#featured .score").bounding_box()["y"] < 470
assert not p.locator('.scene-switch, .orbit, .lanes, #motion').count()
assert p.evaluate("Array.from(document.querySelectorAll('.club-album img'), i=>i.naturalWidth>0)") == [True, True]
p.evaluate("Object.defineProperty(navigator, 'share', {value: data => window.shared = data})")
click('#featured .share-match')
link = p.evaluate("window.shared.url")
assert link == 'http://127.0.0.1:8080/#match/1'
p.goto(link)
p.reload()
p.wait_for_selector('#sharedMatch article')
assert p.inner_text('#sharedMatch h3') == 'Friday doubles'
assert 'Parthib Dutta' in p.inner_text('#sharedMatch .is-serving')
assert not p.locator('#sharedMatch .opening-receiver').count()
assert not p.locator('#sharedMatch .point-button, .delete-match, #roster button').count()
p.evaluate("Object.defineProperty(navigator, 'clipboard', {value: {writeText: url => window.copied = url}})")
click('#sharedMatch .share-match')
assert p.evaluate("window.copied") == link
p.evaluate("state.matches[0].points.push(2); reloadData()")
p.wait_for_selector('#sharedMatch .score-team:nth-child(2) strong:text-is("1")')
p.goto(link[:-1]+'2')
p.wait_for_selector('#sharedMatch .complete')
p.evaluate("state.matches[1].published = false; reloadData()")
p.wait_for_selector('#sharedMatch .empty')
assert not p.locator('#sharedMatch .share-match').count()
p.goto(link[:-1]+'missing')
p.wait_for_selector('#sharedMatch .empty')
p.goto('http://127.0.0.1:8080/#home')
p.reload()
p.wait_for_selector('#featured article')
resize(1360)
resize(360)
fill=p.fill
nav=lambda v:click('nav [data-view='+v+']')
def fits():
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
assert not p.locator('.point-button').count()
for n in [320,390,768,920,1360]:
 resize(n)
 for v in ['matches','history','tournaments','rankings','home']:
  nav(v);fits()
assert p.evaluate('window.locks') == 0
# Search only completed matches, including both doubles partners after a refresh.
resize(320)
nav('history')
fill('#playerSearch','  ROHa  ')
assert p.inner_text('#resultCount') == '1 result'
assert p.inner_text('#history article:visible h3') == 'Club singles'
fill('#playerSearch','Friday')
p.wait_for_selector('#noPlayerResults')
fill('#playerSearch',' banER ')
p.wait_for_selector('#noPlayerResults')
p.evaluate('state.matches[0].points=Array(42).fill(1); reloadData()')
p.wait_for_selector('#history article:visible')
assert p.inner_text('#history article:visible h3') == 'Friday doubles'
for query in ['PARTHIB   du', 'rah', 'Abhishek', 'Dev']:
 fill('#playerSearch', query)
 fits()
 assert p.locator('#history article:visible').count() == (2 if query == 'Dev' else 1)
fill('#playerSearch','Friday')
p.wait_for_selector('#noPlayerResults')
click('#clearSearch')
assert p.inner_text('#resultCount') == '2 results'
assert p.text_content('#boardTitle') == 'Latest result'
assert p.locator('#history article:visible').count() == 2
assert p.evaluate("document.activeElement.id") == 'playerSearch'
nav('home')
resize(360)
click('#theme');p.reload();p.wait_for_selector('#featured article')
assert p.get_attribute('html','data-theme')=='light'
click('#theme')
click('#login');fill('#email','test@example.com');click('#sendButton');fill('#otp','11111111');click('#verifyButton')
assert 'Check your code' in p.inner_text('#authStatus')
fill('#otp','01234567');click('#verifyButton');fill('#factorCode','123456');click('#factorSubmit')
nav('matches')
p.wait_for_selector('#live .wake-status')
assert p.evaluate('window.locks') == 1
p.evaluate("""() => {
  Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
}""")
assert p.evaluate('window.locks') == 0
p.evaluate("delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'))")
p.wait_for_selector('#live .wake-status')
assert p.evaluate('window.locks') == 1
nav('rankings')
assert p.evaluate('window.locks') == 0
nav('matches')
for b in ['Start timer','Pause','Resume','Stop timer','Restart']:
 click('#live button:text-is("'+b+'")')
p.reload();p.wait_for_selector('#login');click('#login');fill('#email','test@example.com');click('#sendButton');fill('#otp','01234567');click('#verifyButton');fill('#factorCode','123456');click('#factorSubmit');nav('matches');assert 'Pause' in p.inner_text('#live')
click('#live summary')
click('#live .board-expand')
click('dialog[open] .point-button >> nth=1')
assert p.inner_text('dialog[open] .score strong >> nth=1')=='1'
click('dialog[open] button:text-is("Undo")')
assert 'Pause' in p.inner_text('dialog[open]')
# Check the same scorer view across breaks, undo, and a burst across 11.
assert not p.locator('dialog[open] .change-ends').count()
p.evaluate("state.matches[0].points=Array(20).fill(1); reloadData()")
p.wait_for_selector('dialog[open] .score strong:text-is("20")')
click('dialog[open] .point-button >> nth=0')
p.wait_for_selector('dialog[open] .change-ends:has-text("before game 2")')
p.select_option('dialog[open] .opening-server','2')
p.wait_for_selector('dialog[open] .is-serving:has-text("Abhishek")')
p.select_option('dialog[open] .opening-receiver','2')
p.wait_for_selector('dialog[open] .service-label:has-text("Dev")')
click('dialog[open] button:text-is("Start timer")')
assert 'Change ends' in p.inner_text('dialog[open] .change-ends')
click('dialog[open] button:text-is("Undo")')
p.wait_for_selector('dialog[open] .change-ends',state='detached')
p.evaluate("state.matches[0].points=[...Array(21).fill(1),...Array(21).fill(2),...Array(9).fill(2)]; reloadData()")
p.wait_for_selector('dialog[open] .score strong:text-is("9")')
p.evaluate('''() => {
  const b = document.querySelectorAll('dialog[open] .point-button')[1];
  b.click(); b.click(); b.click();
}''')
p.wait_for_selector('body:not([aria-busy])')
assert 'Change ends' in p.inner_text('#notice')
assert p.inner_text('dialog[open] .score strong >> nth=1') == '12'
click('dialog[open] button:text-is("Undo")')
p.wait_for_selector('dialog[open] .change-ends:has-text("Game 3")')
p.evaluate("state.matches[0].points=Array(11).fill(1); reloadData()")
p.wait_for_selector('dialog[open] .change-ends',state='detached')
click('dialog[open] .board-expand')
assert p.locator('#live details[open]').count()
for n in [320,390,768,920,1100,1360]:
 resize(n);fits()
 a,b=p.locator('#live .point-button').all()
 assert a.bounding_box()['y']==b.bounding_box()['y']
resize(360)
click('#live button:text-is("Unpublish")')
assert not p.locator("#live .share-match").count()
click('#live button:text-is("Publish")')
nav('players');fill('#playerName','Ankit');click('#player button')
nav('create');fill('#matchName','Test');p.select_option('#a1','1');p.select_option('#b1','1');click('#create button')
assert 'distinct' in p.inner_text('#notice')
p.select_option('#b1','2');p.select_option('#firstServer','b1');click('#create button')
assert p.locator('#live article').count()==2
assert p.evaluate('state.matches[0].first_server') == 'b1'
assert p.inner_text('#live article:first-child .score-team:nth-child(2) .is-serving').replace('\u00a0',' ') == 'Serving · Right court'
nav('create');p.select_option('#format','doubles');p.select_option('#a2','0');p.select_option('#b2','3');p.select_option('#firstServer','b2');p.select_option('#firstReceiver','2');click('#create button')
assert p.locator('#live article').count()==3
assert 'Ziya' in p.inner_text('#live article:first-child .is-serving')
assert 'Aarav' in p.inner_text('#live article:first-child .service-label:not(.is-serving)')
p.select_option('#live article:first-child .opening-server','a2')
p.wait_for_selector('#live article:first-child .is-serving:has-text("Aarav")')
click('#live article:first-child .point-button >> nth=1')
p.wait_for_selector('#live article:first-child .opening-server',state='detached')
assert 'Karan' in p.inner_text('#live article:first-child .is-serving')
click('#live article:first-child button:text-is("Undo")')
p.wait_for_selector('#live article:first-child .is-serving:has-text("Aarav")')
fits()
nav('tournaments');fill('#cupName','Club')
for id in ["1","0","3","2"]:click('#cupPlayers input[value="'+id+'"]')
click('#cupForm button')
assert p.evaluate('state.tournaments[0].entrant_ids')==['1','0','3','2']
assert p.evaluate('state.tournaments[0].entrants')==['Dev','Aarav','Ziya','Karan']
p.wait_for_timeout(450)
assert p.locator('#cups button').count()==2
p.evaluate('state.matches.slice(0,2).forEach(m=>m.points=Array(21).fill(1));reloadData()')
p.wait_for_timeout(550)
assert p.locator('#cups button').count()==3
assert p.locator("#cups .advanced").count()==2
assert p.locator("#cups .fed .draw-team").count()==2
# Simulate overlapping taps and a busy notification during a cup final.
click('#cups button >> nth=2')
assert p.evaluate('window.locks') == 1
p.select_option('dialog[open] .opening-server','b1')
p.wait_for_selector('dialog[open] .score-team:nth-child(2) .is-serving')
p.evaluate("""() => {
  const buttons = document.querySelectorAll("dialog[open] .point-button");
  for (const side of [0, 1, 0, 1, 0]) buttons[side].click();
  document.querySelector("dialog[open] nav button")?.click();
}""")
p.wait_for_selector('body:not([aria-busy])')
assert p.evaluate('state.matches[0].points') == [1,2,1,2,1]
p.evaluate("""() => {
  const button = document.querySelector("dialog[open] .point-button");
  for (let i=0; i<25; i++) button.click();
  document.querySelector("dialog[open] nav button").click();
}""")
p.wait_for_selector('#decision[open]')
assert p.inner_text('#decisionTitle') == 'Save winning point?'
click('#decisionCancel')
p.wait_for_selector('body:not([aria-busy])')
# Cancel keeps the preceding rallies but discards the winning tap and extras.
assert p.evaluate('state.matches[0].points.length') == 22
assert p.inner_text('dialog[open] .score strong >> nth=0') == '20'
assert 'MATCH POINT' in p.inner_text('dialog[open]')
click('dialog[open] .point-button >> nth=0')
click('#decisionAccept')
p.wait_for_selector('body:not([aria-busy])')
assert p.evaluate('state.matches[0].points.length') == 23
assert 'MATCH COMPLETE' in p.inner_text('dialog[open]')
assert p.evaluate('window.locks') == 0
for attempt in range(2):
 p.keyboard.press('Escape')
 p.wait_for_selector('main > #notice',state='attached')
 assert p.locator('#notice').count() == 1
 assert 'null' not in p.inner_text('main')
 if attempt == 0: click('#cups button >> nth=2')
# A cup score cannot be individually deleted.
nav('history')
assert not p.locator('#history article:has-text("Club ·") .delete-match').count()
nav('players')
click('[aria-label="Rename Dev"]')
fill('#newName','Karan')
click('#renameForm button:text-is("Save name")')
p.wait_for_selector('#renameError:has-text("already")')
fill('#newName','Devin')
click('#renameForm button:text-is("Save name")')
p.wait_for_selector('[aria-label="Rename Devin"]')
assert p.evaluate('state.tournaments[0].entrant_ids[0]') == '1'
assert p.evaluate('state.tournaments[0].entrants[0]') == 'Devin'
assert p.evaluate('state.matches.find(m=>m.id==="2").team_a[0]') == 'Devin'
nav('history')
assert p.locator('#history .delete-match').count() == 1
click('#history .delete-match')
assert p.inner_text('#decisionTitle') == 'Archive match?'
assert p.evaluate("document.activeElement.id") == 'decisionCancel'
p.keyboard.press('Escape')
p.wait_for_selector('body:not([aria-busy])')
assert p.locator('#history .delete-match').count() == 1
click('#history .delete-match')
click('#decisionAccept')
p.wait_for_selector('#history .delete-match',state='detached')
assert p.evaluate('state.matches.some(m=>m.id==="2" && m.archived_at && !m.published && m.points.length === 21)')
# Build a public doubles draw alongside a private singles cup.
p.evaluate("""() => {
  for (let i=5; i<8; i++) state.players.push({id:"guest-"+i,name:"Guest "+i});
  reloadData();
}""")
nav('tournaments')
p.wait_for_selector('#cupPlayers label:nth-child(8)')
p.select_option('#cupFormat','doubles')
p.select_option('#cupSize','8')
assert p.locator('#cupPairs select').count() == 16
p.select_option('#cupSize','4')
resize(320)
fits()
for i, name in enumerate(["Aarav","Devin","Karan","Ziya","Ankit","Guest 5","Guest 6","Guest 7"]):
 p.locator('#cupPairs select').nth(i).select_option(label=name)
assert p.locator('#cupPairs select').nth(1).locator('option[value="0"]').is_disabled()
fill('#cupName','Pairs')
click('#cupPublic')
click('#cupForm button')
p.wait_for_selector('#cups article:first-child:has-text("Doubles knockout")')
assert p.evaluate('state.tournaments[0].format') == 'doubles'
assert p.evaluate('state.matches[0].published') is True
assert p.evaluate('state.matches[0].format') == 'doubles'
p.evaluate("""() => {
  const cup = state.tournaments[0];
  for (const m of state.matches.filter(m=>m.tournament_id===cup.id))
    m.points = Array(21).fill(m.bracket_slot === 0 ? 2 : 1);
  reloadData();
}""")
p.wait_for_selector('#cups article:first-child .final-slot button')
assert p.evaluate('state.matches[0].team_a_ids') == ['2','3']
assert p.evaluate('state.matches[0].team_a') == ['Karan','Ziya']
assert p.evaluate('state.matches[0].team_b') == ['Ankit','Guest 5']
click('#cups article:first-child .final-slot button')
assert p.locator('dialog[open] .opening-server option').count() == 4
p.keyboard.press('Escape')
p.evaluate('state.matches[0].points=Array(21).fill(2);reloadData()')
p.wait_for_selector('#cups article:first-child .final-slot:has-text("Winners: Ankit / Guest 5")')
fits()
assert not errors, errors
click('#login');p.wait_for_timeout(100)
assert not p.locator('.point-button').count()
p.wait_for_selector('#cups .final-slot:has-text("Winners: Ankit / Guest 5")')
assert p.locator('#cups article').count() == 1
print('PASS')
browser.close()
