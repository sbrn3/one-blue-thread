> **Closed 2026-12-27.** Built S01–S14 and shipped in v0.14.8. This handover is kept as history; see [OUTCOME.md](OUTCOME.md) for what shipped, the accepted departures and the follow-ups.

# Tapestry art · approved plan

**21 December 2026.** Start with [the plan and visual references](plan.html),
[the build recipes](exec.md) and [the check register](checks.json). The owner
approved this plan on 21 December 2026. No product decisions remain open.
Implementation and device verification are pending. Follow the build order in
[issue #84](https://github.com/sbrn3/one-blue-thread/issues/84).

The current direction is a fixed Read engraving of the same landscape, full woven
colour after sealing, optional illustrated choices and **undyed linen** for a return.
The two-book mockup uses the four-tab ribbon from the current app. Its Pray screen
is an empty navigation example. Source review at dcebd6e supersedes the old branch
layout, including the retired WeaveZone. Live device checks remain pending.

[Where a verse can fit](plan.html#placement) adds seven placement studies.
[Room for later](plan.html#room-ahead) compares two possible fish placements
and the result if the reader chooses ripples two chapters later. Lookahead
only breaks ties between equally good placements. Never move a saved detail.
Follow Placement rules in `exec.md` for contact, scale, spacing, order and replay.
The live study and atlas still illustrate fixed examples. A word match alone
cannot guarantee a choice. Keep the seal intact when no detail fits.

Keep `plates/` and `atlas.json` with the plan. The 229 frozen references do not
depend on a live app. `node docs/plans/tapestry-art/build.cjs` recreates only the
interactive `mockup.html`. Run `node docs/plans/tapestry-art/check-coverage.cjs`
for the preliminary WEB word scan. The data are synthetic or bundled Scripture.

## Build handoff

Start from current main as described in the execution plan. The approval covers
the 14 slices, the placement rules including room for later chapters, the native
drawing proposal subject to its build and performance checks, and the verification
plan. Compare the app with the frozen references for this revision. Never replace
them with captures from the implementation under test.

The earlier missed-days sketch and alternative repairs in the interactive study
are historical explorations. Only undyed linen with gradual colour recovery is
approved for the app. Read keeps its fixed engraving. Library covers are unchanged.
