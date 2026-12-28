import { updatePaths } from "./honours.js";
import { newRallies, flyPoint, rollScore, tinyShuttle } from "./point.js";
// One renderer follows the active view. Never wait for graphics to score a rally.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const hero = document.querySelector(".hero [data-scene]");
const sequence=document.getElementById("sequence");
const intro=sequence.querySelector(".intro");
const skip=document.getElementById("skipScores");
let progress=0;
const still=()=>reduce.matches;
let pageEntry;
function applyMotion(){
  if (still()) pageEntry?.cancel();
  document.documentElement.toggleAttribute("data-still",still());
  if(still())document.querySelectorAll(".tab-flight,.rally-lane,.announcement,.confetti").forEach(el=>el.remove());
}
applyMotion();
let canvas = document.createElement("canvas");
canvas.setAttribute("aria-hidden", "true");
let arena,
  loading,
  failed = false,
  current,
  signature,
  ready = false;
// Use only motion events the browser already permits. No sensor data leaves this page.
window.addEventListener(
  "deviceorientation",
  (event) => {
    if (!still() && inView && !document.hidden && Number.isFinite(event.gamma))
      arena?.orient(event.gamma);
  },
  { passive: true },
);
const lowData =
  navigator.connection?.saveData ||
  /2g/.test(navigator.connection?.effectiveType || "");
const observer = window.IntersectionObserver
  ? new IntersectionObserver((entries) => {
      for (const entry of entries)
        if (entry.target === current) activate(entry.isIntersecting);
    })
  : null;
let inView = false;
let lightweight =
  reduce.matches || lowData || !window.ResizeObserver || !window.WebGL2RenderingContext;
let version = 0;

async function loadRenderer() {
  if (lightweight) {
    canvas.dataset.renderer = "2d";
    const { createLite } = await import("./lite.js");
    return createLite(canvas);
  }
  canvas.dataset.renderer = "3d";
  const { createArena } = await import("./arena.js");
  return createArena(canvas);
}

async function activate(visible) {

  const attempt = ++version;
  inView = visible;
  if (
    !ready ||
    !current ||
    !visible ||
    document.hidden ||
    failed
  ) {
    arena?.stop();
    return;
  }
  const host = current;
  try {
    loading ??= loadRenderer();
    const renderer = await loading;
    if (
      attempt !== version ||
      current !== host ||
      document.hidden
    )
      return;
    if (!renderer) throw Error("No rendering context");
    arena = renderer;
    if (canvas.parentElement !== host) host.append(canvas);
    arena.show(host.dataset.scene, host.dataset.serve, still(),progress);
    host.classList.add("rendered");
  } catch {
    console.warn("Switching to canvas fallback");
    if (attempt === version) fallback();
  }
}

function fallback() {
  arena?.stop();
  canvas.remove();
  current?.classList.remove("rendered");
  if (lightweight) {
    failed = true;
    hero.classList.add("no-renderer");
    return;
  }
  // A canvas bound to WebGL cannot subsequently get a 2D context.
  lightweight = true;
  canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  arena = loading = null;
  activate(inView);
}
canvas.addEventListener("webglcontextlost", fallback, { once: true });
export function syncScene() {
  const dialog = document.querySelector("dialog[open]");
  const host = dialog
    ? dialog.querySelector(".award, details[open] .serve-map")
    : document.querySelector("[data-page]:not([hidden]) [data-scene]");
  const key = host?.dataset.scene + "|" + (host?.dataset.serve || "");
  if (host === current && signature === key) return;

  ++version;
  observer?.disconnect();
  arena?.stop();
  current?.classList.remove("rendered");
  current = null;
  if (!host || failed) {
    canvas.remove();
    return;
  }
  current = host;
  if(host===hero)updateScroll();
  signature = key;
  inView = false;
  if (observer) observer.observe(host);
  else activate(true);
}
document.addEventListener("visibilitychange", () => activate(inView));
syncScene();
function start() {
  const init = () => {
    if (ready) return;
    ready = true;
    activate(inView);
  };
  if (window.requestIdleCallback) requestIdleCallback(init, { timeout: 1500 });
  else setTimeout(init, 250);
}
// Give scores priority, but don't leave a static image on a slow connection.
// Start the shuttle formation only after the opener finishes or is tapped.
const featured = document.getElementById("featured");
let scoreWaitExpired = false;
let warmed = false;
const scoreObserver = new MutationObserver(startWhenVisible);
const openerObserver = new MutationObserver(startWhenVisible);
function startWhenVisible() {
  if (document.getElementById("si")) {
    // Only warm the home animation after scores arrive.
    if (featured.firstElementChild && !lowData && !document.hidden && current === hero &&
        (!location.hash || location.hash === "#home") && !warmed) {
      warmed = true;
      (lightweight ? import("./lite.js") : import("./arena.js")).catch(() => {});
    }
    return;
  }
  if (!featured.firstElementChild && !scoreWaitExpired) return;
  clearTimeout(scoreTimeout);
  scoreObserver.disconnect();
  openerObserver.disconnect();
  requestAnimationFrame(start);
}
const scoreTimeout = setTimeout(() => {
  scoreWaitExpired = true;
  startWhenVisible();
}, 2500);
scoreObserver.observe(featured, { childList: true });
if (document.getElementById("si")) {
  openerObserver.observe(document.body, { childList: true });
}
startWhenVisible();
function updateScroll(){
  if (!sequence.offsetHeight) return;
  const travel=sequence.offsetHeight-hero.offsetHeight;
  progress=travel>0 ? Math.max(0,Math.min(1,scrollY/travel)) : 0;
  const fade=Math.max(0,1-progress*5);
  sequence.style.setProperty("--copy",fade);
  sequence.style.setProperty("--lift",(1-fade)*35+"px");
  const rise=Math.max(0,Math.min(1,(progress-.85)/.15));
  sequence.style.setProperty("--rise",(-rise*rise*(3-2*rise)*innerHeight*.27)+"px");
  intro.inert=fade<.1;
  if(current===hero) arena?.seek(progress);
}
function changeMotion(){
  const delta=document.getElementById("scores").getBoundingClientRect().top;
  applyMotion();
  if(sequence.offsetHeight && delta<innerHeight)scrollBy(0,document.getElementById("scores").getBoundingClientRect().top-delta);
  else if(current===hero)scrollTo(0,0);
  updateScroll();
  activate(inView);
}
reduce.addEventListener("change",changeMotion);
window.addEventListener("scroll",updateScroll,{passive:true});
window.addEventListener("resize",updateScroll);
skip.onclick=()=>{
  const scores=document.getElementById("scores");
  scores.scrollIntoView({behavior:"instant",block:"start"});
  scores.focus({preventScroll:true});
};
for(const card of document.querySelectorAll(".club-album figure,.club-board,#scores>section")){
  card.onpointermove=e=>{
    if(still() || e.pointerType!=="mouse" || document.body.classList.contains("managing"))return;
    const rect=card.getBoundingClientRect();
    card.style.setProperty("--yaw",((e.clientX-rect.left)/rect.width-.5)*4+"deg");
    card.style.setProperty("--pitch",(.5-(e.clientY-rect.top)/rect.height)*4+"deg");
  };
  card.onpointerleave=()=>{card.style.removeProperty("--yaw");card.style.removeProperty("--pitch")};
}
updateScroll();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) activate(inView);
});

function play(node, frames, duration = 400) {
  if (!still() && node?.animate)
    node.animate(frames, { duration, easing: "cubic-bezier(.2,.78,.25,1)" });
}
document.addEventListener("pointerdown", (event) => {
  const b = event.target.closest(".point-button");
  if (!b || still()) return;
  const ripple = document.createElement("i");
  ripple.style.left = event.offsetX + "px";
  ripple.style.top = event.offsetY + "px";
  b.append(ripple);
  setTimeout(() => ripple.remove(), 500);
});
document.addEventListener(
  "toggle",
  (event) => {
    if (event.target.matches("dialog, .score-overlay details")) syncScene();
    if (event.target.matches("details[open]")) {
      play(event.target.querySelector("p"), [
        { transform: "translateY(-5px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ]);
    }
  },
  true,
);
document.addEventListener("change", (e) => {
  if (e.target.matches("select, input[type=checkbox]"))
    play(e.target, [
      { boxShadow: "0 0 0 4px #36dabe66" },
      { boxShadow: "0 0 0 0 transparent" },
    ]);
});
function celebrate() {
  const host = document.querySelector("dialog[open]") || document.body;
  const layer = document.createElement("div");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden", "true");
  host.append(layer);
  for (let i = 0; i < (innerWidth<720 ? 16 : 42); i++) {
    const bit = document.createElement("i");
    bit.style.background = ["#c1fa52", "#45edea", "#ffd066", "#8da4ff"][i % 4];
    layer.append(bit);
    const x = (Math.random() - 0.5) * 104;
    bit.animate(
      [
        { transform: "translate(0,0)" },
        {
          transform:
            "translate(" +
            x * 0.73 +
            "vw,-" +
            (10 + Math.random() * 32) +
            "vh) rotate(240deg)",
          offset: 0.37,
          opacity: 1,
        },
        { transform: "translate(" + x + "vw,68vh) rotate(760deg)", opacity: 0 },
      ],
      { duration: 1250 + Math.random() * 600, easing: "ease-out" },
    );
  }
  setTimeout(() => layer.remove(), 1900);
}
let prior = new Map(),
  ranks = new Map();
export function scoreMotion(matches, score) {
  const next = new Map(matches.map(m=>[String(m.id),{...score(m),log:m.points.slice()}]));
  const spectator=!document.body.classList.contains("managing");
  const animated=!still() && !document.hidden && !!Element.prototype.animate;
  const visible =
    document.querySelector(".score-overlay[open]") ||
    document.querySelector("[data-page]:not([hidden])");
  const advances = [];
  let winner;
  // Compare the saved logs before animating any copy of the board.
  // Initial load, metadata changes and undos simply render the current state.
  if (animated) {
    for (const card of visible?.querySelectorAll(".match-card, [data-score-id]") || []) {
      const id = card.dataset.match || card.dataset.scoreId;
      const before = prior.get(id), after = next.get(id);
      if (!before || !after || !newRallies(before.log, after.log).length) continue;
      const board = card.querySelector(".score, .strip-line");
      if (!board) continue;
      board.querySelectorAll("strong").forEach((digit, i) => {
        const key = i === 0 ? "a" : "b";
        if (before[key] !== after[key]) rollScore(digit, before[key]);
      });
      if (!after.winner) flyPoint(board, before.server, after.server);
      if (after.streakSide && after.streakSide !== before.streakSide)
        board.querySelector("[data-streak]")?.classList.add("streak-start");
    }
  }
  for (const [id, b] of next) {
    const a = prior.get(id);
    if (!animated || !a || a.winner || !b.winner || !newRallies(a.log,b.log).length) continue;
    if (matches.some(m => m.tournament_id && String(m.id) === id)) advances.push(id);
    if (spectator &&
        (visible?.dataset.page==="matches" || [...(visible?.querySelectorAll(".match-card") || [])].some(c=>c.dataset.match===id)))
      winner = matches.find((m) => String(m.id) === id);
  }
  prior = next;
  updatePaths(advances, next);
  const positions = new Map();
  document.querySelectorAll("#rankings .profile").forEach((row, index) => {
    const name = row.querySelector("summary a").textContent;
    positions.set(name, index);
    if (ranks.has(name) && ranks.get(name) !== index) {
      play(
        row,
        [
          {
            transform:
              "translateY(" + Math.sign(ranks.get(name) - index) * 28 + "px)",
            opacity: 0.6,
          },
          { transform: "none", opacity: 1 },
        ],
        560,
      );
    }
  });
  ranks = positions;
  syncScene();
  if (
    winner &&
    Element.prototype.animate &&
    !still() &&
    !document.hidden &&
    (!document.querySelector("dialog[open]") ||
      document.querySelector(".score-overlay[open] .match-card")?.dataset
        .match === String(winner.id))
  ) {
    celebrate();
    announce(
      "MATCH WINNER",
      next.get(String(winner.id)).winner === 1 ? winner.team_a : winner.team_b,
    );
  }
}

export function announce(label, teamA, teamB) {
  if (still() || document.body.classList.contains("managing")) return;
  document.querySelector(".announcement")?.remove();
  const panel = document.createElement("div");
  panel.className = "announcement";
  const add = (tag, copy) => {
    const item = document.createElement(tag);
    item.textContent = copy;
    panel.append(item);
  };
  if (label==="MATCH WINNER") {
    const icon=document.querySelector('[data-view="tournaments"] svg').cloneNode(true);
    icon.classList.add("winner-cup");
    panel.append(icon);
  }
  add("small", label);
  add("span", teamA.join(" / "));
  if (teamB) {
    add("em", "VS");
    add("span", teamB.join(" / "));
  }
  (document.querySelector("dialog[open]") || document.body).append(panel);
  setTimeout(() => panel.remove(), 2250);
}

export function transitionTab(from, to) {
  pageEntry?.cancel();
  document.querySelector(".tab-flight")?.remove();
  if (!from || still() || document.hidden || document.getElementById("si") || !Element.prototype.animate) return;
  const tabs = Array.from(document.querySelectorAll(".navigation [data-view]"), button => button.dataset.view);
  const start = tabs.indexOf(from), end = tabs.indexOf(to);
  if (start < 0 || end < 0 || start === end) return;
  const dir = end > start ? 1 : -1;
  const page = document.querySelector('[data-page="' + to + '"]');
  pageEntry = page.animate([
    { opacity: .35, transform: 'translateX(' + (-14 * dir) + 'px)' },
    { opacity: 1, transform: 'none' }
  ], { duration: 300, easing: 'cubic-bezier(.2,.75,.28,1)' });

  const flight = document.createElement("div");
  flight.className = "tab-flight";
  flight.setAttribute("aria-hidden","true");
  flight.dataset.direction = dir;
  flight.append(tinyShuttle());
  document.body.append(flight);
  const glide = flight.animate([
    { transform: 'translateX(' + (-55 * dir) + 'vw) scaleX(' + dir + ')', opacity: 0 },
    { opacity: 1, offset: .16 }, { opacity: 1, offset: .8 },
    { transform: 'translateX(' + (55 * dir) + 'vw) scaleX(' + dir + ')', opacity: 0 }
  ], { duration: 360, easing: 'cubic-bezier(.32,.12,.64,.95)' });
  glide.onfinish = glide.oncancel = () => flight.remove();
}
