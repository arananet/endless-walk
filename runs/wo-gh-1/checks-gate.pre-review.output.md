# Checks Gate: pre-review
Basis: builder_delta
Attempt: 1

# Check Commands
## Command 1: sh scripts/test.sh
Exit code: 0
Output:
```
SS S7.2 dolly zoom: spread 1, 1.18, 1.36, 1.54, 1.72 and anchor NDC fixed within 1e-6 (optical anchor)
PASS S7.3 dolly zoom: savedFov 82 (punch kick) at w 1 keeps render fov finite and below 179
PASS S8.1 barrel pass: curve 0, 0.01875, 0.075, 0.16875, 0.30 and all four corners inside the overscan
PASS S8.2 barrel pass: output uv at the center samples the center (anchored on the rider subject)
PASS S9.1 w 0 unchanged: lensPose(saved, 0) returns the saved pose bit-identical and never mutates it
PASS S9.2 no accumulated error: 1000 random-w frames then easing to 0 leave the next pose identical to a no-input run
PASS S11.1 particle pool: 920 on desktop, 425 on a smaller device (coarse pointer or min side < 768)
PASS S11.2 particle pool (inspection part): one InstancedMesh, depthTest true, depthWrite false in atmosphere.js
PASS S12.1 corridor recycling: positive modulo maps -5 to 29 and 69 to 1 over the 34 unit corridor
PASS S12.2 wrap visibility: alpha 0 at u 0 and 34 (and 1e-6 inside), 1 at u 17 with camera depth 10
PASS S12.3 depth fade: alpha 0 at camera depth 0.2 and 30; ramps 0.3..1.5 and 18..24
PASS S13.1 wrap reseed: >= 99% of 920 particles change sideways offset from lap k to k+1; same (i, lap) repeats
PASS S13.2 history reset: a 100 unit travel jump forces reset, a normal frame does not; restart resets history
PASS S14.1 shared sun: setTimeOfDay mutates one sunState in place; default matches the current palette
PASS S14.2 cloud transmittance: 4 steps of 0.5 at density 0.8 multiply to exp(-1.6)
PASS S16.1 wiring: scripts/test.sh runs these checks and scans the new spec files and tests for dashes
PASS S16.2 self test: a copy of src with VISTA_PERIOD 139 makes these checks exit non-zero
PASS S17.1 README: ANVIL attribution link and MengTo/Skills MIT credit
PASS S18.1 guardrails: no npm dependencies, no bundler config, no em or en dash in the write set
cloud-pass checks: 37 total, 37 passed, 0 failed, 0 skipped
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
