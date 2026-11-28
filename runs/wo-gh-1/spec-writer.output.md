I rewrote the spec at `.openspec/specs/cloud-pass-ride-feel/spec.md`. I also regenerated the matching file `.openspec/specs/cloud-pass-ride-feel.spec.yaml` from it: it keeps C1 to C15 as its `acceptance_criteria` and carries the full spec text verbatim in a `body` field. The YAML parses, and there is no em or en dash in either file. Every requirement has at least one scenario and every scenario names a real requirement. `sh scripts/test.sh` still passes.

**IDs written**
- **Requirements:** R1 to R15 match criteria C1 to C15 one to one. R16 covers wiring the tests, R17 the README credit lines, R18 the guardrails.
- **Scenarios:** S1.1–S1.4, S2.1, S3.1–S3.2, S4.1–S4.2, S5.1, S6.1–S6.5, S7.1–S7.3, S8.1–S8.3, S9.1–S9.3, S10.1, S11.1–S11.2, S12.1–S12.3, S13.1–S13.2, S14.1–S14.3, S15.1, S16.1–S16.2, S17.1, S18.1.
- **Also stated:** the allowed write set, files that must not change (`anvil.json`, `physics.js`, `traffic.js`, `splats.js`, `rng.js`, `public/`), what is out of scope, and four capture files for evidence: baseline, w = 0, full fisheye, sunset.

**Conflicts with the current code, resolved in the spec**
- **Extra distance counters:** `main.js` adds to the score with `score += rider.speed * dt`, and `rider.js` tracks distance and position separately. R1 makes all of them read the one travel value, and the score still gains exactly 1 point per metre, so scoring doesn't change.
- **No third-person rider to zoom on:** the game is first person and the handlebars and arms are attached to the camera. R7 locks the zoom to a fixed point on the handlebars, and R9 says the lens draws with a separate camera, so the rider's FOV smoothing never builds up error.
- **Pinch versus touch controls:** pinch only counts with exactly two fingers, so one-finger steering and tap punching stay as they are.
- **Manual checks:** the old spec mentioned chase and side views, which the game doesn't have, so I rewrote those checks for the first-person view.
- I removed a stray `{"model": ...}` line from the top of the old `spec.md`.

**Open items for the owner** (I put in provisional values so each one can be tested)
1. **Lens input:** step sizes, easing speed and direction (wheel down, the minus key and pinching in all widen the view).
2. **"Smaller devices":** defined as a touch-style pointer or a screen under 768 px.
3. **Time of day:** the game has no such system yet. The spec adds a `default` and a `sunset` setting plus a `?tod=sunset` page parameter so the sunset capture can be taken.
4. **HUD odometer:** the order lists one, but the game shows distance only on the game-over screen. The spec wires that readout to travel and adds no new on-screen element.
5. **Fade and distance numbers:** particle fade widths and the 300 to 880 m band for the distant mountains are my choices.
6. **The 60 fps floor:** I tightened it to an average frame time of at most 16.7 ms and 95th percentile of at most 20 ms at 1280 x 720. The order doesn't name a reference machine.
7. **Scene light:** the game's existing sun light also follows the shared sun setting, so sky, light and particles can't disagree. Please confirm.

The spec is still at status `review`. Approval belongs to another station.
{"model": "claude-opus-5-5"}
