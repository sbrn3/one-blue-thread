// tapestry-art fidelity: the valley stands where the plates show it. The
// drawing study (docs/plans/tapestry-art/loom.js) is run here on a canvas that
// draws nothing, so every expected number below is the study's own.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { W, boundsOf, drawsOf, groupsOf, pointsOf, type Dye, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
import { STUDY, VALLEY, valleyCloth, valleyInk } from '../src/tapestry/valley';

/** The plates' registration rule: 2% of the scene's width. */
const TOL = 0.02 * W;

interface Mark {
  what: string;
  /** The study's generator state at this mark. */
  state: number;
  v: number[];
}

/** loom.js with a mark at each object, reporting the numbers it is drawn from. */
function loadStudy() {
  let src = readFileSync('docs/plans/tapestry-art/loom.js', 'utf8').replace(/\r/g, '');
  const swap = (from: string, to: string) => {
    expect(src.split(from), from).toHaveLength(2);
    src = src.replace(from, () => to);
  };
  const after = (sig: string, what: string, values = '') => swap(sig, `${sig}mark('${what}',r,[${values}]);`);
  swap(
    'return () => { i=(Math.imul(1664525,i)+1013904223)>>>0; return i/4294967296; };',
    'const g=()=>{i=(Math.imul(1664525,i)+1013904223)>>>0;return i/4294967296};g.state=()=>i;return g;',
  );
  after('function hills(r,base=210,print){', 'hills');
  after(
    'const p=r()*6,v=r()*3,fn=x=>base+(j-2)*13+11*sin(x*.017+p)+6*cos(x*.033+v)+2.3*sin(x*.13+p)+.88*sin(x*.32);',
    'ridge',
    'j,...Array.from({length:191},(_,i)=>fn(i*4-2))',
  );
  after('const f=surface(j);', 'fields', 'j');
  after('function tree(x,y,h,r,lit,print){', 'tree', 'x,y,h,+lit');
  swap("const river=path('M379 220", "mark('river',r,[]);const river=path('M379 220");
  after('c.save();if(sign<0){c.translate(W,0);c.scale(-1,1)}', 'grove', 'sign');
  after('function bough(r,blossom,print){', 'bough');
  swap('if(print)return;\n    for(let i=0;i<36;i++){', "if(print)return;mark('flowers',r,[]);\n    for(let i=0;i<36;i++){");
  after('function flower(x,y,k,r){', 'flower', 'x,y,k');
  swap(
    'place(a,108+21*cos(i*2.4)+r()*16,.75+r()*.48,r()*.4-.22,()=>',
    "place(...((...at)=>(mark('bird',r,at),at))(a,108+21*cos(i*2.4)+r()*16,.75+r()*.48,r()*.4-.22),()=>",
  );
  after('function engravedSky(r,print,moon){', 'header', '+moon');
  swap('return {draw,engrave', 'return {seed,valley,fabricFor,canvas(x){c=x},draw,engrave');
  const nothing: unknown = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nothing),
    set: () => true,
    apply: () => nothing,
    construct: () => nothing as object,
  });
  const marks: Mark[] = [];
  const mark = (what: string, r: { state: () => number }, v: number[]) => void marks.push({ what, state: r.state(), v });
  const page = { createElement: () => ({ getContext: () => nothing }) };
  const Path = function () {
    return nothing;
  };
  const loom = new Function('document', 'Path2D', 'mark', `${src};return tapestryLoom;`)(page, Path, mark);
  const taken = () => marks.splice(0);
  return {
    cloth(hour: string, verse = ''): Mark[] {
      loom.fabricFor({ book: 'ecclesiastes', reread: false, verse, days: 0, phase: 'closed', treatment: 'linen' }, hour);
      return taken();
    },
    ink(): Mark[] {
      loom.canvas(nothing);
      const print = Object.fromEntries(['ground', 'ink', 'accent', 'bright', 'mid', 'soft', 'shade'].map((k) => [k, '#000000']));
      loom.valley(loom.seed(156202), true, true, null, print);
      return taken();
    },
  };
}

const study = loadStudy();
const INK = study.ink();
const CLOTH = {
  'moon/bud': study.cloth('night'),
  'moon/bloom': study.cloth('night', '12/almond'),
  'sun/bud': study.cloth('dawn'),
  'sun/bloom': study.cloth('dawn', '12/almond'),
};
const of = (marks: Mark[], what: string) => marks.filter((m) => m.what === what);

const VERSES = [18, 26, 22, 16, 20, 12, 29, 17, 18, 20, 10, 14];
/** Ecclesiastes with chapters 1, 2, … (or `order`) woven, each in its light. */
function snap(light: readonly Dye[], order = light.map((_, i) => i + 1)): WeaveSnapshot {
  return {
    book: 'ecclesiastes',
    chapterTotal: 12,
    chapters: order.map((chapter, i) => {
      const verseIds = Array.from({ length: VERSES[chapter - 1] }, (_, v) => chapter * 1000 + v + 1);
      return { chapter, verseIds, covered: verseIds, light: verseIds.map(() => light[i]) };
    }),
  };
}
const all = (dye: Dye) => snap(VERSES.map(() => dye));
const layer = (s: Scene, id: string) => groupsOf(s.root).find((g) => g.id === id);
const sceneOf = {
  'moon/bud': valleyCloth(all('night')),
  'moon/bloom': valleyCloth(all('night'), true),
  'sun/bud': valleyCloth(all('dawn')),
  'sun/bloom': valleyCloth(all('dawn'), true),
};
const KINDS = Object.keys(CLOTH) as (keyof typeof CLOTH)[];
const DRAWINGS: [string, Scene, Mark[]][] = [['ink', valleyInk(), INK], ...KINDS.map((k): [string, Scene, Mark[]] => [k, sceneOf[k], CLOTH[k]])];

describe('the valley’s land is the study’s', () => {
  it('starts every object from the state the study’s one stream had reached', () => {
    for (const [name, , marks] of DRAWINGS) {
      const [gw, ge] = of(marks, 'grove');
      const [bw, be] = of(marks, 'bough');
      expect(STUDY[name as keyof typeof STUDY], name).toEqual({
        hills: of(marks, 'hills')[0].state,
        fields: of(marks, 'fields')[0].state,
        river: of(marks, 'river')[0].state,
        grove: { west: gw.state, east: ge.state },
        bough: { west: bw.state, east: be.state },
        flowers: of(marks, 'flowers')[0]?.state ?? 0,
      });
    }
  });

  it('draws the three ridges on the study’s contours', () => {
    for (const [name, scene, marks] of DRAWINGS) {
      const ridges = of(marks, 'ridge');
      expect(ridges).toHaveLength(3);
      for (const { v } of ridges) {
        const [j, ...ys] = v;
        const pts = pointsOf(scene.supports.find((s) => s.id === `hills/ridge${j}`)!.d);
        // Both sample every fourth unit from -2.
        ys.forEach((y, i) => {
          expect(pts[i][0]).toBe(i * 4 - 2);
          expect(Math.abs(pts[i][1] - y), `${name} ridge${j} x${i * 4 - 2}`).toBeLessThan(0.1);
        });
      }
    }
  });

  it('leaves the moon’s and the sun’s base clear of the far ridge, as every plate does', () => {
    for (const k of KINDS) {
      const ridge = pointsOf(sceneOf[k].supports.find((s) => s.id === 'hills/ridge0')!.d);
      // The disc (radius 51 about 380,130) at each x, against the ridge below it: at most a sliver is hidden.
      const covered = ridge.filter(([x, y]) => Math.abs(x - 380) < 40 && y < 130 + Math.sqrt(51 ** 2 - (x - 380) ** 2) - 0.005 * W);
      expect(covered, k).toEqual([]);
    }
  });

  it('stands all twenty cypresses at the study’s height, each light or dark as the study has it', () => {
    for (const [name, scene, marks] of DRAWINGS) {
      const trees = of(marks, 'tree');
      expect(trees).toHaveLength(20);
      const drawn = scene.protected.filter((p) => p.id.startsWith('tree/'));
      expect(drawn).toHaveLength(20);
      const [pale, dark] = name === 'ink' ? ['ink', 'ground'] : ['#ffdfa1', VALLEY.dyes![name.startsWith('moon') ? 'night' : 'dawn'][4]];
      const fills = drawsOf(scene.root).filter((d) => d.style === 'fill');
      trees.forEach(({ v: [x, y, h, lit] }, i) => {
        const b = boundsOf(drawn[i].d);
        const X = i >= 16 ? W - x : x;
        const at = `${name} ${drawn[i].id}`;
        expect(Math.abs((b.x0 + b.x1) / 2 - X), at).toBeLessThan(TOL);
        expect(Math.abs(b.y0 - (y - h)), at).toBeLessThan(1);
        expect(fills.find((d) => d.d.includes(drawn[i].d))?.paint, at).toBe(lit ? pale : dark);
      });
    }
  });

  it('roots all thirty-six meadow plants where the study does', () => {
    for (const k of KINDS) {
      const pts = drawsOf(layer(sceneOf[k], 'flowers')!).flatMap((d) => pointsOf(d.d));
      const plants = of(CLOTH[k], 'flower');
      expect(plants).toHaveLength(36);
      for (const { v: [x, y] } of plants) {
        expect(Math.min(...pts.map(([u, w]) => Math.hypot(u - x, w - y))), `${k} ${x},${y}`).toBeLessThan(0.1);
      }
    }
  });
});

describe('the valley’s sky follows the light', () => {
  const stars = (s: Scene) => layer(s, 'sky')!.items.filter((n) => n.kind === 'draw' && n.style === 'fill' && n.paint === '#fff1bd').length;

  it('hangs a whole sun and four birds by day, a crescent and stars at night, and keeps the arc', () => {
    for (const dye of ['dawn', 'day', 'dusk'] as const) {
      const s = valleyCloth(all(dye));
      expect(layer(s, 'sky/moon'), dye).toBeUndefined();
      expect(stars(s), dye).toBe(0);
      const disc = drawsOf(layer(s, 'sky/sun')!).find((d) => typeof d.paint !== 'string' && d.paint.kind === 'linear')!;
      // One circle, never cut by a second.
      expect(disc.d.match(/M/g), dye).toHaveLength(1);
      const sun = boundsOf(s.protected.find((p) => p.id === 'sun')!.d);
      expect([(sun.x0 + sun.x1) / 2, (sun.y0 + sun.y1) / 2], dye).toEqual([380, 130]);
      const birds = pointsOf(drawsOf(layer(s, 'sky/birds')!).map((d) => d.d).join(''));
      expect(of(CLOTH['sun/bud'], 'bird')).toHaveLength(4);
      for (const { v: [x, y] } of of(CLOTH['sun/bud'], 'bird')) {
        expect(birds.some(([u, w]) => Math.hypot(u - x, w - y) < 1), `${dye} bird ${x}`).toBe(true);
      }
      expect(s.protected.filter((p) => p.id.startsWith('dial/phase')), dye).toHaveLength(7);
    }
    const night = sceneOf['moon/bud'];
    expect(layer(night, 'sky/moon')).toBeDefined();
    expect(layer(night, 'sky/sun')).toBeUndefined();
    expect(layer(night, 'sky/birds')).toBeUndefined();
    expect(stars(night)).toBeGreaterThan(0);
  });

  it('keeps the crescent in every Read header, by day and night, as plates e01–e12 ink and day', () => {
    // loom.js engravedSky(r, print, moon): Ecclesiastes always passes the moon.
    expect(of(INK, 'header').map((m) => m.v)).toEqual([[1]]);
    expect(layer(valleyInk(), 'sky/moon')).toBeDefined();
    expect(layer(valleyInk(), 'sky/sun')).toBeUndefined();
    expect(layer(valleyInk(), 'sky/birds')).toBeUndefined();
  });

  it('weaves each light its own sky over one land, that of the lowest woven verse', () => {
    const mixed = valleyCloth(snap(['night', 'night', 'dawn', 'day', 'dusk', 'night', 'day', 'dawn', 'day', 'day', 'night', 'dusk']));
    expect(mixed.dyes!.map((d) => d.dye)).toEqual(['dawn', 'day', 'dusk', 'night']);
    for (const dye of ['dawn', 'day', 'dusk']) {
      expect(layer(mixed, `${dye}:sky/sun`), dye).toBeDefined();
      expect(layer(mixed, `${dye}:sky/moon`), dye).toBeUndefined();
    }
    expect(layer(mixed, 'night:sky/moon')).toBeDefined();
    expect(layer(mixed, 'night:sky/sun')).toBeUndefined();
    const ridges = (s: Scene) => s.supports.filter((p) => p.kind === 'ridge').map((p) => p.d);
    expect(ridges(mixed)).toEqual(ridges(sceneOf['moon/bud']));
    // A later chapter in another light never moves what is woven.
    expect(ridges(valleyCloth(snap(['dawn'])))).toEqual(ridges(sceneOf['sun/bud']));
    expect(ridges(valleyCloth(snap(['dawn', 'night'])))).toEqual(ridges(sceneOf['sun/bud']));
    // By chapter, not by position in the list.
    expect(ridges(valleyCloth(snap(['night', 'dawn'], [5, 2])))).toEqual(ridges(sceneOf['sun/bud']));
  });

  it('dyes the day’s hills and fields teal, as plate e-day', () => {
    const [, , , , , near, far] = VALLEY.dyes!.day;
    for (const c of [near, far]) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      expect(g, c).toBeGreaterThan(r);
      expect(Math.abs(g - b), c).toBeLessThan(20);
    }
  });
});
