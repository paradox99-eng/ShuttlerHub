// No telemetry. Only the last manually confirmed backup time survives a reload.
const week = 7 * 24 * 60 * 60 * 1000;
const key = "sh-confirmed-backup-v1";

export function backupDue(saved, now = Date.now()) {
  return !Number.isFinite(saved) || saved <= 0 || saved > now || now - saved >= week;
}

export function signInNotice(others) {
  if (!others.length) return "";
  const incomplete = others.filter(device => !device.verified).length;
  if (incomplete) return "Another sign-in hasn’t completed 2FA. Review devices.";
  return others.length === 1 ? "Another session detected. Review devices." :
    others.length + " other sessions detected. Review devices.";
}

export function browserHealth() {
  const $ = id => document.getElementById(id);
  let errors = 0, syncFailures = 0, active = false, saved = 0;
  function render() {
    if (!active) return;
    const due = backupDue(saved);
    $("accountOpen").textContent = due ? "Security · Backup due" : "Security";
    $("backupStatus").classList.toggle("due", due);
    $("backupStatus").textContent = due ?
      "Weekly backup due. Save a private copy and confirm below." :
      "Last confirmed here on " + new Date(saved).toLocaleDateString() + ".";
    $("healthStatus").textContent = errors + " unexpected " + (errors === 1 ? "error" : "errors") +
      " · " + syncFailures + " failed score " + (syncFailures === 1 ? "refresh" : "refreshes") +
      " in this admin session.";
  }
  function report() {
    if (active) { errors++; render(); }
  }
  window.addEventListener("error", report);
  window.addEventListener("unhandledrejection", report);
  $("confirmSaved").onclick = () => {
    if (!active) return;
    saved = Date.now();
    try {
      localStorage.setItem(key, String(saved));
      $("accountMessage").textContent = "Next reminder in seven days on this browser.";
    } catch {
      $("accountMessage").textContent = "Browser storage unavailable. Reminder cleared for this session only.";
    }
    $("confirmSaved").hidden = true;
    render();
  };
  return {
    start() {
      active = true;
      try { saved = Number(localStorage.getItem(key)); } catch { saved = 0; }
      render();
    },
    stop() {
      active = false;
      saved = errors = syncFailures = 0;
      $("accountOpen").textContent = "Security";
      $("confirmSaved").hidden = true;
      $("backupStatus").textContent = $("healthStatus").textContent = "";
    },
    syncFailed() { if (active) { syncFailures++; render(); } },
    render
  };
}
