# Observer report: wo-gh-1 (loopback 1)

Station: observer. Run id: 3f52030af3f64679b246422233e7dfe1. Date: 2026-11-28.

## Verdict

NOTHING RELEASED, NOTHING TO OBSERVE IN PRODUCTION.

The observer's required input, a release record, does not exist. No deployer output
file is present in runs/wo-gh-1/ (only runs/wo-gh-1/deployer.packet.md); the deployer
step status is `packet_ready`, not executed. report.json records
`"deployment_status": null` and `"verify_results": []`. No tag points at HEAD and no
deploy workflow exists under .github/workflows/. That matches the work order: "This
loopback merges nothing, deploys nothing and publishes nothing; the result stops at
the human gate."

I made no release observation, because there was no release to watch.

## What actually happened (from run records)

| Item | Observed | Source |
|---|---|---|
| Approver verdict | `changes_requested`, 6 of 6 expected reviewers counted, none uncounted | runs/wo-gh-1/report.json `decision.approver` |
| Approver rule | "Reviewer reviewer-design requested changes." | report.json |
| Reviewers passing | reviewer-spec, reviewer-security, reviewer-tests, reviewer-architecture, reviewer-ux | report.json |
| reviewer-design | compliance and quality both `changes_requested`, for one reason only: design/DESIGN.md and design/tokens.json are missing. The review itself says this condition was ruled on in brain/decisions/0002-owner-ruling-wo-gh-1-design-standard.md and that it requests no builder action | runs/wo-gh-1/reviewer-design.review.json |
| Loopbacks | 1 of 2 used | report.json, state.json |
| Human gate | `human_required: true`; triage-human completed | report.json, events.jsonl |
| Deployer | `packet_ready`, no release record | events.jsonl, state.json |
| Model recording | reviewer stations record configured_model and executed_model separately (for example reviewer-ux: claude-opus-5-5 / claude-opus-5-5). The approver is deterministic, configured claude-fable-5-2, executed_model null | report.json steps |
| Rendered evidence | 14 files in runs/wo-gh-1/evidence/ (baseline, w0, fisheye, sunset, side-by-side, reduced-motion, 360 px hint, start, lens widened and reset captures, plus comparison json). runs/wo-gh-1/capture_failure.txt reads "no servable configuration", and reviewer-design says it judged from source only | runs/wo-gh-1/evidence/ |

## Branch state I checked (not a release check)

Run on branch anvil/run-endless-walk-wo-gh-1, working tree as found:

- `sh scripts/test.sh`: exit 0, "cloud-pass checks: 48 total, 47 passed, 0 failed, 1 skipped", "ALL CHECKS PASSED". Full log: /tmp/obs-test.log (not committed).
- `node --check` passes for src/main.js, src/road.js, src/rider.js and src/atmosphere.js.

## Gap for the human gate

The approver did not apply owner ruling 0002. It counted reviewer-design's
`changes_requested`, which rests only on the ruled-out design-system condition, as
blocking. The work order says that condition "must not stop this run again". Applying
the ruling to the approver aggregation is for the owner or approver to decide. The
observer does not approve and does not override verdicts.

## Missing inputs

- A release record from the deployer station. Without one there is no deployed
  artifact, URL, version or time window to observe, and no runtime signals
  (errors, frame rate, user reports) to collect. Once a release happens, re-run this
  station with that record.
{"model": "claude-opus-5-5"}
