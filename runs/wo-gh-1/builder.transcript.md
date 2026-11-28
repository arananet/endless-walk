The Cloud Pass ride feel is built. All 15 spec criteria are met except C15, the 60 fps performance check, which I couldn't run without a GPU. It also looks like a real performance cost; details below.

**Checks**
- `sh scripts/test.sh` passes with `cloud-pass checks: 37 total, 36 passed, 0 failed, 1 skipped`. The skipped one compares road chunk generation against the base commit and only runs when `ANVIL_WORK_ORDER_ID=wo-gh-1` is set; with it set, all 37 pass.
- All four `node --check` commands pass.
- No test was edited and no file outside the allowed write set was touched. The full report, with the C1 to C15 table and every required literal, is in `runs/wo-gh-1/builder.output.md`.

**What changed**
- **`src/rider.js`:**
  - **Travel:** one `travel` value advanced once per frame; `rider.z` is now derived from it, and the old `distance` counter is gone.
  - **Lens:** the zoom and distortion maths, plus the controls: mouse wheel (left to the browser when Ctrl, Cmd, Alt or Shift is held), Minus/Equal keys, and two-finger pinch, all only while riding.
  - Field of view, punch kick, shake and wipeout code are untouched.
- **`src/atmosphere.js` (new):** the 140 s vista loop on one landscape group, a single pool of 920 particles (425 on small or touch screens) with motion streaks, a sky with two cloud layers, and one shared sun with a `default` and a `sunset` preset.
- **`src/main.js`:**
  - Score, the game over distance and traffic aggression now read `travel`.
  - With the lens off, it renders exactly as before. With it on, a separate lens camera is built from the rider's camera every frame, renders into a slightly larger off-screen image, and a distortion pass draws it to the screen. The rider's own camera is never changed.
  - The scene light follows the shared sun, and `?tod=sunset` switches the preset.
- **`README.md`:** the ANVIL attribution line, the MengTo/Skills (MIT) credit and the new controls.

**Checked in a real browser** (headless Chromium, using a debug copy outside the repo):
- The particles add exactly one draw call (113 vs 112).
- The sky, clouds, particles and light all use the same sun direction (difference 2.2e-16).
- At full fisheye the rider camera's field of view stays at 74.
- Game over shows the right distance, and restart resets it.
- The console shows only two warnings that the old build has too.

Captures are in `runs/wo-gh-1/evidence/` (baseline, w = 0, full fisheye, sunset, plus a side-by-side grid). At w = 0 the camera framing is the same as the current game.

**Open issues**
- **Performance (C15 not run):** no GPU was available. On the CPU-only renderer, the lens-off build is about 35% slower per frame than the current game, and full fisheye about 3.6x slower. That doesn't test the 60 fps bar, but it's a real risk. If it misses on a GPU, the first things to cut are the anti-aliasing on the lens image, the cloud detail, or the lens image size.
- **Splat landmark not in the sunset capture:** the landmark list `splats/manifest.json` fails to load (404) under a plain static server, in the current game too. The fix would be in files this order can't touch (`src/splats.js`, `public/`).
- **Lighting change:** the sun light used to aim at the world origin, so its direction drifted the further you rode. It now keeps the default direction the whole way, as the spec requires. At the start it looks the same as before.
- **Full fisheye side effects:** parts of the cockpit nearer than the handlebars grow, the windscreen covers more of the road, and the shoulders get cut off by the camera's near clipping plane. That comes with this kind of zoom.
- **Not tested:** pinch was not tried on a real or emulated touch screen, and there's no design/DESIGN.md in the repo to judge the look against.