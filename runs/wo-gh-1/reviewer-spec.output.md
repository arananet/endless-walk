My verdict is **pass**: the loopback changes match the spec. The review is in `runs/wo-gh-1/reviewer-spec.review.json`.

I re-ran the checks myself. `sh scripts/test.sh` reports 48 checks: 47 passed, 0 failed, 1 skipped, then ALL CHECKS PASSED. The skipped check compares `src/road.js` against main and only runs when `ANVIL_WORK_ORDER_ID=wo-gh-1` is set; I didn't run it that way. All four `node --check` commands pass.

Each loopback item:

- **L1, particle material check:** the particle material itself has depth testing on and depth writes off. The check now reads those settings from that one material, so the sky and cloud materials can't satisfy it. The builder reports the mutation probes now catch the earlier survivor; I didn't run the probes separately.
- **L2 and L3, one barrel formula:** `src/rider.js` exports the final-pass shader as `LENS_PASS_FRAG`, next to `barrelSample()`. `src/main.js` imports it and no longer has its own copy. The formula line appears only once in `src/`, at `src/rider.js:130`, and the suite now tests it.
- **L3, decision record:** `brain/decisions/0001-cloud-pass-lens-and-shared-sun.md` exists with status accepted, Context, Decision and Consequences sections, and all the terms the spec requires.
- **L4, lens copy and reset:** pressing 0 (or Numpad 0) resets the lens, but only while riding. The in-game hint, the start card and `README.md` all use the exact required wording for which input widens and which narrows. The start card's mobile line puts "Lens: " in front of the required sentence, which still contains it word for word.
- **L4, reduced motion:** the particle streaks shrink to dots when the OS reduced-motion setting is on, and switching the setting mid-run takes effect without a reload.
- **Guardrails:** the protected source files, `package.json` and `anvil.json` are unchanged, nothing exists under `design/`, and no em or en dashes appear in the files this order wrote.

The review also notes these open items; none of them blocks:

- **Performance (C15) wasn't measured**, because there is no GPU browser here. The spec allows this if it's stated, and it is.
- **Splats hiding the sky (sunset check) isn't shown**, because the splat manifest returns 404 and the files that fix that are outside this order's allowed changes.
- **The one-extra-draw-call measurement for particles** was carried over from the previous run, not re-measured.
- **Spec open items 1 to 9 are still the owner's call at the human gate**, including whether touch devices need a way to reset the lens.
{"model": "claude-opus-5-5"}
