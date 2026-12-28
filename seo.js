import { metadata } from "./pages.js";

const description = document.querySelector('meta[name="description"]');
const canonical = document.querySelector('link[rel="canonical"]');

export function updateMetadata(view, record) {
  const base = metadata(view);
  let { title, summary } = base;
  if (canonical && canonical.href !== base.url) canonical.href = base.url;
  for (const [tag, value] of Object.entries({
    "og:url": base.url, "og:title": title, "og:description": summary,
    "twitter:title": title, "twitter:description": summary,
  })) {
    const node = document.querySelector(`meta[property="${tag}"],meta[name="${tag}"]`);
    if (node && node.content !== value) node.content = value;
  }
  if (view === "match" && record) {
    const teams = record.team_a.join(" / ") + " vs " + record.team_b.join(" / ");
    title = teams + " — " + record.name;
    summary = "View the badminton score and game breakdown for " + teams + " in " + record.name + ".";
  } else if (view === "player" && record) {
    title = record.name + " — Badminton results";
    summary = "See the last five published matches for " + record.name + ", including opponents and game scores.";
  }
  const next = record ? title + " | ShuttlerHub" : title;
  if (document.title !== next) document.title = next;
  if (description.content !== summary) description.content = summary;
}
