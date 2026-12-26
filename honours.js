import { bracketPlan } from "./cups.js";
import { matchState } from "./scoring.js";

function element(tag, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function renderPodium(players) {
  const stage = document.getElementById("medals");
  const top = players.slice(0, 3);
  const signature = JSON.stringify(top.map(p => [p.id, p.name, p.wins]));
  if (stage.dataset.leaders === signature) return;
  stage.dataset.leaders = signature;
  stage.hidden = !top.length;
  stage.replaceChildren();
  top.forEach(({ id, name, wins }, index) => {
    const link = element("a");
    link.href = "#player/" + encodeURIComponent(id);
    link.setAttribute("aria-label", "Rank " + (index + 1) + ", " + name + ", " + wins + " wins");
    link.append(element("strong", name), element("small", wins + (wins === 1 ? " win" : " wins")), element("b", index + 1));
    stage.append(link);
  });
}

export function drawCup(cup, matches, openBoard) {
  const labels = new Map(cup.entrant_ids.map((id,i) => [id, cup.entrants[i]]));
  const plan = bracketPlan(cup, matches);
  const grid = element("div");
  grid.className = "draw-tree";
  grid.dataset.cup = cup.id;
  const slots = new Map();
  const links = [];
  const layer = svg("svg");
  layer.setAttribute("aria-hidden","true");
  grid.append(layer);
  grid.style.setProperty("--rounds", plan.at(-1)?.r || 1);
  for (const x of plan) {
    const span = 2 ** (x.r - 1);
    const branch = element("div");
    branch.className = x.r > 1 ? "branch fed" : "branch";
    slots.set(x.r + "/" + x.slot, branch);
    branch.style.gridColumn = x.r;
    branch.style.gridRow = (1 + x.slot * span) + " / span " + span;

    const card = element("div");
    card.className = "bracket-slot";
    if (x.count === 1) card.classList.add("final-slot");
    const head = element("small", x.count === 1 ? "Final" :
      (x.count === 2 ? "Semifinal" : x.count === 4 ? "Quarterfinal" : "Round " + x.r + " · Match") + " " + (x.slot + 1));
    const score = x.match && matchState(x.match);
    const status = score?.winner ? "Finished" : x.match?.points.length ? "Live" : "Upcoming";
    head.append(element("span", status));
    card.append(head);
    for (const [side, ids] of [x.a, x.b].entries()) {
      const name = ids ? ids.map(id => labels.get(id) || "Unknown player").join(" / ")
        : "Winner of match " + (2 * x.slot + side + 1);
      const row = element("div");
      row.className = "draw-team";
      if (score?.winner === side + 1) row.classList.add("victor");
      const scores = score ? score.games.map(game => game[side]) : [];
      if (score && !score.winner) scores.push(side ? score.b : score.a);
      row.append(element("span", name), element("strong", scores.join("  ")));
      card.append(row);
    }
    if (score?.winner) {
      branch.classList.add("advanced");
      const team = score.winner === 1 ? x.match.team_a : x.match.team_b;
      card.append(element("b", (cup.format === "doubles" ? "Winners: " : "Winner: ") + team.join(" / ")));
    }
    if (x.match) {
      const button = element("button", "Scoreboard");
      button.onclick = () => openBoard(x.match);
      card.append(button);
    }
    branch.append(card);
    if (x.count === 1 && score?.winner) {
      const champion = element("div");
      champion.className = "champion";
      champion.append(element("small", cup.format === "doubles" ? "Champions" : "Champion"),
        element("strong", card.querySelector(".victor span").textContent));
      branch.append(champion);
    }
    if (x.count > 1 || score?.winner) {
      const line = svg("path");
      line.setAttribute("pathLength","1");
      const id = score?.winner ? String(x.match.id) : null;
      if (id) line.classList.add("won");
      layer.append(line);
      links.push({ id, card, line, x });
    }
    grid.append(branch);
  }
  for (const link of links) {
    const {r, slot, count} = link.x;
    link.final = count === 1;
    link.target = link.final ? link.card.nextElementSibling :
      slots.get((r+1) + "/" + Math.floor(slot/2)).querySelectorAll(".draw-team")[slot%2];
    observer.observe(link.card);
    observer.observe(link.target);
  }
  trees.set(grid, links);
  observer.observe(grid);
  return grid;
}

function svg(tag) {
  return document.createElementNS("http://www.w3.org/2000/svg", tag);
}

// The SVG shares the grid's scroll origin. Only layout changes need new coordinates.
const trees = new Map();
const observer = new ResizeObserver(() => updatePaths());
const arrivals = new Map();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
reduced.addEventListener("change", () => {
  if (!reduced.matches) return;
  arrivals.clear();
  for (const grid of trees.keys()) {
    grid.querySelectorAll(".spark").forEach(node => node.remove());
    grid.querySelectorAll(".arrival,.drawing").forEach(node => node.classList.remove("arrival","drawing"));
  }
});
export function resetTrees(box) {
  const scroll = new Map();
  for (const grid of trees.keys()) {
    if (box.contains(grid)) scroll.set(grid.dataset.cup, grid.scrollLeft);
  }
  observer.disconnect();
  trees.clear();
  return scroll;
}

function positionLink(link, origin) {
  const a = link.card.getBoundingClientRect();
  const b = link.target.getBoundingClientRect();
  if (link.final) {
    const x = a.left + a.width/2 - origin.left;
    return `M${x} ${a.bottom-origin.top} V${b.top-origin.top}`;
  }
  const x = a.right - origin.left, y = a.top + a.height/2 - origin.top;
  const end = link.target.parentElement.getBoundingClientRect().left - origin.left;
  const mid = (x + end)/2, dest = b.top + b.height/2 - origin.top;
  const bend = Math.min(8, Math.abs(dest-y)/2);
  const step = bend * Math.sign(dest-y);
  return `M${x} ${y} H${mid-bend} Q${mid} ${y} ${mid} ${y+step} V${dest-step} Q${mid} ${dest} ${mid+bend} ${dest} H${end}`;
}

// Queue a newly saved win while its scoreboard is open. Round creation can
// rebuild the bracket mid-flight, so resume using the original start time.
export function updatePaths(ids = [], scores) {
  if (scores) {
    for (const id of arrivals.keys()) if (!scores.get(id)?.winner) arrivals.delete(id);
    if (!reduced.matches) for (const id of ids) arrivals.set(id, null);
    // Newly mounted grids are measured by ResizeObserver after layout.
    return;
  }

  if (document.hidden || document.querySelector(".score-overlay[open]")) return;
  for (const [grid, links] of trees) {
    if (!grid.offsetWidth) continue;
    const origin = grid.querySelector("svg").getBoundingClientRect();
    const paths = links.map(link => positionLink(link, origin));
    links.forEach(({line, target, id}, i) => {
      line.setAttribute("d", paths[i]);
      if (line.nextElementSibling?.matches(".spark")) line.nextElementSibling.setAttribute("d", paths[i]);
      if (!arrivals.has(id) || line.classList.contains("drawing")) return;
      const now = performance.now();
      if (arrivals.get(id) === null) {
        arrivals.set(id, now);
        setTimeout(() => { if (arrivals.get(id) === now) arrivals.delete(id); }, 1200);
      }
      const elapsed = now - arrivals.get(id);
      if (elapsed >= 1200) return;
      const spark = line.cloneNode();
      spark.setAttribute("class", "spark");
      line.after(spark);
      const name = target.querySelector("span, strong");
      for (const node of [line, spark, name]) node.style.setProperty("--elapsed", -elapsed + "ms");
      line.classList.add("drawing");
      name.classList.add("arrival");
      name.addEventListener("animationend", () => {
        line.classList.remove("drawing");
        name.classList.remove("arrival");
        arrivals.delete(id);
      }, {once:true});
      spark.addEventListener("animationend", () => spark.remove(), {once:true});
    });
  }
}
document.addEventListener("visibilitychange", () => updatePaths());
