// Compare persisted rally logs. Never celebrate a refresh, rename, undo or correction.
export function newRallies(before, after) {
  if (!before || before.length >= after.length ||
      !before.every((point,i) => point === after[i])) return [];
  return after.slice(before.length);
}

// A tiny CSS 3D model leaves the shared WebGL canvas free for the service map.
export function tinyShuttle() {
  const bird=document.createElement("div");
  bird.className="point-shuttle";
  for (let i=0;i<12;i++) {
    const vane=document.createElement("i");
    vane.style.transform="rotateY("+30*i+"deg) translateZ(4px) rotateX(-17deg)";
    bird.append(vane);
  }
  return bird;
}

export function flyPoint(score, previous, server) {
  const lane = document.createElement("div");
  lane.className="rally-lane";
  lane.setAttribute("aria-hidden","true");
  lane.append(tinyShuttle());
  score.append(lane);
  // One transform per update, even if several taps were saved together.
  // If service stays with the same side, make a shorter pass from centre.
  lane.dataset.side = server;
  const direction = server === 2 ? 1 : -1;
  const start = previous === server ? 0 : -24 * direction;
  const glide = lane.animate([
    { transform: `translateX(${start}%) translateY(12px)`, opacity: 0 },
    { opacity: 1, offset: .14 },
    { transform: `translateX(${23 * direction}%) translateY(-6px)`, opacity: 1, offset: .78 },
    { transform: `translateX(${25 * direction}%) translateY(4px)`, opacity: 0 },
  ], { duration: 420, easing: "cubic-bezier(.22,.58,.42,1)" });
  glide.onfinish = glide.oncancel = () => lane.remove();
}

// Keep the saved number readable by assistive technology throughout the roll.
export function rollScore(digit, previous) {
  const reel = document.createElement("span");
  const old = document.createElement("span");
  old.setAttribute("aria-hidden", "true");
  old.dataset.previous = previous;
  reel.className = "score-reel";
  reel.append(old, digit.textContent);
  digit.replaceChildren(reel);
  const finish = () => reel.replaceWith(digit.textContent);
  reel.addEventListener("animationend", finish, { once: true });
  reel.addEventListener("animationcancel", finish, { once: true });
}
