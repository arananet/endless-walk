I've revised the spec for loopback 1 at `.openspec/specs/cloud-pass-ride-feel/spec.md`. The flat twin `.openspec/specs/cloud-pass-ride-feel.spec.yaml` is regenerated from it, and a YAML parse confirmed its body matches spec.md exactly. Neither file contains an em or en dash. `sh scripts/test.sh` still passes on the current tree (37 total, 36 passed, 1 skipped). The new checks don't exist yet; the builder writes them.

**What changed, by loopback item**
- **Owner ruling:** the reconciliation section now cites decision 0002. Nothing under `design/` may be created, and the ruling waives nothing else.
- **L1 (particle depth check):** S11.2 is rewritten so the test reads `depthTest` and `depthWrite` off the particle InstancedMesh material itself, not by searching all of `src/atmosphere.js`. New S11.3 is a mutation probe: changing only the particle material must turn the suite red, and changing the sky or cloud materials must not affect that check.
- **L2 and L3 (barrel formula):** R8 now gives the formula one home. `src/rider.js`, which already has `barrelSample()`, also exports the shader as `LENS_PASS_FRAG`, and `src/main.js` imports it. The spec fixes the exact GLSL line and allows no other copy in `src/`. New S8.4 checks the line, the import and a numeric match with `barrelSample()`, plus a mutation probe with `2.0 * curve`.
- **L3 (decision record):** new R20 and S20.1 require `brain/decisions/0001-cloud-pass-lens-and-shared-sun.md`. It covers the lensPose projection shift, the separate lens camera and its render target and final pass, the shared `sunState` object and how it leaks between tests, the sky moving into `atmosphere.js`, and where `LENS_PASS_FRAG` lives.
- **L4 (copy, reset, reduced motion):**
  - R6 and S6.6 add a lens reset: Digit0 or Numpad0 sets the target width to 0. I picked the reset over a readout.
  - New R19 (S19.1 to S19.3) sets the exact hint text and start card copy, keeps the existing copy, and requires the hint to wrap to at most 3 lines with no sideways scroll from 360 px up.
  - R17 and S17.1 put the explicit direction sentence in README.md and remove the vague "widen or narrow" line.
  - R13 and S13.3 make particle streaks zero length under prefers-reduced-motion, picking up OS setting changes during a run.
- **R16** lists the new automated checks: S6.6, S8.4, S11.2, S13.3, S17.1, S19.1, S19.2 and S20.1.
- **Write set** now includes the decision record and, in `index.html`, the hint text, its CSS rule and the start card copy. `design/` and decision 0002 are listed as must not change.
- **Evidence** adds two captures, `cloud-pass-hint-360.png` and `cloud-pass-start-360.png`, plus the mutation probe results and the 360 px page-width measurement.

**Ids written or changed**
- New: R19, R20, S6.6, S8.4, S11.3, S13.3, S19.1, S19.2, S19.3, S20.1.
- Amended: R6, R8, R11 (S11.2), R13, R16, R17 (S17.1), plus the Evidence, Out of scope, Allowed write set and Open items sections.

**Decisions for you**
- **Reset key and copy (item 8):** I chose Digit0/Numpad0 for the reset and wrote the exact hint and start card wording; the order didn't specify them. On phones the only way back to no fisheye is pinching apart, up to 400 px of finger travel. Do you want a touch reset, or should starting a new run also reset the lens?
- **Small-screen floors (item 9):** the hint's 3-line limit at 360 px and the 360 x 640 start card bar are numbers I chose. The hint currently never wraps, so the longer copy would run off small phones otherwise.
- **Earlier items 1 to 7** are unchanged and still need answers. They include the input mappings, what counts as a smaller device, the time-of-day switch, the odometer, the fade widths, the performance reference machine, and the scene light reading the shared sun.
{"model": "claude-opus-5-5"}
