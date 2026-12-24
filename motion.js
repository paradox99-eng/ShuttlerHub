// One renderer follows the active view. Never wait for graphics to score a rally.
const root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const toggle = document.getElementById("motion");
let canvas = document.createElement("canvas");
canvas.setAttribute("aria-hidden", "true");
let optedIn = false,
  paused = false,
  arena,
  loading,
  failed = false,
  current,
  signature,
  ready = false;
try {
  paused = localStorage.getItem("hub-motion") === "off";
} catch {}
const enabled = () => !paused && (!reduce.matches || optedIn);
// Use only motion events the browser already permits. No sensor data leaves this page.
window.addEventListener(
  "deviceorientation",
  (event) => {
    if (enabled() && inView && !document.hidden && Number.isFinite(event.gamma))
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
  lowData || !window.ResizeObserver || !window.WebGL2RenderingContext;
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
    !enabled() ||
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
      !enabled() ||
      document.hidden
    )
      return;
    if (!renderer) throw Error("No rendering context");
    arena = renderer;
    if (canvas.parentElement !== host) host.append(canvas);
    arena.show(host.dataset.scene, host.dataset.serve);
    host.classList.add("rendered");
  } catch {
    if (attempt === version) fallback();
  }
}

function fallback() {
  arena?.stop();
  canvas.remove();
  current?.classList.remove("rendered");
  if (lightweight) {
    failed = true;
    document.querySelector(".scene-switch").hidden = true;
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
  if (host === current && signature === key && enabled()) return;
  ++version;
  observer?.disconnect();
  arena?.stop();
  current?.classList.remove("rendered");
  current = null;
  if (!enabled() || !host || failed) {
    canvas.remove();
    return;
  }
  current = host;
  signature = key;
  inView = false;
  if (observer) observer.observe(host);
  else activate(true);
}
function options() {
  root.dataset.motion = enabled() ? "on" : "off";
  toggle.hidden = false;
  toggle.textContent = enabled() ? "Ⅱ" : "▶";
  toggle.title = enabled() ? "Pause animations" : "Play animations";
  toggle.setAttribute("aria-label", toggle.title);
  document.querySelector(".scene-switch").hidden = !enabled() || failed;
  if (!enabled()) {
    document
      .querySelectorAll(".announcement,.confetti")
      .forEach((el) => el.remove());
    document.getAnimations?.().forEach((a) => a.cancel());
  }
  syncScene();
}
toggle.onclick = () => {
  paused = enabled();
  optedIn = !paused && reduce.matches;
  try {
    localStorage.setItem("hub-motion", paused ? "off" : "on");
  } catch {}
  options();
};
function resetPreference() {
  optedIn = false;
  options();
}
if (reduce.addEventListener) reduce.addEventListener("change", resetPreference);
else reduce.addListener(resetPreference);
document.addEventListener("visibilitychange", () => activate(inView));
document.querySelectorAll("[data-model]").forEach((button) => {
  button.onclick = () => {
    for (const other of document.querySelectorAll("[data-model]"))
      other.setAttribute("aria-pressed", String(other === button));
    const host = document.querySelector(".hero [data-scene]");
    host.dataset.scene = button.dataset.model;
    ready = true;
    if (current === host && inView) {
      signature = host.dataset.scene + "|";
      activate(true);
      return;
    }
    syncScene();
  };
});
options();
function start() {
  const init = () => {
    if (ready) return;
    ready = true;
    activate(inView);
  };
  if (window.requestIdleCallback) requestIdleCallback(init, { timeout: 1500 });
  else setTimeout(init, 250);
}
requestAnimationFrame(start);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) activate(inView);
});

function play(node, frames, duration = 400) {
  if (enabled() && node?.animate)
    node.animate(frames, { duration, easing: "cubic-bezier(.2,.78,.25,1)" });
}
document.addEventListener("pointerdown", (event) => {
  const b = event.target.closest(".point-button");
  if (!b || !enabled()) return;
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
  for (let i = 0; i < 42; i++) {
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
  const next = new Map(matches.map((m) => [String(m.id), score(m)]));
  const visible =
    document.querySelector(".score-overlay[open]") ||
    document.querySelector("[data-page]:not([hidden])");
  let winner;
  for (const card of visible?.querySelectorAll(".match-card") || []) {
    const id = card.dataset.match,
      a = prior.get(id),
      b = next.get(id);
    if (!a || !b) continue;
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
    if (a && !a.winner && b.winner)
      winner = matches.find((m) => String(m.id) === id);
  }
  prior = next;
  const positions = new Map();
  document.querySelectorAll("#rankings .profile").forEach((row, index) => {
    const name = row.querySelector("b").textContent;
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
    enabled() &&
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
  if (!enabled()) return;
  document.querySelector(".announcement")?.remove();
  const panel = document.createElement("div");
  panel.className = "announcement";
  const add = (tag, copy) => {
    const item = document.createElement(tag);
    item.textContent = copy;
    panel.append(item);
  };
  add("small", label);
  add("span", teamA.join(" / "));
  if (teamB) {
    add("em", "VS");
    add("span", teamB.join(" / "));
  }
  (document.querySelector("dialog[open]") || document.body).append(panel);
  setTimeout(() => panel.remove(), 2250);
}
