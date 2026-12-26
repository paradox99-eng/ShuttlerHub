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
  grid.style.setProperty("--rounds", plan.at(-1)?.r || 1);
  for (const x of plan) {
    const span = 2 ** (x.r - 1);
    const branch = element("div");
    branch.className = x.r > 1 ? "branch fed" : "branch";
    branch.style.gridColumn = x.r;
    branch.style.gridRow = (1 + x.slot * span) + " / span " + span;
    if (x.count > 1) branch.classList.add(x.slot % 2 ? "lower" : "upper");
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
    grid.append(branch);
  }
  return grid;
}
