# Pinpoint

Pinpoint is a client-side pin tumbler game. Open `index.html` in a modern browser or serve this directory with `python3 -m http.server 8000`. There is no build step or runtime dependency. Use the in-game Help for controls and Transparency mode to inspect live pin data.

## Controls

Move horizontally to insert the pick and vertically to aim. Click briefly to probe a pin with a light, automatic lift. For a sustained lift, press the left button to lock your aim. Drag down to raise the tip and up to ease off. Hold still to let the pin settle. If it stops short, drag farther down or ease tension with S. Release at the set click. W raises tension. The wrench starts at 50%. Tap W/S or ↑/↓ for 2% steps, hold to repeat, or click the gauge to ramp to a value. Increase **Drag sensitivity** for shorter strokes.

## Tutorial

Choose **Start tutorial** to pause your current lock. Each mission uses the same physics as a regular lock.

1. **Probe and set.** Quick-click the first pin before and after setting it. Compare the low knock with the double chime. Learn how tension makes a pin bind, then set the last pin by feel.
2. **Spools.** Watch the plug turn partway into a false set. As you lift the spool, look for counter-rotation on the dial. Increase pick pressure gradually or ease tension slightly to let the shoulder pass.
3. **Serrations.** Distinguish the clicks of individual grooves from the final set. Try easing tension while maintaining lift.
4. **Wrench placement.** Use the shallow hook to compare top of keyway (TOK) and bottom of keyway (BOK) tension. Try Bottom for the high first pin. At the rear pin, an orange marker shows when the shaft pushes on pin 2. Repeat the lift with Top and watch the marker stay green.
5. **Shallow hook.** The short tip slips through a narrow keyway that blocks both taller hooks.
6. **Medium hook.** Compare lifts on a high front pin. Medium reaches past the wrench and still fits through the stepped entrance.
7. **Deep hook.** Try reaching the rear pin with Shallow or Medium. This practice lock limits pin 2’s travel to the shear line, so the shaft stops before pin 3 can set. Deep keeps the shaft low enough to clear pin 2.
8. **Overset recovery.** Start with pin 1 set and pin 2 wedged across the shear line. Ease tension one step at a time until pin 2 drops. Check whether pin 1 stayed set, then finish the lock.
9. **Covered lock.** Combine standard, spool and serrated pins by feel. The cutaway stays hidden until you open the lock, even when you request a hint. Once the key appears, drag it all the way to the right to see the lock turn.

Choose **Hint** for extra guidance, or wait ten seconds on a step. **Set pin** skips a difficult lift. Tool lessons offer shortcuts to switch wrench positions and hook depths.

Use the arrows beside the mission number to move forward or back at any time. Each visit starts the selected mission from the beginning. Reset restarts the current mission. **End tutorial** returns to the original lock and timer. Practice solves stay out of History.

## Development and verification

- `index.html` defines the canvas, controls, inspector and modal shell.
- `style.css` handles layout, responsive controls and history presentation.
- `game.js` owns the simulation, seeded generator, input, Canvas 2D rendering, Web Audio cues, help and local history.
- `physics.test.cjs` runs the game with DOM stubs in Node.js. Use a recent Node release with support for `findLastIndex`.

Run both commands after changing the physics or generator.

```sh
node physics.test.cjs
node physics.test.cjs --simulate 500
```

The first command runs regression assertions. The second tries 500 deterministic seeds per difficulty with security pins enabled and 500 with them disabled (3,000 total) and reports solves by difficulty, keyway and first cut. Load an unresolved seed via the seed button to investigate. The sweep runs only in Node.

The solver picks the deepest fitting hook, tries both wrench positions at several tensions, prioritizes high-load pins and adjusts pressure and torque around catches. It advances the game's actual step function but has access to hidden state, can change tension instantly and releases promptly. It does not search every approach angle, hook, binding order or recovery. A miss merits investigation. A high solve rate estimates coverage of that strategy, without guaranteeing solvability or measuring human difficulty.

For UI changes, check the normal and transparent views, muted captions, dragging and reversing during a lift, meter visibility, Help expansion, reset and History in a browser. The Node stubs do not exercise browser layout or audio.

## Simulation model

Coordinates increase downward. Pin lift is positive upward. Plug angles are in degrees. Forces, torque, stiffness and spring constants use game units. The model approximates tactile feedback using visual motion and sound.

### Generation and repeatability

`generate` uses E, M or H seed prefixes for Easy, Medium or High. Independent random streams control plug drag, keyway and exceptional first cuts so those choices do not shift the main stream of chamber parameters. A seed reproduces a lock within the same generator version.

Security pins are enabled by default. A trailing `-N` selects standard drivers only. Click the seed to copy it or load a code. Close with × or Escape to keep playing the current lock. Load in History starts a fresh attempt with the recorded seed. Both loading paths restore the difficulty and security setting. Changing the checkbox generates a new lock.

| Difficulty | Chambers | Security drivers when enabled | Contact fade | Pressure and resistance meters |
| --- | ---: | ---: | ---: | --- |
| Easy | 5 | 1–2 | 2.8 s | Visible |
| Medium | 6 | 3–4 | 2.3 s | Hidden |
| High | 6 | 5–6 | 2.0 s | Hidden |

The pin counter appears on Easy, in the tutorial and in transparency mode. Contact traces fade linearly after the last contact. Drag sensitivity, shaft flex and tension gauge remain available at every level. Medium and High have tighter machining tolerances. Medium adds 16 force units of preload to the deepest cut. High varies spring strength and adds 30 force units of preload to the stiffest full-travel stack. A direct lift there requires more than 32 force units. On Medium and High, respectively, 10% and 25% of seeds draw a special standard first pin. Of those draws, 60% need zero lift and the rest need 2–6 units. Zero-lift pins can set when the plug reaches their contact angle with the key pin at rest. The shaft can still overset them.

### Physics loop

`frame` caps elapsed simulation time at 100 ms and divides it into steps of at most 1/180 second. `step` advances the wrench, solves the plug, resolves releases, moves the hook, integrates the pins and checks for opening. Rendering smooths the dial separately.

1. **Plug and binding.** Each 2% step adds one unit of wrench torque, up to 50 units at 100%. Each chamber has a contact angle derived from offset and diameter error. Beyond its stop, load grows with stiffness times angular overlap. `equilibrium` bisects the 0–8° range to balance wrench torque against plug drag, rotation, pin loads and spool counter-torque. Multiple pins can bind. Setting or dropping a pin redistributes load.
2. **Pick geometry.** `surface` models a straight shaft and curved hook. `contact` samples the shaft and tip against the rounded pin outline. Wards, wrench placement and blade depth constrain tilt and insertion. Shaft contact can lift earlier pins. The model uses a side projection of the keyway.
3. **Pressure.** Downward pointer travel is scaled by sensitivity. After a 3-unit dead zone, each unit of tip rise takes up 0.6 units of handle travel. The remaining travel divided by 120 and clamped to 0–1 gives deflection `b`. Applied force is `38b + 30b²`. A stationary handle unloads as the tip rises. If a free stack pushes harder than the pick, the spring lowers the tip until the forces balance or the pick returns to its resting angle. The largest opposing contact after leverage adjustment limits motion. This approximates simultaneous contacts. Lift speed decreases with the square root of the remaining force fraction and reaches zero at a stall. The two Easy meters show applied and resisted force relative to the maximum of 68. A stalled lift against a pin or upper travel stop bears the applied force. The exposed shaft uses a cubic curve and a square-root response to exaggerate small deflections. The handle follows the tangent at the ferrule. The rendered curve leaves the internal collision geometry unchanged.
4. **Spring and shear.** Free stacks return under a lift-dependent spring force. A set driver stays above shear while the key pin falls under gravity. Re-lifting it encounters little resistance until the seam. A trial torque solve estimates available grip there. Slower travel near shear gives time to release. The lock opens only when every driver is set and every brass key pin is at or below the shear line. If the shaft temporarily pushes a set key pin too high, the simulation checks again as it falls. Easy provides more resistance to pushing through than High.
5. **Oversets and drops.** A key pin can wedge when friction overcomes spring force and it travels past shear by more than 6 units on Easy, 4.5 on Medium or 3 on High. The game checks for wedging as the pick lifts the pin or holds it steady, including when tension increases. A falling pin cannot wedge again in midair. Grip depends on overlap, side load and friction. Releasing the pick and easing tension lets individual pins fall. A set driver drops when the plug retreats past its retention angle.
6. **Security drivers.** A spool waist allows extra plug travel. Pressure against its shoulder builds restoring torque. The ceiling scales with the square of the force remaining after spring resistance, adjusted for friction. Easing wrench tension lets a lighter lift clear the shoulder. Clearing the shoulder can drop other pins. Serrations have up to three grooves with a catch threshold determined by drag, chamber gap, friction and spring strength. On Medium and especially High, the grooves catch at lower tension and excess pressure makes them grip more strongly. Contact transitions remain discrete even though resistance and torque vary continuously.

### Feedback and persistence

Easy adds diagnostic probe sounds and hints. Medium and High suppress all picking hints below the lock, including pin, insertion, ward and wrench messages. High shares some impact sounds between different events. Muted play displays sound captions. Transparency mode independently exposes the cutaway, progress and pin parameters.

`tryUnlock` prepends an entry to the JSON array in `localStorage.pinpoint`. The `usedTransparency` flag starts from the view active at reset and stays true if the view is enabled before opening. History dims and labels flagged solves. Older records lack this information and remain unmarked. Storage is local to the browser and origin.
