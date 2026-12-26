// Compare persisted rally logs. Never celebrate a refresh, rename, undo or correction.
export function newRallies(before, after) {
  if (!before || before.length >= after.length ||
      !before.every((point,i) => point === after[i])) return [];
  return after.slice(before.length);
}

// A tiny CSS 3D model leaves the shared WebGL canvas free for the service map.
export function flyPoint(score, sides) {
  if (!score || !sides.length) return;
  const lane = document.createElement("div");
  lane.className="rally-lane";
  lane.setAttribute("aria-hidden","true");
  const bird=document.createElement("div");
  bird.className="point-shuttle";
  for (let i=0;i<12;i++) {
    const vane=document.createElement("i");
    vane.style.transform="rotateY("+30*i+"deg) translateZ(4px) rotateX(-17deg)";
    bird.append(vane);
  }
  lane.append(bird);
  score.append(lane);
  // Catch up quickly on batches. Don't play an entire missed game on reconnect.
  const queue=sides.length>3 ? sides.slice(-1) : sides;
  function next(){
    if (!lane.isConnected || !queue.length) return lane.remove();
    const side=queue.shift();
    lane.dataset.side=side;
    const right=side===2;
    const distance=right?"75%":"25%";
    const angle=right?-64:64;
    const move=bird.animate([
      {left:right?"24%":"76%",top:"52%",transform:"rotate("+angle+"deg) scale(.25)",opacity:0},
      {left:"50%",top:"6%",transform:"rotate("+angle+"deg) rotateX(-24deg) scale(1.15)",opacity:1,offset:.46},
      {left:distance,top:"23%",transform:"rotate("+angle*.5+"deg) rotateX(12deg)",opacity:1,offset:.84},
      {left:distance,top:"47%",transform:"rotate(0deg) scale(.3)",opacity:0},
    ],{duration:sides.length===1?790:420,easing:"cubic-bezier(.24,.55,.52,1)"});
    move.onfinish=next;
  }
  next();
}
