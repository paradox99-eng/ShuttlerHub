import { browserHealth, signInNotice } from "./monitor.js";
import { check } from "./data.js";

const $ = id => document.getElementById(id);
const when = value => new Date(value).toLocaleString([], { dateStyle:"medium", timeStyle:"short" });
const tables = ["players", "tournaments", "matches"];

export function backupSummary(data) {
  if (data?.format !== "shuttlerhub-v1" || tables.some(t => !Array.isArray(data[t])) ||
      !data.players.length || !Number.isFinite(Date.parse(data.created))) {
    throw Error("Choose a valid ShuttlerHub backup with players.");
  }
  return when(data.created) + " · " + data.players.length + " players · " +
    data.tournaments.length + " cups · " + data.matches.length + " matches";
}

function row(title, detail, current = false) {
  const item = document.createElement("li");
  const heading = document.createElement("strong");
  heading.textContent = title;
  const description = document.createElement("small");
  description.textContent = detail;
  item.append(heading, description);
  item.toggleAttribute("data-current",current);
  return item;
}

export function accountPanel(db, confirm, recheck, reload) {
  const panel = $("account"), alert = $("deviceAlert");
  const health = browserHealth();
  let lastCheck = 0;
  const checkFailed = "Device check failed. Refresh to retry.";
  let active = false, generation = 0, timer, lastNotice = "", pending;
  let dismissTimer;
  function hideNotice() {
    clearTimeout(dismissTimer);
    alert.hidden = true;
    alert.replaceChildren();
  }
  function showNotice(devices) {
    const duration = 5000;
    hideNotice();
    const bar = document.createElement("span");
    bar.className = "notice-progress";
    bar.setAttribute("aria-hidden", "true");
    bar.style.animationDuration = duration + "ms";
    alert.append(signInNotice(devices), bar);
    alert.hidden = false;
    dismissTimer = setTimeout(hideNotice, duration);
  }
  function message(text) { $("accountMessage").textContent = text; }
  function resetFile() {
    pending = null;
    $("backupFile").value = "";
    $("clubRecover").hidden = true;
    $("recoverySummary").textContent = "";
  }
  function clear() {
    generation++;
    resetFile();
    message("");
    $("recovery").open = false;
    $("confirmSaved").hidden = true;
    $("sessionNotice").hidden = true;
    $("sessionNotice").textContent = "";
    $("deviceList").replaceChildren();
    $("eventList").replaceChildren();
    $("accountBody").hidden = true;
  }
  function stop() {
    health.stop();
    active = false;
    clearInterval(timer);
    lastNotice = "";
    hideNotice();
    panel.close();
    clear();
  }
  async function refresh(background = false) {
    if (!active || document.hidden) return;
    const checkId = ++lastCheck;
    const request = generation;
    const full = panel.open;
    const outdated = () => !active || request !== generation || checkId !== lastCheck || full !== panel.open;
    health.render();
    try {
      const response = await db.rpc("club_security", {include_activity:full});
      if (outdated()) return;
      if (response.error?.code === "42501") {
        stop();
        await recheck();
        return;
      }
      const {devices, activity} = check(response);
      const other = devices.filter(d => !d.current);
      const signature = JSON.stringify(other);
      if (full) {
        const notice = signInNotice(other);
        $("sessionNotice").hidden = !notice;
        $("sessionNotice").textContent = notice ? notice + " If unfamiliar, sign out other sessions and secure your email." : "";

        $("deviceList").replaceChildren(...devices.map(d => row(
          d.browser + " · " + d.platform + (d.current ? " · This device" : ""),
          (d.verified ? "2FA verified" : "2FA incomplete") + " · " + when(d.started), d.current
        )));
        $("revokeOthers").hidden = !other.length;
        $("eventList").replaceChildren(...activity.map(e => row(e.kind + " · " + e.label,
          e.who + " · " + e.object_type + " · " + when(e.happened_at))));
        if (!activity.length) $("eventList").textContent = "No changes recorded yet.";
        $("accountBody").hidden = false;
        if (!background || $("accountMessage").textContent === checkFailed) message("");
      }
      // A routine poll must neither replay nor extend the same five-second notice.
      if (full || !other.length) hideNotice();
      else if (signature !== lastNotice) showNotice(other);
      else if (!alert.childElementCount) hideNotice(); // Clear a previous connection error.
      lastNotice = signature;
    } catch {
      if (outdated()) return;
      if (full) message(checkFailed);
      else {
        hideNotice();
        alert.textContent = "Device check unavailable. Tap to retry.";
        alert.hidden = false;
      }
    }
  }
  function open() {
    if (!active || panel.open) return;
    hideNotice();
    panel.showModal();
    message("Checking sessions…");
    refresh();
  }
  alert.onclick = $("accountOpen").onclick = open;
  $("deviceRefresh").onclick = () => refresh();
  $("accountClose").onclick = () => panel.close();
  panel.onclose = clear;
  function monitor() { if (active) refresh(true); }
  document.addEventListener("visibilitychange", monitor);

  $("revokeOthers").onclick = async () => {
    if (!active || !await confirm("Sign out other sessions?", "This device stays signed in.",
       "You’ll need to sign in again on every other device.", "Sign out others") || !active) return;
    try {
      check(await db.auth.signOut({scope:"others"}));
      await refresh();
    } catch { message("Could not sign out other devices. Refresh and retry."); }
  };
  $("clubExport").onclick = async () => {
    if (!active) return;
    const request = generation;
    try {
      const data = check(await db.rpc("club_export"));
      if (!active || request !== generation || !panel.open) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:"application/json"}));
      link.download = "ShuttlerHub-" + new Date().toISOString().replace(/[:.]/g,"-") + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      $("confirmSaved").hidden = false;
      message("Check your downloads before confirming. Keep the backup private.");
    } catch { message("Backup failed. Check your admin session and retry."); }
  };
  $("backupFile").onchange = async event => {
    const file = event.target.files[0];
    resetFile();
    if (!file || !active) return;
    const request = ++generation;
    try {
      const backup = JSON.parse(await file.text());
      if (!active || request !== generation) return;
      $("recoverySummary").textContent = backupSummary(backup);
      pending = backup;
      $("clubRecover").hidden = false;
    } catch { message("Invalid club backup. No records changed."); }
  };
  $("clubRecover").onclick = async () => {
    const data = pending;
    if (!active || !data || !await confirm("Recover this club?", backupSummary(data),
      "Only an empty club can be restored. Published matches will become visible.", "Restore backup") ||
      !active || data !== pending) return;
    resetFile();
    try {
      check(await db.rpc("club_recover", {backup:data}));
      if (!active) return;
      await reload();
      await refresh();
      message("Club restored.");
    } catch { message("Check the club records. Recovery requires an empty club and a valid backup."); }
  };
  return {stop, syncFailed:health.syncFailed, start() {
    health.start();
    active = true;
    monitor();
    timer = setInterval(monitor, 60000);
  }};
}
