# Status

This page holds one thing: what needs the owner. Every fact has one home, and everywhere else links to it.

- **What is released:** [GitHub releases](https://github.com/sbrn3/one-blue-thread/releases).
- **What is being built, and what's next:** the Build queue, [issue #84](https://github.com/sbrn3/one-blue-thread/issues/84).
- **Status of each plan:** [`docs/plans/README.md`](docs/plans/README.md).
- **Ideas and bugs:** [GitHub issues](https://github.com/sbrn3/one-blue-thread/issues).
- **Lasting decisions, and why:** [`JOURNAL.md`](JOURNAL.md), with details in each plan.

`node scripts/catch-me-up.mjs` prints live git, worktree, issue and CI state, then this list.

## Needs the owner

- **interface-audit:** every device check was dropped at `v0.13.0` (TalkBack, 200% text, launch timing, rollback, recovery snapshot, notification delivery). [OUTCOME](docs/plans/interface-audit/OUTCOME.md)
- **interface-audit:** decide whether the Settings gear should also signal a new release. [OUTCOME](docs/plans/interface-audit/OUTCOME.md)
- **edition-fidelity-complete:** decide the stand-in row icons, Card details' extra rows, and Done on a Settings subpage closing Settings. [OUTCOME](docs/plans/edition-fidelity-complete/OUTCOME.md)
- **match-the-mockup:** on the phone, switch sitting length mid-chapter, read one plain sitting, and count reminders for two weeks. [OUTCOME](docs/plans/match-the-mockup/OUTCOME.md)
- **prayer-list:** TalkBack after Delete, tablet width and reduce motion are unchecked on a device. [OUTCOME](docs/plans/prayer-list/OUTCOME.md)
- **save-merge:** forced failure and TalkBack are unchecked on a device; decide whether Library › Saved becomes Bookmarks. [OUTCOME](docs/plans/save-merge/OUTCOME.md)
- **tapestry-art:** the 10 phone checks were skipped (speed, smoothness, TalkBack, large text); watch speed in use. [OUTCOME](docs/plans/tapestry-art/OUTCOME.md)
- **page-transitions:** the look-and-feel check on the phone was skipped; judge the motion in daily use. [OUTCOME](docs/plans/page-transitions/OUTCOME.md)
- **seal-flow:** the phone checks were skipped; watch reveal frame skips, late images, haptics, TalkBack and cloth colours. [OUTCOME](docs/plans/seal-flow/OUTCOME.md)
- **memory-reminders:** on the phone, TalkBack by touch, no vibration from a cards notification, and real alarm lateness. [OUTCOME](docs/plans/memory-reminders/OUTCOME.md)
- **Licensed translations:** with a real key, smoke-test NIV/ESV and the switch (no duplicate reminders). [OUTCOME](docs/plans/memory-reminders/OUTCOME.md)
- **end-of-book:** final review of D2, D5/D6, D10, D18 and LOW 6; the live-region fix is unheard on a device. [OUTCOME](docs/plans/end-of-book/OUTCOME.md)
- **small-bugs:** final review of D8, D13 and the hidden drawing Switch in uiautomator. [OUTCOME](docs/plans/small-bugs/OUTCOME.md)
- **study-notes:** judge study-note scroll/drop smoothness on real hardware (software rendering p90 was 85 ms closed, 121 ms following, 150 ms drop/raise). [PROGRESS](docs/plans/study-notes/PROGRESS.md)
- **Old remote branches:** say yes before the merged ones (such as `origin/feat/reading-motion`) are deleted; it can't be undone.
- **Cultural review:** find someone competent in Jewish biblical practice to review the origin context line. [plan](docs/plans/one-blue-thread-rebrand/plan.html)
- **Component renderer:** decide whether tests may add `react-native-web` for real render tests.
