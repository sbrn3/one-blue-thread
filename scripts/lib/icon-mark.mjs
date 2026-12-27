// The mark: an ink swallow carrying a loose blue thread (variant A of
// docs/plans/app-icon/mockup.html, ported from its swallow() drawing).
//
// Coordinates are the mockup's 200-unit launcher box; scripts/build-icons.mjs
// places the drawing on each canvas. The mockup paints "ground" (linen) over
// the bird for its engraved cuts. Here every such cut is a real hole: the
// layers are transparent and a themed launcher replaces every colour with one
// tint, so painted linen would show up as a solid patch. Each cut becomes
// black in an SVG mask over everything painted BEFORE it, which reproduces the
// mockup's paint order exactly:
//   cord + far wing        ← cut by the far-wing engraving
//   + body + near wing     ← cut by the body/near-wing engraving and the eye
//   + eye glint            (painted last, so it survives inside the eye hole)
// An overlapping near wing therefore still covers the rear wing, and nothing
// outside the bird is ever painted: no crop, no opaque rectangle.
//
//   variant 'colour' — the full-colour launcher and splash: ink #171C27 bird,
//                      5.4-unit #203989 cord, fine engraving and eye glint.
//   variant 'mono'   — the themed (tinted) icon: the mockup's themed paths,
//                      6.7-unit cord and coarse cuts, one black silhouette.
//   variant 'small'  — the browser tab, from drawing('swallow','linen',16): the
//                      colour inks, a single 10-unit sweep for the cord, the
//                      wider themed cuts and no eye, so it reads at 16 px.
//
// `id` prefixes every mask ID so several marks can share one document.
const INK = '#171C27';    // tokens day ink
const THREAD = '#203989'; // tokens day accent
const HOLE = '#000';

const many = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const fill = (d, c) => `<path d="${d}" fill="${c}"/>`;
const stroke = (d, w, c) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
const circle = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const group = (tr, s) => `<g transform="${tr}">${s}</g>`;
// Generous bounds: the drawing never leaves its 200-unit box.
const mask = (id, holes) =>
  `<mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="240" height="240">` +
  `<rect x="-20" y="-20" width="240" height="240" fill="#fff"/>${holes}</mask>`;

const CORD = 'M168 78C189 134 100 122 107 150C113 174 152 144 122 138C104 134 83 166 54 160';
const SWEEP = 'M168 78C193 144 104 120 63 154';
const FAR = 'M99 99C113 84 103 50 137 24Q130 41 134 57L131 55L134 66L131 65L131 77L107 98Z';
const BIRD = 'M23 106Q44 112 66 104C75 101 81 96 86 91C102 80 122 83 135 73C145 65 157 66 164 73L179 76L162 82C150 89 152 109 123 116C109 120 89 113 75 118Q56 124 26 143Q45 123 55 116Q38 115 23 106Z';
const NEAR = 'M90 105C77 85 55 92 39 73Q50 76 56 75Q39 72 32 60Q39 64 50 64Q38 59 29 46Q43 53 52 54L34 32C83 45 96 54 119 88L101 102Z';
const FAR_CUTS = 'M111 84Q126 45 134 29Q126 52 117 85ZM119 82Q126 59 130 48L123 81ZM125 81L129 63L128 79Z';
const FINE_CUTS =
  'M39 36Q86 53 106 81Q85 57 39 36Z M43 45Q78 57 99 84Q76 60 43 45Z M37 52Q75 63 90 87Q70 65 37 52Z M41 65Q65 69 82 86Q61 71 41 65Z M47 76Q61 78 77 86Q60 80 47 76Z ' +
  'M64 70Q78 71 80 80Q77 75 64 70Z M86 69Q99 75 102 86Q95 76 86 69Z M96 65Q109 78 111 87Q104 73 96 65Z M102 67Q111 78 124 76L116 83Z ' +
  'M33 138L72 111L68 116Z M36 110L73 107L62 112Z M65 107L89 97L76 105Z M74 109L88 102L83 107Z ' +
  'M86 112Q123 121 145 93Q126 124 86 112Z M89 108Q110 112 125 105Q112 114 89 108Z M142 86Q150 80 161 80Q149 83 142 86Z';
const THEMED_CUTS = 'M41 41Q89 57 100 90Q79 62 41 41Z M97 61L115 81L127 77L119 63L114 57Z';

export function markSVG({ variant, id = 'm' }) {
  if (!['colour', 'mono', 'small'].includes(variant)) throw new Error(`markSVG: unknown variant ${variant}`);
  const fine = variant === 'colour';
  const tiny = variant === 'small';
  const body = variant === 'mono' ? HOLE : INK;
  const accent = variant === 'mono' ? HOLE : THREAD;

  const cord = tiny ? stroke(SWEEP, 10, accent) : stroke(CORD, fine ? 5.4 : 6.7, accent);
  const rear = cord + fill(FAR, body);
  const front = fill(BIRD, body) + fill(NEAR, body);
  const cuts = fine
    ? fill(FINE_CUTS, HOLE) +
      many(10, (i) => group(`translate(${81 + i * 4} ${82 + (i % 3) * 3 + i * 0.7}) rotate(${i * 4})`, fill('M-1 0Q2 2 4 7Q1 5 -1 0Z', HOLE))) +
      circle(154, 76, 2.45, HOLE)
    : fill(THEMED_CUTS, HOLE) + (tiny ? '' : circle(154, 76, 3.7, HOLE));

  let defs = mask(`${id}-body`, cuts);
  let under = rear;
  if (fine) {
    defs += mask(`${id}-far`, fill(FAR_CUTS, HOLE));
    under = `<g mask="url(#${id}-far)">${rear}</g>`;
  }
  const glint = fine ? circle(154.7, 75.4, 0.78, INK) : '';

  return (
    `<g stroke-linecap="round" stroke-linejoin="round">` +
    group('translate(0 1)', `<defs>${defs}</defs><g mask="url(#${id}-body)">${under}${front}</g>${glint}`) +
    `</g>`
  );
}
