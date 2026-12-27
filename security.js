// This is a public widget ID. The secret belongs exclusively in Supabase Auth.
export function captcha(container, siteKey, message) {
  let widget, token = "";
  function mount() {
    if (!siteKey || widget !== undefined || !window.turnstile) return;
    widget = turnstile.render(container, {
      sitekey: siteKey, size: "flexible", theme: "auto",
      callback(value) { token = value; message(""); },
      "expired-callback"() { token = ""; },
      "error-callback"() { token = ""; message("Security check failed. Please retry.", true); }
    });
  }
  return {
    open() {
      if (!siteKey) return;
      container.hidden = false;
      if (window.turnstile) return mount();
      if (document.getElementById("captchaScript")) return;
      const script = document.createElement("script");
      script.id = "captchaScript";
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = mount;
      script.onerror = () => {
        script.remove();
        message("Security check unavailable. Close and retry.", true);
      };
      document.head.append(script);
    },
    options() {
      if (!siteKey) return {};
      if (!token) throw Error("Please finish the security check first.");
      const captchaToken = token;
      token = "";
      turnstile.reset(widget);
      return { captchaToken };
    },
    close() {
      token = "";
      if (widget !== undefined) turnstile.remove(widget);
      widget = undefined;
      container.hidden = true;
    }
  };
}

export const idleLimit = 30 * 60 * 1000;

// Track trusted interactions, never polling or token refreshes. Check elapsed
// wall time on resume because phones can suspend background timers.
export function idleGuard(expire) {
  let key, last, timer;
  function read() {
    try { return Number(localStorage.getItem(key)) || last; }
    catch { return last; }
  }
  function stop() {
    clearTimeout(timer);
    key = null;
  }
  function check(event) {
    if (!key) return;
    last = read();
    const now = Date.now();
    if (!last || now < last || now - last >= idleLimit) {
      stop();
      expire();
      return;
    }
    if (event?.isTrusted && ["pointerdown","keydown","wheel"].includes(event.type)) {
      last = now;
      try { localStorage.setItem(key, String(last)); } catch {}
    }
    clearTimeout(timer);
    timer = setTimeout(check, idleLimit - (now - last));
  }
  for (const event of ["pointerdown","keydown","wheel","pageshow","focus","visibilitychange"])
    window.addEventListener(event, check, {capture:true, passive:true});
  return {
    stop,
    start(id, fresh) {
      key = "sh-admin-activity-" + id;
      last = fresh ? Date.now() : 0;
      if (fresh) try { localStorage.setItem(key, String(last)); } catch {}
      check();
      return !!key;
    }
  };
}
