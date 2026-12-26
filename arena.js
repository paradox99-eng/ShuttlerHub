// Loaded after first paint. All models use local geometry, with no texture downloads.
import { createRally } from "./rally.js";
import * as T from "./three.module.min.js";
const pi = Math.PI,
  tau = 2 * pi;
const ice = 0xeefbff,
  ink = 0x082134,
  lime = 0xbcff42,
  cyan = 0x45edea,
  gold = 0xffb526;
const group = () => new T.Group();
const paints = new Map();
function paint(color) {
  if (!paints.has(color))
    paints.set(
      color,
      new T.MeshPhongMaterial({
        color,
        shininess: color === gold ? 34 : 62,
        specular: color === gold ? 0xfff2bc : 0x445866,
        side: T.DoubleSide,
      }),
    );
  return paints.get(color);
}
function mesh(parent, geometry, color, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geometry, paint(color));
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
function box(g, w, h, d, c, x = 0, y = 0, z = 0) {
  return mesh(g, new T.BoxGeometry(w, h, d), c, x, y, z);
}
function cylinder(g, rt, rb, h, c, y, x = 0, z = 0) {
  return mesh(g, new T.CylinderGeometry(rt, rb, h, 40), c, x, y, z);
}
function ring(g, r, t, c, y) {
  const o = mesh(g, new T.TorusGeometry(r, t, 8, 52), c, 0, y);
  o.rotation.x = pi / 2;
  return o;
}
function curve(g, pts, thickness, color) {
  const path = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
  return mesh(g, new T.TubeGeometry(path, 28, thickness, 7, false), color);
}
// Batch fixed parts of a model into one draw per material.
function batch(root) {
  const data = new Map();
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const geometry = obj.geometry.index
      ? obj.geometry.toNonIndexed()
      : obj.geometry;
    geometry.applyMatrix4(obj.matrixWorld);
    const mat = obj.material;
    if (!data.has(mat)) data.set(mat, { position: [], normal: [] });
    for (const key of ["position", "normal"]) {
      for (const value of geometry.attributes[key].array)
        data.get(mat)[key].push(value);
    }
    geometry.dispose();
    obj.geometry.dispose();
  });
  root.clear();
  for (const [mat, attrs] of data) {
    const geom = new T.BufferGeometry();
    for (const key of ["position", "normal"])
      geom.setAttribute(key, new T.Float32BufferAttribute(attrs[key], 3));
    root.add(new T.Mesh(geom, mat));
  }
  return root;
}
function shuttle() {
  const g = group();
  mesh(
    g,
    new T.SphereGeometry(0.446, 40, 20, 0, tau, pi / 2, pi / 2),
    ice,
    0,
    -1.21,
  );
  cylinder(g, 0.454, 0.446, 0.37, ice, -1.03);
  cylinder(g, 0.466, 0.46, 0.23, ink, -0.84);
  ring(g, 0.46, 0.036, lime, -0.87);
  ring(g, 0.46, 0.012, cyan, -0.76);
  for (let i = 0; i < 16; i++) {
    const feather = group();
    g.add(feather);
    feather.rotation.y = (i * tau) / 16;
    // Two curved vanes with an overlapping edge and fine barbs.
    for (const side of [-1, 1]) {
      const vertices = [],
        indices = [];
      for (let j = 0; j <= 18; j++) {
        const f = j / 18,
          y = -0.12 + 1.78 * f,
          w = 0.36 * Math.pow(Math.sin(pi * f), 0.48) * (0.72 + 0.52 * f);
        const r = 0.63 + 0.52 * f;
        vertices.push(
          0,
          y,
          r,
          side * w,
          y - 0.048,
          r - 0.055 - side * w * 0.22,
        );
        const k = j * 2;
        if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
        if (j > 3 && j < 18) {
          const rib = box(
            feather,
            w * 0.99,
            0.008,
            0.008,
            0xb2cddd,
            side * w * 0.48,
            y - 0.076,
            r - 0.015 - side * w * 0.115,
          );
          rib.rotation.z = side * 0.27;
          rib.rotation.y = side * 0.32 + 0.19;
        }
      }
      const wing = new T.BufferGeometry();
      wing.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      wing.setIndex(indices);
      wing.computeVertexNormals();
      mesh(feather, wing, side === 1 ? 0xd4e8f3 : ice);
    }
    const shaft = mesh(
      feather,
      new T.CylinderGeometry(0.008, 0.034, 2.48, 7),
      0xf9fdff,
      0,
      0.406,
      0.792,
    );
    shaft.rotation.x = 0.292;
  }
  for (const y of [-0.39, -0.28]) ring(g, 0.67 + y * 0.3, 0.025, ice, y);
  return batch(g);
}
function racket() {
  const g = group();
  const rim = mesh(g, new T.TorusGeometry(0.9, 0.053, 10, 72), ink, 0, 0.89);
  rim.scale.y = 1.25;
  for (const a of [0.32, pi + 0.32]) {
    const stripe = mesh(
      g,
      new T.TorusGeometry(0.9, 0.055, 8, 30, 1.44),
      lime,
      0,
      0.89,
    );
    stripe.rotation.z = a;
    const pivot = group();
    g.add(pivot);
    pivot.add(stripe);
    pivot.scale.y = 1.25;
    stripe.position.y = 0.89 / 1.25;
  }
  for (let i = -9; i <= 9; i++) {
    const n = i / 10,
      r = 0.9 * Math.sqrt(1 - n * n);
    box(g, 0.009, 2.5 * r, 0.009, ice, n * 0.9, 0.89);
    box(g, 2 * r, 0.009, 0.009, cyan, 0, 0.89 + n * 1.125);
  }
  cylinder(g, 0.035, 0.045, 1.2, cyan, -0.82);
  cylinder(g, 0.084, 0.102, 0.93, ink, -1.74);
  for (let i = 0; i < 10; i++)
    ring(g, 0.093, 0.012, i === 9 ? lime : 0x327384, -1.34 - i * 0.09);
  return batch(g);
}
function trophy() {
  const g = group();
  const shape = [
    [0, -1.55],
    [0.71, -1.55],
    [0.71, -1.4],
    [0.48, -1.33],
    [0.19, -1.01],
    [0.14, -0.69],
    [0.24, -0.55],
    [0.51, -0.42],
    [0.81, -0.12],
    [0.99, 0.42],
    [1.08, 1.18],
    [1.13, 1.34],
    [1.05, 1.34],
    [0.94, 0.46],
    [0.74, -0.04],
    [0.4, -0.34],
    [0, -0.38],
  ];
  mesh(
    g,
    new T.LatheGeometry(
      shape.map((p) => new T.Vector2(...p)),
      64,
    ),
    gold,
  );
  for (const side of [-1, 1]) {
    curve(
      g,
      [
        [side, 1.04, 0],
        [side * 1.62, 1.16, 0],
        [side * 1.52, 0.44, 0],
        [side * 0.75, -0.14, 0],
      ],
      0.088,
      gold,
    );
  }
  ring(g, 1.097, 0.052, 0xffe187, 1.34);
  ring(g, 1.05, 0.028, 0xffde86, 1.1);
  cylinder(g, 0.8, 0.94, 0.36, ink, -1.7);
  ring(g, 0.93, 0.042, gold, -1.88);
  box(g, 0.83, 0.19, 0.05, gold, 0, -1.7, 0.87);
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? 0.18 : 0.38,
      a = pi / 2 + (i * pi) / 5;
    star[i ? "lineTo" : "moveTo"](radius * Math.cos(a), radius * Math.sin(a));
  }
  mesh(
    g,
    new T.ExtrudeGeometry(star, {
      depth: 0.02,
      bevelThickness: 0.02,
      bevelSize: 0.015,
    }),
    0xffe99e,
    0,
    0.56,
    1.024,
  ).rotation.x = 0.14;
  return batch(g);
}
function court(service) {
  const g = group();
  box(g, 5.75, 0.18, 2.88, ink, 0, -0.115);
  box(g, 5.57, 0.06, 2.69, 0x00867e, 0, -0.03);
  for (const side of [-1, 1]) {
    for (const x of [0.79, 2.38, 2.68])
      box(g, 0.018, 0.012, 2.46, ice, x * side, 0.01);
    for (const z of [1.04, 1.22])
      box(g, 5.38, 0.013, 0.018, ice, 0, 0.01, z * side);
    box(g, 1.89, 0.013, 0.018, ice, side * 1.735, 0.01);
    box(g, 0.046, 0.65, 0.046, lime, 0, 0.32, 1.24 * side);
  }
  for (let i = 0; i < 7; i++)
    box(g, 0.014, 0.01, 2.48, ink, 0, 0.29 + i * 0.054);
  for (let i = -14; i <= 14; i++)
    box(g, 0.012, 0.34, 0.008, ink, 0, 0.45, i * 0.088);
  box(g, 0.031, 0.034, 2.54, ice, 0, 0.632);
  if (service) {
    const [side, parity, format] = service.split("-");
    const half = side === "1" ? -1 : 1;
    const z = half * (parity === "1" ? 1 : -1);
    const doubles = format === "doubles",
      depth = doubles ? 1.2 : 1.02,
      width = doubles ? 1.56 : 1.86;
    for (const dir of [1, -1]) {
      box(
        g,
        width,
        0.011,
        depth,
        dir === 1 ? lime : cyan,
        half * dir * (0.8 + width / 2),
        0.014,
        (z * dir * depth) / 2,
      );
    }
  }
  return batch(g);
}
function podium() {
  const g = group();
  for (const [x, h, c] of [
    [-1.32, 1.18, 0x9fc5df],
    [0, 1.8, gold],
    [1.32, 0.9, 0xe28149],
  ]) {
    box(g, 1.27, h, 1.24, ink, x, h / 2 - 1.54);
    box(g, 1.28, 0.12, 1.25, c, x, h - 1.54);
    const disc = cylinder(g, 0.235, 0.235, 0.065, c, h - 1.96, x, 0.63);
    disc.rotation.x = pi / 2;
  }
  const cup = trophy();
  cup.scale.setScalar(0.44);
  cup.position.y = 1.16;
  g.add(cup);
  return batch(g);
}

export function createArena(canvas) {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-3, 3, 2.5, -2.5, 0.1, 100);
  camera.position.z = 12;
  scene.add(new T.HemisphereLight(0xe1faff, 0x648dbd, 1.24));
  function light(x, y, z, c, power) {
    const lamp = new T.DirectionalLight(c, power);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  }
  const main = light(-4, 5, 4, 0xfff9e5, 2.04);
  light(2, 2, -2, 0x74eaff, 2.3);
  light(4, 1, 4, 0xffeddb, 0.66);
  const rig = group();
  scene.add(rig);
  // One small point cloud catches the light behind the equipment.
  const dust = new T.BufferGeometry();
  const dots = [];
  for (let i = 0; i < 58; i++)
    dots.push(Math.sin(i * 37) * 4, Math.cos(i * 53) * 2.5, -2 - Math.sin(i));
  dust.setAttribute("position", new T.Float32BufferAttribute(dots, 3));
  const particles = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0x9effef,
      size: 0.024,
      transparent: true,
      opacity: 0.54,
    }),
  );
  scene.add(particles);
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.18, 24),
    new T.MeshBasicMaterial({
      color: 0x031724,
      opacity: 0.42,
      transparent: true,
    }),
  );
  shadow.rotation.x = -pi / 2;

  const cache = new Map();
  let mode,
    object,
    bird,
    started = 0,
    frame = 0,
    prev = 0,
    angle = 0,
    target = 0,
    pitch = 0,
    tilt = 0;
  let low = (navigator.hardwareConcurrency || 6) <= 4;
  let studio, progress=0, frozen=false, elapsed=0;
  low ||= matchMedia("(max-width:720px)").matches || navigator.deviceMemory <= 4;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const aspect = w / h;
    const wide = mode === "court" || mode === "service" || mode === "smash";
    camera.top = Math.max(wide ? 2.18 : 2.32, (wide ? 3.35 : 2.12) / aspect);
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    const cap = mode==="rally" ? Math.sqrt((low?460000:1650000)/(w*h)) : 1.65;
    renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:1.65,cap));
    renderer.setSize(w, h, false);
    if (mode === "rally" && studio && frozen) renderRally();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function model(name, serve) {
    const key = name + (serve || "");
    if (!cache.has(key)) {
      const build = {
        shuttle,
        smash: racket,
        trophy,
        podium,
        court,
        service: court,
      };
      cache.set(key, build[name](serve));
    }
    return cache.get(key);
  }
  let pointer;
  canvas.onpointerdown = (e) => {
    pointer = { x: e.clientX, y: e.clientY, a: target };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if(pointer && mode==="rally") target=T.MathUtils.clamp(pointer.a+(e.clientX-pointer.x)*.004,-.65,.65);
    else if (pointer) target = pointer.a + (e.clientX - pointer.x) * 0.017;
    else if (e.pointerType === "mouse")
      target = (e.offsetX / canvas.clientWidth - 0.5) * 1.3;
    tilt = (e.offsetY / canvas.clientHeight - 0.5) * 0.54;
  };
  canvas.onpointerup = (e) => {
    if (mode!=="rally" && pointer && Math.abs(e.clientX - pointer.x) < 5) {
      if (mode === "smash") started = performance.now();
      else target += tau;
    }
    pointer = null;
  };
  canvas.onpointercancel = () => (pointer = null);
  canvas.onpointerleave = () => {
    tilt = 0;
  };
  function renderRally(){
    const aspect=canvas.width/canvas.height;
    studio(aspect,progress,elapsed,angle,pitch,low,canvas.clientWidth<=720 && aspect<1.2);
    if(elapsed>=1.35 && !canvas.dataset.ready)canvas.dataset.ready="1";
  }
  let slowFrames = 0;
  function draw(now) {
    if(!frozen) frame = requestAnimationFrame(draw);
    if (!frozen && now - prev < (low ? 31 : 15)) return;
    if (!low && now - prev > 45 && ++slowFrames > 12) {
      low = true;
      resize();
    }
    if(mode==="rally"){
      if(!frozen && prev) elapsed+=Math.min(.15,(now-prev)/1000);
      angle+=(target-angle)*.115;
      pitch+=(tilt-pitch)*.115;
      prev=now;
      renderRally();
      return;
    }
    prev = now;
    const t = (now - started) / 1000;
    angle += (target - angle) * 0.13;
    pitch += (tilt - pitch) * 0.12;
    particles.visible = !low && mode !== "service";
    particles.rotation.z = t * 0.027;
    const bob = Math.sin(t * 1.65),
      orbit = Math.sin(t * 0.69);
    rig.rotation.set(pitch, angle, 0, "YXZ");
    object.position.set(0, 0, 0);
    object.rotation.set(0, 0, 0);
    object.scale.setScalar(1);
    if (mode === "shuttle") {
      object.rotation.set(
        0.28 + 0.11 * orbit,
        t * 0.57,
        -0.98 + bob * 0.048,
        "ZXY",
      );
      object.position.y = bob * 0.097;
      object.scale.setScalar(1.04);
      object.position.x = -0.16;
      object.position.y -= 0.12;
    } else if (mode === "smash") {
      const phase = t % 3.3;
      const hit = Math.min(1, Math.max(0, (phase - 0.55) / 0.6));
      const swing = (1 - Math.cos(pi * hit)) / 2;
      const reset = Math.min(1, Math.max(0, (phase - 1.48) / 1.25));
      const rot = 0.96 - 2.05 * swing + 2.05 * reset;
      object.rotation.set(0.12, -0.32, rot, "ZXY");
      object.position.x = -0.82;
      object.position.y = -0.26;
      object.scale.setScalar(0.92);
      const delta = phase - 0.855;
      bird.scale.setScalar(0.34);
      bird.position.set(
        -0.77 + (delta < 0 ? -2.5 * delta : 5 * delta),
        0.54 - (delta < 0 ? 1.32 * delta : 2.1 * delta + 1.6 * delta * delta),
        0.48,
      );
      bird.rotation.set(0, t * 4, delta < 0 ? -1.1 : 1.24, "ZXY");
    } else if (mode === "court" || mode === "service") {
      rig.rotation.set(
        0.7 + pitch + 0.06 * orbit,
        0,
        -0.25 + 0.08 * orbit + angle,
        "XYZ",
      );
      object.position.y = -0.08;
      if (mode === "court") {
        const x = Math.sin(t * 1.7);
        bird.position.set(
          x * 2.2,
          0.18 + 1.48 * (1 - x * x),
          0.54 * Math.cos(t * 1.7),
        );
        bird.rotation.z = Math.atan2(
          Math.cos(t * 1.7),
          x * Math.cos(t * 1.7) * 1.3,
        );
        bird.scale.setScalar(0.104);
        shadow.position.set(bird.position.x + 0.1, 0.03, bird.position.z);
        shadow.scale.setScalar(1 - 0.25 * bird.position.y);
        shadow.material.opacity = 0.5 - 0.18 * bird.position.y;
      }
    } else {
      object.rotation.y = mode === "podium" ? 0.26 * orbit : t * 0.46;
      object.rotation.x = 0.155;
      object.position.y = 0.12 + bob * 0.06;
      main.position.x = -3 + 1.4 * orbit;
    }
    camera.zoom = 1 - 0.09 * Math.exp(-Math.max(0, t) * 6);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function show(name, serve, paused=false, position=0) {
    progress=position;
    frozen=paused;
    if(frozen)elapsed=Math.max(1.5,elapsed);
    stop();
    mode = name;
    rig.clear();
    angle = target = tilt = pitch = 0;
    if (mode === "rally") {
      studio ??= createRally(renderer, low, racket());
      prev=0;
      resize();
      if(!frozen) draw(performance.now());
      return;
    }
    object = model(mode, serve);
    rig.add(object);
    if (mode === "court" || mode === "smash") {
      bird = model("shuttle");
      rig.add(bird);
    }
    if (mode === "court") rig.add(shadow);
    resize();
    started = performance.now();
    prev = 0;
    draw(started);
  }
  function orient(degrees) {
    if (!pointer && mode === "shuttle")
      target = T.MathUtils.clamp(degrees / 35, -1, 1);
  }
  return { show, stop, orient, seek(p){progress=p;} };
}
