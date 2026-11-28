# Decision 0002: Owner ruling on wo-gh-1, run accepted without a design system

Status: accepted

Date: 2026-11-28
Decided by: Eduardo Arana (Edu), project owner
Work order: wo-gh-1 (GitHub issue 1, arananet/endless-walk)
Run it settles: workflow run 46116540211, verdict changes_requested, exit status owner_ruling_needed

## Decision

The owner accepts the wo-gh-1 brownfield run without a design system and without a stated quality standard, and asked for that acceptance to be recorded. His words in chat on 2026-11-28:

"(b) Acepto este run sin estándar de diseño y queda registrado"

This was option (b) of the three options reviewer-ux put to the owner:

- (a) The owner authors or authorises a design system with stated game quality criteria in a separate order, then this review re-runs.
- (b) The owner accepts this brownfield run without a stated quality standard and records that decision.
- (c) The owner extends this order's write set to include design/.

## Why

Run 46116540211 stopped at the human gate because reviewer-design and reviewer-ux could not pass their quality sections: design/DESIGN.md and design/tokens.json do not exist, so there is no stated standard of observable game quality criteria to judge against, and the wo-gh-1 authorised surface does not include design/. The owner chose acceptance over authoring a design system for this run.

## Consequences

- The quality sections of reviewer-design and reviewer-ux for wo-gh-1 are accepted as-is for this brownfield run. The missing design system is not a blocker for this work order and must not be raised again as a gate stop for wo-gh-1.
- This ruling authorises no design/ files. Nothing in this record extends the wo-gh-1 write set, and no station may create design/DESIGN.md or design/tokens.json under this order.
- This ruling waives nothing else. The compliance findings of reviewer-ux (in-game lens hint, lens state or reset affordance, explicit direction copy, reduced-motion handling for the particle streaks) and the findings of reviewer-tests and reviewer-architecture remain open and are builder-fixable inside the current authorised surface; they go through the run loopback.
- A future order that wants a stated quality standard must author the design system in its own right, as option (a) described.

## Numbering note

This record takes number 0002 because reviewer-architecture in run 46116540211 already named brain/decisions/0001-cloud-pass-lens-and-shared-sun.md as the decision record the builder writes in the loopback for the lens formula and shared-sun choices. Number 0001 is reserved for that record so the reviewer's citation stays exact.
