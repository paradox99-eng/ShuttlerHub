import { matchState } from "./scoring.js";
import { dateLabel, matchDay } from "./club.js";

// Render locally. No player names or scores leave the browser to make the PNG.
function drawResult(m) {
  const s = matchState(m);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  const paper = "#fffdf1", navy = "#0a2534", lime = "#c1fa52";
  function box(x,y,w,h,color,radius = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (radius && ctx.roundRect) ctx.roundRect(x,y,w,h,radius);
    else ctx.rect(x,y,w,h);
    ctx.fill();
  }
  function text(value, x, y, size, color, max = 920, font = "Arial", align = "left") {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px " + font;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
  }
  const gradient = ctx.createLinearGradient(0,0,1080,1350);
  gradient.addColorStop(0,navy);
  gradient.addColorStop(1,"#136956");
  box(0,0,1080,1350,gradient);
  ctx.save();
  ctx.translate(835,45);
  ctx.rotate(-0.4);
  ctx.strokeStyle = "#ffffff35";
  ctx.lineWidth = 5;
  ctx.strokeRect(-80,-180,260,550);
  ctx.strokeRect(-55,-140,210,470);
  ctx.strokeRect(-80,70,260,100);
  ctx.restore();
  text("ShuttlerHub",72,111,57,lime);
  text(dateLabel(matchDay(m)),1008,106,33,paper,390,"Arial","right");
  text(m.name,72,245,80,paper,925,"Georgia");
  text(m.format.toUpperCase() + "   /   BEST OF " + m.best_of,74,310,29,lime);
  text(m.venue || "Venue not set",74,369,37,paper);
  const column = i => 1000 - (s.games.length - 1 - i) * 123 - 62;
  const nameSpace = column(0) - 185;
  s.games.forEach((game,i) => text("G" + (i + 1),column(i),470,31,paper,94,"Arial","center"));
  [m.team_a,m.team_b].forEach((team,index) => {
    const y = 502 + index * 265;
    const won = index + 1 === s.winner;
    box(64,y,952,245,won ? lime : paper,27);
    text(won ? "WINNER" : "RUNNER-UP",102,y+58,27,"#116151");
    team.forEach((name,i) => text(name,102,y + (team.length === 1 ? 160 : 126 + i*62),50,navy,nameSpace));
    s.games.forEach((game,i) => text(game[index],column(i),y+161,74,
      game[index] > game[1-index] ? navy : "#536768",110,"Arial","center"));
  });
  text("Final score",72,1122,58,paper,540,"Georgia");
  text(s.wa + " – " + s.wb,1008,1124,69,lime,330,"Arial","right");
  box(72,1197,936,2,"#ffffff55");
  text("shuttlerhub.vercel.app",72,1281,36,paper);
  text("GAMES WON",1008,1170,22,paper,320,"Arial","right");
  return canvas;
}

export async function showResult(m) {
  if (!m.published || !matchState(m).winner) return;
  const get = id => document.getElementById(id);
  const dialog = get("resultDialog");
  const blob = await new Promise(resolve => drawResult(m).toBlob(resolve, "image/png"));
  if (!blob) throw Error("Could not generate the result image.");
  const url = URL.createObjectURL(blob);
  const file = new File([blob], "ShuttlerHub-result.png", { type: "image/png" });
  const payload = { files: [file] };
  get("resultPreview").src = get("saveResult").href = url;
  get("resultPreview").alt = m.name + " · " + m.team_a.join(" / ") + " vs " +
    m.team_b.join(" / ") + " · " + matchState(m).games.map(g => g.join("–")).join(", ");
  const send = get("sendResult");
  send.hidden = !(navigator.share && navigator.canShare?.(payload));
  get("imageHint").textContent = send.hidden
    ? "Download the image to post on WhatsApp or Instagram."
    : "Choose an app to share, or download the image.";
  send.onclick = async () => {
    try { await navigator.share(payload); }
    catch (err) {
      if (err.name !== "AbortError") get("imageHint").textContent = "Please download the image and share it from your photos.";
    }
  };
  get("closeResult").onclick = () => dialog.close();
  dialog.onclose = () => {
    URL.revokeObjectURL(url);
    send.onclick = null;
    get("resultPreview").removeAttribute("src");
    get("saveResult").removeAttribute("href");
  };
  dialog.showModal();
}
