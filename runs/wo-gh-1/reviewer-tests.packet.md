# Task packet: reviewer-tests

## Station prompt

# Reviewer Tests

## Role
Check that tests are real, mapped, and passing.

## Inputs
- spec
- tests

## Outputs
- review

## Rules
- Work only from the inputs listed above and the work order in the packet.
- Produce the output as a file in the repo, not as chat text.
- If the inputs are not enough, say what is missing instead of guessing.
- Never approve your own work. Approval belongs to a different station.
- Keep the change small and mapped to a spec scenario where one applies.

## Output Format

Return a JSON object with this structure:

{
  "station": "reviewer-tests",
  "verdict": "pass | fail | changes_requested",
  "findings": [
    "Specific finding with reference to design system rule or quality bar",
    "Another finding if applicable"
  ]
}

The station field must equal "reviewer-tests", the verdict must be one of pass, fail, or changes_requested, and findings must be a list of strings.

Fill the optional field owner_ruling, a string with the question and the options you see, only when a finding cannot be resolved by the builder inside the order's guardrails (a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give); a finding the builder can fix is never an owner ruling, and the verdict stays pass, fail or changes_requested.

## Consumption discipline

Read the spec and the relevant upstream artifacts first. Search before opening files; read only the relevant ranges. Bound command output and summarize long test logs with failures and a path to the full log. Run focused checks while editing and the required project checks at handoff. Reuse valid upstream work. Keep the final handoff concise, with changed files, evidence and unresolved issues. Preserve the required output contract.


## Owner ruling

Fill the optional review field owner_ruling (a string with the question and the options you see) only when a finding cannot be resolved by the builder inside this order's guardrails: a requirement contradicts a protected path or an existing protected test, two requirements conflict, or the fix needs an authorization the order does not give. A finding the builder can fix is never an owner ruling. Your verdict stays pass, fail or changes_requested.


## Craft skills

Curated craft guidance resolved for this station and this work order. Order of authority: the work order and its spec, then the project design system and decisions, then promoted practices, then these skills. Where a skill conflicts with any of those, the skill yields. Apply what fits the work in front of you; a skill is a bar to meet, not a checklist to recite.

### Skill: test-design

A test is evidence only if it would fail when the behaviour is wrong. A suite that passes against an empty implementation, or that never touches the real artifact, is a facade and is worse than no suite because it is trusted.

**Map to the spec**
- One spec scenario, at least one test, named after the scenario it proves (S3 in the test name or docstring). A reader should be able to go from a scenario id to its test and back.
- Test the behaviour the scenario states, through the public interface. Do not assert private structure, call order or exact log text unless the spec requires it.

**Make the test able to fail**
- Before the implementation exists the new tests must fail, and fail for the right reason (the behaviour is missing, not an import error). Run them and record that.
- Exercise the real thing: read the real file the order produces, call the real function, run the real command. A test that builds its own copy of the expected output and checks the copy proves nothing.
- Assert specific values. `assertTrue(result)` and "does not raise" are rarely enough; state the expected value, count or message.
- Do not mock the unit under test, and do not mock so much that the test only checks the mocks. Fake the edges (network, clock, randomness), keep the logic real.

**Cover what breaks**
- For each scenario ask: empty, one, many; the boundary and one past it; malformed input; missing file or dependency; repeated call; wrong type. Write the cases that could plausibly fail.
- For every validation rule, test one input that passes and one that is rejected with the named reason.
- For anything computed from the tree (counts, lists, versions), compute the expected value in the test at run time instead of hard coding a number that will go stale.

**Keep tests trustworthy**
- Deterministic: no dependence on wall clock, test order, network or leftover files. Use temporary directories and fixed seeds.
- Isolated: each test sets up what it needs and cleans up. No test depends on another having run.
- Fast and readable: arrange, act, assert, with one clear reason to fail per test. Use helpers for setup so the body shows only what matters.
- Follow the project's existing test framework, layout and naming. Do not add a test dependency the project does not already use.

**Account for the suite honestly**
- State the baseline count before your change, the tests you added and the tests you edited, and why each edit was needed.
- Never weaken, skip or delete an existing test to make a run pass. If an existing test is wrong, say so and name it; that is a finding, not a cleanup.
- Reported results must reproduce against the final tree. Run the full project check command last and quote its real summary line.

## Work order

- id: wo-gh-1
- kind: feature
- title: Cloud Pass ride feel for Punch Rider: endless parallax vista loop, rider-locked fisheye dolly zoom, particles and shared-sun sky
- source: github-issue
- description: FILED on 2026-11-27 as GitHub issue 1 (wo-gh-1) on Edu's gate word. Fired on branch anvil/run-endless-walk-wo-gh-1 via .github/workflows/anvil-execute-wo-gh-1.yml; factory spine pinned to 13244db35475b9a19dbd041bc69cf6487d806a45. See PREFLIGHT.md and OPERATOR-NOTES.md.

Spec: .openspec/specs/cloud-pass-ride-feel/spec.md (slug cloud-pass-ride-feel, status review, 15 acceptance criteria C1 to C15; the project-convention flat file .openspec/specs/cloud-pass-ride-feel.spec.yaml carries the same content and is named in the builder report literals), written before this implementation. Pipeline sdlc-default, mode brownfield, domain web-games. Project: Punch Rider (repo arananet/endless-walk), onboarded to ANVIL in brownfield mode on 2026-11-27 (anvil onboard: 8 files created, 2 kept, never overwrites).

Goal: apply the three open-source techniques behind MengTo's Cloud Pass endless three.js motorcycle ride, from MengTo/Skills (MIT License), agent-skills/3d/: endless-riding-parallax, scroll-fisheye-dolly-zoom, ride-particles-and-clouds. Credit MengTo/Skills (MIT) in the spec and in code comments where a formula is ported.

BUILD, per the spec criteria:
T1 Travel station and parallax vista: declare one cumulative travel station that road chunk recycling, rider ground contact, traffic, particles, the HUD odometer and distance score all read; no second distance accumulator in touched modules. Keep the seeded 60 m chunk generation of moto-road-generation exactly as is (the finite chunk pool CHUNKS_AHEAD 5 / CHUNKS_BEHIND 2 is the recycling mechanism; do NOT replace it with GPU-modulo instance recycling). Add a distant vista group (horizon mountains and skyline silhouette) in the new src/atmosphere.js, parented to one landscape transform; the vista loop has period 140 s with x = 1.2*(1-cos(a)), z = 12*sin(a), a = 2pi*(t % 140)/140, position and velocity continuous across the join. Never displace the road, chunks, traffic or splat corridors (splat alignment specs own those).
T2 Rider-locked fisheye dolly zoom: wheel, pinch and plus/minus keys drive one eased width control w clamped to 0..1; modified wheel gestures stay with the browser. spread = 1 + 0.72*w; divide the subject-to-camera vector by spread and multiply tan(fov/2) by spread so the rider subject size is invariant. Barrel distortion runs in the final scene pass with curve = 0.30*w*w, sampling at center + delta * (1 + curve*r2)/(1 + curve), centered on the rider subject's saved projected position, with overscan covering the corners. Rebuild the lens from the saved pose every frame so input never accumulates camera error. At w = 0 the original lens renders directly and the rider's existing FOV behaviour (base FOV plus fovKick, hit-stop shake, wipeout tumble) is unchanged. HTML HUD and controls are drawn after the distortion pass, undistorted.
T3 Particles and sky (src/atmosphere.js): one fixed instanced particle pool, 920 instances on desktop and 425 on smaller devices, depth testing on, depth writes off, single instanced draw. Corridor recycling: z = mod(seedZ + travel + flutter, 34) - 24 with positive modulo over the 34 unit corridor; height sampled from the road terrain at the displaced position; fades at both wrap ends and in camera depth; sideways seed offset changes at the hidden boundary; motion streaks from previous and current positions projected through their respective camera matrices, history reset after a camera cut, seek or wipeout restart. SCOPED clouds: a layered sky and cloud layer sharing sun direction and time-of-day state with the particle highlights. Full volumetric raymarching is explicitly out of scope in the spec (it conflicts with the Spark.js splat compositing and the 60 fps criterion); do not silently drop the shared-sun rule, it is a spec criterion.

TESTS: tests/cloud-pass-checks.mjs (plain node, no dependencies) ports the three MengTo examples/check.mjs numeric checks (MIT): vista loop velocity continuity across the 140 s join and the 10 vs 100 unit depth ratio of about 10; fisheye subject-scale invariance, optical anchor and corner coverage for w in 0, 0.25, 0.5, 0.75, 1; particle wrap visibility at both corridor ends and cloud transmittance exp(-density*stepLength) consistency. Wire the checks into scripts/test.sh and add the new spec to its em dash scan list.

CHECK COMMANDS (wired in anvil.json): sh scripts/test.sh, node --check src/main.js, node --check src/road.js, node --check src/rider.js, node --check src/atmosphere.js.

CONFIGURATION: anvil.yaml pins decision 0012 routing: every station claude-opus-5-5, approver and supervisor claude-fable-5-2 only, Sonnet unassigned. Efficiency: max_run_tokens 15000000, max_runtime_turns 100, max_packet_tokens 48000, max_agent_calls 16. Basis: the factory recalibrated limits (100 turns, 15M tokens, 2026-11-15); the proven consumer cap of 5000000 is insufficient for a full sdlc-default run (ascii-clownfish consumed 6,482,890 against its 5M cap and died budget_exceeded before any reviewer counted), and this order touches four modules plus tests and captures, so the recalibrated cap with reviewer headroom is the starting point; max_packet_tokens 48000 is the proven consumer value for comparable small projects.

ATTRIBUTION: README.md gains the ANVIL attribution line, exactly: Made with ANVIL, an open source software factory. linked to https://anvil.arananet.net, and the MengTo/Skills MIT credit for the ported techniques and checks.

GUARDRAILS: no new npm dependencies; no build step introduced; seeded determinism of the road must survive (scripts/test.sh determinism assertions stay green); no change to punch combat, traffic behaviour, scoring or the absurd physics engine; no em dash or en dash character in any produced authored file; rendered captures are evidence, never a check; each reviewer writes its review to the authoritative review file named in its packet. This run merges nothing, deploys nothing and publishes nothing; the result stops at the human gate.

BUILDER REPORT REQUIRED LITERALS: the builder report must contain each required_literal in full, unabbreviated, plus a criterion table with one line per spec criterion C1 to C15 marked RUN or NOT RUN, the evidence capture file names, and the exact test count from the suite run.

DONE CRITERIA: all 15 spec acceptance criteria covered by a test or a named manual check in the builder report; sh scripts/test.sh green and every check command in anvil.json green; rendered captures of the current game and the changed game (w = 0, full fisheye, sunset) compared side by side in the gate evidence; run verdict approved with all expected reviewers counted and each recording a real executed model (configured model and executed model recorded separately); no secret value in the diff.

LOOPBACK 1 (operator record, 2026-11-28): this push is the loopback of run 46116540211 (verdict changes_requested, loopbacks 0 of 2 used, human gate rule: owner ruling needed). Read the run evidence already on this branch before building: runs/wo-gh-1/reviewer-tests.review.json, runs/wo-gh-1/reviewer-architecture.review.json, runs/wo-gh-1/reviewer-design.review.json, runs/wo-gh-1/reviewer-ux.review.json and runs/wo-gh-1/report.json.

OWNER RULING (settles the gate stop): the owner accepted this brownfield run without a design system and without a stated quality standard. The ruling is recorded at brain/decisions/0002-owner-ruling-wo-gh-1-design-standard.md and on issue 1. The quality sections of reviewer-design and reviewer-ux are accepted as-is for this run; the missing design/DESIGN.md and design/tokens.json are not a blocker for wo-gh-1 and must not stop this run again. This ruling authorises no design/ files: do not create anything under design/.

LOOPBACK SCOPE, the builder-fixable findings from run 46116540211, all inside the existing authorised surface:
L1 reviewer-tests, mutation survivor S11.2: the particle depthTest and depthWrite check can be fooled by other materials present in src/atmosphere.js. Make the check target the particle material specifically so the mutation is killed.
L2 reviewer-tests, untested code: the final-pass GLSL barrel formula in src/main.js has no test coverage. Cover it.
L3 reviewer-architecture: give the barrel formula one source of truth instead of the current JS barrelSample and GLSL duplicate, and record the lens and shared-sun decisions at brain/decisions/0001-cloud-pass-lens-and-shared-sun.md (number 0001 is reserved for this record; the owner ruling took 0002 for that reason).
L4 reviewer-ux compliance (not waived by the ruling): add the lens control to the in-game hint and to the start card keys copy; add a lens state readout or a documented reset affordance that returns w to 0; make the direction copy explicit in game and in README.md (Minus or wheel down widens the fisheye, Equal/plus or wheel up narrows it); handle prefers-reduced-motion for the particle streaks in src/atmosphere.js.

Everything else in this order is unchanged: same spec, same authorised surface, same required literals, same check commands, same guardrails. This loopback merges nothing, deploys nothing and publishes nothing; the result stops at the human gate.
- risk_hints: Gateway balance: Cloudflare AI Gateway Unified Billing was exhausted (HTTP 402 insufficient_balance from 2026-11-25T23:25Z) and Edu recharged it on 2026-11-27. The workflow's own Gateway smoke test step is the decisive verification and it covers both pinned Anthropic models, claude-opus-5-5 and claude-fable-5-2; if the smoke returns 402 the run stops before any station executes., Fable routing: claude-fable-5-2 is pinned for approver and supervisor per decision 0012. The approver station is deterministic in the spine (it aggregates reviews, it is not dispatched), and the supervisor runs between runs, so no pipeline station dispatches fable through tools/dispatch_station.py, whose known-model list is claude-opus-5-5 and claude-sonnet-5-5. The gateway smoke still tests the fable route explicitly., Station wrappers seeded by the operator at filing from the pinned factory ref 13244db35475b9a19dbd041bc69cf6487d806a45: tools/dispatch_station.py, tools/claude_station.py and tools/copilot_runtime.py (byte-identical to the pin, imports verified locally against the pinned factory). A run fired without copilot_runtime.py dies at import, as ascii-aurora did., Camera ownership: the rider module owns FOV and camera pose for combat feel; a fisheye implementation that accumulates pose error or changes w = 0 behaviour breaks moto-punch-combat and absurd-physics-engine criteria., Performance: absurd-physics-engine requires 60 fps with 6 tumbling cars; the particle pool caps (920 desktop, 425 smaller) and single instanced draw are spec criteria, not suggestions.
- status: new

## Upstream steps

- intake: executed
- spec-writer: executed
- test-writer: executed
- builder: executed
- checks-gate: passed
- reviewer-spec: executed
- reviewer-security: executed

## Run context

Read the upstream work before you start; it is the input your station builds on.
The checks gate runs the project checks listed here; run them yourself before you hand off.

- Spec for this order: .openspec/specs/cloud-pass-ride-feel/spec.md
- Output of intake: runs/wo-gh-1/intake.output.md
- Output of spec-writer: runs/wo-gh-1/spec-writer.output.md
- Output of test-writer: runs/wo-gh-1/test-writer.output.md
- Output of builder: runs/wo-gh-1/builder.output.md
- Output of reviewer-spec: runs/wo-gh-1/reviewer-spec.output.md
- Output of reviewer-security: runs/wo-gh-1/reviewer-security.output.md
- Project check: `sh scripts/test.sh`
- Project check: `node --check src/main.js`
- Project check: `node --check src/road.js`
- Project check: `node --check src/rider.js`
- Project check: `node --check src/atmosphere.js`

## Output contract

Your complete answer is exactly one review JSON object written to runs/wo-gh-1/reviewer-tests.review.json. The free output transcript stays as provenance and is never parsed for a review.
