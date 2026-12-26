import {paintStadium} from "./stadium.js";
// A software-friendly renderer for PCs without WebGL 2 and data-saving connections.
export function createLite(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const white = "#f3fcff",
    cyan = "#62efe9",
    lime = "#c1fa52",
    dark = "#092238";
  const gradient = (w, colors) => {
    const fill = ctx.createLinearGradient(-w, 0, w, 0);
    colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
    return fill;
  };
  function line(color, width, ...points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2)
      ctx.lineTo(points[i], points[i + 1]);
    ctx.stroke();
  }
  function oval(x, y, w, h, color, stroke = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    if (stroke) {
      ctx.lineWidth = stroke;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  function shuttle(x, y, size, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) / 4;
      ctx.save();
      ctx.translate(24 * u, 62);
      ctx.rotate(0.34 * u);
      line(white, 3, 0, 0, 0, -103);
      ctx.translate(0, -110 + 10 * u * u);
      ctx.fillStyle = gradient(17, ["#79aabd", white, "#a4cedf"]);
      ctx.beginPath();
      ctx.moveTo(0, 64);
      ctx.bezierCurveTo(-14, 24, -30, -52, 0, -60);
      ctx.bezierCurveTo(30, -52, 14, 24, 0, 64);
      ctx.fill();
      line(white, 2, 0, -55, 0, 56);
      for (let j = -32; j < 34; j += 9)
        line("#7bafc078", 0.9, -12, j - 10, 0, j, 12, j - 10);
      ctx.restore();
    }
    for (const y of [29, 36]) line(white, 3, -34, y, 0, y + 4, 34, y);
    oval(0, 78, 26, 30, gradient(26, ["#b3d5e6", white, "#85b1c8"]));
    line(dark, 14, -27, 61, 27, 61);
    line(lime, 6, -27, 61, 27, 61);
    ctx.restore();
  }
  function smash(t) {
    const p = t % 2.8,
      hit = Math.min(1, Math.max(0, (p - 0.55) / 0.54));
    ctx.save();
    ctx.translate(-68, 84);
    ctx.rotate(
      -0.84 +
        1.72 * (0.5 - 0.5 * Math.cos(hit * Math.PI)) -
        1.72 * Math.min(1, Math.max(0, (p - 1.23) / 1.25)),
    );
    line(cyan, 5, 0, 0, 0, -70);
    line(dark, 14, 0, -12, 0, 35);
    for (let y = -9; y < 36; y += 7) line(lime, 2, -7, y, 7, y - 3);
    for (let i = -9; i <= 9; i++) {
      const f = i / 10,
        r = Math.sqrt(1 - f * f);
      line(white, 1, f * 53, -126 - 65 * r, f * 53, -126 + 65 * r);
      line(cyan, 1, -53 * r, -126 + 65 * f, 53 * r, -126 + 65 * f);
    }
    oval(0, -126, 53, 65, dark, 10);
    oval(0, -126, 53, 65, lime, 4);
    ctx.restore();
    const d = p - 0.82;
    shuttle(
      -50 + Math.abs(d) * (d < 0 ? 230 : 400),
      -42 - (d < 0 ? 80 * d : -145 * d - 160 * d * d),
      0.29,
      d < 0 ? 1.26 : -1.13,
    );
  }
  function court(t, serve) {
    ctx.save();
    ctx.rotate(-0.12);
    ctx.scale(1, 0.72);
    ctx.fillStyle = "#008579";
    ctx.fillRect(-174, -88, 348, 176);
    if (serve) {
      const [side, odd, format] = serve.split("-");
      const doubles = format === "doubles";
      for (const k of [-1, 1]) {
        const dir = k * (side === "1" ? -1 : 1);
        ctx.fillStyle = k === 1 ? lime : cyan;
        ctx.fillRect(
          49 * dir,
          0,
          dir * (doubles ? 96 : 115),
          dir * (odd === "1" ? 1 : -1) * (doubles ? 79 : 67),
        );
      }
    }
    for (const k of [-1, 1]) {
      for (const z of [68, 80]) line(white, 2, -165, k * z, 165, k * z);
      for (const x of [49, 146, 165]) line(white, 2, k * x, -80, k * x, 80);
      line(white, 2, 49 * k, 0, 165 * k, 0);
    }
    ctx.fillStyle = "#06243dcc";
    ctx.fillRect(-7, -108, 14, 189);
    line(white, 3, -7, -108, -7, 81);
    ctx.restore();
    if (!serve) {
      const x = Math.sin(t * 1.8);
      oval(140 * x, 18 - 16 * x, 9, 4, "#03192566");
      shuttle(
        x * 140,
        8 - 93 * (1 - x * x) - 16 * x,
        0.16,
        -Math.cos(t * 1.8) * 1.25,
      );
    }
  }
  function trophy(t, podium) {
    const gold = gradient(67, ["#c37017", "#fff29a", "#ef9f15", "#ffe67c"]);
    if (podium) {
      for (const [x, y, c] of [
        [-100, 24, "#bcdaef"],
        [0, -16, "#ffd260"],
        [100, 47, "#f59557"],
      ]) {
        ctx.fillStyle = dark;
        ctx.fillRect(x - 48, y, 96, 103 - y);
        ctx.fillStyle = c;
        ctx.fillRect(x - 48, y, 96, 6);
        oval(x, y + 26, 10, 10, c);
      }
      ctx.translate(0, -63);
      ctx.scale(0.45, 0.45);
    }
    ctx.translate(0, 5 * Math.sin(t * 2));
    ctx.scale(0.9 + 0.09 * Math.sin(t), 1);
    for (const k of [-1, 1]) oval(63 * k, -38, 35, 39, gold, 9);
    line(gold, 20, 0, 12, 0, 78);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-67, -87);
    ctx.lineTo(67, -87);
    ctx.bezierCurveTo(67, 65, -67, 65, -67, -87);
    ctx.fill();
    oval(0, -87, 67, 11, "#c37a14");
    oval(0, -87, 67, 11, "#ffe997", 4);
    oval(0, 77, 49, 9, gold);
    line(dark, 20, -57, 92, 57, 92);
    line(gold, 7, -31, 92, 31, 92);
    ctx.fillStyle = white;
    ctx.font = "42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("★", 0, -20);
  }
  let paused,progress,sky;
  let mode,
    service,
    frame,
    start,
    previous = 0,
    turn = 0,
    goal = 0;
  function resize() {
    canvas.width = Math.max(1, canvas.clientWidth);
    canvas.height = Math.max(1, canvas.clientHeight);
    if(paused && start)draw(start);
  }
  canvas.onpointermove = (e) =>
    (goal = (e.offsetX / canvas.width - 0.5) * 0.85);
  canvas.onpointerleave = () => (goal = 0);
  canvas.onclick = () => (start = performance.now());
  function draw(now) {
    if(!paused)frame = requestAnimationFrame(draw);
    if (!paused && now - previous < 32) return;
    previous = now;
    const t = (now - start) / 1000,
      w = canvas.width,
      h = canvas.height;
    const scale = Math.min(w / 390, h / 260);
    turn += (goal - turn) * 0.16;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if(mode==="rally"){
      sky??=paintStadium(1024,576);
      ctx.drawImage(sky,0,0,w,h);
      ctx.fillStyle="#082432";ctx.fillRect(0,h*.54,w,h*.46);
      for(const d of [-1,1]){
        line(cyan,2,w*(.5+d*.15),h*.54,w*(.5+d*.76),h);
        line(lime,1,w*(.5+d*.12),h*.54,w*(.5+d*.68),h);
      }
      line(cyan,1,0,h*.66,w,h*.66);
      const portrait=w<=720 && w/h<1.2;
      const k=Math.min(1,progress*4);
      ctx.translate(w*(.5+(portrait?.14:.21)*(1-k)),h*(portrait?.52:.36));
      ctx.scale(scale,scale);
      if(progress>.19 && progress<.51)smash((progress-.19)*5);
      else {
        const idle = portrait || paused ? 0 : 1-k;
        shuttle(8*idle*Math.sin(t*.95),progress>.5?(progress-.5)*95:(4+10*idle)*Math.sin(t),
          .54-k*.32,.98+turn*.2+.14*idle*Math.sin(t*1.33));
      }
      ctx.restore();
      return;
    }
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.rotate(turn * 0.55);
    if (mode === "shuttle")
      shuttle(
        -7,
        13 + Math.sin(t * 2) * 11,
        0.94,
        0.96 + Math.sin(t * 1.25) * 0.17,
      );
    else if (mode === "smash") smash(t);
    else if (mode === "court" || mode === "service") court(t, service);
    else trophy(t, mode === "podium");
    ctx.restore();
  }
  function stop() {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
  }
  function show(name, serve, freeze=false, position=0) {
    paused=freeze;progress=position;
    stop();
    mode = name;
    service = serve;
    resize();
    window.addEventListener("resize", resize);
    start = performance.now();
    previous = 0;
    draw(start);
  }
  return {
    seek(p){progress=p},
    stop,
    show,
    orient: (degrees) => (goal = Math.max(-0.4, Math.min(0.4, degrees / 60))),
  };
}
