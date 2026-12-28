// Public routes are shared by the static build and the client router.
export const origin = "https://shuttlerhub.vercel.app";
export const paths = {
  home: "/", matches: "/live/", tournaments: "/tournaments/",
  history: "/results/", rankings: "/rankings/",
};
export const views = {
  home: ["ShuttlerHub — Live badminton scores", "Follow live badminton scores on ShuttlerHub. Check singles and doubles results, explore tournament brackets, and compare player rankings and match stats."],
  matches: ["Live badminton matches", "Follow singles and doubles scores point by point. Check the serving side, games won and current score on each live badminton scoreboard."],
  tournaments: ["Badminton tournaments and brackets", "Follow singles and doubles knockout cups from the opening round to the final. See who advances and open each match scoreboard."],
  history: ["Badminton match results", "Search completed badminton matches by player name. Review game scores and share a result image with your club."],
  rankings: ["Badminton player rankings", "Compare weekly and all-time badminton standings by wins and win rate. Select a player to see their last five results."],
  player: ["Player results", "Explore the latest published badminton results for this player."],
  match: ["Match scoreboard", "Follow a shared badminton match and view its game scores."],
};

export function routeFor({ pathname, hash }) {
  return hash.slice(1) || Object.keys(paths).find(key => paths[key] === pathname) || "home";
}

export function metadata(view) {
  const key = Object.hasOwn(views, view) ? view : "home";
  const [name, summary] = views[key];
  const title = key === "home" ? name : name + " | ShuttlerHub";
  const url = origin + (paths[key] || "/");
  return { title, summary, url };
}
