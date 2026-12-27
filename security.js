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

const minute = 60_000;
export const idleLimit = 6 * 60 * minute;
export const warningTime = 5 * minute;

// Recheck elapsed time when a phone wakes. Only real input renews the timer.
export function idleGuard(expire, warn) {
  let key, last, timer;
  const inputs = ["pointerdown", "keydown", "wheel", "click"];
  function read() {
    try { return Number(localStorage.getItem(key)) || last; }
    catch { return last; }
  }
  function stop() {
    clearTimeout(timer);
    key = null;
    warn(0);
  }
  function check(event) {
    if (!key || (event?.type === "storage" && event.key !== key)) return;
    last = read();
    const now = Date.now();
    if (!last || now < last || now - last >= idleLimit) {
      stop();
      expire();
      return;
    }
    // Keep the button under the finger until click, including keyboard activation.
    const onWarning = event?.target?.closest?.("#idleWarning");
    if (event?.isTrusted && inputs.includes(event.type) && (!onWarning || event.type === "click")) {
      last = now;
      try { localStorage.setItem(key, String(last)); } catch {}
    }
    const remaining = idleLimit - (now - last);
    const minutes = remaining <= warningTime ? Math.ceil(remaining / minute) : 0;
    warn(minutes);
    clearTimeout(timer);
    timer = setTimeout(check, minutes ? remaining - (minutes - 1) * minute : remaining - warningTime);
  }
  for (const event of [...inputs, "pageshow", "focus", "visibilitychange", "storage", "online"])
    window.addEventListener(event, check, {capture:true, passive:true});
  return {
    stop,
    start(id, signedInAt) {
      key = "sh-admin-activity-" + id;
      last = signedInAt;
      if (signedInAt) try { localStorage.setItem(key, String(last)); } catch {}
      check();
      return !!key;
    }
  };
}
