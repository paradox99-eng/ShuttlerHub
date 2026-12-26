import { newRallies, flyPoint } from "./point.js";
// One renderer follows the active view. Never wait for graphics to score a rally.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const hero = document.querySelector(".hero [data-scene]");
const sequence=document.getElementById("sequence");
const intro=sequence.querySelector(".intro");
const skip=document.getElementById("skipScores");
let progress=0;
const still=()=>reduce.matches;
function applyMotion(){
  document.documentElement.toggleAttribute("data-still",still());
  if(still())document.querySelectorAll(".rally-lane,.announcement,.confetti").forEach(el=>el.remove());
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
const scoreObserver = new MutationObserver(startWhenVisible);
const openerObserver = new MutationObserver(startWhenVisible);
function startWhenVisible() {
  if (document.getElementById("si")) return;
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
  // Warm the module cache without starting a second animation behind the opener.
  if (!lowData) (lightweight ? import("./lite.js") : import("./arena.js")).catch(() => {});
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
  const animated=spectator && !still() && !document.hidden && !!Element.prototype.animate;
  const visible =
    document.querySelector(".score-overlay[open]") ||
    document.querySelector("[data-page]:not([hidden])");
  let winner;
  for (const card of visible?.querySelectorAll(".match-card") || []) {
    const id = card.dataset.match,
      a = prior.get(id),
      b = next.get(id);
    if (!a || !b || !animated) continue;
    const additions=newRallies(a.log,b.log);
    if (!additions.length) continue;
    flyPoint(card.querySelector(".score"),additions);
    card.querySelectorAll(".score-team").forEach((side, i) => {
      const field = i ? "b" : "a";
      if (a[field] !== b[field]) {
        play(
          side.querySelector("strong"),
          [
            { transform: "translateY(12%) scale(.89)", opacity: 0.4 },
            {
              transform: "translateY(-3%) scale(1.06)",
              color: "#baff54",
              offset: 0.48,
            },
            { transform: "none", opacity: 1 },
          ],
          315,
        );
        play(
          side,
          [
            { boxShadow: "inset 0 0 0 3px #58ebe8" },
            { boxShadow: "inset 0 0 0 0 transparent" },
          ],
          480,
        );
      }
      if (a.server !== b.server && b.server === i + 1)
        play(side.querySelector("small"), [
          { transform: "translateX(-8px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ]);
    });
  }
  for (const [id, b] of next) {
    const a = prior.get(id);
    if (animated && a && !a.winner && b.winner && newRallies(a.log,b.log).length &&
        (visible?.dataset.page==="matches" || [...(visible?.querySelectorAll(".match-card") || [])].some(c=>c.dataset.match===id)))
      winner = matches.find((m) => String(m.id) === id);
  }
  prior = next;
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
