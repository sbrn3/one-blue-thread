import { describe, expect, it } from 'vitest';
import {
  journalHeadings, ledgerSlugs, markdownItems, ownerItems, planDrift, referencesIn, staleOpenItems,
} from '../scripts/lib/catch-me-up-parse.mjs';

const status=`# Status

This page holds one thing: what needs the owner.

- **Ideas and bugs:** GitHub issues.

## Needs the owner

- **knot-declutter:** 🔨 check the reading history on the phone.
  PR #24 on \`fix/knot-declutter\` is MERGEABLE.
- **Cultural review:** find a reviewer.
      Continuation line.
`;

const ledger=`| Slug | Intent | Status | Next action |
|------|--------|--------|-------------|
| knot-declutter | Fix the knot | 🔨 implementation complete | PR #24 |
| [app-quality-foundations](app-quality-foundations/plan.html) | Fonts | ✅ shipped | Merged |
| one-blue-thread-rebrand | Rename | 🔨 launch gated | Review |

Status: 📋 planned · 🔨 in progress.
`;

describe('catch-me-up doc parsing', () => {
  it('groups bullets with their indented continuation lines and reads the first marker', () => {
    const [knot,review]=markdownItems(status).filter((item)=>item.section==='Needs the owner');
    expect(knot.marker).toBe('🔨');
    expect(knot.text).toContain('fix/knot-declutter');
    expect(review.marker).toBeNull();
  });

  it('extracts issue ranges, branches and SHAs but not hex colours', () => {
    const refs=referencesIn('PRs #11–#17, PR #24 on `fix/knot-declutter` at `2118227`, warp `#8F8779`, `v0.6.0`');
    expect(refs.numbers).toEqual([11,12,13,14,15,16,17,24]);
    expect(refs.branches).toEqual(['fix/knot-declutter']);
    expect(refs.shas).toEqual(['2118227']);
  });

  it('flags only open items whose references have already landed', () => {
    const findings=staleOpenItems(markdownItems(status),{
      prs:new Map([[24,{state:'MERGED'}],[11,{state:'MERGED'}]]),
      issues:new Map(),
      mergedBranches:new Set(['fix/knot-declutter']),
      shaOnMain:()=>false,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0].evidence).toEqual(['PR #24 merged','`fix/knot-declutter` merged']);
  });

  it('does not flag open items whose PRs are still open', () => {
    const findings=staleOpenItems(markdownItems(status),{
      prs:new Map([[24,{state:'OPEN'}]]),issues:new Map(),mergedBranches:new Set(),shaOnMain:()=>false,
    });
    expect(findings).toEqual([]);
  });

  it('reads bracketed links in the ledger as slugs', () => {
    expect(ledgerSlugs(ledger)).toEqual(['knot-declutter','app-quality-foundations','one-blue-thread-rebrand']);
    expect(ledgerSlugs(ledger.replace(/\n/g,'\r\n'))).toEqual(['knot-declutter','app-quality-foundations','one-blue-thread-rebrand']);
  });

  it('reports a slug listed twice and a plan folder the ledger misses', () => {
    const doubled=`${ledger}| [knot-declutter](knot-declutter/plan.html) | Fix the knot | ✅ shipped | Merged |\n`;
    expect(planDrift(ledgerSlugs(doubled),['knot-declutter','app-quality-foundations','orphan-plan'])).toEqual([
      '`knot-declutter`: listed 2 times in the plans ledger',
      '`docs/plans/orphan-plan/`: missing from the plans ledger',
    ]);
    expect(planDrift(ledgerSlugs(ledger),['knot-declutter','app-quality-foundations'])).toEqual([]);
  });

  it('lists what needs the owner, with continuation lines', () => {
    expect(ownerItems(status)).toEqual([
      'knot-declutter: 🔨 check the reading history on the phone. PR #24 on `fix/knot-declutter` is MERGEABLE.',
      'Cultural review: find a reviewer. Continuation line.',
    ]);
    expect(ownerItems(status.replace(/\n/g,'\r\n'))).toHaveLength(2);
    expect(ownerItems('# Status\n\n- not under the heading\n')).toEqual([]);
  });

  it('finds the newest journal entries', () => {
    expect(journalHeadings('# Journal\n\n## 2026-09-07 — b\n\n## 2026-09-06 — a\n',1)).toEqual(['2026-09-07 — b']);
  });
});
