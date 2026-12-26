import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { heldClothKey, holdClothImage, peekHeldCloth, releaseHeldCloth } from '../src/ui/art/heldCloth';
import { CLOTH_BLEED, CLOTH_MAX_WIDTH, ZONE_GUTTER, journalClothWidth } from '../src/flow/journalLayout';
import { tokens } from '../src/ui/tokens';
import { H, W } from '../src/tapestry/scene';

// seal-flow S03 timing — the held bands as one image (no canvas during the page slide).

const img = (uri: string) => ({ uri, width: 380, height: Math.round((380 * H) / W) });

describe('the held cloth image: one slot, never more', () => {
  beforeEach(() => releaseHeldCloth());

  it('holds one image; a new key replaces the old one, and the same key is not rebuilt', () => {
    let builds = 0;
    expect(holdClothImage('a', () => (builds++, img('A')))?.uri).toBe('A');
    expect(holdClothImage('a', () => (builds++, img('A2')))?.uri).toBe('A');
    expect(builds).toBe(1);
    holdClothImage('b', () => img('B'));
    expect(heldClothKey()).toBe('b');
    expect(peekHeldCloth('a')).toBeNull();
    expect(peekHeldCloth('b')?.uri).toBe('B');
  });

  it('a failed or empty build holds nothing (and drops what was held)', () => {
    holdClothImage('a', () => img('A'));
    expect(holdClothImage('b', () => null)).toBeNull();
    expect(heldClothKey()).toBeNull();
    expect(
      holdClothImage('c', () => {
        throw new Error('no surface');
      }),
    ).toBeNull();
    expect(heldClothKey()).toBeNull();
  });

  it('peek never builds; release drops it, or only the given key’s', () => {
    expect(peekHeldCloth(undefined)).toBeNull();
    holdClothImage('a', () => img('A'));
    releaseHeldCloth('other');
    expect(heldClothKey()).toBe('a');
    releaseHeldCloth('a');
    expect(heldClothKey()).toBeNull();
    holdClothImage('a', () => img('A'));
    releaseHeldCloth();
    expect(peekHeldCloth('a')).toBeNull();
  });
});

describe('the journal cloth width is the column’s own (E11: whole hanging, never cropped)', () => {
  it('is the window less the right inset and the gutters, plus the bleed; capped on a wide window', () => {
    expect(ZONE_GUTTER).toBe(tokens.reading.gutter);
    expect(CLOTH_BLEED).toBe(tokens.reading.gutter - 10);
    // A phone (412 pt), no inset: the column the journal lays out.
    expect(journalClothWidth(412, 0)).toBe(412 - 2 * tokens.reading.gutter + 2 * (tokens.reading.gutter - 10));
    expect(journalClothWidth(412, 24)).toBe(journalClothWidth(412, 0) - 24);
    // E11 (768 pt): the plate's ~540 pt column, so the height (width × H/W) holds the whole cloth.
    expect(journalClothWidth(768, 0)).toBe(CLOTH_MAX_WIDTH);
    expect(journalClothWidth(0, 0)).toBe(0);
  });

  it('the journal lays out with these very constants and gives the cloth this width', () => {
    const zone = readFileSync(join(__dirname, '..', 'src/flow/DismissalZone.tsx'), 'utf8');
    expect(zone).toMatch(/import \{ CLOTH_BLEED, ZONE_GUTTER, journalClothWidth, offerSheetWidth, offerThumbSize \} from '\.\/journalLayout';/);
    expect(zone).toMatch(/zone: \{[^}]*paddingHorizontal: ZONE_GUTTER,/);
    expect(zone).toMatch(/cloth: \{[^}]*marginHorizontal: -CLOTH_BLEED,/);
    expect(zone).toMatch(/const clothWidth = journalClothWidth\(windowWidth, insets\.right\);/);
    expect(zone).toMatch(/width=\{clothWidth\}\s+onActivate=/);
    expect(zone).not.toMatch(/const CLOTH_BLEED =/);
    const flow = readFileSync(join(__dirname, '..', 'src/flow/Flow.tsx'), 'utf8');
    // Read's container pads only the right inset: the column's one inset.
    expect(flow).toMatch(/paddingTop: insets\.top, paddingBottom: insets\.bottom, paddingRight: insets\.right \}/);
    expect(flow).toMatch(/const clothWidth = journalClothWidth\(frameWidth, insets\.right\);/);
    // Tapestry draws its height from the width it is given.
    const tapestry = readFileSync(join(__dirname, '..', 'src/ui/art/Tapestry.tsx'), 'utf8');
    expect(tapestry).toMatch(/const h = w > 0 \? \(w \* H\) \/ W : 0;/);
    expect(tapestry).toMatch(/style=\{\[\{ width: width \?\? '100%', aspectRatio: W \/ H \}, style\]\}/);
  });
});
