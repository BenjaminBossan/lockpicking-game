# Pinpoint

Pinpoint is a client-side pin tumbler game. Open `index.html` in a modern browser or serve this directory with `python3 -m http.server 8000`. There is no build step or runtime dependency. Use the in-game Help for controls and Transparency mode to inspect live pin data.

## Tutorial

Choose **Start tutorial** to pause your current lock. The first three-pin lock introduces probing, tension and the shear line, then hides the cutaway for the last pin. The second introduces a spool catch. Keep lifting at pressure 3 and ease tension to 22%, or use pressure 4 at the starting tension. The third starts with a spool, then teaches you to ease tension and lift through the clicks of a serrated pin. The fourth combines a standard pin, a spool and a serrated pin. It stays covered even when you request a hint. Choose **Hint** for extra guidance, or wait ten seconds on a step. **Set pin** skips a difficult lift.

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

For UI changes, check the normal and transparent views, muted captions, number keys during a held lift, Help expansion, reset and History in a browser. The Node stubs do not exercise browser layout or audio.

## Simulation model

Coordinates increase downward. Pin lift is positive upward. Plug angles are in degrees. Forces, torque, stiffness and spring constants use game units. The model approximates tactile feedback using visual motion and sound.

### Generation and repeatability

`generate` uses E, M or H seed prefixes for Easy, Medium or High. Independent random streams control plug drag, keyway and exceptional first cuts so those choices do not shift the main stream of chamber parameters. A seed reproduces a lock within the same generator version.

Security pins are enabled by default. A trailing `-N` selects standard drivers only. Click the seed to copy it or load a code. Close with × or Escape to keep playing the current lock. Load in History starts a fresh attempt with the recorded seed. Both loading paths restore the difficulty and security setting. Changing the checkbox generates a new lock.

| Difficulty | Chambers | Security drivers when enabled | Contact fade | Resistance meter |
| --- | ---: | ---: | ---: | --- |
| Easy | 5 | 1–2 | 2.8 s | Visible |
| Medium | 6 | 3–4 | 2.3 s | Visible |
| High | 6 | 5–6 | 2.0 s | Hidden |

The pin counter appears on Easy, in the tutorial and in transparency mode. Contact traces fade linearly after the last contact. The pressure selector, shaft flex and tension gauge remain available at every level. Medium and High have tighter machining tolerances. Medium adds 16 force units of preload to the deepest cut. High varies spring strength and adds 30 force units of preload to the stiffest full-travel stack. A direct lift there requires at least pressure 4. On Medium and High, respectively, 10% and 25% of seeds draw a special standard first pin. Of those draws, 60% need zero lift and the rest need 2–6 units. Zero-lift pins can set when the plug reaches their contact angle with the key pin at rest. The shaft can still overset them.

### Physics loop

`frame` caps elapsed simulation time at 100 ms and divides it into steps of at most 1/180 second. `step` advances the wrench, solves the plug, resolves releases, moves the hook, integrates the pins and checks for opening. Rendering smooths the dial separately.

1. **Plug and binding.** Each chamber has a contact angle derived from offset and diameter error. Beyond its stop, load grows with stiffness times angular overlap. `equilibrium` bisects the 0–8° range to balance wrench torque against plug drag, rotation, pin loads and spool counter-torque. Multiple pins can bind. Setting or dropping a pin redistributes load.
2. **Pick geometry.** `surface` models a straight shaft and curved hook. `contact` samples the shaft and tip against the rounded pin outline. Wards, wrench placement and blade depth constrain tilt and insertion. Shaft contact can lift earlier pins. The model uses a side projection of the keyway.
3. **Pressure.** During a lift, vertical pointer movement changes pressure by one level per 24 CSS pixels while aim stays fixed. Number keys reset partial drag travel. Levels 1–5 supply 11, 19, 32, 48 or 68 force units. The largest opposing contact after leverage adjustment limits motion. This approximates simultaneous contacts. Lift speed decreases with the square root of the remaining force fraction and reaches zero at a stall. The meter reports resisted force relative to maximum pressure. A stalled lift against a pin or upper travel stop bears the selected force. The exposed shaft uses a cubic curve and a square-root response to exaggerate small deflections. The handle follows the tangent at the ferrule. Flex is visual and leaves the internal collision geometry unchanged.
4. **Spring and shear.** Free stacks return under a lift-dependent spring force. A set driver stays above shear while the key pin falls under gravity. Re-lifting it encounters little resistance until the seam. A trial torque solve estimates available grip there. Slower travel near shear gives time to release. Easy provides more resistance to pushing through than High.
5. **Oversets and drops.** A key pin can wedge when friction overcomes spring force and it travels past shear by more than 6 units on Easy, 4.5 on Medium or 3 on High. The game checks for wedging as the pick lifts the pin or holds it steady, including when tension increases. A falling pin cannot wedge again in midair. Grip depends on overlap, side load and friction. Releasing the pick and easing tension lets individual pins fall. A set driver drops when the plug retreats past its retention angle.
6. **Security drivers.** A spool waist allows extra plug travel. Pressure against its shoulder builds restoring torque. The ceiling scales with the square of the force remaining after spring resistance, adjusted for friction. Easing wrench tension lets a lighter lift clear the shoulder. Clearing the shoulder can drop other pins. Serrations have up to three grooves with a catch threshold determined by drag, chamber gap, friction and spring strength. On Medium and especially High, the grooves catch at lower tension and excess pressure makes them grip more strongly. Contact transitions remain discrete even though resistance and torque vary continuously.

### Feedback and persistence

Easy adds diagnostic probe sounds and hints. Medium and High suppress all picking hints below the lock, including pin, insertion, ward and wrench messages. High shares some impact sounds between different events. Muted play displays sound captions. Transparency mode independently exposes the cutaway, progress and pin parameters.

`solve` prepends an entry to the JSON array in `localStorage.pinpoint`. The `usedTransparency` flag starts from the view active at reset and stays true if the view is enabled before opening. History dims and labels flagged solves. Older records lack this information and remain unmarked. Storage is local to the browser and origin.
