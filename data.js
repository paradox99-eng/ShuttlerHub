// Use the primary key as a stable cursor. A server may cap the page size below
// our requested limit, so a short page by itself never means "end of history".
export function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

export async function readPages(db, table, current = () => true, includeArchived = false) {
  const rows = [];
  let cursor;
  while (current()) {
    let query = db
      .from(table)
      .select("*", { count: "exact" })
      .order("id", { ascending: true })
      .range(0, 249);
    if (!includeArchived && table !== "tournaments") query = query.is("archived_at", null);
    if (cursor !== undefined) query = query.gt("id", cursor);
    const result = await query;
    if (!current()) return [];
    const page = check(result);
    if (!page.length) break;
    const last = page.at(-1).id;
    if (!last || (cursor !== undefined && last <= cursor)) {
      throw Error("Invalid page order. Refresh the scoreboard.");
    }
    rows.push(...page);
    cursor = last;
    if (result.count != null && page.length >= result.count) break;
  }
  return current() ? rows : [];
}

function newest(a, b) {
  return (
    (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) ||
    b.id.localeCompare(a.id)
  );
}

export async function loadClub(db, admin, needCups, current) {
  const [matches, cups, players] = await Promise.all([
    readPages(db, "matches", current, admin),
    needCups ? readPages(db, "tournaments", current) : null,
    admin ? readPages(db, "players", current, true) : [],
  ]);
  matches.sort(newest);
  cups?.sort(newest);
  players.sort((a, b) => a.name.localeCompare(b.name));
  return {
    matches: matches.filter(m => !m.archived_at), cups,
    players: players.filter(p => !p.archived_at),
    archived: admin ? {
      matches: matches.filter(m => m.archived_at),
      players: players.filter(p => p.archived_at),
    } : null,
  };
}
