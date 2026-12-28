// Hash views share a single canonical document. Only use published records here.
const views = {
  matches: ["Live badminton matches", "Watch singles and doubles scores, see who serves next and follow each game as it happens."],
  tournaments: ["Badminton tournaments and brackets", "Follow singles and doubles knockout cups from the opening round to the final."],
  history: ["Badminton results", "Search completed badminton matches by player and share a scorecard with your club."],
  rankings: ["Badminton player rankings", "Compare weekly and all-time club standings and explore recent results for each player."],
  player: ["Player results", "Explore the latest published badminton results for this player."],
  match: ["Match scoreboard", "Follow a shared badminton match and view its game scores."],
};

const description = document.querySelector('meta[name="description"]');
const home = [document.title, description.content];

export function updateMetadata(view, record) {
  let [title, summary] = views[view] ?? home;
  if (view === "match" && record) {
    const teams = record.team_a.join(" / ") + " vs " + record.team_b.join(" / ");
    title = teams + " — " + record.name;
    summary = "View the badminton score and game breakdown for " + teams + " in " + record.name + ".";
  } else if (view === "player" && record) {
    title = record.name + " — Badminton results";
    summary = "See the last five published matches for " + record.name + ", including opponents and game scores.";
  }
  const next = views[view] ? title + " | ShuttlerHub" : title;
  if (document.title !== next) document.title = next;
  if (description.content !== summary) description.content = summary;
}
