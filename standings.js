import { matchState } from "./scoring.js";

// Public labels are presentation only. The same ID keeps its record on rename.
export function standings(matches) {
  const players = new Map();
  for (const m of matches) {
    if (!m.published || m.archived_at) continue;
    const { winner } = matchState(m);
    if (!winner) continue;
    for (const [side, ids, labels, opponents] of [
      [1, m.team_a_ids, m.team_a, m.team_b_ids],
      [2, m.team_b_ids, m.team_b, m.team_a_ids],
    ]) {
      ids.forEach((id, index) => {
        const player = players.get(id) || {
          id,
          name: labels[index],
          played: 0,
          wins: 0,
          opponents: new Map(),
        };
        const won = Number(side === winner);
        player.played++;
        player.wins += won;
        for (const opponent of opponents) {
          const record = player.opponents.get(opponent) || {
            played: 0,
            wins: 0,
          };
          record.played++;
          record.wins += won;
          player.opponents.set(opponent, record);
        }
        players.set(id, player);
      });
    }
  }
  for (const player of players.values()) {
    for (const [id, record] of player.opponents)
      record.name = players.get(id).name;
  }
  return [...players.values()].sort(
    (a, b) =>
      b.wins - a.wins ||
      b.wins / b.played - a.wins / a.played ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );
}

// Accept existing name-based links only when they unambiguously identify one player.
export function findPlayer(matches, key) {
  const list = standings(matches);
  const byId = list.find((p) => p.id === key);
  if (byId) return byId;
  const aliases = list.filter((p) => p.name === key);
  return aliases.length === 1 ? aliases[0] : null;
}
