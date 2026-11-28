There was nothing to observe: wo-gh-1 was never released. I wrote a report saying so at `runs/wo-gh-1/observer.output.md`.

- **No release record.** The deployer stopped at `packet_ready` and wrote no output file. `report.json` has `deployment_status: null` and empty `verify_results`. No tag points at HEAD and there is no deploy workflow. That matches the work order, which says this run merges, deploys and publishes nothing and stops at the human gate.
- **What the run records show:** the approver's verdict is `changes_requested`, with all 6 expected reviewers counted and 1 of 2 loopbacks used. Five reviewers passed. reviewer-design's only reason is the missing `design/DESIGN.md` and `design/tokens.json`. That review itself says owner ruling 0002 settles this and asks the builder for nothing.
- **Branch checks I re-ran (not a release check):** `sh scripts/test.sh` passes with 48 checks: 47 passed, 0 failed, 1 skipped. `node --check` passes on all four modules.
- **Screenshots:** the evidence folder has 14 files, but `capture_failure.txt` reads "no servable configuration", and reviewer-design judged from source only.

**Decision for you at the gate:** the approver did not apply ruling 0002. It treated the design-system finding as blocking, although the work order says that condition must not stop the run again. Whether to apply the ruling is up to you or the approver; the observer doesn't change verdicts.

**Missing input:** to observe anything real, this station needs a release record from the deployer, meaning what was deployed, where and when. Re-run it once a release happens.