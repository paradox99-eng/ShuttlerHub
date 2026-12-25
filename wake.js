// A request can resolve after the scorer has already left the match.
export function screenWakeLock(api, onChange) {
  let current = null;
  let requesting = false;
  let wanted = false;

  function clear(lock) {
    if (current !== lock) return;
    current = null;
    onChange(false);
  }

  return async function update(active) {
    wanted = active;
    if (!wanted && current) {
      const lock = current;
      clear(lock);
      await lock.release().catch(() => {});
    }
    if (!api || !wanted || current || requesting) return;

    requesting = true;
    try {
      const lock = await api.request("screen");
      if (lock.released) return;
      if (!wanted) return lock.release().catch(() => {});
      current = lock;
      lock.addEventListener("release", () => clear(lock), { once: true });
      onChange(true);
    } catch {
      // Power saving or browser policy can deny a lock. Scoring stays available.
    } finally {
      requesting = false;
    }
  };
}
