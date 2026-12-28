import { paths, routeFor } from "./pages.js";
import { accountPanel } from "./account.js";
import { captcha, idleGuard } from "./security.js";
import { displayStrip } from "./home.js";
import { createHistory } from "./history.js";
import { check, loadClub } from "./data.js";
import { standings, findPlayer } from "./standings.js";
import { clubDay, dateLabel, matchInfo, recentResults, rematchRow, weekBounds, weekMatches } from "./club.js";
import { updateMetadata } from "./seo.js";
import { renderPodium, drawCup, updatePaths, resetTrees } from "./honours.js";
import { pendingFixtures } from "./cups.js";
import { screenWakeLock } from "./wake.js";
import { syncScene, scoreMotion, transitionTab, announce } from "./motion.js";
const { createClient } = window.supabase;
const db = createClient(
  "https://frycdpwdfdmyqxjoxamf.supabase.co",
  "sb_publishable_M8llwmYNYeUUv_luk0Q0JQ_BZelRcc_",
);
const $ = (id) => document.getElementById(id);
let admin = false,
  busy = false,
  roster = [];
const notice = $("notice");
let noticeTimer;
function say(s) {
  (overlay.open ? overlay : document.querySelector("main")).append(notice);
  notice.textContent = s;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.textContent = ""), 4500);
}
// Keep the current scorecard in place, including when it is already modal.
const decision = $("decision");
function confirmAction(title, item, detail, action, archive = false) {
  if (decision.open) return Promise.resolve(false);
  $("decisionTitle").textContent = title;
  $("decisionItem").textContent = item;
  $("decisionDetail").textContent = detail;
  $("decisionAccept").textContent = action;
  decision.toggleAttribute("data-archive", archive);
  decision.returnValue = "cancel";
  decision.showModal();
  return new Promise(resolve => {
    decision.addEventListener("close", () => resolve(decision.returnValue === "accept"), { once: true });
  });
}

async function run(fn) {
  if (busy) return say("Saving changes. Please wait and try again.");
  busy = true;
  document.body.setAttribute("aria-busy", "true");
  try {
    await fn();
  } catch (e) {
    say(e.message || String(e));
  } finally {
    busy = false;
    document.body.removeAttribute("aria-busy");
  }
}
import { matchState as score } from "./scoring.js";
function el(tag, t) {
  let e = document.createElement(tag);
  e.textContent = t;
  return e;
}
function btn(t, fn) {
  let e = el("button", t);
  e.onclick = () => run(fn);
  return e;
}
// Collect taps for the active match while the previous write is in flight.
let pendingScore = null;
function queuePoint(match, side) {
  if (decision.open) return;
  if (!overlay.open) scoringId = String(match.id);
  syncWakeLock();
  if (pendingScore?.id === match.id) {
    pendingScore.taps.push(side);
    return;
  }
  return run(async () => {
    const batch = { id: match.id, taps: [side] };
    pendingScore = batch;
    let saved = [...match.points];
    let state = score(match);
    let switchSides = false;
    try {
      while (batch.taps.length) {
        const points = [...saved];
        for (const tap of batch.taps.splice(0)) {
          if (state.winner) break;
          const next = score({ ...match, points: [...points, tap] });
          if (
            match.tournament_id &&
            next.winner &&
            !(await confirmAction("Save winning point?", match.name,
              "This ends the cup match. You can’t undo the winning point.", "Save point"))
          ) break;
          points.push(tap);
          state = next;
          switchSides ||= state.changeEnds;
        }
        if (points.length === saved.length) {
          await load();
          break;
        }
        await savePoints(match.id, saved, points);
        saved = points;
        if (!batch.taps.length) await load();
      }
      // The final render can skip the interval when several taps arrive together.
      if (switchSides && !state.winner) say("Change ends · " + match.name);
    } catch (error) {
      pendingScore = null;
      await load();
      throw error;
    } finally {
      pendingScore = null;
    }
  });
}

async function savePoints(id, previous, points) {
  const rows = check(
    await db
      .from("matches")
      .update({ points })
      .eq("id", id).is("archived_at", null)
      .eq("points", "{" + previous.join(",") + "}")
      .select("id"),
  );
  if (!rows.length)
    throw Error("Score changed. Check the latest score before retrying.");
}

async function undoPoint(match) {
  try {
    await savePoints(match.id, match.points, match.points.slice(0, -1));
    if (notice.textContent === "Change ends · " + match.name) notice.textContent = "";
  } finally {
    await load();
  }
}
let focusMatch = null;
const timers = new Map();
try {
  for (const [key, value] of JSON.parse(
    localStorage.getItem("hubIntervals") || "[]",
  ))
    timers.set(key, value);
} catch {}
function saveTimer(key, value) {
  timers.set(key, value);
  if (timers.size > 40) timers.delete(timers.keys().next().value);
  try {
    localStorage.setItem("hubIntervals", JSON.stringify([...timers]));
  } catch {}
}
let overlay = document.createElement("dialog");
overlay.className = "score-overlay";
overlay.setAttribute("aria-label", "Match scoreboard");
// Refresh the card without removing a notification displayed inside the dialog.
const board = document.createElement("div");
overlay.append(board);
document.body.append(overlay);
const keepAwake = screenWakeLock(navigator.wakeLock, (active) => {
  document.documentElement.toggleAttribute("data-awake", active);
});
let scoringId = null;
function syncWakeLock() {
  const page = document.querySelector("[data-page]:not([hidden]) .point-button");
  const scope = overlay.open ? board : page?.closest("[data-page]");
  let scoring = false;
  if (admin && document.visibilityState === "visible" && scope) {
    if (overlay.open || scope.dataset.page === "match") {
      scoring = !!scope.querySelector(".point-button");
    } else if (scoringId) {
      scoring = [...scope.querySelectorAll(".match-card")].some(
        (card) => card.dataset.match === scoringId && card.querySelector(".point-button"),
      );
    } else {
      scoring = scope.dataset.page === "matches";
    }
  }
  keepAwake(scoring);
}
document.addEventListener("visibilitychange", syncWakeLock);
window.addEventListener("pagehide", () => keepAwake(false));
window.addEventListener("pageshow", syncWakeLock);

overlay.addEventListener("close", () => {
  if (!overlay.open) {
    focusMatch = null;
    updatePaths();
    document.querySelector("main").append(notice);
    board.replaceChildren();
    syncWakeLock();
    syncScene();
  }
});
function openBoard(m) {
  focusMatch = m.id;
  board.replaceChildren(card(m, true));
  if (!overlay.open) overlay.showModal();
  syncWakeLock();
  tickTimers();
  syncScene();
}
function timerKey(m, s) {
  return m.id + ":" + s.interval.key + ":" + m.points.join("");
}
function matchRoute(m) {
  return "match/" + encodeURIComponent(m.id);
}

async function shareMatch(m) {
  const url = location.origin + "/#" + matchRoute(m);
  if (navigator.share) {
    try {
      await navigator.share({ title: "ShuttlerHub", text: m.name, url });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    say("Match link copied.");
  } catch {
    window.prompt("Copy this match link", url);
  }
}

async function deleteMatch(m) {
  if (!admin || m.tournament_id) return;
  const teams = m.team_a.join(" / ") + " vs " + m.team_b.join(" / ");
  if (!(await confirmAction("Archive match?", m.name + "\n" + teams,
    "This hides the match and disables its shared link. You can restore the score from Players.", "Archive match", true))) return;
  const rows = check(
    await db.from("matches").update({ archived_at: new Date().toISOString(), published: false })
      .is("archived_at", null)
      .eq("id", m.id)
      .is("tournament_id", null)
      .eq("points", "{" + m.points.join(",") + "}")
      .select("id"),
  );
  await load();
  say(rows.length ? "Match archived." : "Match changed or unavailable. Check the latest score.");
}

function serverOptions(select, teamA, teamB, selected) {
  const options = [];
  for (const [side, players] of [["a", teamA], ["b", teamB]]) {
    players.forEach((name, i) => {
      const slot = side + (i + 1);
      const label = "Team " + side.toUpperCase() + " · " + (name || "Player " + (i + 1));
      options.push(new Option(label, slot, false, slot === selected));
    });
  }
  select.replaceChildren(...options);
  if (select.selectedIndex < 0) select.selectedIndex = 0;
}

function partnerOptions(select, players, selected) {
  select.replaceChildren(...players.map((name, i) =>
    new Option(name || "Player " + (i + 1), String(i + 1), false, i + 1 === Number(selected)),
  ));
}

function openingControl(m, state, receiving = false) {
  const game = state.games.length + 1;
  const role = receiving ? "receiver" : "server";
  const field = (game === 1 ? "first" : "game" + game) + "_" + role;
  const label = el("label", receiving ? "Who receives first?" : "Who serves first?");
  const select = el("select", "");
  select.className = "opening-" + role;
  const allPlayers = field === "first_server";
  const previous = m[field] ?? (allPlayers ? "a1" : 1);
  if (allPlayers) {
    serverOptions(select, m.team_a, m.team_b, previous);
  } else {
    const side = receiving ? 3 - state.server : state.server;
    partnerOptions(select, side === 1 ? m.team_a : m.team_b, previous);
  }
  select.onchange = () => {
    const choice = allPlayers ? select.value : Number(select.value);
    select.value = previous;
    run(async () => {
      const rows = check(
        await db.from("matches").update({ [field]: choice })
          .eq("id", m.id).is("archived_at", null).eq("points", "{" + m.points.join(",") + "}").select("id"),
      );
      await load();
      if (!rows.length) say("Match changed. Check the latest score.");
    });
  };
  label.append(select);
  return label;
}

async function rematch(m) {
  if (!admin || !score(m).winner) return;
  if ([...m.team_a_ids,...m.team_b_ids].some(id=>!roster.some(p=>p.id===id)))
    return say("Restore archived players before starting a rematch.");
  const teams = m.team_a.join(" / ") + " vs " + m.team_b.join(" / ");
  const visibility = m.published ? "public" : "private";
  if (!(await confirmAction("Start a rematch?", teams,
    "A new " + visibility + " match will start at 0–0. This result stays unchanged.", "Start rematch"))) return;
  const created = check(await db.from("matches").insert(rematchRow(m)).select().single());
  // Keep the current page behind the new board. A route change would close it.
  await load();
  openBoard(created);
}

function card(m, expanded = false) {
  let s = score(m),
    c = el("article", "");
  c.className = "match-card";
  c.dataset.match = m.id;
  let head = el("div", "");
  head.className = "match-head";
  head.append(
    el(
      "small",
      m.format +
        " · Best of " +
        m.best_of +
        (m.published ? " · Public" : " · Private"),
    ),
  );
  let expand = el("button", expanded ? "Close ×" : "Full screen");
  expand.className = "board-expand";
  expand.onclick = () => (expanded ? overlay.close() : openBoard(m));
  head.append(expand);
  const info = el("p", matchInfo(m));
  info.className = "match-info";
  c.append(head, el("h3", m.name), info);
  let status = el(
    "p",
    s.winner
      ? "MATCH COMPLETE"
      : s.matchPoint
        ? "MATCH POINT"
        : s.gamePoint
          ? "GAME POINT"
          : "GAME " + Math.min(s.games.length + 1, m.best_of),
  );
  const deuce = !s.winner && s.a >= 20 && s.a === s.b;
  if (deuce)
    status.textContent = s.a === 29 ? "29 ALL · SUDDEN DEATH" : "DEUCE";
  status.className = "match-status";
  if (deuce || s.gamePoint) status.classList.add("clutch");
  if (s.winner) c.classList.add("complete");
  if (s.matchPoint) c.dataset.clutch = String(s.gamePoint);
  c.append(status);
  let line = el("div", "");
  line.className = "score";
  for (let [i, team, n] of [
    [1, m.team_a, s.a],
    [2, m.team_b, s.b],
  ]) {
    let x = el("div", "");
    x.className = "score-team";
    if (s.streakSide === i) x.dataset.streak = i;
    let name = el("span", team.join(" / "));
    name.className = "score-name";
    x.append(name, el("strong", n));
    if (!s.winner) {
      let serving = s.server === i;
      let service = el(
        "small",
        serving
          ? "Serving · " + (n % 2 ? "Left" : "Right") + "\u00a0court"
          : "Receiving",
      );
      if (m.format === "doubles") {
        const player = team[serving ? s.serverIndex : s.receiverIndex];
        service.textContent = player + " · " + service.textContent;
      }
      service.className = "service-label" + (serving ? " is-serving" : "");
      x.append(service);
    }
    if (admin && !s.winner) {
      const b = el("button", "+1 point");
      b.onclick = () => queuePoint(m, i);
      b.className = "point-button";
      x.append(b);
    }
    line.append(x);
  }
  c.append(
    line,
    el(
      "p",
      "Games: " +
        s.wa +
        " – " +
        s.wb +
        (s.games.length
          ? "   ·   " + s.games.map((g) => g.join("–")).join(", ")
          : ""),
    ),
  );
  if (admin && !s.winner) {
    const indicator = el("small", " · Screen awake");
    indicator.className = "wake-status";
    c.lastElementChild.append(indicator);
  }
  if (admin && !s.winner && !s.a && !s.b) {
    if (m.format === "doubles") {
      const lineup = el("div", "");
      lineup.className = "doubles-lineup";
      lineup.append(openingControl(m, s), openingControl(m, s, true));
      c.append(lineup);
    } else if (!m.points.length) c.append(openingControl(m, s));
  }
  if (s.winner)
    c.append(
      el("b", "Winner: " + (s.winner === 1 ? m.team_a : m.team_b).join(" / ")),
    );
  if (expanded && s.winner) {
    const award = el("div", "");
    award.className = "stage award";
    award.dataset.scene = "trophy";
    award.setAttribute("aria-hidden", "true");
    c.append(award);
  }
  if (s.interval && admin) {
    let k = timerKey(m, s),
      t = el("div", "");
    t.className = "interval-box";
    if (s.changeEnds) {
      const reminder = el("div", "");
      reminder.className = "change-ends";
      reminder.append(
        el("strong", "⇄ Change ends"),
        el("span", s.interval.seconds === 60
          ? "Game 3 · Switch sides at 11 points."
          : "Switch sides before game " + (s.games.length + 1) + "."),
      );
      t.append(reminder);
    }
    let label = el(
      "span",
      s.interval.seconds === 60
        ? "11-point interval · 60 sec"
        : "Between games · 120 sec",
    );
    label.dataset.timer = k;
    label.dataset.duration = String(s.interval.seconds);
    t.append(label);
    if (admin) {
      let controls = el("div", "");
      controls.className = "timer-controls";
      let b = el("button", "Start timer"),
        stop = el("button", "Stop timer");
      b.dataset.timerAction = k;
      stop.dataset.timerStop = k;
      stop.className = "timer-stop";
      b.onclick = () => {
        let current = timerState(k, s.interval.seconds);
        if (current.mode === "running")
          saveTimer(k, { mode: "paused", remaining: current.remaining });
        else
          saveTimer(k, {
            mode: "running",
            end:
              Date.now() +
              (current.mode === "paused"
                ? current.remaining
                : s.interval.seconds * 1000),
          });
        tickTimers();
      };
      stop.onclick = () => {
        saveTimer(k, { mode: "stopped" });
        tickTimers();
      };
      controls.append(b, stop);
      t.append(controls);
    }
    c.append(t);
  }
  let stats = el("details", "");
  stats.append(
    el("summary", "Match statistics"),
    el("p", "Total rallies: " + (s.totals[0] + s.totals[1])),
    el("p", "Points won: " + s.totals.join(" – ")),
    el("p", "Longest streak: " + s.longest.join(" – ")),
  );
  const bar = el("div", "");
  bar.className = "point-share";
  const total = s.totals[0] + s.totals[1];
  bar.style.setProperty(
    "--share",
    (total ? (s.totals[0] * 100) / total : 50) + "%",
  );
  bar.setAttribute("aria-hidden", "true");
  stats.append(bar);
  if (expanded && !s.winner && s.server) {
    const court = el("div", "");
    court.className = "stage serve-map";
    court.dataset.scene = "service";
    court.dataset.serve = [
      s.server,
      (s.server === 1 ? s.a : s.b) % 2,
      m.format,
    ].join("-");
    court.setAttribute("aria-hidden", "true");
    stats.append(court);
  }
  c.append(stats);
  const n = el("nav", "");
  if (admin) {
    if (!m.tournament_id) n.append(btn("Edit match", () => editMatch(m)));
    if (s.winner) n.append(btn("Rematch", () => rematch(m)));
    if (m.points.length && !(m.tournament_id && s.winner))
      n.append(btn("Undo", () => undoPoint(m)));
    if (!m.tournament_id) {
      n.append(
        btn(m.published ? "Unpublish" : "Publish", async () => {
          check(
            await db
              .from("matches")
              .update({ published: !m.published }).is("archived_at",null)
              .eq("id", m.id),
          );
          await load();
        }),
      );
      const remove = btn("Archive match", () => deleteMatch(m));
      remove.className = "delete-match";
      n.append(remove);
    }
  }
  if (m.published) {
    if (s.winner) n.append(btn("Result image", async () => {
      const { showResult } = await import("./result-image.js");
      return showResult(m);
    }));
    const share = el("button", navigator.share ? "Share match" : "Copy link");
    share.className = "share-match";
    share.onclick = () => shareMatch(m);
    n.append(share);
  }
  if (n.children.length) c.append(n);
  return c;
}
function timerState(k, duration, now = Date.now()) {
  let t = timers.get(k);
  if (!t) return { mode: "idle", remaining: duration * 1000 };
  if (t.mode === "running") {
    let remaining = Math.max(0, t.end - now);
    if (!remaining) {
      saveTimer(k, { mode: "complete" });
      return { mode: "complete", remaining: 0 };
    }
    return { mode: "running", remaining };
  }
  return { mode: t.mode, remaining: t.remaining || 0 };
}
function tickTimers() {
  document.querySelectorAll("[data-timer]").forEach((e) => {
    let k = e.dataset.timer,
      duration = Number(e.dataset.duration),
      state = timerState(k, duration),
      sec = Math.ceil(state.remaining / 1000),
      clock = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
    e.style.setProperty(
      "--time",
      (state.remaining / (duration * 1000)) * 360 + "deg",
    );
    e.dataset.mode = state.mode;
    e.textContent =
      state.mode === "idle"
        ? duration === 60
          ? "11-point interval · 60 sec"
          : "Between games · 120 sec"
        : state.mode === "running"
          ? "Interval · " + clock
          : state.mode === "paused"
            ? "Paused · " + clock
            : state.mode === "stopped"
              ? "Interval stopped"
              : "Interval complete";
    let wrap = e.parentElement,
      b = wrap.querySelector("[data-timer-action]"),
      stop = wrap.querySelector("[data-timer-stop]");
    if (b)
      b.textContent =
        state.mode === "running"
          ? "Pause"
          : state.mode === "paused"
            ? "Resume"
            : state.mode === "idle"
              ? "Start timer"
              : "Restart";
    if (stop) stop.hidden = !["running", "paused"].includes(state.mode);
  });
}
setInterval(tickTimers, 250);
// Keep open statistics and keyboard focus through score updates.
let generation = 0,
  snapshot = "",
  seeds = [];
function empty(title, hint, view) {
  const box = el("div", "");
  box.className = "empty";
  box.append(
    document
      .querySelector('.navigation [data-view="' + view + '"] svg')
      .cloneNode(true),
    el("b", title),
    el("p", hint),
  );
  return box;
}
function setStat(id, value) {
  const stat = $(id);
  stat.classList.toggle("loading", value == null);
  stat.textContent = value ?? "Loading…";
}

// Reuse the public rows from the live feed, including on same-tab navigation.
let publicMatches = null;
function renderSharedMatch() {
  const target = $("sharedMatch");
  const route = location.hash.slice(1);
  if (!route.startsWith("match/")) {
    target.replaceChildren();
    return;
  }
  updateMetadata("match");
  if (!publicMatches) {
    target.textContent = "Loading…";
    return;
  }
  const match = publicMatches.find((m) => matchRoute(m) === route);
  updateMetadata("match", match);
  target.replaceChildren(
    match ? card(match) : empty("Match unavailable", "Check the link or browse live matches.", "matches"),
  );
}

function renderPlayer() {
  const box = $("playerResults");
  box.replaceChildren();
  if (!location.hash.startsWith("#player/")) return;
  updateMetadata("player");
  if (!publicMatches) {
    box.textContent = "Loading…";
    return;
  }
  let key;
  try { key = decodeURIComponent(location.hash.slice(8)); } catch { key = ""; }
  const player = findPlayer(publicMatches, key);
  const recent = player ? recentResults(publicMatches, player.id) : [];
  if (!recent.length) {
    box.append(empty("No public results", "Check the player name in Rankings.", "rankings"));
    return;
  }
  updateMetadata("player", player);
  box.append(el("h2", player.name), el("p", "Last five completed public matches"));
  for (const match of recent) {
    const state = score(match);
    const side = match.team_a_ids.includes(player.id) ? 1 : 2;
    const won = state.winner === side;
    const row = el("a", "");
    row.href = "#" + matchRoute(match);
    row.className = "recent-result" + (won ? " won" : "");
    const description = el("div", "");
    description.append(
      el("b", match.name),
      el("p", match.team_a.join(" / ") + " vs " + match.team_b.join(" / ")),
      el("small", matchInfo(match)),
    );
    row.append(el("span", won ? "Won" : "Lost"), description,
      el("b", state.games.map(game => game.join("–")).join(" · ")));
    box.append(row);
  }
}

const results = createHistory({ card, empty });

async function load() {
  const request = ++generation;
  // Only admins need brackets in the background for automatic round progression.
  const needCups = admin || routeFor(location) === "tournaments";
  const { matches, cups, players, archived } = await loadClub(
    db, admin, needCups, () => request === generation,
  );
  if (request !== generation) return;
  roster = players;
  $("sync").textContent =
    "Updated " +
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const next = JSON.stringify([matches, cups, roster, archived, admin, clubDay()]);
  if (snapshot === next) return;
  const opened = new Set(
    [...document.querySelectorAll("details[open]")].map(detailKey),
  );
  const active = document.activeElement,
    parent = active.closest(".match-card");
  const scope = active.closest("[id]")?.id;
  const position = parent
    ? [...parent.querySelectorAll("button,summary")].indexOf(active)
    : -1;
  const live = [],
    finished = [];
  for (const m of matches) (score(m).winner ? finished : live).push(m);
  $("live").replaceChildren(...live.map(match => card(match)));
  if (!live.length)
    $("live").append(empty("No live matches", "Check back when play begins.", "matches"));
  results.update(finished);
  publicMatches = matches.filter((m) => m.published);
  renderSharedMatch();
  renderPlayer();
  if (focusMatch && overlay.open) {
    const match = matches.find((m) => m.id === focusMatch);
    if (match) board.replaceChildren(card(match, true));
    else overlay.close();
  }
  const showResults = !live.length && finished.length > 0;
  $("boardTitle").textContent = showResults ? "Latest result" : "Live scoreboard";
  displayStrip(live[0] || finished[0], openBoard);
  $("more").textContent = showResults ? "All results" : "All live matches";
  $("more").onclick = () => navigate(showResults ? "history" : "matches");
  $("featured").className = "";
  $("featured").replaceChildren(
    live.length || finished.length
      ? card(live[0] || finished[0])
      : empty("Court is clear", "New matches will appear here.", "matches"),
  );
  setStat("statLive", live.length);
  setStat("statHistory", finished.length);
  if (admin) {
    renderArchive(archived);
    seeds = seeds.filter(id => roster.some(p => p.id === id));
    $("roster").replaceChildren(...roster.map(playerRow));
    if (!roster.length) $("roster").textContent = "No players yet.";
    for (const id of ["a1", "a2", "b1", "b2"]) {
      const old = $(id).value;
      $(id).replaceChildren(
        new Option("Choose player", ""),
        ...roster.map((p) => new Option(p.name, p.id)),
      );
      $(id).value = old;
    }
    updateServerChoices();
  }
  tickTimers();
  renderProfiles(matches);
  if (cups) renderCups(matches, cups);
  function detailKey(d) {
    return JSON.stringify([
      d.closest("[id]")?.id,
      d.closest(".match-card")?.dataset.match,
      d.firstChild.textContent,
    ]);
  }
  for (const d of document.querySelectorAll("details"))
    d.open = opened.has(detailKey(d));
  if (parent && position >= 0) {
    const container = scope ? $(scope) : overlay;
    const updated = [...container.querySelectorAll(".match-card")].find(
      (c) => c.dataset.match === parent.dataset.match,
    );
    const target = updated?.querySelectorAll("button,summary")[position];
    if (target?.textContent === active.textContent)
      target.focus({ preventScroll: true });
  }
  syncWakeLock();
  scoreMotion(matches, score);
  if (admin)
    for (const t of cups)
      if (await advanceCup(t, matches)) {
        setTimeout(refresh, 300);
        break;
      }
  if (request === generation) snapshot = next;
}
function refresh() {
  if (busy || document.hidden || retrySession || checkingSession) return;
  load().catch(() => {
    account.syncFailed();
    $("sync").textContent = "Reconnect pending";
    say("Scores unavailable. Retrying automatically.");
  });
}
const challenge = captcha($("captcha"), $("captcha").dataset.sitekey, authMessage);
let pendingFactor = null;
function idleWarning(minutes) {
  const warning = $("idleWarning");
  if (!minutes) {
    warning.hidden = true;
    return;
  }
  // A modal sits above the rest of the page, including fixed elements.
  const host = document.querySelector("dialog[open]") || document.body;
  if (host !== warning.parentNode) host.append(warning);
  warning.querySelector("span").textContent = minutes === 1
    ? "Signing out in less than a minute."
    : "Signing out in " + minutes + " minutes.";
  warning.hidden = false;
}
const guard = idleGuard(() => {
  sessionVersion++;
  checkingSession = true;
  clearInterval(resendInterval);
  account.stop();
  admin = false;
  generation++;
  document.body.classList.remove("managing");
  document.querySelectorAll("[data-admin]").forEach(node => node.hidden = true);
  document.querySelectorAll("dialog[open]").forEach(node => node.close());
  // Discard private cards immediately, even if sign-out fails while offline.
  document.querySelector("main").replaceChildren("Session expired. Signing out…");
  const retry = () => {
    const main = document.querySelector("main");
    main.replaceChildren("Session locked. Reconnect to finish signing out. ");
    const button = el("button", "Retry sign out");
    button.onclick = () => location.reload();
    main.append(button);
  };
  const timeout = setTimeout(retry, 4000);
  db.auth.signOut({scope:"local"}).then(({error}) => {
    clearTimeout(timeout);
    if (error) retry();
    else location.reload();
  }, retry);
}, idleWarning);
function clearFactor() {
  pendingFactor = null;
  $("factorCode").value = "";
  $("factorQR").removeAttribute("src");
  $("factorQR").hidden = true;
  $("factorForm").hidden = true;
}
async function askFactor() {
  const factors = check(await db.auth.mfa.listFactors());
  const existing = factors.totp[0];
  if (existing) {
    pendingFactor = existing.id;
  } else {
    // Before the SQL cutover only the existing administrator can start setup.
    if (!check(await db.rpc("is_shuttlerhub_admin"))) throw Error("Administrator access required.");
    const enrollment = check(await db.auth.mfa.enroll({
      factorType: "totp", issuer: "ShuttlerHub"
    }));
    pendingFactor = enrollment.id;
    $("factorQR").src = enrollment.totp.qr_code;
    $("factorQR").hidden = false;
  }
  challenge.close();
  $("verify").hidden = true;
  $("factorForm").hidden = false;
  $("authStep").textContent = "ADMIN ACCESS · STEP 3 OF 3";
  $("authTitle").textContent = existing ? "One last check." : "Link an authenticator";
  $("authDescription").textContent = existing
    ? "Enter the six-digit code from your authenticator app."
    : "Scan this QR with your authenticator app, then enter its six-digit code. Keep the QR private.";
  authMessage("");
  $("factorCode").focus();
}
$("factorForm").onsubmit = async event => {
  event.preventDefault();
  if (!pendingFactor || busy) return;
  busy = true;
  $("factorSubmit").disabled = true;
  try {
    check(await db.auth.mfa.challengeAndVerify({
      factorId: pendingFactor, code: $("factorCode").value
    }));
    clearFactor();
    await session(Date.now());
    if (!retrySession) say(admin ? "Signed in as administrator." : "No administrator access.");
  } catch {
    authMessage("Verification failed. Try a fresh authenticator code.", true);
  } finally {
    $("factorCode").value = "";
    $("factorSubmit").disabled = false;
    busy = false;
  }
};
$("auth").addEventListener("cancel", event => { if (busy) event.preventDefault(); });
$("auth").addEventListener("close", () => {
  challenge.close();
  if (pendingFactor && !admin) db.auth.signOut({scope:"local"}).catch(() => {});
  clearFactor();
  $("otp").value = "";
  authStep(false);
});

const account = accountPanel(db, confirmAction, () => session(), () => load());
let retrySession, retryTimer, checkingSession = false, sessionVersion = 0;
function retryWhenOnline() {
  if (retrySession && !document.hidden) retrySession();
}
window.addEventListener("online", retryWhenOnline);
document.addEventListener("visibilitychange", retryWhenOnline);

async function session(signedInAt = 0) {
  const version = ++sessionVersion;
  checkingSession = true;
  clearTimeout(retryTimer);
  retrySession = null;
  account.stop();
  let verifiedId, unavailable = false;
  try {
    const {data, error} = await db.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError") throw error;
    if (data?.user) {
      const assurance = check(await db.auth.mfa.getAuthenticatorAssuranceLevel());
      if (assurance.currentLevel === "aal2" && check(await db.rpc("is_shuttlerhub_admin"))) {
        verifiedId = data.user.id;
      } else if (version === sessionVersion) {
        await db.auth.signOut({scope:"local"});
      }
    }
  } catch (error) {
    // A lost connection is not evidence of revocation. Keep controls locked.
    if (error?.status !== 401 && error?.status !== 403) unavailable = true;
  }
  if (version !== sessionVersion) return;
  checkingSession = false;
  admin = false;
  guard.stop();
  if (verifiedId) {
    if (!guard.start(verifiedId, signedInAt)) return;
    admin = true;
  }
  document.body.classList.toggle("managing", admin);
  $("auth").close();
  if (!admin) {
    generation++;
    snapshot = "";
    publicMatches = null;
    $("renameDialog").close();
    $("matchEditor").close();
    $("detailsForm").reset();
    roster = [];
    seeds = [];
    document.querySelector("main").append(notice);
    board.replaceChildren();
    focusMatch = null;
    overlay.close();
    for (const id of [
      "live",
      "history",
      "featured",
      "cups",
      "roster", "restoreList",
      "cupPlayers",
      "cupPairs",
      "a1",
      "b1",
      "a2",
      "b2",
    ])
      $(id).replaceChildren();
    results.clear();
    $("scoreStrip").textContent = "Loading scores…";
    for (const id of ["statHistory", "statLive", "statRank"]) setStat(id);
  }
  document.querySelectorAll("[data-admin]").forEach((e) => (e.hidden = !admin));
  showView(routeFor(location));
  if (admin) account.start();
  $("login").textContent = admin ? "Sign out" : "Admin login";
  if (unavailable) {
    $("sync").textContent = "Reconnecting…";
    $("login").textContent = "Retry connection";
    retrySession = () => {
      if (version === sessionVersion) return session(signedInAt).catch(e => say(e.message));
    };
    retryTimer = setTimeout(retrySession, 15000);
    say("Couldn’t check your session. Retrying automatically.");
    return;
  }
  await load();
}
$("login").onclick = () =>
  run(async () => {
    if (retrySession) return retrySession();
    if (admin) {
      check(await db.auth.signOut({scope:"local"}));
      await session();
    } else {
      $("auth").showModal();
      challenge.open();
      $("email").focus();
    }
  });
let resendUntil = 0;
function authMessage(message, error = false) {
  $("authStatus").textContent = message;
  $("authStatus").dataset.error = String(error);
}
function authStep(verify) {
  $("send").hidden = verify;
  $("verify").hidden = !verify;
  $("authStep").textContent =
    "ADMIN ACCESS · STEP " + (verify ? "2" : "1") + " OF 3";
  $("authTitle").textContent = verify ? "Check your inbox." : "Welcome back.";
  $("authDescription").textContent = verify
    ? "Enter the eight-digit code sent to " + $("email").value.trim() + "."
    : "Enter your administrator email to receive a secure sign-in code.";
  authMessage("");
  if (verify) $("otp").focus();
}
function resendTimer() {
  let left = Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000));
  $("resend").disabled = left > 0;
  $("resend").textContent = left ? "Resend in " + left + "s" : "Resend code";
}
async function sendCode() {
  if (busy) return;
  busy = true;
  $("sendButton").disabled = true;
  $("sendButton").textContent = "Sending…";
  try {
    check(
      await db.auth.signInWithOtp({
        email: $("email").value.trim(),
        options: { shouldCreateUser: false, ...challenge.options() },
      }),
    );
    authStep(true);
    resendUntil = Date.now() + 60000;
    resendTimer();
    authMessage("Verification code sent.");
  } catch (e) {
    authMessage(e.status === 429 ? "Too many requests. Wait before trying again." : "Could not send a code. Check your email and security check.", true);
  } finally {
    busy = false;
    $("sendButton").disabled = false;
    $("sendButton").textContent = "Send verification code";
  }
}
$("send").onsubmit = (e) => {
  e.preventDefault();
  sendCode();
};
$("resend").onclick = () => {
  if (Date.now() >= resendUntil) sendCode();
};
$("changeEmail").onclick = () => {
  if (!busy) {
    $("otp").value = "";
    authStep(false);
    $("email").focus();
  }
};
$("closeAuth").onclick = () => {
  if (!busy) $("auth").close();
};
const resendInterval = setInterval(resendTimer, 1000);
$("verify").onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  $("verifyButton").disabled = true;
  $("verifyButton").textContent = "Verifying…";
  try {
    check(
      await db.auth.verifyOtp({
        email: $("email").value.trim(),
        token: $("otp").value.trim(),
        type: "email",
        options: challenge.options(),
      }),
    );
    $("otp").value = "";
    try {
      await askFactor();
    } catch (error) {
      clearFactor();
      await db.auth.signOut({scope:"local"});
      authStep(false);
      throw error;
    }
  } catch (e) {
    authMessage(e.status === 429 ? "Too many attempts. Wait before trying again." : "Check your code and security check, then retry.", true);
  } finally {
    busy = false;
    $("verifyButton").disabled = false;
    $("verifyButton").textContent = "Verify & sign in";
  }
};
$("cancelEdit").onclick = () => $("matchEditor").close();
function editMatch(m) {
  if (!admin || m.tournament_id) return;
  const dialog = $("matchEditor");
  $("editName").value = m.name;
  $("editDate").value = m.match_date || "";
  $("editVenue").value = m.venue || "";
  $("detailsForm").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      if (!admin) return;
      const changes = {
        name: $("editName").value.trim(),
        match_date: $("editDate").value || null,
        venue: $("editVenue").value.trim() || null,
      };
      // Compare only metadata. Concurrent rallies are independent and never overwritten.
      let query = db.from("matches").update(changes).eq("id",m.id)
        .is("archived_at",null).is("tournament_id",null).eq("name",m.name);
      for (const field of ["venue","match_date"])
        query = m[field] == null ? query.is(field,null) : query.eq(field,m[field]);
      const rows = check(await query.select("id"));
      dialog.close();
      await load();
      say(rows.length ? "Match updated." : "Match changed. Reopen the editor and check the details.");
    });
  };
  dialog.showModal();
}
function renderArchive(archived) {
  const list = $("restoreList");
  list.replaceChildren();
  for (const table of ["players","matches"]) {
    for (const item of archived[table]) {
      const row = el("div","");
      const label = table === "players" ? "Player · " + item.name :
        item.name + " · " + matchInfo(item) + " · " + item.team_a.join(" / ") + " vs " + item.team_b.join(" / ");
      row.append(el("span",label),btn("Restore",async () => {
        if (!admin || !(await confirmAction(table === "matches" ? "Restore match?" : "Restore player?", label,
          table === "matches" ? "The match will stay private until you publish it." : "This player will return to the roster.", "Restore"))) return;
        const rows = check(await db.from(table).update({archived_at:null})
          .eq("id",item.id).eq("archived_at",item.archived_at).select("id"));
        await load();
        say(rows.length ? "Restored." : "Already changed. Check the list.");
      }));
      list.append(row);
    }
  }
  if (!list.childElementCount) list.textContent = "Nothing archived.";
}
function playerRow(player) {
  const row = el("div", "");
  const edit = el("button", "Rename");
  edit.setAttribute("aria-label", "Rename " + player.name);
  edit.onclick = () => {
    $("renameError").textContent = "";
    $("newName").value = player.name;
    $("renameDialog").showModal();
    $("newName").select();
    $("renameForm").onsubmit = (event) => {
      event.preventDefault();
      run(() => renamePlayer(player));
    };
  };
  const remove = btn("Archive", async () => {
    if (!admin || !(await confirmAction("Archive player?", player.name,
      "This removes the player from the active roster. Scores and cup history will stay intact.", "Archive player", true))) return;
    const rows = check(await db.from("players").update({ archived_at: new Date().toISOString() })
      .eq("id",player.id).eq("name",player.name).is("archived_at",null).select("id"));
    await load();
    say(rows.length ? "Player archived." : "Player changed. Check the roster.");
  });
  remove.setAttribute("aria-label","Archive " + player.name);
  row.append(el("span", player.name), edit, remove);
  return row;
}

$("cancelRename").onclick = () => $("renameDialog").close();
async function renamePlayer(player) {
  const name = $("newName").value.trim();
  if (!admin || name === player.name) return $("renameDialog").close();
  const error = $("renameError");
  if (!name) return void (error.textContent = "Enter a name.");
  const { data, error: failure } = await db.from("players")
    .update({ name }).eq("id", player.id).eq("name", player.name).select("id");
  if (failure || !data?.length) {
    error.textContent = failure?.code === "23505"
      ? "A player already has that name."
      : "Could not rename this player. Refresh and try again.";
    return;
  }
  $("renameDialog").close();
  await load();
  say("Player renamed.");
}

$("player").onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    check(
      await db.from("players").insert({ name: $("playerName").value.trim() }),
    );
    $("playerName").value = "";
    await load();
  });
};
function updateServerChoices() {
  const count = $("format").value === "doubles" ? 2 : 1;
  const team = (side) => Array.from({ length: count }, (_, i) => {
    const input = $(side + (i + 1));
    return input.value ? input.selectedOptions[0].textContent : "";
  });
  const select = $("firstServer");
  serverOptions(select, team("a"), team("b"), select.value);
  $("receiverLabel").hidden = count !== 2;
  if (count === 2) {
    const receiver = $("firstReceiver");
    const opponents = team(select.value.startsWith("a") ? "b" : "a");
    partnerOptions(receiver, opponents, receiver.value || 1);
  }
}
for (const id of ["a1", "a2", "b1", "b2", "firstServer"]) $(id).onchange = updateServerChoices;
$("format").onchange = () => {
  updateServerChoices();
  for (let id of ["a2label", "b2label"])
    $(id).hidden = $("format").value === "singles";
};
for (const field of ["matchDate", "cupDate"]) $(field).defaultValue = clubDay();
$("create").onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    let doubles = $("format").value === "doubles",
      ids = (doubles ? ["a1", "a2", "b1", "b2"] : ["a1", "b1"]).map(
        (id) => $(id).value,
      );
    if (ids.some((x) => !x) || new Set(ids).size !== ids.length)
      throw Error("Choose distinct players.");
    let names = ids.map((id) => roster.find((p) => p.id === id).name),
      n = doubles ? 2 : 1;
    check(
      await db.from("matches").insert({
        name: $("matchName").value.trim(),
        match_date: $("matchDate").value,
        venue: $("matchVenue").value.trim() || null,
        format: $("format").value,
        best_of: Number($("best").value),
        first_server: $("firstServer").value,
        first_receiver: doubles ? Number($("firstReceiver").value) : 1,
        team_a_ids: ids.slice(0, n),
        team_b_ids: ids.slice(n),
        published: $("publish").checked,
      }),
    );
    await load();
    navigate("matches");
    say("Match created.");
    announce("MATCH READY", names.slice(0, n), names.slice(n));
  });
};
const pages = [
  "home",
  "players",
  "create",
  "player",
  "match",
  "matches",
  "history",
  "rankings",
  "tournaments",
];
let currentView;
function showView(view, switching = false) {
  scoringId = null;
  if (view.startsWith("player/")) view = "player";
  else if (view === "player") view = "home";
  if (view.startsWith("match/")) view = "match";
  else if (view === "match") view = "home";
  if (!pages.includes(view) || (!admin && ["players", "create"].includes(view)))
    view = "home";
  if (view !== "match" && view !== "player") updateMetadata(view);
  renderSharedMatch();
  renderPlayer();
  document
    .querySelectorAll("[data-page]")
    .forEach((e) => (e.hidden = e.dataset.page !== view));
  if (switching && currentView !== view) transitionTab(currentView, view);
  currentView = view;
  if (view === "tournaments") updatePaths();
  $("admin").hidden = !admin || !["players", "create"].includes(view);
  document.querySelectorAll(".navigation [data-view]").forEach((e) => {
    if (e.dataset.view === (view === "player" ? "rankings" : view)) e.setAttribute("aria-current", "page");
    else e.removeAttribute("aria-current");
  });
  syncWakeLock();
  syncScene();
}
function navigate(view) {
  const path = Object.hasOwn(paths, view) ? paths[view] : "/#" + view;
  if (location.pathname + location.hash !== path)
    window.history.pushState(null, "", path);
  $("auth").close();
  onRouteChange();
  window.scrollTo(0, 0);
}
document.querySelectorAll("[data-view]").forEach(e => {
  e.onclick = () => navigate(e.dataset.view);
});
document.querySelectorAll("a[data-route]").forEach(link => {
  link.onclick = event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(link.dataset.route);
  };
});

function onRouteChange() {
  if (decision.open) decision.close("cancel");
  overlay.close();
  $("resultDialog").close();
  const view = routeFor(location);
  showView(view, true);
  if (/^#(player|match)\//.test(location.hash)) window.scrollTo(0, 0);
  if (!admin && view === "tournaments") refresh();
}
// Back, forward and native fragment links all trigger popstate.
window.addEventListener("popstate", onRouteChange);
let theme = "dark";
try {
  theme = localStorage.getItem("shuttlerhub-theme") || "dark";
} catch {}
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  $("theme").title = theme === "dark" ? "Use light mode" : "Use dark mode";
  $("theme").setAttribute("aria-pressed", String(theme === "dark"));
}
applyTheme();
$("theme").onclick = () => {
  theme = theme === "dark" ? "light" : "dark";
  applyTheme();
  try {
    localStorage.setItem("shuttlerhub-theme", theme);
  } catch {}
};
showView(routeFor(location));

async function advanceCup(t, matches) {
  const rows = pendingFixtures(t, matches);
  if (rows.length)
    check(
      await db.from("matches").upsert(rows, {
        onConflict: "tournament_id,bracket_round,bracket_slot",
        ignoreDuplicates: true,
      }),
    );
  return rows.length;
}
function updatePairOptions() {
  const inputs = [...$("cupPairs").querySelectorAll("select")];
  const selected = new Set(inputs.map((input) => input.value).filter(Boolean));
  for (const input of inputs) {
    for (const option of input.options) {
      option.disabled = input.value !== option.value && selected.has(option.value);
    }
  }
  const missing = inputs.length - roster.length;
  $("drawHint").textContent = missing > 0
    ? "Add " + missing + " more " + (missing === 1 ? "player" : "players") + " in Players to fill this draw."
    : selected.size + " of " + inputs.length + " players selected. Each match pairs two teams.";
}

function renderDraw() {
  const doubles = $("cupFormat").value === "doubles";
  $("cupPlayers").hidden = $("singlesHint").hidden = doubles;
  $("doublesDraw").hidden = !doubles;
  if (!doubles) {
    for (const input of $("cupPairs").querySelectorAll("select")) input.disabled = true;
    return;
  }
  const previous = [...$("cupPairs").querySelectorAll("select")].map((input) => input.value);
  const rounds = [];
  for (let i = 0; i < Number($("cupSize").value); i++) {
    if (i % 2 === 0) {
      const pairing = el("div", "");
      pairing.append(el("small", "Round 1 · Match " + (i / 2 + 1)));
      rounds.push(pairing);
    }
    const team = el("fieldset", "");
    team.append(el("legend", "Team " + (i + 1)));
    for (let j = 0; j < 2; j++) {
      const input = el("select", "");
      input.required = true;
      input.disabled = !doubles;
      const label = "Player " + (j + 1);
      input.setAttribute("aria-label", "Team " + (i + 1) + " " + label);
      input.append(new Option(label, ""), ...roster.map(p => new Option(p.name, p.id)));
      input.value = previous[i * 2 + j] || "";
      if (input.selectedIndex < 0) input.selectedIndex = 0;
      team.append(input);
    }
    rounds.at(-1).append(team);
  }
  $("cupPairs").replaceChildren(...rounds);
  updatePairOptions();
}
$("cupFormat").onchange = $("cupSize").onchange = renderDraw;
$("cupPairs").onchange = updatePairOptions;

function seedLabel(id) {
  const name = roster.find(player => player.id === id)?.name || "";
  return seeds.includes(id) ? seeds.indexOf(id) + 1 + ". " + name : name;
}
function renderCups(matches, cups) {
  let box = $("cups");
  const scroll = resetTrees(box);
  box.replaceChildren();
  if (admin) {
    renderDraw();
    $("cupPlayers").replaceChildren(
      ...roster.map((p) => {
        let l = el("label", "");
        let i = document.createElement("input");
        i.type = "checkbox";
        i.value = p.id;
        i.checked = seeds.includes(p.id);
        i.onchange = () => {
          seeds = seeds.filter((n) => n !== p.id);
          if (i.checked) seeds.push(p.id);
          for (const input of $("cupPlayers").querySelectorAll("input"))
            input.nextSibling.textContent = seedLabel(input.value);
        };
        l.append(i, el("span", seedLabel(p.id)));
        return l;
      }),
    );
  }
  for (let t of cups) {
    let a = el("article", "");
    a.append(
      el("h3", t.name),
      el("small", t.format === "doubles"
        ? t.entrants.length / 2 + " teams · Doubles knockout"
        : t.entrants.length + " players · Singles knockout"),
    );
    const grid = drawCup(t, matches, openBoard);
    a.append(grid);
    box.append(a);
    grid.scrollLeft = scroll.get(String(t.id)) || 0;
  }
  if (!cups.length)
    box.append(
      empty(
        "No tournaments yet",
        "Knockout brackets will appear here.",
        "tournaments",
      ),
    );
}
$("cupForm").onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const format = $("cupFormat").value;
    const doubles = format === "doubles";
    const entrants = doubles
      ? [...$("cupPairs").querySelectorAll("select")].map(
          input => input.value,
        )
      : [...seeds];
    const count = doubles ? entrants.length / 2 : entrants.length;
    if (![4, 8, 16].includes(count) || entrants.some(id => !id) ||
        new Set(entrants).size !== entrants.length)
      throw Error(doubles ? "Choose two distinct players per team without repeats."
        : "Choose 4, 8 or 16 distinct player names.");
    let t = check(
      await db
        .from("tournaments")
        .insert({
          name: $("cupName").value.trim(),
          match_date: $("cupDate").value,
          venue: $("cupVenue").value.trim() || null,
          format,
          entrant_ids: entrants,
          best_of: Number($("cupBest").value),
          published: $("cupPublic").checked,
        })
        .select()
        .single(),
    );
    seeds = [];
    $("cupForm").reset();
    $("cupPairs").replaceChildren();
    renderDraw();
    await advanceCup(t, []);
    await load();
    say("Tournament created");
  });
};
let weekly = false;
function changePeriod(value) {
  weekly = value;
  renderProfiles(publicMatches || []);
}
$("allTime").onclick = () => changePeriod(false);
$("thisWeek").onclick = () => changePeriod(true);

function renderProfiles(matches) {
  const [start, end] = weekBounds();
  $("allTime").setAttribute("aria-pressed", String(!weekly));
  $("thisWeek").setAttribute("aria-pressed", String(weekly));
  $("weekLabel").hidden = !weekly;
  $("weekLabel").textContent = dateLabel(start) + " – " + dateLabel(end) + " · India time";
  renderTable(matches, $("leaders"), true);
  renderTable(weekly ? weekMatches(matches) : matches, $("rankings"), false);
}

function renderTable(matches, box, home) {
  const data = standings(matches);
  if (!home) renderPodium(data);
  if (home) {
    setStat("statRank", data.length);
    box.className = "";
  }
  box.replaceChildren();
  if (!data.length) {
    box.append(empty(!home && weekly ? "No results this week" : "Rankings pending",
      "Complete a public match to see the standings.", "rankings"));
    return;
  }
  const list = home ? data.slice(0, 5) : data;
  list.forEach((p, i) => {
    const { name } = p;
    let d = el("details", "");
    d.className = "profile";
    const summary = el("summary", "");
    const link = el("a", name);
    link.href = "#player/" + encodeURIComponent(p.id);
    link.title = "Last five results for " + name;
    summary.append(
      el("span", i + 1),
      link,
      el(
        "small",
        p.wins + " W · " + Math.round((p.wins / p.played) * 100) + "%",
      ),
    );
    d.append(
      summary,
      el("p", p.played + " played · " + (p.played - p.wins) + " losses"),
      el("h4", "Head to head"),
    );
    const meter = el("div", "");
    meter.className = "win-rate";
    meter.style.setProperty("--share", (p.wins * 100) / p.played + "%");
    meter.setAttribute("aria-hidden", "true");
    d.querySelector("h4").before(meter);
    for (const opponent of p.opponents.values())
      d.append(el("p", opponent.name + " · " + opponent.wins + " wins / " + opponent.played + " meetings"));
    box.append(d);
  });
}

db.channel("live")
  .on(
    "postgres_changes",
    { event: "*", schema: "public", table: "matches" },
    refresh,
  )
  .subscribe();
setInterval(refresh, 15000);
window.addEventListener("online", refresh);
document.addEventListener("visibilitychange", refresh);
db.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT" && admin)
    setTimeout(() => session().catch((e) => say(e.message)), 0);
});
session().catch((e) => say(e.message));
