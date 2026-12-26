import { matchState } from "./scoring.js";

// Date-only values are club days. Use UTC for arithmetic to avoid browser time zones.
const day = 86400000;
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});
export function clubDay(instant = new Date()) {
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = Object.fromEntries(calendar.formatToParts(date).map(p => [p.type, p.value]));
  return [parts.year, parts.month, parts.day].join("-");
}
export function matchDay(match) {
  return match.match_date || (match.created_at ? clubDay(match.created_at) : "");
}
export function dateLabel(date) {
  return date ? new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }) : "Date unavailable";
}
export function matchInfo(match) {
  return dateLabel(matchDay(match)) + " · " + (match.venue || "Venue not set");
}
export function weekBounds(today = clubDay()) {
  const date = new Date(today + "T00:00:00Z");
  const monday = date.getTime() - ((date.getUTCDay() + 6) % 7) * day;
  const iso = time => new Date(time).toISOString().slice(0, 10);
  return [iso(monday), iso(monday + 6 * day)];
}
export function weekMatches(matches, today) {
  const [start, end] = weekBounds(today);
  return matches.filter(m => {
    const date = matchDay(m);
    return m.published && date >= start && date <= end && matchState(m).winner;
  });
}
export function recentResults(matches, player) {
  return matches.filter(m => m.published &&
    (m.team_a_ids.includes(player) || m.team_b_ids.includes(player)) && matchState(m).winner)
    .sort((a, b) => matchDay(b).localeCompare(matchDay(a)) ||
      Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 5);
}
export function rematchRow(m) {
  return {
    name: m.name, format: m.format, team_a_ids: [...m.team_a_ids], team_b_ids: [...m.team_b_ids],
    first_server: m.first_server || "a1", first_receiver: m.first_receiver || 1,
    best_of: m.best_of, published: m.published, points: [],
    venue: m.venue || null, match_date: clubDay(),
  };
}
