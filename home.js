import { matchState } from "./scoring.js";

// This summary and the full board use one match and one scoring engine.
const strip = document.getElementById("scoreStrip");
function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

export function displayStrip(match, open) {
  if (!match) {
    delete strip.dataset.scoreId;
    strip.textContent = "No matches on court right now.";
    return;
  }
  strip.dataset.scoreId = match.id;
  const s = matchState(match);
  const info = element("div", "", "strip-info");
  info.append(
    element("span", s.winner ? "Final" : "Live", s.winner ? "result-tag" : "live-tag"),
    element("b", match.name, "strip-name"),
    element("span", match.venue || match.format, "strip-venue"),
  );
  const line = element("div", "", "strip-line");
  const middle = element("div", "", "strip-score");
  middle.setAttribute("aria-live","polite");
  middle.append(element("strong", s.a, "points-a"), element("span", ":", "divide"),
    element("strong", s.b, "points-b"));
  function side(n, team) {
    const group = element("div", "", "strip-team");
    const serving = !s.winner && s.server === n;
    let label = match.format;
    if (s.winner) label = s.winner === n ? "Winner" : "Runner-up";
    if (serving) label = (team.length > 1 ? team[s.serverIndex] + " · " : "") + "Serving";
    if (!s.winner && !serving) label = "Receiving";
    group.append(element("b", team.join(" / "), "team-title"),
      element("span", label, serving ? "serving" : "secondary"));
    return group;
  }
  line.append(side(1, match.team_a), middle, side(2, match.team_b));
  const game = element("div", "", "strip-game");
  game.append(element("b", s.winner ? "Completed" : "Game " + (s.games.length + 1), "game-label"),
    element("span", match.format + " · Best of " + match.best_of, "format-label"));
  const expand = element("button", "", "strip-open");
  expand.type = "button";
  expand.title = "Open scoreboard";
  expand.setAttribute("aria-label", expand.title);
  expand.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 4H4v5m0 6v5h5m6 0h5v-5m0-6V4h-5"/></svg>';
  expand.onclick = () => open(match);
  const focused = strip.contains(document.activeElement);
  strip.replaceChildren(info, line, game, expand);
  if (focused) expand.focus({preventScroll:true});
}
