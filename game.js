"use strict";
const $ = (id) => document.getElementById(id);
const paths = {
  previous: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  transparency: "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-7 0v6",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v5l3 2",
  sound: "M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8M19 5q7 7 0 14",
  mute: "M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17v.2",
  clock: "M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 1h4m-2 7v5l3 2",
  pause: "M8 5v14M16 5v14",
  reset: "M4 10a8.6 8.6 0 1 1 1 7M4 4v6h6",
  plus: "M12 5v14M5 12h14",
  lock: "M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M7 10V7a5 5 0 0 1 10 0v3M12 14v3",
  open: "M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M7 10V7a5 5 0 0 1 10 0M12 14v3",
  gauge: "M3 18a10 10 0 1 1 18 0ZM12 14l5-6M5 8l2 2M12 4v2",
  pick: "M2 19l7-7 3 3-7 7zM11 13l9-10h2v4",
  horizontal: "M2 12h20m-5-5 5 5-5 5M7 7l-5 5 5 5",
  vertical: "M12 2v20M7 7l5-5 5 5M7 17l5 5 5-5",
  mouse: "M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0ZM12 6v4",
};
function icon(name) {
  return (
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (name === "pause" ? 3 : 1.8) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
document.querySelectorAll("[data-icon]").forEach((el) => {
  el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
  if (el.ariaLabel) el.title = el.ariaLabel;
});
const canvas = $("scene"),
  modal = $("modal");
let ctx = canvas.getContext("2d");
ctx.scale(2, 2);
ctx.lineJoin = "round";
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
let records = [];
try {
  records = JSON.parse(localStorage.pinpoint || "[]");
} catch {}
let number = (records[0]?.number || 0) + 1,
  level = 0,
  seed,
  pins,
  profile = 0,
  tension,
  tensionTarget = null,
  elapsed,
  running,
  won,
  held,
  aim,
  x,
  y,
  knob = 0,
  repeatIn = 0,
  muted = false,
  audio,
  feedbackUntil = 0;
// Coordinates increase downward. The hook and blade stay in the open
// keyway, even at maximum lift and between adjacent chambers.
const depths = [10, 18, 27],
  shear = 193,
  roof = 289,
  wardY = 328,
  pinRest = wardY + 9, // The tapered tip projects below the side ward.
  keywayBottom = 390,
  minTip = roof + 1.5;
// Side projection of the usable passage between two wards.
const keyways = [
  { name: "Open", top: roof, bottom: keywayBottom, end: 245 },
  { name: "Narrow", top: 340, bottom: 364, end: 257 },
  { name: "Stepped", top: 340, bottom: 372, end: 274 },
];
let way = keyways[0],
  topWrench = true;
let pivot, pivotX, wrench, entranceTop, floorHeight, limitCache;
// In warded openings the upper tooth seats behind the lip. Only its
// lower edge projects into the passage. The bottom blade extends farther.
function seatWrench() {
  const open = way.top === roof;
  if (topWrench) {
    const bottom = way.top + (open ? 30 : 2);
    wrench = { top: bottom - 30, bottom, end: open ? 308 : way.end };
  } else {
    wrench = { top: keywayBottom - 19, bottom: keywayBottom, end: 349 };
  }
  // Seat only as much of the working end as fits before the first
  // chamber. The key pin is 21 units wide on either side of its center.
  wrench.end = Math.min(wrench.end, pins[0].x - 24);
  entranceTop = topWrench ? wrench.bottom : way.top;
  floorHeight = topWrench ? way.bottom : Math.min(way.bottom, wrench.top);
  // Keep the pivot above the support so the shaft can lie flat at rest.
  pivot = open && topWrench ? 368 : floorHeight - 10.5;
  pivotX = open ? 215 : 241;
  limitCache = null;
}
function fits(i = profile) {
  return i < depths.length && depths[i] + 11 <= floorHeight - entranceTop;
}
// Outside the lock there is no fixed pivot. Support the hook at its tip
// and rotate the handle as the curved neck slides between the wards.
let entry;
function approach(dt) {
  const pitch = held ? 0 : entry.aim;
  entry.tilt += clamp(pitch - entry.tilt, -3 * dt, 3 * dt);
  y = entranceTop + 1.5 + entry.tilt * 7;
  entry.slope = entry.tilt * 0.18;
  // Sweep the round stroke against the leading corner of the lower ward.
  // The first point on the hook to hit it determines insertion depth.
  let stop = Infinity;
  for (let d = 0; d <= 39; d += 0.25) {
    const center = surface(x - d, y) + 4;
    const dy = Math.max(0, floorHeight - center);
    if (dy <= 5.5) stop = Math.min(stop, 245 + d - Math.sqrt(5.5 ** 2 - dy ** 2));
  }
  x = Math.min(stop, x + clamp(entry.target - x, -470 * dt, 470 * dt));
  entry.stuck = x >= stop - 0.01;
}
function withdrawPick() {
  releasePick();
  x = 195;
  entry = { target: x, tilt: 0.45, aim: 0.45, stuck: false, withdrawn: true };
}
function positionPick() {
  releasePick();
  if (!fits()) {
    withdrawPick();
    entry.withdrawn = false;
  } else if (!entry?.withdrawn) {
    entry = null;
    x = clamp(x, 266, 793.5);
  }
  aim = y = restTip();
  if (entry) approach(0);
  $("keyway").textContent = way.name + " keyway";
  $("keyway").classList.toggle("obstructed", !fits());
  feedbackUntil = 0;
}
function restTip() {
  return Math.min(pinRest + 6, pivot - depths[profile]);
}
// Angle in degrees. Torque, contact stiffness and friction use game units.
let angle = 0,
  shownAngle = 0;
const oversetTravel = [6, 4.5, 3];
const maxForce = 68, fullDrag = 120, deadZone = 3, travelRatio = 0.6;
let resistance = 0, plugFriction;
const clickWindow = 200, probeDuration = 0.18;
let clickStart, probeRemaining = 0, pendingAim;
let lastPointerY, handleTravel = 0, pickPointer, sensitivity = 1;
$("sensitivity").oninput = (e) => {
  sensitivity = Number(e.target.value);
  $("gain").textContent = sensitivity.toFixed(1) + "×";
};
// Tip rotation takes up some handle travel. Only the remaining deflection
// loads the shaft, so a stationary hand can settle partway through a lift.
function rotationTravel() {
  return travelRatio * Math.max(0, aim - y);
}
function lifting() {
  return held || probeRemaining > 0;
}
function pickForce() {
  if (!lifting() || entry) return 0;
  const bend = clamp((handleTravel - deadZone - rotationTravel()) / fullDrag, 0, 1);
  return bend * (38 + 30 * bend);
}
function releasePick() {
  held = false;
  pickPointer = clickStart = pendingAim = null;
  probeRemaining = 0;
  handleTravel = resistance = 0;
}
function binding(p) {
  return p.state === "free" && p.load * p.friction > 0.85 * p.k;
}
// Force at the hook in game units. Loose key pins travel without spring load
// until the seam. The small extra travel there gives time to feel the stop.
function liftResistance(p) {
  if (p.state === "set") {
    if (p.lift < p.target - 0.25) return 1;
    const grip = contactLoad(p, equilibrium(p)) * p.friction;
    if (grip < springForce(p) / springScale) return 1 + grip;
    return (35 + (2 - level) * 4 + tension * 0.12) * p.friction;
  }
  if (p.state === "false") return Infinity;
  return springForce(p) / springScale + p.load * p.friction;
}
function grooveTorque(p) {
  // Sharper groove lips bite harder under excess pick force.
  // Spring preload absorbs part of the force before it reaches the lip.
  let margin = 9;
  if (level > 0) {
    const excess = Math.max(0, pickForce() - (p.preload || 0) - 32);
    const pushing = excess > 0 && lifting() && contact(p, y) >= p.lift - 0.2;
    margin = level === 1 ? 6 : 3;
    if (pushing) margin /= 1 + excess / (level === 1 ? 30 : 10);
  }
  return plugFriction + p.gap + margin * p.friction * p.k;
}
function plug(dt) {
  for (const p of pins) {
    const caught = p.state === "false";
    const shoulder = caught && p.type === "Spool";
    const pushing = shoulder && lifting() && contact(p, y) >= p.lift - 0.2;
    if (pushing) {
      // Only force left after supporting the spring can turn the shoulder.
      // A progressive response gives light lifts a small torque budget, so
      // easing the wrench can clear a catch without changing pick pressure.
      const available = Math.max(0, pickForce() - springForce(p) / springScale);
      const ceiling = Math.min(1.8, (available / (40 * p.friction)) ** 2);
      p.pressure = Math.min(ceiling, p.pressure + dt * 3 / p.k);
    } else {
      p.pressure = 0;
    }
    // The narrower waist admits extra plug travel. Pushing against
    // the shoulder adds a restoring torque as the pin widens again.
    p.stop = p.gap + (caught ? (shoulder ? 0.85 : 0.14) : 0);
  }
  angle = equilibrium();
  for (const p of pins) p.load = p.state === "set" ? 0 : contactLoad(p, angle);
}
function contactLoad(p, a) {
  return p.stiffness * Math.max(0, a - p.stop);
}
function equilibrium(candidate = null) {
  // Solve the monotone torque balance by bisection. Every contacting
  // pin shares load, so removing one changes the forces on all others.
  let left = 0,
    right = 8;
  for (let i = 0; i < 16; i++) {
    const a = (left + right) / 2;
    let torque = plugFriction + a;
    for (const p of pins) {
      if (p.state === "set" && p !== candidate) continue;
      torque += contactLoad(p, a);
      torque += p.pressure * 24 * Math.max(0, a - p.gap + 0.65);
    }
    if (torque < tension) left = a;
    else right = a;
  }
  return left;
}
// Scale vertical spring acceleration into the contact solver's force units.
// An overset key pin bears against the chamber wall. As more of its
// rounded end clears the edge, more of the side load resists sliding.
function springForce(p) {
  return (1450 + 14 * p.lift) * p.k + (p.preload || 0) * springScale;
}
function oversetGrip(p, load = p.load) {
  const overlap = clamp((p.lift - p.target) / 10, 0, 1);
  return load * p.friction * (0.65 + 0.35 * overlap);
}
const springScale = 225;
function canWedge(p) {
  // A set pin normally carries no load. Include it in a trial torque
  // balance to check whether the rising key pin can wedge at the seam.
  const load = p.state === "set" ? contactLoad(p, equilibrium(p)) : p.load;
  return oversetGrip(p, load) >= springForce(p) / springScale;
}
function notches(p) {
  if (p.type === "Spool") return [11];
  if (p.type === "Serrated") return [21, 14, 7].filter((d) => d < p.target);
  return [];
}
// Positional mechanical cues. Each one also has a caption for muted play.
const cues = {
  probeSet: ["ting-ting", [1390, 0.095], [2220, 0.14]],
  probeUnset: ["tok", [245, 0.095]],
  touch: ["tap", [950, 0.038], [1920, 0.02]],
  bind: ["tuk", [460, 0.06], [910, 0.036]],
  rub: ["scritch", [320, 0.08]],
  bounce: ["ting", [1480, 0.075]],
  set: ["CLICK", [1750, 0.075], [3340, 0.044], [870, 0.04]],
  catch: ["clunk", [335, 0.15], [182, 0.14]],
  notch: ["tik-tik", [2240, 0.04], [1580, 0.04]],
  tick: ["tik", [2040, 0.03]],
  release: ["creak", [510, 0.085], [630, 0.11]],
  over: ["thunk", [168, 0.18], [112, 0.13]],
  drop: ["rattle", [730, 0.055], [490, 0.075], [315, 0.07]],
  win: ["OPEN", [880, 0.35], [1320, 0.45]],
};
let captions = [],
  traces = new Map(),
  touchingWalls = new Set(),
  effectTime = 0;
function sound(kind, at = x, height = y) {
  // On High the same impact can come from several different transitions.
  if (level === 2) {
    if (kind === "over") kind = "bind";
    if (kind === "notch" || kind === "set") kind = resistance > 0.25 ? "set" : "tick";
  }
  const [label, ...tones] = cues[kind];
  const silent = muted || !audio || audio.state !== "running";
  const probe = kind === "probeSet" || kind === "probeUnset";
  if (silent || probe) {
    let top = height - 50;
    while (
      captions.some(
        (c) => Math.abs(c.height - top) < 30 && Math.abs(c.at - at) < 83 && effectTime - c.time < 0.92,
      )
    )
      top -= 32;
    captions.push({ label, at, height: top, time: effectTime, kind });
    if (silent) return;
  }
  const t = audio.currentTime;
  const pan = audio.createStereoPanner();
  pan.pan.value = clamp((at - 550) / 430, -0.8, 0.8);
  pan.connect(audio.destination);
  const quiet = ["touch", "bounce", "bind", "rub"].includes(kind);
  tones.forEach(([f, d], i) => {
    const o = audio.createOscillator(),
      g = audio.createGain();
    const start = t + i * (kind === "set" ? 0.009 : 0.055);
    o.type = ["over", "catch", "release", "bind", "probeUnset"].includes(kind) ? "triangle" : "sine";
    o.frequency.setValueAtTime(f, start);
    o.frequency.exponentialRampToValueAtTime(
      f * (kind === "win" || kind === "probeSet" ? 1 : kind === "release" ? 1.28 : 0.65),
      start + d,
    );
    g.gain.setValueAtTime(quiet ? 0.048 : 0.125, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + d);
    o.connect(g).connect(pan);
    o.start(start);
    o.stop(start + d);
  });
  // A short, filtered impact gives the synthesized clicks a physical attack.
  const length = kind === "rub" ? 0.105 : 0.016;
  const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3 * (quiet ? 0.08 : 0.16);
  const hit = audio.createBufferSource(),
    filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = kind === "rub" ? 2400 : tones[0][0] * 2;
  hit.buffer = noise;
  hit.connect(filter).connect(pan);
  hit.start(t);
  hit.onended = () => hit.disconnect();
}
function trace(id, at, h) {
  traces.set(id, { at, h, time: effectTime });
}
// One reading per deliberate lift. A false set or overset can resist
// the hook without moving. Incidental shaft contact only gives a tap.
function probePin(p, previous) {
  if (!lifting()) {
    p.probed = false;
    return;
  }
  if (level !== 0 || p.probed || !p.touching || Math.abs(p.x - x) > reach) return;
  if (p.lift <= previous && p.state !== "false" && p.state !== "over") return;
  p.probed = true;
  if (tutorial?.mission === 1 && p === pins[0]) {
    tutorial.probed = true;
    if (probeRemaining && p.state === "set") tutorial.rechecked = true;
  }
  const kind = p.state === "set" ? "probeSet" : "probeUnset";
  captions = captions.filter((c) => c.at !== p.x || !c.kind.startsWith("probe"));
  sound(kind, p.x, pinRest - p.lift);
}
function pinContact(p, previous) {
  // The pick can bear against a jammed pin without lifting it at all.
  const touching = Math.abs(p.hitHeight - p.lift) < 0.16;
  if (touching) {
    const at = p.hitX;
    trace(p, at, surface(at, y) - 1);
    if (!p.touching && effectTime - p.lastTap > 0.14) {
      p.lastTap = effectTime;
      sound(binding(p) ? "bind" : "touch", at, pinRest - p.lift);
    }
  } else if (previous > 0 && !p.lift && p.fall > 5 && p.state === "free") {
    if (!p.dropped) sound("bounce", p.x, pinRest);
  }
  p.fall = p.lift ? Math.max(p.fall, p.lift) : 0;
  p.touching = touching;
  probePin(p, previous);
}
function enableAudio() {
  if (!muted && window.AudioContext) {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
  }
}
window.addEventListener("pointerdown", enableAudio);
$("sound").onclick = () => {
  muted = !muted;
  $("sound").innerHTML = icon(muted ? "mute" : "sound");
  $("sound").title = $("sound").ariaLabel = muted ? "Enable sounds" : "Mute sounds";
  enableAudio();
};
function format(ms) {
  return [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
function label() {
  if (tutorial) {
    const { mission } = tutorial;
    return `Mission ${mission} / ${missions.length} · ${missions[mission - 1].topic}`;
  }
  return "Lock " + String(number).padStart(2, "0");
}
function message(text) {
  if (!won && (level > 0 || tutorial)) text = "";
  $("feedback").textContent = text;
  feedbackUntil = performance.now() + 1650;
}
function update() {
  $("progress").hidden = level !== 0 && !transparency;
  const done = pins.filter((p) => p.state === "set").length;
  $("count").textContent = done + " / " + pins.length + (pins.length === 1 ? " pin set" : " pins set");
  $("marks").innerHTML = pins
    .map((p, i) => '<i style="background:' + (i < done ? "#66e4bf" : "") + '"></i>')
    .join("");
  $("status").innerHTML = won ? icon("open") + " Unlocked" : icon("lock") + " Locked";
}
// One unit of wrench torque per tap or gauge mark.
const maxTension = 50;
function tensionLabel(value) {
  return value * 2 + "%";
}
const pips = Array.from({ length: maxTension }, (_, i) => {
  const pip = document.createElement("i");
  const value = i + 1;
  pip.setAttribute("data-value", tensionLabel(value));
  pip.onclick = () => {
    if (modal.open || won) return;
    knob = 0;
    tensionTarget = value === tension ? null : value;
    repeatIn = 0;
  };
  $("gauge").append(pip);
  return pip;
});
function gauge() {
  $("percent").textContent = tensionLabel(tension);
  const color = "hsl(" + (155 - 135 * (tension / maxTension) ** 2) + " 66% 64%)";
  pips.forEach((pip, i) => {
    pip.style.backgroundColor = i < tension ? color : "";
  });
}
function reset() {
  traces.clear();
  captions = [];
  touchingWalls.clear();
  effectTime = 0;
  $("replay").hidden = true;
  canvas.style.cursor = "crosshair";
  usedTransparency = transparency;
  tension = 25;
  tensionTarget = null;
  $("gauge").style.pointerEvents = "";
  elapsed = 0;
  running = false;
  won = 0;
  keyTravel = 0;
  keyDrag = null;
  $("top").disabled = $("bottom").disabled = false;
  revealDelay = 0;
  releasePick();
  knob = 0;
  x = pins[0].x;
  entry = null;
  positionPick();
  pins.forEach((p) =>
    Object.assign(p, {
      lift: 0,
      v: 0,
      state: "free",
      passed: 0,
      pressure: 0,
      dropped: 0,
      touching: false,
      probed: false,
      lastTap: -1,
      fall: 0,
      hitX: 0,
      hitHeight: -Infinity,
    }),
  );
  plug(0);
  shownAngle = angle;
  $("lockName").textContent = label();
  $("time").textContent = "00:00";
  message("");
  update();
  gauge();
}
// Keep the generator local to the lock so drawing and audio cannot affect it.
function seededRandom(code) {
  let state = 0;
  for (const char of code) state = (Math.imul(state, 31) + char.charCodeAt(0)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
let traceLifetime;
function generate(code) {
  level = $("difficulty").selectedIndex;
  traceLifetime = [2.8, 2.3, 2][level];
  $("loadMeter").hidden = level !== 0;
  const prefix = "EMH"[level] + "-";
  if (code) $("security").checked = !code.endsWith("-N");
  const enabled = $("security").checked;
  const minimum = 1 + level * 2;
  $("securityCount").textContent = enabled ? minimum + "–" + (minimum + 1) : "Off";
  const previous = seed;
  do {
    seed =
      code ||
      prefix +
        Math.floor(Math.random() * 36 ** 6)
          .toString(36)
          .toUpperCase()
          .padStart(6, "0") + (enabled ? "" : "-N");
  } while (!code && seed === previous);
  $("seed").textContent = "Seed " + seed;
  const layout = seed.replace(/-N$/, "");
  const random = seededRandom(layout);
  plugFriction = 14 + 4 * seededRandom("drag-" + layout)();
  $("difficulty").previousElementSibling.style.color = ["", "#efc16c", "#ff926e"][level];
  const n = level ? 6 : 5,
    security = enabled ? minimum + Math.floor(random() * 2) : 0;
  // Use one chamber as the machining datum.
  const offsets = Array.from({ length: n }, (_, i) => (i ? random() - 0.5 : 0));
  const offset = Math.floor(random() * n);
  pins = offsets.map((offsetError, i) => ({
    x: 550 + (i - (n - 1) / 2) * (level ? 87 : 106),
    offsetError,
    target: 15 + Math.floor(random() * 27),
    type: (i + offset) % n < security ? (random() < 0.5 ? "Spool" : "Serrated") : "Standard",
    k: level === 2 ? 0.75 + random() * 0.65 : 1,
  }));
  // Guarantee a visible difference in cut depths and room for all three grooves.
  pins[0].target = 15 + Math.floor(random() * 5);
  pins[n - 1].target = 37 + Math.floor(random() * 5);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pins[i].target, pins[j].target] = [pins[j].target, pins[i].target];
  }
  for (const p of pins) if (p.type === "Serrated") p.target = Math.max(24, p.target);
  // Separate stream keeps the other cuts and keyway stable for shared seeds.
  const first = seededRandom("first-" + layout);
  if (first() < [0, 0.1, 0.25][level]) {
    pins[0].target = first() < 0.6 ? 0 : 2 + Math.floor(first() * 5);
    // A very short lift cannot expose a groove. Move its driver to a
    // standard chamber when possible. A six-security lock then has five.
    const spare = pins.slice(1).find((p) => p.type === "Standard");
    if (spare && pins[0].type !== "Standard") {
      spare.type = pins[0].type;
      if (spare.type === "Serrated") spare.target = Math.max(24, spare.target);
    }
    pins[0].type = "Standard";
  }
  if (level === 1) {
    // The deepest cut compresses the spring most. Moderate pressure
    // can still lift it if the player eases the wrench.
    const deepest = pins.reduce((a, b) => a.target > b.target ? a : b);
    deepest.preload = 16;
  } else if (level === 2) {
    // Preload the stiffest full-travel stack. Even with little side load
    // it takes firm pressure, while the other pins remain easy to overset.
    const stiffest = pins.filter((p) => p.target >= 15).reduce((a, b) => a.k > b.k ? a : b);
    stiffest.preload = 30;
  }
  const tolerance = [4.8, 3.2, 1.9][level];
  for (const p of pins) {
    const diameterError = (random() - 0.5) * tolerance * 0.32;
    p.tolerance = tolerance;
    p.diameterError = diameterError;
    p.gap = Math.max(0.55, 3.6 + tolerance * p.offsetError - diameterError);
    p.stiffness = 36 + random() * 12;
    p.friction = 0.85 + random() * 0.3;
    // The driver can stay on the lip slightly past its initial contact.
    p.retention = p.gap - 0.12 - random() * 0.2;
  }
  // Keep the original pin stream independent of the ward geometry.
  const roll = seededRandom("keyway-" + layout)();
  way = keyways[roll < [0.12, 0.24, 0.3][level] ? 1 : roll < [0.3, 0.56, 0.68][level] ? 2 : 0];
  seatWrench();
  reset();
}
function next() {
  number++;
  generate();
}
function loadLock(code) {
  modal.close();
  if (tutorial) endTutorial();
  $("difficulty").selectedIndex = "EMH".indexOf(code[0]);
  number++;
  generate(code);
}
$("seed").onclick = () => {
  dialog(
    "Lock seed",
    `<button id="closeSeed" aria-label="Close lock seed">×</button>
  <p>Share this code to replay the same lock. E, M and H select the difficulty. A trailing -N means no security pins. Without a prefix, the current difficulty is used.</p>
  <div class="seedActions"><input id="code" aria-label="Lock seed" maxlength="20" value="${seed}" spellcheck="false">
  <button id="copySeed" aria-live="polite">Copy</button></div>
  <small id="error" role="alert"></small>`,
    "Load lock",
  );
  $("closeSeed").onclick = () => modal.close();
  const input = $("code");
  const copy = $("copySeed");
  input.oninput = () => {
    copy.textContent = "Copy";
    $("error").textContent = "";
  };
  copy.onclick = async () => {
    const code = input.value;
    $("error").textContent = "";
    input.select();
    try {
      await navigator.clipboard.writeText(code);
      if (input.value === code) copy.textContent = "Copied";
    } catch {
      input.focus();
      input.select();
      $("error").textContent = "Automatic copy unavailable. Copy the selected seed manually.";
    }
  };
  const load = () => {
    const match = /^(?:([EMH])-)?([A-Z0-9]{1,16}(?:-N)?)$/.exec(input.value.trim().toUpperCase());
    if (!match) {
      $("error").textContent = "Use 1–16 letters or digits, optionally prefixed by E-, M- or H- and ending in -N.";
      return;
    }
    const difficulty = match[1] || "EMH"[level];
    loadLock(difficulty + "-" + match[2]);
  };
  modal.querySelector("button.primary").onclick = load;
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      load();
    }
  };
  input.focus();
  input.select();
};
$("newLock").onclick = next;
$("security").onchange = next;
$("reset").onclick = () => tutorial ? startMission() : reset;
for (const side of ["top", "bottom"]) {
  $(side).onclick = () => {
    if (won || modal.open || topWrench === (side === "top")) return;
    withdrawPick();
    topWrench = side === "top";
    seatWrench();
    positionPick();
    touchingWalls.clear();
    $("top").setAttribute("aria-pressed", String(topWrench));
    $("bottom").setAttribute("aria-pressed", String(!topWrench));
  };
}
const hooks = ["Shallow", "Medium", "Deep"];
function chooseHook(index) {
  if (won) return;
  profile = index;
  positionPick();
  [...$("profiles").children].forEach((el, i) => el.classList.toggle("active", i === index));
}
hooks.forEach((name, i) => {
  const b = document.createElement("button");
  b.innerHTML =
    '<svg width="76" height="20" viewBox="0 0 76 20"><path stroke="currentColor" stroke-linecap="round" stroke-width="2.6" fill="none" d="M3 17H54Q61 17 70 ' +
    (10 - i * 4) +
    '"/></svg>' +
    name;
  b.classList.toggle("active", i === 0);
  b.onclick = () => chooseHook(i);
  $("profiles").append(b);
});
function adjust(delta) {
  if (modal.open || won) return;
  running = true;
  tension = clamp(tension + delta, 0, maxTension);
  gauge();
  message("");
  feedbackUntil = 0;
}
function start(dir) {
  tensionTarget = null;
  knob = dir;
  repeatIn = 0.3;
  adjust(dir);
}
for (const [id, d] of [
  ["up", 1],
  ["down", -1],
]) {
  $(id).onpointerdown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start(d);
  };
  $(id).onclick = (e) => {
    if (!e.detail) {
      tensionTarget = null;
      adjust(d);
    }
  };
}
const keys = { w: 1, arrowup: 1, s: -1, arrowdown: -1 };
window.onkeydown = (e) => {
  if (modal.open || e.target.tagName === "SELECT" || (e.target === $("sensitivity") && e.key.startsWith("Arrow"))) return;
  if (e.key === "Escape") pause();
  let d = keys[e.key.toLowerCase()];
  if (d) {
    e.preventDefault();
    enableAudio();
    if (!e.repeat) start(d);
  }
};
window.onkeyup = (e) => {
  if (keys[e.key.toLowerCase()] === knob) knob = 0;
};
window.onpointerup = window.onpointercancel = (e) => {
  if (keyDrag && keyDrag.id === e.pointerId) {
    if (e.type === "pointerup") dragKey(e);
    releaseKey();
  }
  if (held && e.pointerId === pickPointer) {
    if (e.type === "pointerup" && clickStart && !entry &&
        e.timeStamp - clickStart.time <= clickWindow && withinClick(e)) {
      // A quick click drives the same flexible shaft as a short downward drag.
      held = false;
      probeRemaining = probeDuration;
      handleTravel = deadZone + 33;
    } else releasePick();
  }
  knob = 0;
};
$("difficulty").onchange = () => {
  next();
  $("difficulty").blur();
};
function withinClick(e) {
  return Math.hypot(e.clientX - clickStart.x, e.clientY - clickStart.y) <= deadZone;
}
function move(e) {
  if (modal.open) return;
  if (probeRemaining) {
    // Finish at the clicked pin even if the player is already aiming ahead.
    if (e.pointerId === pickPointer) pendingAim = e;
    return;
  }
  if (held) {
    if (e.pointerId !== pickPointer) return;
    if (clickStart && !withinClick(e)) clickStart = null;
    // Discard overshoot so reversing at either limit responds immediately.
    handleTravel = clamp(handleTravel + (e.clientY - lastPointerY) * sensitivity, 0,
      deadZone + fullDrag + rotationTravel());
    if (handleTravel > deadZone) clickStart = null;
    lastPointerY = e.clientY;
    return;
  }
  if (won) {
    if (keyDrag) dragKey(e);
    else if (waitingForKey()) canvas.style.cursor = overKey(e) ? "grab" : "default";
    return;
  }
  const r = canvas.getBoundingClientRect();
  if (entry?.withdrawn) {
    entry = null;
    positionPick();
  }
  if (entry) {
    // Spread the short approach over a useful amount of mouse travel.
    entry.target = clamp(131 + ((e.clientX - r.left) * 355) / r.width, 145, 300);
    entry.aim = clamp((((e.clientY - r.top) * 460) / r.height - 100) / 310, 0, 1);
    return;
  }
  x = clamp(((e.clientX - r.left) * 1100) / r.width, 266, 793.5);
  aim = clamp(
    restTip() + (((e.clientY - r.top) * 460) / r.height - 325) * 0.1,
    restTip() - 9,
    lowerLimit(),
  );
}
canvas.onpointermove = move;
canvas.onpointerdown = (e) => {
  if (e.button || modal.open || held) return;
  if (won) {
    if (waitingForKey() && !keyDrag && overKey(e)) {
      canvas.setPointerCapture(e.pointerId);
      keyDrag = { id: e.pointerId, start: keyPointer(e).x, travel: keyTravel };
      canvas.style.cursor = "grabbing";
    }
    return;
  }
  if (probeRemaining) releasePick();
  move(e);
  clickStart = { time: e.timeStamp, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  lastPointerY = e.clientY;
  pickPointer = e.pointerId;
  handleTravel = 0;
  for (const p of pins) p.probed = false;
  held = true;
  if (!entry) running = true;
  else if (entry.stuck) sound("rub", 245, floorHeight);
};
const revealDuration = 1.5;
let finishTension, lastGauge, revealDelay;
function coverOpacity() {
  const t = revealDelay / revealDuration;
  return t * t * (3 - 2 * t);
}
// A set driver stays above shear, but the pick can still push its brass
// key pin back across the line. Falling clear doesn't change the set flag.
function tryUnlock() {
  if (!pins.every(p => p.state === "set" && p.lift <= p.target)) return false;
  tensionTarget = null;
  $("gauge").style.pointerEvents = "none";
  $("top").disabled = $("bottom").disabled = true;
  finishTension = lastGauge = tension;
  canvas.style.cursor = "default";
  won = 1;
  revealDelay = revealDuration;
  releasePick();
  knob = 0;
  if (!tutorial) {
    records.unshift({ number, seed, difficulty: $("difficulty").value, elapsed, usedTransparency, date: Date.now() });
    try {
      localStorage.pinpoint = JSON.stringify(records);
    } catch {}
  }
  sound("win", 550, 288);
  message("Unlocked in " + format(elapsed));
  return true;
}
// Surface shared by the rendered hook and the contact solver.
function surface(at, tip) {
  const d = x - at,
    h = depths[profile];
  if (entry) return tip + h * (1 - clamp(1 - d / 39, 0, 1) ** 2) - d * entry.slope;
  return (
    pivot + ((tip + h - pivot) * (at - pivotX)) / (x - pivotX) - h * Math.pow(clamp(1 - d / 39, 0, 1), 2)
  );
}
// Expand the pin outline by the round pick stroke and pin border. The
// quadratic at the nose and the two bevels match drawPin's canvas path.
const radius = 11 / 2 + 1.5 / 2;
const reach = 21 + radius;
const clearance = Array.from({ length: Math.ceil(reach * 16) + 1 }, (_, i) => {
  const distance = i / 16;
  let height = -Infinity;
  for (let j = 0; j <= 21 * 16; j++) {
    const a = j / 16;
    const dy = radius ** 2 - (distance - a) ** 2;
    if (dy >= 0) height = Math.max(height, Math.sqrt(dy) - (a <= 9 ? 4 * (a / 9) ** 2 : a - 5));
  }
  return height;
});
function contact(p, tip, locate = false) {
  if (locate) p.hitHeight = -Infinity;
  if (p.x > x + reach) return 0;
  let lift = -Infinity;
  // Include the end cap at its exact fractional position.
  const right = Math.min(x, p.x + reach);
  for (let at = right; at >= p.x - reach; at -= 0.5) {
    const offset = clearance[Math.floor(Math.abs(at - p.x) * 16)];
    const rise = pinRest + offset - surface(at, tip) - 4;
    if (rise > lift) {
      lift = rise;
      if (locate) p.hitX = at;
    }
  }
  if (locate) p.hitHeight = lift;
  return Math.max(0, lift);
}
function catchHint(p) {
  return p.type === "Spool"
    ? "False set · Lift the spool and watch for counter-rotation"
    : "Serration caught · Keep lifting and ease tension";
}
function step(dt) {
  if (probeRemaining > 0) {
    probeRemaining -= dt;
    if (probeRemaining <= 0) {
      const nextAim = pendingAim;
      releasePick();
      if (nextAim) move(nextAim);
    }
  }
  effectTime += dt;
  for (const [id, t] of traces) if (effectTime - t.time >= traceLifetime) traces.delete(id);
  while (captions.length && effectTime - captions[0].time > 1.15) captions.shift();
  if (won) {
    resistance = 0;
    if (revealDelay > 0) {
      revealDelay = Math.max(0, revealDelay - dt);
      return;
    }
    if (won >= turnEnd) return;
    if (waitingForKey()) return;
    if (won < keyReady) {
      won = Math.min(keyReady, won + dt * 1000);
      if (waitingForKey()) message("Drag the key right to turn the plug · Drag left to pull it back");
    } else {
      won = Math.min(turnEnd, won + dt * 1000);
    }
    $("replay").hidden = won < turnEnd;
    angle = 8 * (1 - ease(300, 820)) + keyAngle();
    tension = Math.round(finishTension * (1 - ease(300, 820)));
    if (tension !== lastGauge) {
      gauge();
      lastGauge = tension;
    }
    // Let the pins settle as the pick leaves the lock.
    y = Math.min(restTip(), y + dt * 320);
    if (won <= keyReady) {
      for (const p of pins) p.lift = Math.max(0, p.lift - dt * 300);
    }
    return;
  }
  if (tensionTarget !== null) {
    // Let the lock react to each 2% step before taking the next step.
    repeatIn -= dt;
    if (repeatIn <= 0) {
      adjust(Math.sign(tensionTarget - tension));
      if (tension === tensionTarget) tensionTarget = null;
      repeatIn += 1 / 150;
    }
  } else if (knob) {
    repeatIn -= dt;
    if (repeatIn <= 0) {
      adjust(knob);
      repeatIn += 0.05;
    }
  }

  plug(dt);
  const blocked = (p) => p.state === "false";
  let changed = false;
  const dropped = [];
  for (const p of pins) {
    p.dropped = Math.max(0, p.dropped - dt);
    if (p.target === 0 && p.state === "free" && p.lift < 0.15 && angle >= p.gap) {
      p.state = "set";
      changed = true;
    }
    const spool = p.type === "Spool" && p.state === "false";
    const cleared = spool && p.pressure > 0 && angle <= p.gap + 0.08 && tension > plugFriction + p.gap;
    const lost = p.state === "set" && angle < p.retention;
    const loose = tension <= plugFriction + p.gap;
    const released = p.state === "false" && (cleared || loose || (!spool && tension < grooveTorque(p)));
    if (lost || released) {
      if (lost) {
        p.dropped = 2;
        dropped.push(pins.indexOf(p) + 1);
      }
      if (lost || loose) p.passed = 0;
      p.state = "free";
      p.pressure = 0;
      changed = true;
      if (cleared) {
        message("Spool cleared · Keep lifting until the click");
        sound("release", p.x, pinRest - p.lift);
      }
    }
    if (loose) p.passed = 0;
  }
  if (changed) plug(0);
  if (dropped.length) {
    for (const n of dropped) sound("drop", pins[n - 1].x, pinRest);
    message("Dropped · " + dropped.join(", "));
  }
  resistance = 0;
  if (entry) approach(dt);
  else {
    const force = pickForce();
    let load = 0, restoring = 0, returnSpeed = 115;
    let seam = false;
    if (lifting()) {
      for (const p of pins) {
        contact(p, y, true);
        if (p.hitHeight < p.lift - 0.01) continue;
        // The strongest obstruction limits travel, including shaft contact.
        const leverage = clamp((p.hitX - pivotX) / (x - pivotX), 0.1, 1);
        load = Math.max(load, liftResistance(p) * leverage);
        // Binding friction can stall a lift but cannot drive the hook down.
        if (p.state === "free" && p.lift > 0) {
          const spring = springForce(p);
          restoring = Math.max(restoring, spring / springScale * leverage);
          // Keep the tip in contact while the pin accelerates downward.
          returnSpeed = Math.min(returnSpeed, spring * dt - p.v, p.lift / (leverage * dt));
        }
        if (p.state === "set" && p.lift >= p.target - 0.25) seam = true;
      }
      resistance = Math.min(load, force) / maxForce;
    }
    const ceiling = upperLimit();
    let desired;
    const unloaded = aim - (lifting() ? Math.max(0, handleTravel - deadZone) / travelRatio : 0);
    if (!force && (!restoring || unloaded > y + 0.01)) {
      desired = y + clamp(unloaded - y, -230 * dt, 230 * dt);
    } else if (force < restoring) {
      // Damped return slows as bending and spring load come into balance.
      desired = y + Math.min(Math.max(0, aim - y), dt * Math.min(returnSpeed, 18 * (restoring - force)));
    } else {
      const speed = seam ? 31 + 5 * level : 52 + 0.8 * force;
      const travel = speed * dt * Math.sqrt(Math.max(0, 1 - load / force));
      desired = y - Math.min(travel, y - unloaded);
    }
    desired = Math.max(ceiling, desired);
    let atStop = false;
    // Limit rotation against jammed pins and the roof of the keyway.
    for (const p of pins) {
      const cleared = p.state === "free" && p.passed && !binding(p);
      // A long first key pin may travel well past shear under a rear lift.
      const travelStop = p.travelStop ?? Math.max(15, p.target) + 13;
      const limit = blocked(p) ? p.lift : cleared ? p.target : travelStop;
      const rise = contact(p, desired);
      if (rise > limit) {
        atStop = true;
        let lo = desired,
          // A feasible starting position keeps bisection from pushing the
          // shaft back down on every frame of a sustained lift.
          hi = lifting() && contact(p, y) <= limit ? y : pivot - depths[profile];
        for (let j = 0; j < 10; j++) {
          let m = (lo + hi) / 2;
          if (contact(p, m) > limit) lo = m;
          else hi = m;
        }
        desired = hi;
      }
    }
    // When the lift hits a mechanical stop, the shaft bears the full
    // applied force even with no pin touching it.
    if (lifting() && (atStop || desired <= ceiling + 0.01))
      resistance = force / maxForce;
    y = Math.min(desired, lowerLimit());
  }
  wallContacts();
  for (const p of pins) {
    const support = contact(p, y, true);
    const previous = p.lift;
    if (!blocked(p) && p.state === "over") {
      // The hook can push a wedged pin higher, but it cannot fall until
      // both the pick support and the friction holding it up are gone.
      p.lift = Math.max(p.lift, support);
      if (support < p.lift - 0.05 && oversetGrip(p) < springForce(p) / springScale) {
        p.state = "free";
        p.passed = 0;
        p.v = 0;
        changed = true;
        sound("drop", p.x, pinRest - p.lift);
        p.dropped = 2;
      }
    }
    if (!blocked(p) && p.state !== "over") {
      // Driver spring and gravity. A set driver stays above the plug,
      // leaving its key pin free to fall under gravity alone.
      p.v -= dt * (p.state === "set" ? 800 : springForce(p));
      p.lift += p.v * dt;
      if (p.lift <= support + 1e-8) {
        p.lift = support;
        p.v = lifting() && support > 0 ? Math.min(0, (support - previous) / dt) : 0;
      }
    }
    pinContact(p, previous);
    if (p.passed && p.state === "free" && !lifting() && p.lift < p.target - (notches(p)[0] || 0) - 1)
      p.passed = 0;
    if (blocked(p)) continue;
    if (p.lift > p.target + oversetTravel[level]) {
      // A stationary pin can wedge as torque rises. Keep checking while
      // supported by the pick, but never catch a pin on its way down.
      if (p.lift < previous || support < p.lift) continue;
      if ((!binding(p) && p.state !== "set") || !canWedge(p)) continue;
      p.state = "over";
      sound("over", p.x, pinRest - p.lift);
      message("Overset · Lower the pick and ease tension gradually");
      changed = true;
    } else if (binding(p) && lifting() && support >= p.lift) {
      const cuts = notches(p);
      const next = cuts[p.passed];
      if (next !== undefined && p.lift >= p.target - next) {
        p.passed++;
        if (tension >= grooveTorque(p) || p.type === "Spool") {
          p.state = "false";
          sound(p.type === "Spool" ? "catch" : "notch", p.x, pinRest - p.lift);
          message(catchHint(p));
          changed = true;
        } else {
          sound("tick", p.x, pinRest - p.lift);
          message("Serration " + p.passed + " / " + cuts.length);
        }
      } else if (p.lift >= p.target - 0.15 && p.passed === cuts.length) {
        p.state = "set";
        sound("set", p.x, pinRest - p.lift);
        message("Pin " + (pins.indexOf(p) + 1) + " set · Release");
        changed = true;
      }
    }
  }
  if (changed) {
    plug(0);
    // A set, drop or overset supersedes an earlier probe result.
    captions = captions.filter(
      (c) =>
        !c.kind.startsWith("probe") ||
        pins.some((p) => p.x === c.at && (p.state === "set") === (c.kind === "probeSet")),
    );
  }
  if (tryUnlock() || changed) {
    update();
    gauge();
  }
}
function dialog(title, body, button = "Back to lock") {
  releaseKey();
  releasePick();
  knob = 0;
  $("content").innerHTML =
    "<h2>" + title + "</h2>" + body + '<button class="primary">' + button + "</button>";
  modal.showModal();
  modal.querySelector("button.primary").onclick = () => modal.close();
}
function pause() {
  dialog(
    "Paused",
    "<p>" + label() + " · " + (tutorial ? "Tutorial" : $("difficulty").value) + " · " + format(elapsed) + "</p>",
    "Resume",
  );
}
$("pause").onclick = pause;
window.onblur = () => {
  releaseKey();
  knob = 0;
  releasePick();
  if (running && !won && !modal.open) pause();
};
function showHistory() {
  dialog(
    "History",
    records.length
      ? "<table>" +
          records
            .map((r) => {
              const valid = typeof r.seed === "string" && /^[EMH]-[A-Z0-9]{1,16}(?:-N)?$/.test(r.seed);
              const difficulty = ["Easy", "Medium", "High"].find((d) => d === r.difficulty) || "";
              return `<tr class="${r.usedTransparency ? "assisted" : ""}">
                <td>#${Number(r.number)} · ${difficulty}${valid ? `<br><small>${r.seed}</small>` : ""}</td>
                <td>${format(r.elapsed)}<br><small>${new Date(r.date).toLocaleDateString()}</small>
                  ${r.usedTransparency ? "<br><small>Transparency</small>" : ""}</td>
                <td>${valid ? `<button data-seed="${r.seed}" aria-label="Load ${r.seed}">Load</button>` : ""}</td>
              </tr>`;
            })
            .join("") +
          '</table><button id="clearHistory" class="danger">Clear</button>'
      : "<p>Solved locks and times will appear here.</p>",
  );
  if (records.length) {
    for (const button of modal.querySelectorAll("button[data-seed]"))
      button.onclick = () => loadLock(button.dataset.seed);
    $("clearHistory").onclick = () => {
      $("clearError").hidden = true;
      $("confirmClear").showModal();
    };
  }
}
$("historyBtn").onclick = showHistory;
$("deleteHistory").onclick = () => {
  try {
    localStorage.removeItem("pinpoint");
  } catch {
    $("clearError").hidden = false;
    return;
  }
  records = [];
  $("confirmClear").close();
  showHistory();
  modal.querySelector("button.primary").focus();
};
$("help").onclick = () =>
  dialog(
    "How to play",
    `
<details open><summary>Getting started</summary>
<p>Move horizontally to insert the pick and vertically to tilt it. Click briefly to probe a pin. For a sustained lift, press the left button to lock your aim. Drag down to lift the tip, up to ease off. Release to lower the pick and aim again. Increase Drag sensitivity if you run out of room. Contact reveals the underside of a pin. The trace fades over 2.8 seconds on Easy, 2.3 on Medium and 2 on High.</p>
<p>Start with a gentle downward drag. Easy shows how many pins are set. On Medium, ease tension if the strongest spring stalls. On High, one strong spring needs firmer pressure. Ease off quickly at the click to avoid an overset. Test one pin at a time. Look for resistance and a small turn of the wrench as a pin sets. Release promptly and recheck with light pressure. Once every pin is set, ease off the pick so no brass pin sticks up through the shear line.</p></details>
<details><summary>Pick pressure and resistance</summary>
<p>As the tip rises, the shaft straightens and pressure falls. A pin can stop short of the shear line even while you hold still. Drag down a little farther or ease tension. Drag up to let the spring push back.</p>
<p>Watch the exposed shaft between the handle and the lock. It bows under load and straightens on release. High pressure alone will not bend it in free space. Easy shows both applied pressure and how much the lock resists. On Medium and High, watch the flex and how quickly the pick moves. A loose stack springs back. A set key pin moves freely before meeting a stop. Pressing through that stop can overset it.</p></details>
<details><summary>Tension and security pins</summary>
<p>Enable Security pins to include spool and serrated drivers. Easy has 1–2, Medium 3–4 and High 5–6. Turn it off for standard drivers only. Changing this setting starts a new lock.</p>
<p>Tap W/S or ↑/↓ for 2% steps, hold to repeat, or click the gauge to ramp to a value. Watch the dial for plug rotation. Increase tension to engage pins. Excess tension makes loaded pins harder to move. Each lock responds differently.</p>
<p>A spool’s narrow waist lets the plug turn partway before the shoulder catches. This is a false set. As you lift the spool, watch the dial turn back toward zero. That movement is counter-rotation. Gradually increase pick pressure or ease tension slightly to let the plug turn back. Too little tension can drop set pins. Ease off the pick as the spool clears to avoid an overset. On Medium and especially High, pressing hard makes serrations bite. Try lighter pressure as you ease tension. Serrations may click several times. Ease tension while lifting to cross a groove. If the pin loses contact with the plug, gently raise tension again.</p>
<p>An overset key pin stays wedged across the shear line after the pick lowers. Release the pick and ease tension gradually. Listen for a drop and recheck earlier pins. Releasing too much tension can lose progress.</p></details>
<details><summary>Hooks, wrench and keyways</summary>
<p>Top of keyway (TOK) tension leaves more room below the shaft, but the wrench can limit lift near the first pin. Bottom of keyway (BOK) tension frees that space above the pick, but the higher shaft can lift earlier pins on the way to a rear pin. Switching wrench position withdraws the pick. Move over the lock to insert it again.</p>
<p>Shallow fits even the narrow keyway. Medium adds height and still fits the stepped keyway. Deep needs the open keyway and lets the shaft pass lower beneath earlier pins. Try changing depth or switching hooks to reach past earlier pins. On Medium and High the first pin can need very little lift or already sit at the shear line. Watch for accidental shaft contact.</p></details>
<details><summary>Difficulty, sound and Transparency mode</summary>
<p>Easy gives full hints and a double chime for a set pin or a low knock for an unset one when probing. Medium and High hide all picking hints below the lock. On High, different events can sound alike. Clicks, rubbing, drops and wrench motion give clues on every difficulty. Mute to see sound captions.</p>
<p>Transparency mode reveals the cutaway, progress and pin parameters. Select a row to inspect a pin. Using this view at any point in an attempt marks the History entry, even if you switch it off before opening.</p></details>
<details><summary>Seeds, timer and replay</summary>
<p>Click the seed to copy it or load a shared lock. Choose Load in History to retry a solved lock. Timing starts on the first lift or tension adjustment. Reset retries this seed. Changing difficulty generates a new lock.</p>
<p>After opening, drag the key left and right to see the cuts lift the pins. Push it fully in to turn the plug.</p></details>`,
  );
const brass = ["#744015", "#db9d40", "#ffe39a", "#e9b65b", "#b87829", "#794315"];
const steel = ["#444b52", "#b2bac2", "#f9fbff", "#b4bdc6", "#767e88", "#34383e"];
const mint = "#66e4bf";
function grad(x, y, w, h, colors) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
function box(x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
function line(points, color, width = 1) {
  ctx.beginPath();
  points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function text(str, x, y, color, size = 15) {
  ctx.fillStyle = color;
  ctx.font = "600 " + size + "px Arial";
  ctx.textAlign = "center";
  ctx.fillText(str, x, y);
}
function screw(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.64);
  box(-12, -12, 24, 24, 12, "#58340f", "#f6d487");
  box(-10, -10, 20, 20, 10, grad(-8, -9, 16, 18, brass.slice(1)), "#42270e");
  box(-9, -2, 18, 4, 2, "#483117", "#dba64e");
  ctx.restore();
}
const grain = document.createElement("canvas");
grain.width = 600;
grain.height = 350;
const gc = grain.getContext("2d");
for (let i = 0; i < 33000; i++) {
  gc.fillStyle = Math.random() < 0.5 ? "#fff5cd17" : "#6128011f";
  gc.fillRect(Math.random() * 600, Math.random() * 350, Math.random() * 8, 0.6);
}
function drawWards() {
  if (way.top === roof) return;
  // The upper lip is short, the lower guide runs along the blade.
  box(245, way.top - 7, way.end - 245, 7, 2, grad(0, way.top - 7, 0, 7, brass), "#ffd786");
  box(245, way.bottom, 553, 6, 2, grad(0, way.bottom, 0, 6, brass), "#e9b55e");
}
function housing(closed = false) {
  ctx.save();
  ctx.shadowColor = "#0009";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 20;
  box(
    245,
    72,
    610,
    355,
    24,
    grad(245, 72, 0, 355, ["#fff1af", "#c58a38", "#94581e", "#572f0e"]),
    "#38230f",
  );
  ctx.restore();
  box(
    248,
    75,
    604,
    346,
    21,
    grad(248, 75, 0, 346, ["#ffdf89", "#cb8c37", "#edbc63", "#a8661f", "#e3aa50", "#f4c872"]),
    "#ffe7a0",
  );
  box(
    255,
    82,
    590,
    332,
    16,
    grad(255, 82, 590, 170, ["#ad7028", "#edbd61", "#d8a34c", "#f0c675", "#c08a36", "#f6cd78"]),
    "#986227",
  );
  ctx.drawImage(grain, 256, 83, 586, 329);
  for (const a of [278, 822]) for (const b of [105, 404]) screw(a, b);
  if (closed) return;
  box(245, shear, 609, 4, 0, "#5c3818");
  box(245, roof - 3, 557, keywayBottom - roof + 6, [0, 10, 10, 0], "#704218", "#ffe199");
  box(
    244,
    roof,
    555,
    keywayBottom - roof,
    [0, 8, 8, 0],
    grad(0, roof, 0, keywayBottom - roof, ["#08090c", "#191d22", "#101216"]),
  );
  // The cutaway removes the near wall. Show the far ward behind the pins.
  drawWards();
  box(245, wardY, 553, 8, 1, grad(0, wardY, 0, 8, ["#ddbc7b", "#8d622d", "#513517"]));
  line(
    [
      [797, wardY],
      [890, wardY],
    ],
    "#dbb473",
    1.3,
  );
  text("Side ward", 941, wardY + 5, "#dbb473", 16);
  for (const p of pins) {
    const a = p.x;
    box(a - 28, 91, 56, roof - 91, [7, 7, 0, 0], "#704615", "#ffdf94");
    box(
      a - 25,
      94,
      50,
      roof - 94,
      [4, 4, 0, 0],
      grad(a - 25, 0, 50, 0, ["#090b0e", "#27292a", "#151617", "#090b0d"]),
    );
    box(a - 27, 89, 54, 9, 2, grad(0, 89, 0, 9, brass.slice(1)), "#734615");
  }
}
function drawPin(p, i, b) {
  const a = p.x,
    split = shear + p.target - p.lift,
    base =
      p.state === "set"
        ? Math.min(shear, split) + (won ? ease(600, 850) * Math.max(0, split - shear) : 0)
        : split;

  if (transparency && i === selected) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(a - 31, 84, 62, pinRest - 80, 9);
    ctx.strokeStyle = mint;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  const mark =
    p.state === "set"
      ? mint
      : p.state !== "free" || p.dropped > 0
        ? "#ff8b76"
        : b === p
          ? "#ffd17d"
          : "#b8c0ca";
  if (p === b || p.state !== "free" || p.dropped > 0)
    box(a - 14, 28, 28, 28, 14, mark + "15", mark + "99");
  text(String(i + 1), a, 47, mark, 16);
  if (p.dropped > 0 && p.state === "free") text("Dropped", a, 69, mark, 12);
  driver(p, a, base);
  keyPin(a, split, split + pinRest - shear - p.target);
  if (p.state === "set" && (!won || won < 800 || won >= 2450))
    line(
      [
        [a - 20, shear],
        [a + 20, shear],
      ],
      mint,
      4,
    );
}
function driver(p, a, base) {
  const top = base - 54;
  const pitch = (top - 99) / 6;
  ctx.lineCap = "round";
  for (let j = 0; j < 6; j++) {
    const t = 99 + j * pitch;
    line(
      [
        [a - 16, t],
        [a + 16, t + pitch * 0.6],
        [a - 16, t + pitch],
      ],
      "#050606",
      5,
    );
    line(
      [
        [a - 16, t],
        [a + 16, t + pitch * 0.6],
      ],
      "#767c80",
      3.3,
    );
    line(
      [
        [a + 16, t + pitch * 0.6],
        [a - 16, t + pitch],
      ],
      grad(a - 16, 0, 32, 0, steel),
      3.7,
    );
  }
  const metal = grad(a - 21, 0, 42, 0, steel);
  box(a - 21, top, 42, 54, 4, metal, "#22252b");
  line(
    [
      [a - 18, top + 1],
      [a + 18, top + 1],
    ],
    "#fff9",
    1.5,
  );
  if (p.type === "Spool") {
    box(a - 22, top + 11, 44, 32, 1, "#101114");
    box(a - 11, top + 11, 22, 32, 1, grad(a - 11, 0, 22, 0, steel));
  } else if (p.type === "Serrated") {
    for (const d of notches(p)) box(a - 21, base - d - 2, 42, 4, 1, "#42464a", "#979ca2");
  }
}
function keyPin(a, split, bottom) {
  ctx.beginPath();
  ctx.moveTo(a - 21, split + 4);
  ctx.quadraticCurveTo(a - 21, split, a - 17, split);
  ctx.lineTo(a + 17, split);
  ctx.quadraticCurveTo(a + 21, split, a + 21, split + 4);
  ctx.lineTo(a + 21, bottom - 16);
  ctx.lineTo(a + 9, bottom - 4);
  ctx.quadraticCurveTo(a, bottom + 4, a - 9, bottom - 4);
  ctx.lineTo(a - 21, bottom - 16);
  ctx.closePath();
  ctx.fillStyle = grad(a - 21, 0, 42, 0, brass);
  ctx.fill();
  ctx.strokeStyle = "#4d2e13";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  line(
    [
      [a - 17, split + 2],
      [a + 17, split + 2],
    ],
    "#ffeba8",
    1.5,
  );
}
function pick() {
  ctx.save();
  if (won) ctx.translate(-clamp((won - 300) / 500, 0, 1) * 850, 0);
  const points = [];
  // Exaggerate elastic deflection outside the lock only. Keep the collision
  // surface and the visible shaft identical inside the keyway.
  const end = entry ? x - 78 : Math.min(132, x - 137);
  const deflection = entry ? 0 : 32 * Math.sqrt(resistance);
  const flex = (a) => {
    // Smoothly match the straight shaft at the lock and the handle at
    // the ferrule. Amplify small deflections for narrow screens.
    const t = clamp((245 - a) / (245 - end), 0, 1);
    return deflection * t * t * (2.4 - 1.4 * t);
  };
  for (let a = end - 6; a < x; a += 2) points.push([a, surface(a, y) + 4 + flex(a)]);
  points.push([x, y + 4]);
  line(points, "#08090c", 11);
  line(points, "#818991", 8);
  line(
    points.map(([a, b]) => [a, b - 2]),
    "#e4e9ec",
    3,
  );
  ctx.translate(end, surface(end, y) + 4 + flex(end));
  const slope = entry ? entry.slope : (y + depths[profile] - pivot) / (x - pivotX);
  ctx.rotate(Math.atan(slope - 0.6 * deflection / (245 - end)));
  box(
    -360,
    -16,
    360,
    32,
    7,
    grad(0, -16, 0, 32, ["#66737e", "#404954", "#303741", "#1b2028", "#101217"]),
    "#080a0c",
  );
  for (let i = 36; i < 230; i += 7)
    line(
      [
        [-i, -11],
        [-i - 6, 11],
      ],
      "#14192299",
      3,
    );
  box(-19, -15, 14, 30, 3, grad(0, -15, 0, 30, steel));
  ctx.restore();
  ctx.save();
  ctx.translate(-270 * ease(420, 820), 0);
  drawWrench();
  ctx.restore();
}

function drawWrench() {
  // Side elevation. The working end stays seated while the exposed arm
  // foreshortens and leans with the dial's magnified plug rotation.
  const height = wrench.bottom - wrench.top;
  const turn = shownAngle * 0.055;
  const edge = "#080b10";
  const metal = ["#606a75", "#dce3e9", "#a9b5c2", "#84909e", "#535c66"];
  ctx.save();
  ctx.translate(222, wrench.top + height / 2);
  ctx.transform(1, 0, (topWrench ? 1 : -1) * Math.sin(turn), Math.cos(turn), 0, 0);
  if (topWrench) {
    // Double-ended flat bar with a shallow working tooth and a longer
    // opposing tooth. The recessed neck clears the face of the plug.
    ctx.beginPath();
    ctx.moveTo(-13, 11);
    ctx.lineTo(-13, -166);
    ctx.lineTo(-58, -166);
    ctx.lineTo(-58, -187);
    ctx.lineTo(9, -187);
    ctx.quadraticCurveTo(13, -187, 13, -183);
    ctx.lineTo(13, -35);
    ctx.lineTo(7, -28);
    ctx.lineTo(7, 11);
    ctx.closePath();
    ctx.fillStyle = grad(-13, 0, 26, 0, metal);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    line([[-56, -185], [10, -185], [10, -36]], "#ffffffad", 2);
    for (let i = 0; i < 7; i++) {
      const h = -62 - i * 6;
      line([[-12, h], [10, h - 4]], "#26334299", 2);
      line([[-12, h + 2], [10, h - 2]], "#ffffff88");
    }
    for (let i = 0; i < 8; i++)
      line([[-55 + 5 * i, -166], [-55 + 5 * i, -170]], edge, 1.5);
  } else {
    // A folded strip with a radiused 90-degree bend and long lower leg.
    ctx.beginPath();
    ctx.moveTo(-9, 167);
    ctx.lineTo(-9, 14);
    ctx.quadraticCurveTo(-9, -9.5, 15, -9.5);
    ctx.lineTo(22, -9.5);
    ctx.lineTo(22, 9.5);
    ctx.lineTo(16, 9.5);
    ctx.quadraticCurveTo(9, 9.5, 9, 16);
    ctx.lineTo(9, 167);
    ctx.fillStyle = grad(-9, 0, 18, 0, metal);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
  const start = topWrench ? 211 : 237;
  box(start, wrench.top, wrench.end - start, height, 3,
    grad(0, wrench.top, 0, height, metal), edge);
  if (topWrench) {
    for (let a = 231; a < wrench.end - 2; a += 5)
      line([[a, wrench.top], [a, wrench.top + 4]], "#242b34", 1.5);
  }
}
// Pause the reveal clock while the full blade and the lock share the stage.
const keyReady = 2200,
  keyStroke = 570,
  keyScale = 0.665,
  keyLeft = 380;
let keyTravel, keyDrag;
function waitingForKey() {
  return won === keyReady && keyTravel < keyStroke;
}
function keyOffset() {
  return keyStroke - keyTravel;
}
function keyPointer(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (((e.clientX - r.left) * 1100) / r.width - keyLeft) / keyScale,
    y: (((e.clientY - r.top) * 460) / r.height - 230) / keyScale + 230,
  };
}
function overKey(e) {
  const point = keyPointer(e);
  const at = point.x + keyOffset();
  const margin = 12;
  return (
    at >= 43 - margin && at <= 796 + margin &&
    point.y >= (at < 228 ? 265 : roof) - margin && point.y <= 392 + margin
  );
}
function dragKey(e) {
  if (e.pointerId !== keyDrag.id) return;
  keyTravel = clamp(keyDrag.travel + keyPointer(e).x - keyDrag.start, 0, keyStroke);
  if (keyStroke - keyTravel < 1) keyTravel = keyStroke;
  const edge = blade();
  for (const p of pins) {
    const at = p.x + keyOffset();
    const i = edge.findIndex(([a]) => a >= at);
    if (i < 1) {
      p.lift = 0;
      continue;
    }
    const [left, h] = edge[i - 1],
      [right, k] = edge[i];
    p.lift = Math.max(0, pinRest - (h + ((k - h) * (at - left)) / (right - left)));
  }
  if (keyTravel === keyStroke) {
    releaseKey();
    message("Unlocked in " + format(elapsed));
  }
}
function releaseKey() {
  if (!keyDrag) return;
  keyDrag = null;
  canvas.style.cursor = waitingForKey() ? "grab" : "default";
}
canvas.onlostpointercapture = (e) => {
  if (held && e.pointerId === pickPointer) releasePick();
  if (keyDrag?.id === e.pointerId) releaseKey();
};
// Both the key mesh and pin motion use this continuous bitting profile.
function blade() {
  const blank = Math.min(roof + 7, ...pins.map(p => pinRest - p.target));
  const edge = [[239, blank]];
  for (const [i, p] of pins.entries()) {
    const height = pinRest - p.target;
    if (i === 0) {
      edge.push([p.x - 11 - (height - blank), blank]);
    } else {
      // Meet the slopes from neighboring cuts, capped at the blade blank.
      const [left, previous] = edge[edge.length - 1];
      const right = p.x - 11;
      const peak = Math.max(blank, (previous + height - (right - left)) / 2);
      edge.push([left + previous - peak, peak], [right - height + peak, peak]);
    }
    edge.push([p.x - 11, height], [p.x + 11, height]);
  }
  // Finish the last cut with the same slope as its leading edge. Keep
  // the unused part of a long blank flat until the bevel at the tip.
  const [end, height] = edge.at(-1);
  const shoulder = end + height - blank;
  const bevel = 796 - (343 - blank);
  if (shoulder < bevel) edge.push([shoulder, blank], [bevel, blank]);
  edge.push([796, 343]);
  return edge;
}
function key() {
  ctx.save();
  ctx.globalAlpha *= ease(1650, keyReady);
  ctx.translate(-keyOffset(), 0);
  const edge = [
    [75, 265],
    [180, 265],
    [213, 286],
    [228, 286],
    [228, roof + 7],
    ...blade(),
    [767, keywayBottom - 10],
    [229, keywayBottom - 10],
    [190, 392],
    [75, 392],
    [43, 362],
    [43, 295],
  ];
  ctx.beginPath();
  edge.forEach(([a, b]) => ctx.lineTo(a, b));
  ctx.closePath();
  ctx.moveTo(143, 328);
  ctx.arc(120, 328, 23, 0, Math.PI * 2);
  ctx.fillStyle = grad(0, 265, 0, 127, brass);
  ctx.fill("evenodd");
  ctx.strokeStyle = "#ffe192";
  ctx.stroke();
  ctx.clip("evenodd");
  const groove = way.bottom === keywayBottom ? 354 : way.bottom;
  box(219, groove, 548, 6, 3, "#965e21", "#ffdf88");
  if (way.top !== roof) box(220, way.top - 7, 545, 7, 2, "#a76725", "#ffdf88");
  box(220, wardY, 545, 8, 2, "#b57b2f", "#ffdf88");
  ctx.restore();
}
const turnEnd = 7100;
function ease(start, end) {
  const u = clamp((won - start) / (end - start), 0, 1);
  return u * u * (3 - 2 * u);
}
function keyAngle() {
  return 90 * (ease(3660, 4820) - ease(5760, 6630));
}
$("replay").onclick = () => {
  won = 2920;
  $("replay").hidden = true;
};
function frontView() {
  const p = pins[0];
  const degrees = keyAngle();
  const center = 265,
    radius = 138;
  const seam = center - radius;
  box(368, 17, 364, 408, 30, grad(368, 17, 364, 230, brass), "#ffd687");
  box(377, 26, 346, 390, 23, grad(377, 26, 325, 265, ["#bd843b", "#f6d88c", "#b57720"]), "#875923");
  ctx.drawImage(grain, 387, 33, 326, 370);
  for (const a of [406, 694]) for (const b of [58, 385]) screw(a, b);
  box(524, 31, 52, 101, 5, "#141619", "#896020");
  ctx.save();
  ctx.translate(550 - p.x, seam - shear);
  driver(p, p.x, shear);
  ctx.restore();
  // A cross section normal to the key axis. Only the plug and the
  // parts seated within its circular boundary share this transform.
  ctx.save();
  ctx.translate(550, center);
  ctx.rotate((degrees * Math.PI) / 180);
  box(
    -radius,
    -radius,
    276,
    276,
    radius,
    grad(-100, -100, 205, 205, ["#825018", "#e7ae56", "#a26925", "#ffdd8e"]),
    "#5d350e",
  );
  ctx.save();
  ctx.clip();
  box(-25, -radius, 50, 207, 4, "#181819");
  const bottom = pinRest - shear - p.target - radius;
  keyPin(0, -radius, bottom);
  box(
    -18,
    bottom,
    36,
    keywayBottom - 10 - shear - radius - bottom,
    4,
    grad(-18, 0, 36, 0, brass),
    "#fce5a4",
  );
  const bladeTop = -radius + roof - shear;
  for (const groove of [wardY, way.bottom === keywayBottom ? 354 : way.bottom])
    box(5, bladeTop + groove - roof, 20, 6, 2, "#845116", "#ebbd72");
  if (way.top !== roof) box(-25, bladeTop + way.top - 7 - roof, 17, 7, 2, "#845116", "#ebbd72");
  box(-5, 99, 10, 26, 4, mint, "#194d40");
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = mint;
  ctx.stroke();
  ctx.restore();
  const gold = "#ffda91";
  text("FRONT SECTION   /   PIN 1", 193, 103, "#bec8d2", 15);
  text("Stays fixed", 193, 175, gold, 23);
  text("Housing, spring and driver", 193, 204, "#e3e7ed", 17);
  line(
    [
      [320, 190],
      [343, 190],
      [392, 122],
      [530, 92],
    ],
    gold,
    1.8,
  );
  box(526, 88, 8, 8, 4, gold);
  text("Shear line", 193, 324, mint, 18);
  line(
    [
      [255, 318],
      [339, 318],
      [420, 311],
    ],
    mint,
    2,
  );
  text("Turns with the key", 905, 175, mint, 22);
  text("Plug and brass key pin", 905, 204, "#e3e7ed", 17);
  const pinX = 550 + 100 * Math.sin((degrees * Math.PI) / 180);
  const pinY = center - 100 * Math.cos((degrees * Math.PI) / 180);
  line(
    [
      [786, 190],
      [751, 190],
      [pinX, pinY],
    ],
    mint,
    1.8,
  );
  box(pinX - 4, pinY - 4, 8, 8, 4, mint);
  text(Math.round(degrees) + "°", 905, 319, "#fff", 36);
  text("Plug rotation", 905, 345, "#bec8d2", 16);
}

let transparency = false,
  usedTransparency = false,
  selected = 0,
  transparencyRows = [];
$("transparency").onclick = () => {
  transparency = !transparency;
  if (transparency && !won) usedTransparency = true;
  $("inspect").hidden = !transparency;
  update();
  $("transparency").setAttribute("aria-pressed", transparency);
  message("");
  feedbackUntil = 0;
  if (transparency && !tutorial) showParameters();
};
function showParameters() {
  if (transparencyRows.length !== pins.length) {
    $("pinGrid").innerHTML =
      "<div><span>#</span><span>Driver</span><span>State</span><span>Lift / cut</span><span>Load</span></div>";
    transparencyRows = pins.map((_, i) => {
      const row = document.createElement("button");
      row.innerHTML = "<span></span>".repeat(5);
      row.onclick = () => {
        selected = i;
        showParameters();
      };
      $("pinGrid").append(row);
      return row;
    });
  }
  selected = Math.min(selected, pins.length - 1);
  const number = (v) => v.toFixed(2);
  const write = (el, value) => {
    if (el.textContent !== value) el.textContent = value;
  };
  write(
    $("summary"),
    way.name + " · " + seed + " · " + tensionLabel(tension) + " tension · " + number(angle) + "° plug",
  );
  pins.forEach((p, i) => {
    const row = transparencyRows[i];
    const state = p.state === "false" ? (p.type === "Spool" ? "false set" : "groove")
      : binding(p) ? "binding" : p.state;
    const values = [i + 1, p.type, state, Math.round(p.lift) + " / " + p.target, number(p.load)];
    values.forEach((v, j) => write(row.children[j], String(v)));
    row.classList.toggle("binding", binding(p));
    row.setAttribute("aria-pressed", String(i === selected));
  });
  const p = pins[selected];
  const detail =
    "<b>Pin " +
    (selected + 1) +
    "</b> · Contact " +
    number(p.gap) +
    "° · Set release " +
    number(p.retention) +
    "°<br>Offset " +
    number(p.offsetError * p.tolerance) +
    "° · Diameter error " +
    number(p.diameterError) +
    "°<br>Spring " +
    number(p.k) +
    (p.preload ? " · Preload " + p.preload : "") +
    " · Friction " +
    number(p.friction) +
    " · Stiffness " +
    number(p.stiffness) +
    "<br>Tolerance " +
    p.tolerance +
    "° · Shoulder torque factor " +
    number(p.pressure) +
    " · Catches " +
    p.passed +
    " / " +
    notches(p).length +
    (p.state === "over"
      ? "<br>Grip " + number(oversetGrip(p)) + " · Spring force " + number(springForce(p) / springScale)
      : "");
  if ($("details").innerHTML !== detail) $("details").innerHTML = detail;
}

// Bound the shaft and curved neck against the floor, lower ward or wrench.
function lowerLimit() {
  if (limitCache?.x === x && limitCache.profile === profile && limitCache.way === way)
    return limitCache.limit;
  let limit = Infinity,
    at = x,
    wall;
  function floor(a) {
    const onWrench = !topWrench && a <= wrench.end && wrench.top < way.bottom;
    const bottom = onWrench ? wrench.top : way.bottom;
    const base = surface(a, pivot);
    const bound = pivot + ((bottom - 9.5 - base) * (x - pivotX)) / (a - pivotX);
    if (bound < limit) {
      limit = bound;
      at = a;
      wall = onWrench ? "wrench" : way.bottom < keywayBottom ? "ledge" : "floor";
    }
  }
  for (let a = 245; a < x; a += 2) floor(a);
  floor(x);
  limitCache = { x, profile, way, limit, at, wall };
  return limit;
}
// At an upward angle the lowest clearance is at the inner corner of
// the upper ward or wrench. Include the pick radius around its rounded corner.
function upperLimit() {
  if (entranceTop === roof || !fits()) return minTip;
  const at = Math.min(x, (topWrench ? wrench.end : way.end) + 4);
  const target = pivot + ((entranceTop + 1.5 - surface(at, pivot)) * (x - pivotX)) / (at - pivotX);
  return Math.max(minTip, target);
}
function wallContacts() {
  const current = new Set();
  function hit(id, at, h) {
    current.add(id);
    trace(id + Math.round(at / 32) + "/" + Math.round(h / 32), at, h);
    if (!touchingWalls.has(id)) sound("rub", at, h);
  }
  if (entry) {
    if (entry.stuck) hit("entry", 245, floorHeight);
    if (y <= entranceTop + 1.51 && x >= 245) hit(topWrench ? "wrench" : "lip", 245, entranceTop);
    touchingWalls = current;
    return;
  }
  if (upperLimit() > minTip && y <= upperLimit() + 0.01) {
    if (topWrench) hit("wrench", Math.min(x, wrench.end), wrench.bottom);
    else hit("lip", way.end, way.top);
  }
  if (y <= minTip + 0.01) hit("roof", x, roof);
  if (x >= 793.5) hit("back", 799, y + 4);
  if (y >= lowerLimit() - 0.01) hit(limitCache.wall, limitCache.at, surface(limitCache.at, y) + 9.5);
  touchingWalls = current;
}

function drawCaptions() {
  if (entry?.stuck) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(245, floorHeight, 15, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffb965";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  for (const c of captions) {
    const age = (effectTime - c.time) / 1.15;
    ctx.save();
    ctx.globalAlpha = clamp(1.7 - age * 1.7, 0, 1);
    const color =
      c.kind === "set" || c.kind === "win"
        ? mint
        : ["catch", "notch", "over", "drop"].includes(c.kind)
          ? "#ffbb86"
          : "#f0f3f6";
    const w = 24 + 10 * c.label.length;
    const h = c.height - age * 34;
    box(c.at - w / 2, h - 18, w, 26, 8, "#10151df5", color + "77");
    text(c.label, c.at, h + 1, color, 16);
    ctx.restore();
  }
}
// Render just the underside of the key pins into the contact layer.
// Driver shapes, pin states and chamber labels never enter this layer.
const inside = document.createElement("canvas"),
  mask = document.createElement("canvas");
for (const c of [inside, mask]) {
  c.width = 1140;
  c.height = 380;
}
function contactLayer() {
  if (!traces.size) return;
  const m = mask.getContext("2d");
  m.setTransform(2, 0, 0, 2, -490, -440);
  m.clearRect(245, 220, 570, 190);
  for (const t of traces.values()) {
    const age = (effectTime - t.time) / traceLifetime;
    const glow = m.createRadialGradient(t.at, t.h, 0, t.at, t.h, 54);
    glow.addColorStop(0, "#000");
    glow.addColorStop(0.52, "#000");
    glow.addColorStop(1, "#0000");
    m.globalAlpha = clamp(1 - age, 0, 1);
    m.fillStyle = glow;
    m.fillRect(t.at - 55, t.h - 55, 110, 110);
  }
  const main = ctx;
  ctx = inside.getContext("2d");
  ctx.save();
  ctx.setTransform(2, 0, 0, 2, -490, -440);
  ctx.clearRect(245, 220, 570, 190);
  ctx.lineCap = ctx.lineJoin = "round";
  box(
    245,
    roof,
    554,
    keywayBottom - roof,
    [0, 8, 8, 0],
    grad(0, roof, 0, 101, ["#050608", "#24272a", "#101216"]),
    "#ffe0a2",
  );
  drawWards();
  box(245, wardY, 553, 8, 1, grad(0, wardY, 0, 8, ["#ddbc7b", "#8d622d", "#513517"]));
  for (const p of pins) {
    box(p.x - 25, 220, 50, roof - 220, 0, "#101216");
    keyPin(p.x, 202, pinRest - p.lift);
  }
  pick();
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 245, 220, 570, 190);
  ctx.restore();
  ctx = main;
  ctx.drawImage(inside, 245, 220, 570, 190);
}
function dial() {
  const a = shownAngle;
  const accent = mint;
  ctx.save();
  ctx.translate(973, 252);
  text("WRENCH", 0, -96, "#acb8c2", 14);
  box(-78, -78, 156, 156, 78, "#10141a", "#3b424d");
  const rad = (v) => ((v * 30 - 120) * Math.PI) / 180;
  const point = (v, r) => [Math.sin(rad(v)) * r, -Math.cos(rad(v)) * r];
  for (let i = 0; i <= 32; i++)
    line(
      [point(i / 4, i % 4 ? 62 : 55), point(i / 4, 68)],
      i / 4 <= a ? accent : "#48505b",
      i % 4 ? 1 : 2.5,
    );
  for (let i = 0; i <= 8; i += 2) {
    const [u, v] = point(i, 44);
    text(i, u, v + 4, "#9ba7b6", 12);
  }
  line([[0, 0], point(a, 54)], accent, 3);
  box(-6, -6, 12, 12, 6, accent);
  text(a.toFixed(2) + "°", 0, 46, accent, 20);
  ctx.restore();
}
function closedView() {
  housing(true);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  // Stamped lettering and fine engraved rules on the unbroken brass shell.
  for (const dy of [1.5, 0]) {
    const ink = dy ? "#ffe09c" : "#784819";
    text("P I N P O I N T", 550, 182 + dy, ink, 24);
    for (const a of [344, 660])
      line(
        [
          [a, 173 + dy],
          [a + 96, 173 + dy],
        ],
        ink,
        1.3,
      );
    box(534, 125 + dy, 32, 28, 5, ink);
    ctx.beginPath();
    ctx.arc(550, 125 + dy, 10, Math.PI, 0);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  for (let i = -1; i <= 1; i++)
    box(548 + i * 7, 134 + Math.abs(i) * 2, 4, 12 - Math.abs(i) * 4, 2, "#f1bc64");
  box(245, 277, 566, 117, [0, 14, 14, 0], "#61390130", "#ffdf97");
  box(245, 279, 565, 113, [0, 13, 13, 0], "#311d090f", "#905c24");
  box(244, roof, 12, keywayBottom - roof, 3, "#17130e", "#ffda86");
  if (way.top !== roof) {
    box(244, way.top - 7, 12, 7, 1, "#d69f52");
    box(244, way.bottom, 12, 6, 1, "#d69f52");
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 249, 460);
  ctx.clip();
  pick();
  ctx.restore();
  // Show the tools through the shell so the player can see the available clearance.
  box(249, wrench.top, wrench.end - 249, wrench.bottom - wrench.top, 3, "#343c4877", "#fff2c780");
  if (x > 249) {
    const path = [];
    for (let a = 249; a < x; a += 2) path.push([a, surface(a, y) + 4]);
    path.push([x, y + 4]);
    line(path, "#fff2c780", 9);
    line(path, "#49321cac", 7);
  }
  contactLayer();
  if (won) ctx.globalAlpha = coverOpacity();
  dial();
  ctx.restore();
}

// Blend a complete cutaway as one layer so the metal, shadows and pins
// fade together without exposing the background between individual parts.
let revealLayer;
// Highlight the source of resistance, which can be far from the hook tip.
function lessonMarkers() {
  const lock = missions[tutorial.mission - 1];
  if (lock.overset) {
    for (const p of pins) {
      if (p.state !== "over") continue;
      const color = "#ff9071";
      box(p.x - 26, shear + p.target - p.lift - 4, 52, p.lift - p.target + 9, 4, "#ff704333", color);
      line([[p.x + 27, shear - 6], [p.x + 44, shear - 25]], color, 2);
      box(p.x + 36, shear - 50, 86, 27, 7, "#26181a", color);
      text("Overset", p.x + 79, shear - 31, color);
    }
  }
  if (!(lock.wrenchLesson || lock.hook === 2) || selected !== 2 || entry) return;
  const middle = pins[1];
  const pushing = x > middle.x + reach && contact(middle, y) > 0;
  const color = pushing ? "#ffae58" : mint;
  const at = middle.x, base = pinRest - middle.lift;
  box(at - 23, base - 16, 46, 34, 10, "transparent", color);
  line([[at, base + 18], [at, 386]], color, 2);
  box(at - 88, 386, 176, 28, 8, "#101619", color);
  text(pushing ? "Shaft lifts pin 2" : "Pin 2 clear", at, 405, color, 16);
}

function cutaway() {
  housing();
  pins.forEach((p, i) => drawPin(p, i, !level && binding(p) ? p : null));
  ctx.setLineDash([8, 6]);
  line(
    [
      [211, shear],
      [890, shear],
    ],
    "#78f6cf",
    1.8,
  );
  ctx.setLineDash([]);
  text("Shear line", 941, shear + 5, mint, 16);
  if (won < 820) pick();
  if (tutorial && (!won || revealDelay > 0)) lessonMarkers();
  if (won >= 850) key();
  if (waitingForKey() && !keyDrag) {
    const a = Math.min(110, 370 - keyOffset());
    line([[a - 90, 237], [a + 90, 237]], mint, 5);
    for (const side of [-1, 1]) {
      const end = a + side * 90;
      line([[end - side * 18, 220], [end, 237], [end - side * 18, 254]], mint, 5);
    }
  }
}

function fadeInCutaway() {
  if (!revealLayer) {
    revealLayer = document.createElement("canvas");
    revealLayer.width = canvas.width;
    revealLayer.height = canvas.height;
  }
  const main = ctx;
  ctx = revealLayer.getContext("2d");
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.lineJoin = "round";
  ctx.clearRect(0, 0, 1100, 460);
  cutaway();
  ctx = main;
  ctx.save();
  ctx.globalAlpha = 1 - coverOpacity();
  ctx.drawImage(revealLayer, 0, 0, 1100, 460);
  ctx.restore();
}

// Practice uses the same pick, plug and pin physics as a regular lock.
// Keep the original chambers intact, including partial sets and key travel.
const missions = [
  {
    cuts: [22, 30, 25], drivers: ["Standard", "Standard", "Standard"], tension: 0,
    topic: "Probing and setting pins",
    title: "First lock open",
    summary: "You opened your first lock! Next you’ll meet a pin that can make the lock turn a little before it’s ready to open.",
  },
  {
    cuts: [26, 34, 20], drivers: ["Standard", "Spool", "Standard"], tension: 25,
    topic: "Spools and false sets",
    title: "Second lock open",
    summary: "Did you see the dial turn back as the spool came free? That’s counter-rotation. In the next lock, you’ll hear how grooves can make a pin click more than once.",
  },
  {
    cuts: [24, 36, 28], drivers: ["Spool", "Serrated", "Standard"], tension: 30,
    topic: "Serrated pins",
    title: "Third lock open",
    summary: "You’ve tried two kinds of security pins. Next, you’ll see how moving the wrench gives the pick more room.",
  },
  {
    // The top wrench limits front lift. At the back, the bottom wrench
    // raises the shallow shaft into the low middle cut before pin 3 sets.
    cuts: [43, 2, 40], drivers: ["Standard", "Standard", "Standard"], tension: 25,
    positions: [315, 460, 740], profile: 0, wrenchLesson: true,
    topic: "Top vs. bottom tension",
    title: "Wrench positions compared",
    summary: "Putting the wrench at the bottom gave you room to lift pin 1. Moving it to the top helped you reach pin 3 without pushing on pin 2.",
  },
  {
    cuts: [24], positions: [530], keyway: 1, profile: 1, hook: 0, tension: 25,
    topic: "Shallow hooks in narrow keyways",
    title: "The shallow hook slipped through",
    summary: "The short hook fit through the gap and still reached the pin. Let’s see what happens when the next pin needs a higher lift.",
  },
  {
    cuts: [37], positions: [335], keyway: 2, profile: 0, hook: 1, tension: 25,
    topic: "Medium hooks and extra reach",
    title: "The medium hook reached the pin",
    summary: "The medium hook gave you a little more height and still fit through the entrance. Next, you’ll try reaching behind a low pin.",
  },
  {
    // A short middle chamber stops the shaft when pin 2 reaches shear.
    cuts: [20, 4, 40], positions: [360, 565, 740], profile: 1, hook: 2, tension: 25,
    stopAtShear: 1,
    topic: "Deep hooks and low pins",
    title: "You reached past pin 2",
    summary: "The deep hook let you lift the back pin while keeping the shaft under pin 2. Next, you’ll practice freeing a stuck pin.",
  },
  {
    cuts: [22, 24, 28], tension: 34, overset: true,
    topic: "Overset recovery",
    title: "Overset cleared",
    summary: "You freed the stuck pin and opened the lock. Ready to try the last one? You’ll use the sounds, the dial and the feel of the pick.",
  },
  {
    cuts: [26, 34, 32], drivers: ["Standard", "Spool", "Serrated"], tension: 30, covered: true,
    topic: "Picking by feel",
    title: "Tutorial complete",
    summary: "You opened the lock by feel! You can stay to watch how the key works or choose Finish tutorial to return to your own lock.",
  },
];
let tutorial = null;
function startTutorial() {
  const saved = { pins, level, way, plugFriction, traceLifetime, topWrench, profile,
    tension, elapsed, running, won, aim, x, y, entry, angle, shownAngle, keyTravel,
    finishTension, lastGauge, revealDelay, transparency, usedTransparency, selected,
    traces, captions, touchingWalls, effectTime };
  tutorial = { saved, mission: 1 };
  traces = new Map();
  touchingWalls = new Set();
  document.body.classList.toggle("training", true);
  $("tutorial").textContent = "End tutorial";
  $("prevMission").hidden = $("nextMission").hidden = $("coach").hidden = false;
  $("inspect").hidden = true;
  startMission();
}
function endTutorial() {
  const saved = tutorial.saved;
  tutorial = null;
  document.body.classList.toggle("training", false);
  $("tutorial").textContent = "Start tutorial";
  $("prevMission").hidden = $("nextMission").hidden = $("coach").hidden = true;
  ({ pins, level, way, plugFriction, traceLifetime, topWrench, profile,
    tension, elapsed, running, won, aim, x, y, entry, angle, shownAngle, keyTravel,
    finishTension, lastGauge, revealDelay, transparency, usedTransparency, selected,
    traces, captions, touchingWalls, effectTime } = saved);
  releasePick();
  knob = 0;
  tensionTarget = keyDrag = null;
  $("inspect").hidden = !transparency;
  $("loadMeter").hidden = level !== 0;
  $("lockName").textContent = label();
  $("time").textContent = format(elapsed);
  $("replay").hidden = won < turnEnd;
  $("gauge").style.pointerEvents = won ? "none" : "";
  canvas.style.cursor = won ? "default" : "crosshair";
  syncTools();
  message("");
  update();
  gauge();
}
function syncTools() {
  seatWrench();
  $("keyway").textContent = way.name + " keyway";
  $("keyway").classList.toggle("obstructed", !fits());
  $("top").disabled = $("bottom").disabled = !!won;
  $("top").setAttribute("aria-pressed", String(topWrench));
  $("bottom").setAttribute("aria-pressed", String(!topWrench));
  [...$("profiles").children].forEach((el, i) => el.classList.toggle("active", i === profile));
}
function startMission(mission = tutorial.mission) {
  const { saved } = tutorial;
  $("prevMission").disabled = mission === 1;
  $("nextMission").disabled = mission === missions.length;
  const lock = missions[mission - 1];
  tutorial = { saved, mission, probed: mission > 1, covered: lock.covered };
  level = 0;
  traceLifetime = 2.8;
  $("loadMeter").hidden = false;
  way = keyways[lock.keyway ?? 0];
  topWrench = true;
  transparency = !lock.covered;
  profile = lock.profile ?? 2;
  plugFriction = 15;
  // Spacing the contact angles makes just one pin bind at teaching tension.
  pins = lock.cuts.map((target, i) => ({
    x: lock.positions?.[i] ?? 390 + i * 160, target, type: lock.drivers?.[i] ?? "Standard",
    gap: 2 + i, retention: 1.8 + i, stiffness: 40, friction: 1.08, k: 1,
  }));
  if (lock.stopAtShear !== undefined) {
    const pin = pins[lock.stopAtShear];
    pin.travelStop = pin.target;
  }
  seatWrench();
  reset();
  syncTools();
  withdrawPick();
  positionPick();
  tension = lock.tension;
  if (lock.overset) {
    // Start just after the player released an over-lifted second pin.
    // Normal friction and spring physics determine when it drops.
    pins[0].state = "set";
    pins[1].state = "over";
    pins[1].lift = pins[1].target + 10;
    update();
  }
  plug(0);
  shownAngle = angle;
  gauge();
  guide();
}
$("tutorial").onclick = () => tutorial ? endTutorial() : startTutorial();
$("prevMission").onclick = () => startMission(tutorial.mission - 1);
$("nextMission").onclick = () => startMission(tutorial.mission + 1);
$("hint").onclick = () => {
  tutorial.help = true;
  guide();
};
$("assist").onclick = () => {
  if (won) {
    if (tutorial.mission === missions.length) return endTutorial();
    return startMission(tutorial.mission + 1);
  }
  if (tutorial.action === "lower") {
    releasePick();
    aim = restTip();
  } else if (tutorial.action === "hook") {
    chooseHook(missions[tutorial.mission - 1].hook);
  } else if (tutorial.action === "tension") {
    tensionTarget = null;
    adjust(tutorial.suggestedTension - tension);
  } else if (entry) {
    entry = null;
    x = pins[selected].x;
    positionPick();
  } else if (tutorial.action === "bottom" || tutorial.action === "top") {
    $(tutorial.action).onclick();
  } else {
    // Restore a stable binding order even after a jam or a dropped pin.
    releasePick();
    tensionTarget = null;
    // Keep enough tension for the next pin to demonstrate a groove catch.
    tension = pins[selected + 1]?.type === "Serrated" ? 30 : 25;
    gauge();
    const p = pins[selected];
    p.state = "set";
    p.pressure = 0;
    p.lift = p.target;
    tutorial.probed = true;
    plug(0);
    if (!tryUnlock()) sound("set", p.x, pinRest - p.lift);
    update();
  }
  guide();
};

function guide() {
  const t = tutorial;
  const lock = missions[t.mission - 1];
  const index = pins.findIndex((p) => p.state !== "set");
  selected = index < 0 ? pins.length - 1 : index;
  const p = pins[selected];
  const n = selected + 1;
  const blind = t.mission === 1 && selected === 2 && !won;
  const aimed = Math.abs(x - p.x) <= 10;
  const spool = p.type === "Spool";
  const caught = p.state === "false";
  const jam = pins.findIndex((pin) => pin.state === "over");
  const ready = tension >= 22 && tension <= 30;
  // With light tension the serrations can slide straight past the shear line.
  const demonstrateGroove = p.type === "Serrated" && !t.feltGroove && !p.passed && !held && tension < grooveTorque(p);
  t.suggestedTension = demonstrateGroove ? 30 : 25;
  function show(step, title, instruction, hint, action = "set") {
    const id = n + step;
    if (t.id !== id) {
      t.id = id;
      t.since = effectTime;
      t.help = false;
    }
    if (effectTime - t.since >= 10 || (step === "blind" && t.revealed)) t.help = true;
    if (blind && t.help) t.revealed = true;
    transparency = !t.covered && (!blind || !!t.revealed);
    t.action = action;
    const write = (id, value) => {
      if ($(id).textContent !== value) $(id).textContent = value;
    };
    write("lesson", title);
    write("instruction", t.help && hint ? hint : instruction);
    const hideHint = !hint || t.help;
    if ($("hint").hidden !== hideHint) $("hint").hidden = hideHint;
    $("assist").classList.toggle("primary", !!won);
    write("assist", won ? (t.mission === missions.length ? "Finish tutorial" : "Next mission")
      : action === "bottom" ? "Switch to Bottom" : action === "top" ? "Switch to Top"
      : action === "lower" ? "Lower pick"
      : action === "hook" ? "Use " + hooks[lock.hook]
      : action === "tension" ? `Use ${tensionLabel(t.suggestedTension)} tension`
      : entry ? "Insert pick" : "Set pin " + n);
  }
  if (won) {
    if (waitingForKey()) return show("key", "Try the key",
      "Drag the key to the right. Watch how each cut lifts its pin to the dashed line. Slide it all the way in to turn the lock.");
    return show("won", lock.title, lock.summary);
  }
  if (index < 0) return show("lowerPick", "Let the brass pins fall back",
    "All the silver pins are set. Ease off the pick and keep the wrench steady so the brass pins can fall below the dashed line.", undefined, "lower");
  if (lock.overset && jam >= 0) {
    if (lifting()) return show("lower", "Let go of the pick",
      "Watch the brass pin as the pick comes down. If the pin stays up across the dashed line, it’s wedged in place.");
    return show("wedged", "Can you spot the overset on pin " + (jam + 1) + "?",
      "See how the brass sticks up through the dashed line even with the pick out of the way? Tap S to ease the tension a little at a time. Stop as soon as the pin drops.",
      "Listen for a rattle as the pin falls. Try to keep the other pins in place. If you lose one, you can always set it again.", "tension");
  }
  if (lock.hook !== undefined && !fits()) return show("fit", "Why won’t the pick go in?",
    lock.hook === 0 ? "Look at the narrow gap on the left. The hook is too tall to fit through it. Choose Shallow and see how easily the shorter tip slips inside."
      : "The deep hook catches on the ridge at the entrance. Try Medium. It’s short enough to fit through the gap and tall enough to reach the pin.",
    "You can change hooks in the Lock pick panel. Look at the curve at the end of each one to see how tall it is.", "hook");
  if (lock.overset && entry) return show("recovered", selected === 0 ? "Pin 1 dropped too" : "Pin 1 stayed set",
    selected === 0 ? "You eased off enough to free both pins. That’s okay. Move the pick back inside and we’ll set them again."
      : "You freed pin 2 and kept pin 1 in place. Move the pick back inside. This time, let go as soon as you hear the click.");
  if (lock.wrenchLesson && entry) return show(topWrench ? "insertTop" : "insertBottom", topWrench ? "Top of the keyway (TOK)" : "Bottom of the keyway (BOK)",
    (topWrench ? "The wrench sits above the pick. That leaves space underneath, but the wrench can get in the way near the first pin."
      : "Now the wrench sits under the pick. That gives the tip more room to swing up near the entrance.") +
      " Move the pointer onto the lock to slide the pick in.",
    "Each time you move the wrench, the pick comes out. Move over the lock or choose Insert pick to put it back.");
  if (lock.hook !== undefined && entry) return show("insert", "Try the " + hooks[profile].toLowerCase() + " hook",
    "Move your pointer onto the lock to slide the pick in. Watch the curved tip as it passes through the opening on the left.");
  if (entry) return show("insert", "Slide the pick into the lock",
    t.covered ? "This time you’ll pick by feel. Move onto the lock and follow the arrow to each pin. Once you open the lock, you’ll get to see inside."
      : "Move your pointer onto the lock. The curved end of the pick slides under the pins. Move left or right to line it up with the first one.",
    "You can also tap the brass part of the lock or choose Insert pick. Look for the curved tip just below the pins.");
  if (jam >= 0) return show("jam", "Pin " + (jam + 1) + " went too high",
    "The pin is stuck above the shear line. That’s called an overset. Let go of the pick and tap S until you hear the pin drop.",
    "Ease off a little at a time. If another pin drops too, you can go back and set it again.");
  if (t.mission === 1 && !selected && tension === 0 && probeRemaining && aimed)
    return show("tap", "Quick probe", "Listen for a low knock. See how the spring pushes the pin back down when the pick lets go?");
  if (!t.probed && !selected && tension === 0) return show("probe", "What does a loose pin feel like?",
    "Give pin 1 a quick click without dragging. Listen for a low knock and watch the pin spring back down. This little test is called probing.",
    "Click and release anywhere in the outlined column. Later, you’ll use the same quick click to check whether a pin is set.");
  if (held && !selected && tension === 0 && t.probed)
    return show("spring", "Feel the spring", "Hold still for a moment. As the tip rises, the pressure falls. Try moving up to let the spring push back, then release the button.");
  if (held && !aimed && selected && Math.abs(x - pins[selected - 1].x) < reach)
    return show("release", "You set pin " + selected, "Let go of the mouse button so you can move the pick over to pin " + n + ".");
  if (t.mission === 1 && selected === 1 && !t.rechecked && !held && ready)
    return show("recheck", "Can you hear the difference?",
      "Give pin 1 another quick click. On Easy, you’ll hear a double chime when a pin is set. Then try lifting pin 2 the same way you lifted pin 1.",
      "Listen for two high notes where you heard a low knock before. When you’re ready, drag down over pin 2 and let go at the click.");
  if (demonstrateGroove) return show("prepare", "Let’s feel a serration catch",
    `The grooves can slip past when the tension is light. Hold W to raise it to 60% so you can feel one catch on pin ${n}. You’re at ${tensionLabel(tension)} now.`,
    "Choose Use 60% tension, then drag down slowly. Watch where the pin stops when you hear the first click.", "tension");
  if (!ready && !caught && (!p.passed || !binding(p))) return show("tension", "Give the wrench a little tension",
    (held ? "Let go of the pick first. " : "") +
      (tension > 30 ? "Hold S to lower" : "Hold W to raise") + " the tension to about 50%. You’re at " + tensionLabel(tension) + " now. This slight turn of the lock helps keep each pin in place once you set it.",
    "You can also click the midpoint of the tension gauge or choose Use 50% tension.", "tension");
  if (held && !aimed) return show("aim", "Line up the tip with pin " + n,
    "Let go first so you can move the pick sideways. Once the tip is under pin " + n + ", press and drag down to lift it.",
    t.covered || blind ? "Let go, then press directly below the arrow. Dragging down pushes the handle down and the tip up."
      : "Press in the middle of the outlined column. The pick stays lined up while you drag down to apply pressure.");
  if (lock.hook === 0) return show("shallow", "The short hook fits",
    "Now drag down slowly over pin 1. You only need to lift it a little, so the shallow hook has all the reach you need.");
  if (lock.hook === 1) {
    if (profile === 0) return show("short", "How high can the shallow hook reach?",
      "Drag down over pin 1. See how the straight part of the pick hits the wrench before the pin reaches the dashed line? Try the same lift with Medium.",
      "The hook on Medium curves up a little higher. That gives you extra reach without having to raise the whole pick.", "hook");
    return show("medium", "Try the same lift with Medium",
      "Line up the tip with the middle of pin 1 and drag down. Watch how the taller tip lifts the pin all the way to the dashed line.");
  }
  if (lock.hook === 2) {
    if (selected < 2) return show("approach", "Set pin " + n,
      selected === 0 ? "Start by lifting pin 1 gently. In a moment, you’ll see why the height of the hook matters when you reach past another pin."
        : "Pin 2 only needs a tiny lift. Let go at the first click. Keep an eye on this pin when you reach for the one behind it.");
    if (profile !== 2) return show("reach", "Why does pin 3 stop short?",
      "Try lifting pin 3. When the marker turns orange, the shaft is pressing against pin 2. That pin can’t go any higher. Let go and choose Deep.",
      "The shaft is the straight part of the pick. A deeper hook lets the tip reach higher while the shaft stays low enough to pass under pin 2.", "hook");
    return show("deep", "Try the lift again with Deep",
      "Drag down over the center of pin 3. See how the taller hook reaches up behind pin 2? The green marker tells you the shaft is clear.");
  }
  if (lock.overset && selected === 1) return show("retry", "Try setting pin 2 again",
    "Drag down slowly and let go when the brass reaches the dashed line. Watch the brass fall back down while the silver pin stays above the line.");
  if (lock.wrenchLesson) {
    if (profile !== 0) return show("hook", "Let’s keep the same hook",
      "Choose Shallow so you can see what changes when you move just the wrench.",
      "A taller hook changes how high you can lift the pin. We’ll try that in the next few lessons.");
    if (!selected && topWrench) {
      if (touchingWalls.has("wrench") && aimed && y <= upperLimit() + 0.01) t.hitTop = true;
      return show(t.hitTop ? "blocked" : "front", t.hitTop ? "The pick has hit the wrench" : "Try lifting the first pin",
        t.hitTop ? "You’ve run out of room above the pick. Try moving the wrench to the bottom of the keyway (BOK) and lifting pin 1 again."
          : "Drag down slowly over pin 1. Watch the entrance on the left. What stops the pick from rising any farther?",
        "The wrench is in the way. Choose Bottom, slide the pick back in and try the same lift again.", "bottom");
    }
    if (!selected) return show("bottom", "What changed when you moved the wrench?",
      "Try lifting pin 1 again. With the wrench below the pick, the tip has room to lift the pin all the way to the dashed line.");
    if (selected === 1) return show("low", "Go gently with pin 2",
      "This pin is already close to the dashed line. Give it a tiny lift and let go at the click. Keep an eye on it when you move on to pin 3.");
    if (!topWrench) {
      if (aimed && contact(pins[1], y) > 0) t.hitMiddle = true;
      return show(t.hitMiddle ? "shaft" : "rear", t.hitMiddle ? "Why switch back to the top?" : "Watch pin 2 as you lift pin 3",
        t.hitMiddle ? "The wrench is pushing the shaft against pin 2. Switch to Top so the shaft can pass underneath without disturbing the pin you just set."
          : "Lift pin 3 slowly. If the straight part of the pick pushes pin 2 up, the marker will turn orange. Stop there and switch to Top.",
        "The shaft is the straight part of your pick. Move the wrench to the top and repeat the lift. The shaft now has room to slide below pin 2.", "top");
    }
    return show("top", "Try reaching the back pin again",
      "Drag down over pin 3. Now that the wrench is above the pick, the shaft can stay low. A green marker means you’re leaving pin 2 alone.");
  }
  if (caught && p.type === "Serrated") {
    t.feltGroove = true;
    return show("groove" + p.passed, "You caught a groove (" + p.passed + " of " + notches(p).length + ")",
      `That click came from a groove. ${held ? "Keep lifting" : "Lift"} pin ${n} gently and tap S to ease the tension until the pin moves again.`,
      `Try lowering the tension to 50% and lifting pin ${n} again. You may hear several clicks. The pin count goes up only when the pin is set.`, "tension");
  }
  if (caught) {
    return show("caught", "False set · The spool caught",
      (held ? `Press a little harder on pin ${n}` : `Lift pin ${n} again with a little more pressure`) +
        " or tap S to ease the tension as you lift. Watch the dial turn back. That backward turn is called counter-rotation.",
      `The wide end of the spool needs room to pass. Lift pin ${n} slowly and let the lock turn back a little. If you ease off too much, earlier pins can drop.`);
  }
  if (blind) return show("blind", "Can you set pin 3 by feel?",
    "This time the pins are hidden. Drag down below the arrow and let go when you hear the click. Choose Hint if you’d like to see inside again.",
    "Now you can see the last pin. Lift it until the brass meets the dashed line and the lock opens.");
  if (p.type === "Serrated") {
    if (t.feltGroove || p.passed) return show("grooves", "Listen for the next click",
      t.covered ? "Keep lifting under the arrow. You may hear a few small clicks before the lock opens."
        : `Keep lifting pin ${n} gently. Watch the seam move past each groove until it reaches the dashed line.`,
      `Try about 50% tension. Lift slowly and watch for the pin count to go up. You can also choose Set pin ${n} to move on.`);
    return show("serrated", `Pin ${n} is serrated`,
      t.covered ? "Lift slowly under the arrow. Can you hear the small clicks as the grooves pass the edge of the lock?"
        : `Look for the three little grooves on the silver part of pin ${n}. Lift slowly and watch where the pin stops at the first click.`,
      "If a groove catches, keep a little pressure on the pick and tap S to ease the tension.");
  }
  if (spool && p.passed) return show("clear", "You cleared the spool",
    `The lock turned back just enough to let the wide part through. Use a gentle lift to finish setting pin ${n}. Let go at the click.`,
    `If pin ${n} stops short, drag down a little farther. You only need to lift it until the pin count goes up.`);
  if (spool) return show("spool", `Pin ${n} has a spool`,
    t.covered ? "Lift slowly under the arrow. Watch for the dial to move a little even though the pin count stays the same."
      : `See the narrow middle of the silver pin? As you lift pin ${n}, the lock can turn a little and then catch on the wider end. That’s a false set.`,
    `Lift pin ${n} slowly. If the spool catches, try a little more pick pressure or a little less tension. Watch for the dial to turn back.`);
  if (t.covered) return show("standard", `Start with pin ${n}`,
    "Drag down below the arrow. Let go as soon as you hear the set click or see the pin count go up.",
    `If the tip is off to one side, let go and line it up under the arrow. You can also choose Set pin ${n} to skip this lift.`);
  return show("lift", "Let’s set pin " + n,
    !selected ? "Drag down over pin 1 to raise the tip. Let go when the seam between brass and silver meets the dashed line. That’s the shear line."
      : `The gold number marks the pin that’s binding. That means it’s caught as the lock tries to turn. Lift pin ${n} until you hear the click, then let go.`,
    "If the pin stops short, drag down a little farther. If you’d like to skip this lift, choose Set pin " + n + ".");
}

let drawn = "";
function render() {
  const state = [
    x,
    y,
    profile,
    topWrench,
    won,
    keyTravel,
    keyDrag?.id,
    revealDelay,
    entry?.stuck,
    way.name,
    traces.size || captions.length ? effectTime : 0,
    transparency,
    pickForce(),
    resistance,
    selected,
    angle,
    shownAngle,
    tension,
    ...pins.flatMap((p) => [p.x, p.lift, p.state, p.target, p.gap, p.type, p.dropped > 0]),
  ].join();
  if (state === drawn) return;
  drawn = state;
  if (level === 0) {
    $("pressure").value = pickForce() / maxForce;
    $("resistance").value = resistance;
  }
  ctx.clearRect(0, 0, 1100, 460);
  if (transparency && !tutorial) showParameters();
  $("range").textContent = "Plug " + (transparency || won ? angle : shownAngle).toFixed(2) + "°";
  const front = ease(2900, 3200) - ease(6800, turnEnd);
  if (front === 1) {
    frontView();
    return;
  }
  ctx.save();
  ctx.globalAlpha = 1 - front;
  if (!transparency && (!won || revealDelay > 0)) {
    closedView();
    if (tutorial && !won) {
      const at = pins[selected].x;
      line([[at - 12, 240], [at, 252], [at + 12, 240]], mint, 5);
    }
    if (won) fadeInCutaway();
    drawCaptions();
    ctx.restore();
    return;
  }
  const zoom = ease(850, keyReady) - ease(keyReady, 2890);
  const scale = 1 - (1 - keyScale) * zoom;
  ctx.translate(keyLeft * zoom, 230 * (1 - scale));
  ctx.scale(scale, scale);
  cutaway();
  drawCaptions();
  ctx.restore();
  if (front > 0) {
    ctx.save();
    ctx.globalAlpha = front;
    frontView();
    ctx.restore();
  }
}
let last = performance.now();
function updateHints(now) {
  if (won || level !== 0) return;
  const stalled =
    held &&
    pins.some((p) => p.state === "free" && p.passed && !binding(p) && contact(p, y) >= p.target - 0.3);
  if (pins.every(p => p.state === "set")) {
    $("feedback").textContent = "Ease off the pick so the brass pins can clear the shear line";
    feedbackUntil = 0;
  } else if (touchingWalls.has("wrench") && !entry) {
    $("feedback").textContent = topWrench
      ? "Pick against top wrench · Try a deeper hook or switch to Bottom"
      : "Pick against bottom wrench · Raise the pick or switch to Top";
    feedbackUntil = 0;
  } else if (entry || touchingWalls.has("lip")) {
    $("feedback").textContent = entry
      ? entry.stuck
        ? "Hook caught on the ridge · Try a shallower pick"
        : fits() ? "Move over the lock to insert the pick" : "Move right to insert · Move up or down to angle"
      : fits(profile + 1)
        ? "Shaft against ward · Try a deeper hook or change depth"
        : "Shaft against ward · Change insertion depth";
    feedbackUntil = 0;
  } else if (now > feedbackUntil || stalled) {
    const jam = pins.find((p) => p.state === "over" || p.state === "false");
    let hint = "";
    if (jam?.state === "over") hint = "Overset · Lower the pick and ease tension gradually";
    else if (jam) hint = catchHint(jam);
    else if (stalled) hint = "Pin unloaded · Hold and gently raise tension";
    else if (!pins.some(binding)) hint = "Increase tension to bind";
    else if (resistance > 0 && resistance === pickForce() / maxForce)
      hint = "Resistance · Check the pin before pressing harder";
    if ($("feedback").textContent !== hint) $("feedback").textContent = hint;
  }
}
function frame(now) {
  const frameStart = last;
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!modal.open) {
    if (running && !won) elapsed += now - frameStart;
    // Discard floating-point remnants after whole physics steps. They
    // are too small to advance the pick but can overwrite contact feedback.
    while (dt > 1e-10) {
      const t = Math.min(dt, 1 / 180);
      step(t);
      shownAngle += (angle - shownAngle) * (1 - Math.exp(-22 * t));
      if (Math.abs(angle - shownAngle) < 0.001) shownAngle = angle;
      dt -= t;
    }
    if (tutorial) guide();
    else updateHints(now);
    if ($("time").textContent !== format(elapsed)) $("time").textContent = format(elapsed);
    render();
  }
  requestAnimationFrame(frame);
}
generate();
requestAnimationFrame(frame);
