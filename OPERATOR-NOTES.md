# Operator Notes

Operator authored. The ANVIL line never edits this file.

## Factory

- Factory spine pin: 13244db35475b9a19dbd041bc69cf6487d806a45 (arananet/anvil-factory main at filing, 2026-11-27), checked out by the workflow at .anvil-factory as the runner spine only.
- Stations execute from this project's root through the vendored tools/dispatch_station.py, tools/claude_station.py and tools/copilot_runtime.py, taken byte-identical from the same factory ref. Imports verified locally against the pinned factory before filing (the ascii-aurora import-death lesson: claude_station.py imports copilot_runtime unconditionally, so all three files are seeded).
- Pipeline: sdlc-default (see anvil.json). Mode: brownfield. Project: Punch Rider.
- Routing (decision 0012, Anthropic-only): every station claude-opus-5-5; approver and supervisor pinned claude-fable-5-2. The approver is deterministic in the spine (aggregates reviews, not dispatched); the supervisor runs between runs. The workflow gateway smoke tests both pinned models explicitly, because the dispatcher itself routes only claude-opus-5-5 and claude-sonnet-5-5.
- Run cap: max_run_tokens 15000000, max_runtime_turns 100, max_packet_tokens 48000 in anvil.yaml (factory recalibrated limits, 2026-11-15). Basis recorded in PREFLIGHT.md section 4.

## Gateway secret

- A dedicated AI Gateway Run token for this project ("endless-walk gateway (CI)", permission group AI Gateway Run only) was minted through the vault Cloudflare credential on 2026-11-27 and stored as the repo Actions secret CF_AIG_TOKEN. The value is never printed, committed or written to any file.
- The workflow maps CF_AIG_TOKEN into the station environment (ANTHROPIC_API_KEY "cf-aig" plus the cf-aig-authorization custom header), the same shape as ascii-aurora and doom-fire.
- Balance history: Unified Billing was exhausted on 2026-11-25 (HTTP 402 insufficient_balance in the gateway logs); Edu recharged on 2026-11-27 and gave the gate word. The workflow smoke is the decisive balance and model verification.

## Spec format decision (operator, at filing)

- The project convention is flat OpenSpec files (.openspec/specs/<slug>.spec.yaml). The factory line reads folder format (.openspec/specs/<slug>/spec.md), as in the proven consumer projects. Decision: the spec is filed in BOTH formats with identical content; the work order spec_path names the folder spec.md so the line reads it, and the flat yaml remains the project's spec of record. Recorded in PREFLIGHT.md section 5.

## Firing

- Work order: wo-gh-1, GitHub issue #1, file work-orders/issue-1.json.
- The vault PAT cannot dispatch workflows, so the run fires by pushing to branch anvil/run-endless-walk-wo-gh-1, which the workflow .github/workflows/anvil-execute-wo-gh-1.yml listens to.
- The run commits its evidence back to that branch and comments the report on issue #1. Nothing merges and nothing deploys: the result stops at the human gate.

## Status

- Filed and fired 2026-11-27 on Edu's word ("Dale"). Verdict pending at the human gate.

## Run record (2026-11-27)

- Attempts 1 and 2 (workflow runs 46080354948, 46080368025): stopped at the Gateway smoke step. Cause: an operator filing defect in the workflow env (ANTHROPIC_API_KEY set to a literal instead of the CF_AIG_TOKEN secret, the ascii-aurora shape); Claude Code answered "Invalid API key". Fixed in commit f4ca0740 (main) and a0ac57c5 (run branch). No station executed, no station spend.
- Attempt 3 (workflow run 46080595677): gateway smoke PASSED for both pinned models (log lines 2026-11-27T23:06:51Z claude-opus-5-5, 23:06:53Z claude-fable-5-2; fable's first executed gateway proof). The line then stopped before intake with exit code 2: "Cannot run: Invalid surface values: ['gameplay-feel', 'rendering']. Must be from ['api', 'content', 'data', 'deploy', 'payments', 'security', 'ui']". The prepared draft work order carried the two invalid surface values; the filed order's surfaces are now corrected to ['ui'] on main. No station executed, no report.json produced (the evidence commit on the branch records verdict no-report), production untouched, nothing merged or deployed.
- Re-firing after the surfaces fix needs Edu's word: the corrected order is on main, and one push of work-orders/issue-1.json to branch anvil/run-endless-walk-wo-gh-1 fires the run again.
