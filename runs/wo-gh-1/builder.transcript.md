I've made all four loopback fixes (L1 to L4) and written the builder report to `runs/wo-gh-1/builder.output.md`. `sh scripts/test.sh` passes: 48 checks, 47 passed, 1 skipped, ALL CHECKS PASSED. With `ANVIL_WORK_ORDER_ID=wo-gh-1` set, all 48 pass. All four `node --check` commands pass. No test was edited, and nothing was created under `design/`.

**What changed:**
- **L1 (particle depth check):** no source change was needed. The particle material was already correct, and the test-writer's new check reads the flags off that material directly. The mutation probes pass: breaking the particle material fails the check, while changing the sky or cloud materials does not.
- **L2 and L3 (one home for the barrel formula):** `src/rider.js` now exports the final-pass shader as `LENS_PASS_FRAG`, next to `barrelSample()`. `src/main.js` imports it and no longer has its own copy. A test that alters the shader line turns the suite red. Decision record `brain/decisions/0001-cloud-pass-lens-and-shared-sun.md` covers the lens and shared-sun choices and their trade-offs.
- **L4 (UX):**
  - The 0 key (main row or numpad) now resets the lens to normal, but only while riding.
  - The in-game hint, the start card and `README.md` now say which input does which: Minus or wheel down widens the fisheye, Equal/plus or wheel up narrows it.
  - The hint now wraps instead of running off narrow screens.
  - With the OS "reduce motion" setting on, particles show as dots instead of streaks, and changing the setting takes effect mid-ride without a reload.

**Checked in a real browser (headless Chrome):**
- At 360 px wide, the hint wraps to 3 lines and the page does not scroll sideways (`scrollWidth` is 360).
- The start card fits at 360 x 640 with the Ride button visible.
- Minus widens the lens and 0 brings it back to normal.
- Particles show as dots with reduce motion on and as streaks with it off.
- The console showed only the two warnings that were already there.

The new screenshots are in `runs/wo-gh-1/evidence/`.

**Still open:**
- **Performance not measured:** the 60 fps target (C15) is unchecked because there is no GPU here.
- **Draw-call count not re-measured:** I didn't re-check the particle draw-call count this time; that code path is unchanged.
- **Splats still missing:** splat occlusion still isn't visible because the splat manifest returns a 404. That predates this run and the files involved are outside what this order may change.
- **No touch reset:** on phones the lens only returns to normal by pinching apart. Whether to add a touch reset is an open question in the spec for the owner.
- **HUD clips at 360 px:** the "New run" button and seed box run past the right edge. This also predates the run and I left it alone.
- **Shallow checkout:** the check with the order id set first failed because this clone had no main branch to compare against. I fetched `origin/main` (no files changed) to run it.