import { matchState as score } from "./scoring.js";

export function bracketPlan(t, matches) {
  let result = [];
  const size = t.format === "doubles" ? 2 : 1;
  let count = t.entrant_ids.length / (2 * size);
  for (let r = 1; count >= 1; r++, count /= 2) {
    for (let slot = 0; slot < count; slot++) {
      let a, b;
      if (r === 1) {
        const start = slot * 2 * size;
        a = t.entrant_ids.slice(start, start + size);
        b = t.entrant_ids.slice(start + size, start + 2 * size);
      } else {
        let prev = [slot * 2, slot * 2 + 1].map((n) =>
          matches.find(
            (m) =>
              m.tournament_id === t.id &&
              m.bracket_round === r - 1 &&
              m.bracket_slot === n,
          ),
        );
        [a, b] = prev.map((m) => {
          if (!m) return null;
          let w = score(m).winner;
          return w ? (w === 1 ? m.team_a_ids : m.team_b_ids) : null;
        });
      }
      let match = matches.find(
        (m) =>
          m.tournament_id === t.id &&
          m.bracket_round === r &&
          m.bracket_slot === slot,
      );
      result.push({ r, slot, a, b, match, count });
    }
  }
  return result;
}
export function pendingFixtures(t, matches) {
  return bracketPlan(t, matches)
    .filter((x) => !x.match && x.a && x.b)
    .map((x) => ({
      tournament_id: t.id,
      bracket_round: x.r,
      bracket_slot: x.slot,
      name:
        t.name +
        " · " +
        (x.count === 1 ? "Final" : "Round " + x.r) +
        " / " +
        (x.slot + 1),
      format: t.format || "singles",
      best_of: t.best_of,
      team_a_ids: x.a,
      team_b_ids: x.b,
      published: t.published,
      match_date: t.match_date || null,
      venue: t.venue || null,
    }));
}
