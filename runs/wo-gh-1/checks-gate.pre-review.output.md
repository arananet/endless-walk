# Checks Gate: pre-review
Basis: builder_delta
Attempt: 1

# Check Commands
## Command 1: sh scripts/test.sh
Exit code: 0
Output:
```
nit travel jump forces reset, a normal frame does not; restart resets history
PASS S14.1 shared sun: setTimeOfDay mutates one sunState in place; default matches the current palette
PASS S14.2 cloud transmittance: 4 steps of 0.5 at density 0.8 multiply to exp(-1.6)
PASS S16.1 wiring: scripts/test.sh runs these checks and scans the new spec files and tests for dashes
PASS S16.2 self test: a copy of src with VISTA_PERIOD 139 makes these checks exit non-zero
PASS S17.1 README: ANVIL attribution link and MengTo/Skills MIT credit
PASS S18.1 guardrails: no npm dependencies, no bundler config, no em or en dash in the write set
PASS S6.6 lens reset: Digit0 and Numpad0 set lensTarget 0 while playing; w eases from 0.7 below 1e-4 in 1.5 s and main.js then renders directly
PASS S8.4 one barrel source: LENS_PASS_FRAG in rider.js carries the sampling line once, main.js imports it, barrelSample matches the reference
PASS S8.4 mutation probe: LENS_PASS_FRAG changed to (1.0 + 2.0 * curve * r2) turns the suite red
PASS S11.2 particle material: the pool InstancedMesh material has depthTest true and depthWrite false
PASS S11.3 mutation probes: particle depthWrite true or depthTest false fails S11.2; sky and cloud materials changed do not
PASS S13.3 reduced motion: streak length 0 under prefers-reduced-motion, 0.05 otherwise; a change event flips it
PASS S17.1 README lens copy: direction sentence, pinch line and 0 reset present; old ambiguous wording gone
PASS S19.1 in-game lens copy: #hint and the start card .keys teach widen, narrow and reset
PASS S19.2 existing copy kept: steer, punch, pause, hits and near miss text still present
PASS R19 hint layout: #hint keeps 12px and pointer-events none, wraps (white-space normal) inside calc(100vw - 24px)
PASS S20.1 decision record: 0001 records lensPose, LENS_PASS_FRAG, sunState and setTimeOfDay with context, decision, consequences
cloud-pass checks: 48 total, 48 passed, 0 failed, 0 skipped
== no em dashes ==
ok: no em dashes
ALL CHECKS PASSED

```

## Command 2: node --check src/main.js
Exit code: 0
Output:
```
(no output)
```

## Command 3: node --check src/road.js
Exit code: 0
Output:
```
(no output)
```

## Command 4: node --check src/rider.js
Exit code: 0
Output:
```
(no output)
```

## Command 5: node --check src/atmosphere.js
Exit code: 0
Output:
```
(no output)
```

## Artifact validation

- builder report: runs/wo-gh-1/builder.output.md
- observed: present
- report source: station
- required literals declared: 17
  - present: .openspec/specs/cloud-pass-ride-feel/spec.md
  - present: .openspec/specs/cloud-pass-ride-feel.spec.yaml
  - present: cloud-pass-ride-feel
  - present: MengTo/Skills
  - present: MIT
  - present: 140
  - present: 1.2
  - present: 12
  - present: 1 + 0.72
  - present: 0.30
  - present: 34
  - present: 920
  - present: 425
  - present: tests/cloud-pass-checks.mjs
  - present: sh scripts/test.sh
  - present: Made with ANVIL, an open source software factory.
  - present: https://anvil.arananet.net
- result: pass
