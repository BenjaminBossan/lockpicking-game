// Run with node physics.test.cjs. Exercise the game without drawing frames.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const elements = {};
function element() {
  return {
    style: {},
    children: Array.from({ length: 5 }, () => ({ classList: { toggle() {} } })),
    classList: { toggle() {} },
    append() {},
    setAttribute() {},
    setPointerCapture() {},
    getBoundingClientRect() {
      return { left: 20, top: 10, width: 550, height: 230 };
    },
    previousElementSibling: { style: {} },
    getContext() {
      return { scale() {}, fillRect() {} };
    },
  };
}
const context = {
  document: {
    body: element(),
    createElement: element,
    getElementById: (id) => (elements[id] ??= element()),
    querySelectorAll: () => [],
  },
  window: { addEventListener() {} },
  requestAnimationFrame() {},
  performance,
  localStorage: {},
  assert,
};
function liftPressure(pin) {
  if (pin.state === "false" && pin.type === "Serrated") return pin.preload ? 4 : 3;
  return pin.preload || pin.state === "false" ? 5 : 4;
}
function releaseTension(pin) {
  if (pin.type === "Serrated") return Math.ceil(grooveTorque(pin)) - 1;
  return pin.preload ? Math.ceil(plugFriction + pin.gap + 3) : 28;
}
async function exercise() {
  const advance = (n) => {
    while (n--) step(1 / 180);
  };
  for (const [difficulty, prefix] of [..."EMH"].entries()) {
    $("difficulty").selectedIndex = difficulty;
    for (const suffix of ["", "-N"]) {
      generate(prefix + "-1" + suffix);
      assert.equal($("security").checked, !suffix);
      assert.equal($("loadMeter").hidden, difficulty === 2);
      assert.equal($("progress").hidden, difficulty !== 0);
      assert.equal($("count").textContent, "0 / " + pins.length + " pins set");
      $("transparency").onclick();
      assert.equal($("progress").hidden, false);
      $("transparency").onclick();
      assert.equal($("progress").hidden, difficulty !== 0);
      assert.equal(traceLifetime, [2.8, 2.3, 2][difficulty]);
      const count = pins.filter((p) => p.type !== "Standard").length;
      const minimum = 1 + difficulty * 2;
      assert.ok(suffix ? count === 0 : count === minimum || count === minimum + 1);
    }
    for (const wall of ["lip", "wrench", "entry"]) {
      reset();
      if (wall === "entry") withdrawPick();
      else touchingWalls.add(wall);
      updateHints(performance.now());
      assert.equal(Boolean($("feedback").textContent), difficulty === 0, prefix + " " + wall);
    }
  }
  // A shallow hook under the rear pin also lifts pins with its shaft.
  $("difficulty").selectedIndex = 2;
  generate("H-4");
  muted = true;
  canvas.onpointerdown({ clientX: 200, clientY: 130, pointerId: 1 });
  const lockedAim = [x, aim];
  const drag = (clientY) => move({ clientX: 400, clientY });
  drag(110);
  assert.equal(pressure, 3);
  drag(105);
  assert.equal(pressure, 4);
  drag(10);
  assert.equal(pressure, 5);
  drag(34);
  assert.equal(pressure, 4);
  drag(54);
  window.onkeydown({ key: "2", target: canvas });
  drag(60);
  assert.equal(pressure, 2);
  drag(160);
  assert.equal(pressure, 1);
  assert.deepEqual([x, aim], lockedAim);
  window.onpointerup();
  reset();
  pips[49].onclick();
  window.onpointerup();
  assert.equal(tension, 25);
  for (let target of [100, 2]) {
    pips[target / 2 - 1].onclick();
    const dir = Math.sign(target - tension);
    for (let i = 0; i < 180 && tension !== target; i++) {
      const before = tension;
      advance(1);
      assert.ok(tension === before || tension === before + dir);
    }
    advance(5);
    assert.equal(tension, target);
  }
  pips[49].onclick();
  advance(5);
  start(-1);
  window.onpointerup();
  const manual = tension;
  advance(30);
  assert.equal(tension, manual);
  pips[0].onclick();
  reset();
  advance(5);
  assert.equal(tension, 25);
  assert.equal($("percent").textContent, "25%");
  assert.equal(way.name, "Open");
  x = pins[0].x;
  y = lowerLimit();
  wallContacts();
  assert.ok(touchingWalls.has("floor"));
  assert.ok(surface(limitCache.at, y) + 9.5 > keywayBottom - 0.01);
  y = upperLimit();
  const topLift = contact(pins[0], y);
  assert.ok(topLift < 41, "the shallow hook cannot reach the highest first cut head-on");
  wallContacts();
  assert.ok(touchingWalls.has("wrench"));
  profile = 1;
  assert.ok(contact(pins[0], upperLimit()) > topLift, "a deeper hook clears the top wrench");
  profile = 0;
  tension = 36;
  held = true;
  $("bottom").onclick();
  assert.ok(!held && entry && x < 245);
  assert.equal(tension, 36);
  move({ clientX: 20 + pins[0].x / 2, clientY: 180 });
  y = lowerLimit();
  wallContacts();
  assert.equal(limitCache.wall, "wrench");
  assert.ok(contact(pins[0], upperLimit()) > topLift, "bottom frees the first pin");
  profile = 2;
  x = pins[5].x;
  assert.ok(lowerLimit() >= restTip(), "bottom leaves room to lower a deep pick at the rear");
  profile = 0;
  $("top").onclick();
  assert.ok(entry && x < 245);
  move({ clientX: 190, clientY: 165 });
  assert.ok(!entry && x > 245);
  reset();
  // Push past the preloaded spring to test shaft contact along the pick.
  selectPressure(4);
  x = pins[5].x;
  held = true;
  advance(120);
  assert.deepEqual(
    captions.filter((c) => c.kind.startsWith("probe")).map((c) => c.at),
    [],
    "no diagnostic probes on High",
  );
  advance(480);
  for (const p of pins.slice(2)) {
    assert.equal(p.touching, true);
    assert.ok(Math.abs(traces.get(p).at - p.x) < 3);
  }
  held = false;
  x = 266;
  advance(120);
  assert.ok(traces.has(pins[5]));
  advance(540);
  assert.equal(traces.size, 0);

  reset();
  tension = 40; // Start above the spool release range to catch a false set.
  x = pins[1].x;
  held = true;
  advance(180);
  assert.equal(pins[1].state, "false");
  assert.ok(captions.some((c) => c.kind === "catch" && c.at === x));
  assert.equal($("feedback").textContent, "");
  assert.equal(captions.filter((c) => c.kind === "probeUnset").length, 0);
  tension = 28;
  advance(400);
  assert.ok(resistance > 0);
  assert.equal(pins[1].state, "false", "waiting cannot substitute for force");
  window.onkeydown({ key: "5", target: canvas });
  assert.equal(pressure, 5);
  for (let n = 0; n < 300 && pins[1].state !== "set"; n++) advance(1);
  assert.equal(pins[1].state, "set");
  assert.ok(!captions.some((c) => c.kind.startsWith("probe")), "fresh set replaces the probe");
  held = false;
  selectPressure(1);
  advance(240);
  held = true;
  advance(30);
  assert.equal(captions.filter((c) => c.kind === "probeSet").length, 0);
  assert.equal(pins[1].state, "set");
  held = false;
  tension = 0;
  advance(240);
  held = true;
  advance(30);
  assert.ok(
    !captions.some((c) => c.kind === "probeUnset"),
    "dropping a pin does not enable diagnostics",
  );
  reset();
  tension = 90;
  x = pins.find(binding).x;
  held = true;
  advance(100);
  assert.ok(pins.find(binding).lift < 1);
  assert.ok(traces.has(pins.find(binding)), "a jammed pin is still in contact");
  reset();
  held = true;
  x = 793.5;
  selectPressure(5);
  advance(240);
  assert.ok(touchingWalls.has("back") && touchingWalls.has("roof"));
  assert.equal(resistance, 1);
  held = false;
  advance(1);
  assert.equal(resistance, 0);
  // Fractional frame times must not produce phantom stops during free
  // travel or intermittent loss of pressure at the same pin limit.
  const draw = render;
  render = () => {};
  for (const hz of [60, 90, 120, 144]) {
    reset();
    last = 0;
    x = pins[2].x;
    held = true;
    selectPressure(5);
    for (let i = 1; i <= 2 * hz; i++) {
      frame((i * 1000) / hz);
      if (i < hz / 4) assert.ok(resistance < 1, "moving freely at " + hz + " Hz");
      if (i > hz * 1.5) assert.equal(resistance, 1, "steady stop at " + hz + " Hz");
    }
  }
  render = draw;
  // Narrow lips reject both tall hooks, even when changing picks in place.
  generate("H-2");
  assert.equal(way.name, "Narrow");
  assert.deepEqual(
    depths.map((_, i) => fits(i)),
    [true, false, false],
  );
  profile = 2;
  positionPick();
  advance(5);
  assert.ok(x < 245);
  assert.equal(touchingWalls.has("entry"), false);
  for (const [code, hook] of [
    ["H-2", 1],
    ["H-2", 2],
    ["H-43", 2],
  ]) {
    profile = hook;
    generate(code);
    const start = x;
    entry.target = 300;
    entry.aim = 1;
    advance(100);
    assert.ok(x > start && x > 245 && x < pins[0].x - reach);
    assert.ok(entry.stuck && touchingWalls.has("entry"));
    assert.ok(captions.some((c) => c.kind === "rub"));
    const stop = x,
      height = y;
    held = true;
    advance(100);
    assert.ok(y < height && x > stop, "angling the hook lets it enter farther");
    assert.ok(entry.stuck);
    for (let i = 0; i < 39; i += 0.25) {
      const dy = Math.max(0, way.bottom - surface(x - i, y) - 4);
      assert.ok(Math.hypot(Math.max(0, 245 - x + i), dy) >= 5.5 - 1e-6);
    }
    held = false;
    entry.target = 165;
    advance(100);
    assert.equal(x, 165);
    assert.ok(!entry.stuck && !touchingWalls.has("entry"));
    assert.ok(pins.every((p) => !p.lift));
  }
  profile = 0;
  positionPick();
  assert.ok(x >= 245);
  generate("H-43");
  assert.equal(way.name, "Stepped");
  assert.deepEqual(
    depths.map((_, i) => fits(i)),
    [true, true, false],
  );
  x = pins[0].x;
  assert.ok(contact(pins[0], upperLimit()) < pins[0].target);
  profile = 1;
  positionPick();
  assert.ok(contact(pins[0], upperLimit()) >= pins[0].target);
  // Two pins held by the same plug should release independently.
  $("difficulty").selectedIndex = 0;
  profile = 2;
  generate("E-1-N");
  x = pins[0].x;
  held = true;
  advance(40);
  assert.ok(captions.some((c) => c.kind === "probeUnset" && c.at === x));
  reset();
  pressureButtons[4].onclick();
  assert.equal(pressure, 5);
  tension = 60;
  for (const p of pins.slice(0, 2)) {
    x = p.x;
    held = true;
    advance(400);
    held = false;
    advance(110);
  }
  assert.equal(pins[0].state, "over");
  assert.equal(pins[1].state, "over");
  tension = 40;
  advance(120);
  assert.equal(pins[0].state, "over");
  assert.equal(pins[1].state, "free");
  assert.equal(pins[1].lift, 0);
  assert.equal(captions.filter((c) => c.kind === "drop").length, 1);
  tension = 24;
  advance(120);
  assert.equal(pins[0].state, "free");
  assert.equal(pins[0].lift, 0);
  // On a narrow keyway, a momentary shaft lift at light tension
  // should not wedge an earlier pin without enough contact pressure.
  $("difficulty").selectedIndex = 1;
  profile = 0;
  generate("M-8");
  message("Pin 1 set · Release");
  assert.equal($("feedback").textContent, "");
  assert.equal(pressure, 3);
  $("transparency").onclick();
  $("transparency").onclick();
  assert.ok(!transparency && usedTransparency);
  tension = 24;
  for (const p of [...pins].sort((a, b) => a.gap - b.gap)) {
    x = p.x;
    held = true;
    for (let n = 0; n < 620 && p.state !== "set"; n++) {
      selectPressure(liftPressure(p));
      if (p.state === "false") tension = Math.min(tension, releaseTension(p));
      advance(1);
    }
    held = false;
    advance(75);
    assert.equal(p.state, "set");
  }
  assert.ok(won);
  assert.ok(!captions.some((c) => c.kind.startsWith("probe")));
  assert.equal(records[0].usedTransparency, true);
  reset();
  assert.equal(usedTransparency, false);
  $("difficulty").selectedIndex = 2;
  generate("H-SIM58");
  assert.ok(pins[0].target > 0 && pins[0].target < 10);
  generate("H-SIM97");
  assert.equal(pins[0].target, 0);
  for (const p of pins.slice(1)) p.gap = 7;
  tension = 100;
  advance(2);
  assert.equal(pins[0].state, "set", "zero-lift key pin sets without a lift");
  tension = 0;
  advance(2);
  assert.equal(pins[0].state, "free");
  // On both reported locks, a direct pressure-3 lift must stall even
  // after easing tension.
  for (const code of ["H-LEZENN", "H-3F2W50"]) {
    generate(code);
    profile = depths.findLastIndex((_, i) => fits(i));
    reset();
    const stiff = pins.find((p) => p.preload);
    x = stiff.x;
    held = true;
    advance(180);
    tension = Math.ceil(plugFriction + stiff.gap + 2);
    advance(180);
    assert.ok(stiff.touching && stiff.lift < 1, code);
    selectPressure(4);
    advance(180);
    assert.ok(stiff.lift > 1, code);

    // Isolate a serration. With the same wrench tension, relaxing the
    // pick should let the lip slide past instead of digging in.
    reset();
    const serrated = pins.find((p) => p.type === "Serrated" && !p.preload);
    for (const p of pins) {
      if (p !== serrated) {
        p.state = "set";
        p.retention = 0;
      }
    }
    x = serrated.x;
    held = true;
    tension = Math.ceil(plugFriction + serrated.gap + 1.5);
    selectPressure(5);
    advance(180);
    assert.equal(serrated.state, "false", code);
    selectPressure(3);
    advance(180);
    assert.equal(serrated.state, "set", code);
  }
  let counterRotation = false,
    dropped = false,
    shared = false;
  for (const code of ["E-0", "M-71", "H-1", "H-3", "H-4", "H-21", "H-43", "H-2", "H-LEZENN", "H-3F2W50", "H-SIM58"]) {
    $("difficulty").selectedIndex = "EMH".indexOf(code[0]);
    generate(code);
    profile = depths.findLastIndex((_, i) => fits(i));
    reset();
    const initial = JSON.stringify(pins);
    generate(code);
    assert.equal(JSON.stringify(pins), initial);
    const loads = pins.filter(binding).length;
    tension = 60;
    advance(2);
    if (pins.filter(binding).length > loads) shared = true;
    reset();
    // Try left to right, then prioritize stronger contacts if progress stalls.
    for (let i = 0; i < 18 && !won; i++) {
      tension = 40;
      advance(2);
      const options = pins.filter(binding);
      if (i > 8) options.sort((a, b) => b.load - a.load);
      const p = options[0];
      assert.ok(p, code);
      x = p.x;
      held = true;
      const before = pins.filter((q) => q.state === "set");
      for (let j = 0; j < 620 && p.state !== "set"; j++) {
        selectPressure(liftPressure(p));
        if (p.state === "false") tension = releaseTension(p);
        else if (p.passed && p.lift > p.target - 0.3 && !binding(p)) tension = Math.min(60, tension + 1);
        const previous = angle;
        advance(1);
        if (p.pressure > 0 && angle < previous) counterRotation = true;
      }
      held = false;
      advance(75);
      if (p.type === "Spool" && before.some((q) => q.state !== "set")) dropped = true;
    }
    assert.ok(won, code);
    const edge = blade();
    assert.equal(edge[2][0] - edge[1][0], edge[2][1] - edge[1][1], "first cut slope");
    assert.ok(
      captions.some((c) => c.kind === "win"),
      "unlock cue accompanies the final pin",
    );
    const startOpacity = coverOpacity();
    advance(90);
    const middleOpacity = coverOpacity();
    advance(90);
    assert.ok(startOpacity > middleOpacity && middleOpacity > coverOpacity());
    assert.ok(revealDelay > 0);
    assert.equal(won, 1, "hold the final pin before starting the animation");
    advance(90);
    advance(460);
    assert.equal(revealDelay, 0);
    assert.equal(coverOpacity(), 0);
    assert.ok(waitingForKey());
    canvas.onpointerdown({ button: 0, pointerId: 7, clientX: 320, clientY: 50 });
    assert.equal(keyDrag, null, "clicking the housing leaves the key in place");
    advance(600);
    assert.ok(waitingForKey());
    assert.equal(angle, 0);
    const pointer = (travel) => ({
      button: 0,
      pointerId: 7,
      clientX: 20 + (keyLeft + (120 - keyStroke + travel) * keyScale) / 2,
      clientY: 10 + (230 + (328 - 230) * keyScale) / 2,
    });
    canvas.onpointerdown(pointer(0));
    canvas.onpointermove(pointer(350));
    assert.ok(pins.some((p) => p.lift > 0));
    canvas.onpointermove(pointer(0));
    assert.ok(pins.every((p) => p.lift === 0));
    canvas.onpointermove(pointer(280));
    window.onpointerup(pointer(280));
    advance(400);
    assert.ok(Math.abs(keyTravel - 280) < 0.01);
    assert.equal(angle, 0);
    canvas.onpointerdown(pointer(280));
    canvas.onpointermove(pointer(keyStroke + 5));
    assert.ok(!waitingForKey());
    for (const p of pins) assert.equal(p.lift, p.target);
    advance(500);
    assert.equal(angle, 90);
    assert.equal(tension, 0);
    advance(400);
    assert.equal(angle, 0);
    assert.equal($("replay").hidden, false);
    $("replay").onclick();
    advance(400);
    assert.equal(angle, 90, "replay turns the seated key");
  }
  // Play the guided locks with normal lifts, including both security drivers.
  $("difficulty").selectedIndex = 2;
  generate("H-4");
  const original = pins;
  const historySize = records.length;
  elapsed = 1234;
  $("tutorial").onclick();
  assert.ok($("prevMission").disabled);
  assert.equal($("nextMission").disabled, false);
  $("assist").onclick();
  $("assist").onclick();
  assert.equal(pins[0].state, "set");
  for (let i = 2; i <= 4; i++) {
    $("nextMission").onclick();
    assert.equal(tutorial.mission, i);
    assert.ok(entry);
    assert.equal(transparency, i !== 4);
  }
  assert.ok($("nextMission").disabled);
  assert.equal($("prevMission").disabled, false);
  for (let i = 0; i < 4; i++) $("assist").onclick();
  assert.ok(won);
  for (let i = 3; i >= 1; i--) {
    $("prevMission").onclick();
    assert.equal(tutorial.mission, i);
    assert.ok(!won && transparency);
    assert.ok(pins.every((p) => p.state === "free"));
  }
  assert.equal(tension, 0);
  assert.ok(entry);
  $("assist").onclick();
  function liftPin(i) {
    x = pins[i].x;
    held = true;
    advance(180);
    guide();
    held = false;
    advance(100);
    guide();
  }
  // At the travel stop, increasing tension alone can trap a supported key pin.
  const raised = pins[0];
  x = raised.x - 8;
  selectPressure(2);
  held = true;
  advance(360);
  assert.ok(raised.lift > raised.target + 6);
  assert.equal(raised.state, "free");
  const height = raised.lift;
  for (let i = 0; i < 100; i++) {
    adjust(1);
    advance(9);
  }
  assert.equal(raised.lift, height);
  assert.ok(canWedge(raised));
  assert.equal(raised.state, "over");
  held = false;
  advance(100);
  assert.equal(raised.lift, height);
  assert.equal(raised.state, "over");
  adjust(-100);
  advance(2);
  assert.equal(raised.state, "free");
  assert.ok(raised.lift < height && raised.lift > raised.target + 6);
  // Restoring torque after the pin starts falling must not catch it in midair.
  adjust(100);
  advance(100);
  assert.equal(raised.state, "free");
  assert.equal(raised.lift, 0);
  // The earlier chambers carry all the torque, even at full tension.
  startMission(1);
  $("assist").onclick();
  const unloaded = pins[2];
  x = unloaded.x;
  held = true;
  advance(360);
  assert.ok(unloaded.lift > unloaded.target + 6);
  adjust(100);
  advance(90);
  assert.equal(unloaded.load, 0);
  assert.equal(unloaded.state, "free");
  held = false;
  advance(100);
  assert.equal(unloaded.lift, 0);
  // Clear each practice spool by easing the wrench without lifting harder.
  for (const mission of [2, 3, 4]) {
    startMission(mission);
    $("assist").onclick();
    const i = pins.findIndex((pin) => pin.type === "Spool");
    if (i) liftPin(0);
    const pin = pins[i];
    x = pin.x;
    held = true;
    advance(360);
    guide();
    assert.equal(pin.state, "false");
    assert.match($("instruction").textContent, /22%/);
    const caughtAngle = angle;
    while (tension > 22) {
      adjust(-1);
      advance(8);
      guide();
    }
    assert.ok(angle < caughtAngle);
    advance(180);
    assert.equal(pressure, 3);
    assert.equal(pin.state, "set");
    held = false;
    advance(100);
    guide();
    if (i) assert.equal(pins[0].state, "set");
    if (mission > 2) {
      assert.equal($("assist").textContent, "Use 30% tension");
      $("assist").onclick();
      assert.equal(tension, 30);
      liftPin(i + 1);
      assert.equal(pins[i + 1].state, "false");
    }
  }
  startMission(1);
  $("assist").onclick();
  liftPin(0);
  assert.equal(tutorial.action, "tension");
  $("assist").onclick();
  liftPin(0);
  liftPin(1);
  assert.equal(selected, 2);
  assert.equal(transparency, false);
  advance(1810);
  guide();
  assert.equal(transparency, true);
  liftPin(2);
  assert.ok(won);
  $("assist").onclick();
  assert.equal(tutorial.mission, 2);
  $("assist").onclick();
  liftPin(0);
  liftPin(1);
  assert.equal(pins[1].state, "false");
  selectPressure(4);
  liftPin(1);
  assert.equal(pins[1].state, "set");
  selectPressure(3);
  liftPin(2);
  assert.ok(won);
  $("reset").onclick();
  assert.ok(entry);
  for (let i = 0; i < 4; i++) $("assist").onclick();
  assert.ok(won);
  $("assist").onclick();
  assert.equal(tutorial.mission, 3);
  assert.equal($("lockName").textContent, "Mission 3 / 4");
  $("assist").onclick();
  liftPin(0);
  assert.equal(pins[0].state, "false");
  assert.match($("instruction").textContent, /pin 1/);
  selectPressure(4);
  liftPin(0);
  assert.equal(pins[0].state, "set");
  selectPressure(3);
  assert.equal(pins[1].type, "Serrated");
  x = pins[1].x;
  held = true;
  advance(180);
  guide();
  assert.equal(pins[1].state, "false");
  assert.equal(pins[1].passed, 1);
  assert.equal(tutorial.action, "tension");
  while (tension > 25) {
    adjust(-1);
    advance(5);
    guide();
  }
  advance(180);
  assert.equal(pins[1].passed, 3);
  assert.equal(pins[1].state, "set");
  held = false;
  advance(100);
  liftPin(2);
  assert.ok(won);
  assert.equal($("assist").textContent, "Next mission");
  // The touch-friendly tension assist also works after releasing the pick.
  $("reset").onclick();
  $("assist").onclick();
  $("assist").onclick();
  liftPin(1);
  assert.equal(pins[1].state, "false");
  $("hint").onclick();
  $("assist").onclick();
  assert.equal(tension, 25);
  liftPin(1);
  assert.equal(pins[1].state, "set");
  $("assist").onclick();
  $("assist").onclick();
  assert.equal(tutorial.mission, 4);
  assert.equal(transparency, false);
  $("assist").onclick();
  $("hint").onclick();
  assert.equal(transparency, false);
  assert.match($("instruction").textContent, /arrow/);
  liftPin(0);
  assert.equal(pins[0].state, "set");
  liftPin(1);
  assert.equal(pins[1].state, "false");
  advance(1810);
  guide();
  assert.ok(tutorial.help);
  assert.equal(transparency, false);
  selectPressure(4);
  liftPin(1);
  assert.equal(pins[1].state, "set");
  selectPressure(3);
  liftPin(2);
  assert.equal(pins[2].state, "false");
  assert.match($("instruction").textContent, /pin 3/);
  $("assist").onclick();
  liftPin(2);
  assert.ok(won);
  advance(720);
  assert.equal(transparency, false);
  assert.equal(revealDelay, revealDuration);
  assert.equal($("assist").textContent, "Finish tutorial");
  $("assist").onclick();
  assert.equal(tutorial, null);
  assert.ok($("prevMission").hidden && $("nextMission").hidden);
  assert.equal(records.length, historySize);
  assert.equal(pins, original);
  assert.equal(level, 2);
  assert.equal(elapsed, 1234);
  assert.ok(shared, "extra torque should engage additional pins");
  assert.ok(counterRotation, "spool pressure should turn the plug back");
  assert.ok(dropped, "clearing a spool should sometimes release a set pin");

  const primary = {};
  modal.showModal = () => { modal.open = true; };
  modal.close = () => { modal.open = false; };
  modal.querySelector = (selector) => {
    assert.equal(selector, "button.primary");
    return primary;
  };
  const replay = { dataset: { seed: "M-DEMO-N" } };
  records = [{ seed: replay.dataset.seed, number: 7, difficulty: "Medium", elapsed: 900, date: 0 }];
  modal.querySelectorAll = () => [replay];
  startTutorial();
  assert.equal($("progress").hidden, false);
  $("historyBtn").onclick();
  assert.match($("content").innerHTML, /data-seed="M-DEMO-N"/);
  replay.onclick();
  assert.equal(tutorial, null);
  assert.equal(seed, "M-DEMO-N");
  assert.equal(level, 1);
  assert.equal($("progress").hidden, true);
  assert.equal($("security").checked, false);
  assert.equal(elapsed, 0);
  assert.equal(records.length, 1);
  const input = $("code");
  input.select = input.focus = () => {};
  $("seed").onclick();
  assert.match($("content").innerHTML, /value="M-DEMO-N"/);
  input.value = "E-OTHER";
  const currentPins = pins;
  $("closeSeed").onclick();
  assert.equal(modal.open, false);
  assert.equal(seed, "M-DEMO-N");
  assert.equal(pins, currentPins);
  $("seed").onclick();
  input.value = seed;
  let copied;
  globalThis.navigator = { clipboard: { writeText: (value) => { copied = value; } } };
  await $("copySeed").onclick();
  assert.equal(copied, seed);
  assert.equal(modal.open, true);
  navigator.clipboard = undefined;
  await $("copySeed").onclick();
  assert.match($("error").textContent, /manually/);
  input.value = "h-lezenn";
  primary.onclick();
  assert.equal(seed, "H-LEZENN");
  assert.equal(level, 2);
  assert.ok($("security").checked && !modal.open);
}
function simulate(count) {
  muted = true;
  const results = {};
  const misses = [];
  function advance(n) {
    for (let i = 0; i < n && !won; i++) step(1 / 180);
  }
  for (const [difficulty, prefix] of [..."EMH"].entries()) {
    $("difficulty").selectedIndex = difficulty;
    for (let i = 0; i < count * 2; i++) {
      const standard = i >= count;
      const code = prefix + "-SIM" + (i % count) + (standard ? "-N" : "");
      topWrench = true;
      generate(code);
      const drivers = pins.filter((p) => p.type !== "Standard").length;
      const minimum = 1 + difficulty * 2;
      assert.ok(standard ? drivers === 0 : drivers === minimum || drivers === minimum + 1, code);
      profile = depths.findLastIndex((_, j) => fits(j));
      for (let attempt = 0; attempt < 10; attempt++) {
        topWrench = attempt % 2 === 0;
        seatWrench();
        reset();
        for (let turn = 0; turn < 18 && !won; turn++) {
          tension = attempt < 2 ? 35 : Math.ceil(plugFriction + (attempt < 4 ? 9 : 7));
          advance(2);
          const options = pins.filter(binding);
          if (attempt >= 2 && attempt < 8) options.sort((a, b) => b.load - a.load);
          if (!options.length) break;
          const pin = options[0];
          x = pin.x;
          held = true;
          for (let j = 0; j < 460 && pin.state !== "set"; j++) {
            // Retry difficult keyways with a firmer lift at low tension.
            // A catch under the shaft can also stop the tip.
            const caught = attempt >= 8 && pins.find((p) =>
              p.state === "false" && contact(p, y) >= p.lift - 0.2);
            if (caught) {
              pressure = liftPressure(caught);
              tension = releaseTension(caught);
            } else if (pin.state === "false") {
              pressure = liftPressure(pin);
              const release = releaseTension(pin);
              tension = attempt >= 6 ? Math.min(tension, release) : release;
            } else {
              pressure = attempt >= 6 ? 5 : liftPressure(pin);
            }
            if (!caught && pin.state !== "false" && pin.passed && !binding(pin) && pin.lift >= pin.target - 0.3)
              tension = Math.min(60, tension + 1);
            advance(1);
          }
          held = false;
          advance(72);
          if (pin.state !== "set" || pins.some((p) => p.state === "over")) break;
        }
        if (won) break;
      }
      for (const group of [standard ? prefix + "-N" : prefix, way.name, pins[0].target === 0 ? "zero" : pins[0].target < 10 ? "low" : "regular"]) {
        const row = results[group] ??= { solved: 0, tried: 0 };
        row.tried++;
        if (won) row.solved++;
      }
      if (!won) misses.push(code);
    }
  }
  console.table(results);
  if (misses.length) console.log("Unresolved seeds", misses.join(", "));
}

const game = fs.readFileSync(__dirname + "/game.js", "utf8") + "\n" + releaseTension.toString() + "\n" + liftPressure.toString();
if (process.argv[2] === "--simulate") {
  // Execute the local game with the same DOM stubs in the main Node realm
  // to avoid VM global lookup overhead during large seed sweeps.
  const count = Number(process.argv[3] || 100);
  assert.ok(Number.isSafeInteger(count) && count > 0);
  new Function(...Object.keys(context), "count", game + "\n(" + simulate.toString() + ")(count)")(
    ...Object.values(context), count,
  );
} else {
  vm.runInNewContext(game + "\n(" + exercise.toString() + ")()", context);
}
