export function matchState(m) {
  let a = 0,
    b = 0,
    wa = 0,
    wb = 0,
    games = [],
    winner = 0,
    server = m.first_server?.startsWith("b") ? 2 : 1,
    interval = null,
    streak = 0,
    longest = [0, 0],
    totals = [0, 0];
  for (let i = 0; i < m.points.length; i++) {
    let p = m.points[i];
    if (winner) break;
    streak = server === p ? streak + 1 : 1;
    server = p;
    totals[p - 1]++;
    longest[p - 1] = Math.max(longest[p - 1], streak);
    p === 1 ? a++ : b++;
    interval = null;
    if (
      (p === 1 ? a : b) === 11 &&
      Math.max(a, b) === 11 &&
      Math.min(a, b) < 11
    )
      interval = { seconds: 60, key: i + 1 };
    if (
      Math.max(a, b) >= 21 &&
      (Math.abs(a - b) >= 2 || Math.max(a, b) === 30)
    ) {
      games.push([a, b]);
      a > b ? wa++ : wb++;
      if (Math.max(wa, wb) > m.best_of / 2) {
        winner = wa > wb ? 1 : 2;
        interval = null;
        break;
      }
      a = b = 0;
      interval = { seconds: 120, key: i + 1 };
    }
  }
  let gamePoint = winner
    ? 0
    : a >= 20 && (a > b || a === 29)
      ? 1
      : b >= 20 && (b > a || b === 29)
        ? 2
        : 0;
  return {
    a,
    b,
    wa,
    wb,
    games,
    winner,
    server,
    interval,
    changeEnds: interval !== null && (interval.seconds === 120 || games.length === 2),
    totals,
    longest,
    gamePoint,
    matchPoint:
      gamePoint !== 0 &&
      (gamePoint === 1 ? wa : wb) === Math.floor(m.best_of / 2),
  };
}
