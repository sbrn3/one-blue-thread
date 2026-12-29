// Book Editions · Wave 1 (Ruth & Jonah) — visual study & plate library.
// Ported from docs/plans/tapestry-art/loom.js and src/ui/art/geometry.ts grammar.
// 100% deterministic seeded LCG — zero Math.random(). Synthetic previews only.
(function (global) {
  'use strict';

  const W = 760, H = 504, Y0 = 41, Y1 = 420, PI = Math.PI, TAU = PI * 2;
  const { sin, cos, abs, floor, round, min, max, pow, sqrt, hypot } = Math;

  function seed(n) {
    let i = n >>> 0;
    return () => {
      i = (Math.imul(1664525, i) + 1013904223) >>> 0;
      return i / 4294967296;
    };
  }

  const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
  const mix = (x, y, t) => x + (y - x) * t;
  const PAPER = '#ffdfa1';
  const SHADOW = '#0b1c44';
  const IVORY = '#fff1bd';
  const GOLD = '#ffcc6a';
  const INK = '#102742';

  // Exact dye palettes from loom.js skyDyes (plus DAY fitted to j-day/e-day)
  const DYES = {
    dawn: ['#145c83', '#81c7bb', '#ffd18a', '#fb8234', '#042940', '#03657c', '#209b9b', '#c97721', '#fac052'],
    day: ['#3f77a5', '#79c9da', '#feecbc', '#f6cf8a', '#193b52', '#1c7785', '#4e9197', '#c9803a', '#f6c25a'],
    dusk: ['#933d50', '#ef8d5a', '#f9bf65', '#ffdf94', '#2c2347', '#663f70', '#9f6682', '#ce6236', '#fead4d'],
    night: ['#050f44', '#103286', '#514698', '#c2577d', '#0a1138', '#102e78', '#3756af', '#d74a54', '#f3ab57'],
  };

  // Ruth's warm Bethlehem variant adjusts mid-field/earth tones while keeping the 4-light sky dyes
  const RUTH_DYES = {
    dawn: ['#195d82', '#86c5b6', '#ffda96', '#f2954b', '#172638', '#2f5a57', '#557d72', '#b9782e', '#f2bf58'],
    day: ['#3d76a1', '#88cbd6', '#fdf0c2', '#f3cd85', '#1b3646', '#2e6f71', '#5a8f82', '#c38436', '#f5c75c'],
    dusk: ['#8a3b4f', '#ea8c56', '#f8c169', '#ffe19b', '#28203f', '#5e4163', '#966375', '#c86a34', '#f8b251'],
    night: ['#09123f', '#153479', '#4a478f', '#b45c7d', '#0d1537', '#1a356e', '#3a599c', '#bc6349', '#efb35a'],
  };

  // Jonah's dramatic Mediterranean storm-teal variant
  const JONAH_DYES = {
    dawn: ['#114b6a', '#5ca3a7', '#f7cf92', '#e9894b', '#062033', '#0e4f68', '#297a89', '#b87236', '#edc168'],
    day: ['#2b6185', '#68aebc', '#f3e5bc', '#e6c58b', '#122c40', '#165e73', '#3b8291', '#b87f47', '#eac26f'],
    dusk: ['#6f334a', '#c96f54', '#eba862', '#fad592', '#1c1d3d', '#3e3d6b', '#6d5e80', '#b55c3c', '#f0aa55'],
    night: ['#040d33', '#0c2766', '#2c417d', '#7c537a', '#06112d', '#0c2559', '#254a8a', '#9c524b', '#dfb062'],
  };

  const PRINTS = {
    night: { ground: '#0f1d38', ink: '#becde6', accent: '#f9d391', bright: '#dae5f2', mid: '#8fa8cb', soft: '#223656', shade: '#162844' },
    day: { ground: '#f4f1e9', ink: '#1b3884', accent: '#e0502a', bright: '#1b3884', mid: '#a8b5d0', soft: '#e4dfd0', shade: '#efe3cb' },
  };

  const VIEWS = {
    ruth: [
      [20, 56, 520],   // Ch 1: Moab ridges, rising sun, valley road toward Bethlehem
      [0, 128, 520],   // Ch 2: Terraced barley fields & lone terebinth tree
      [145, 112, 510], // Ch 3: Circular stone threshing floor below Bethlehem's ridge
      [0, 45, 760],    // Ch 4: Full panorama with the gate of Bethlehem
    ],
    jonah: [
      [0, 68, 620],    // Ch 1: Stormy western sea, breaking sky & Tarshish ship
      [30, 148, 480],  // Ch 2: Deep ocean swells & rocky coastal breakers
      [270, 68, 490],  // Ch 3: Walled Nineveh rising above the eastern bluffs
      [0, 45, 760],    // Ch 4: Full panorama from stormy sea to Nineveh & vine-draped booth
    ],
  };

  const VIEW_LABELS = {
    ruth: [
      'Ch 1 · Moab ridge & road to Bethlehem',
      'Ch 2 · Terraced barley fields & terebinth',
      'Ch 3 · Stone threshing floor below the hill',
      'Ch 4 · Full panorama & gate of Bethlehem',
    ],
    jonah: [
      'Ch 1 · Breaking storm sky & Tarshish ship',
      'Ch 2 · Deep swells & rocky coastal breakers',
      'Ch 3 · Walled Nineveh on the eastern bluff',
      'Ch 4 · Full panorama & vine-draped booth',
    ],
  };

  // Offscreen helpers
  function mkCanvas(w, h, scale = 2) {
    const cv = document.createElement('canvas');
    cv.width = w * scale;
    cv.height = h * scale;
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return { cv, ctx };
  }

  function makePen(ctx) {
    const path = (d, fill, stroke, width = 1) => {
      const shape = typeof d === 'string' ? new Path2D(d) : d;
      if (fill) { ctx.fillStyle = fill; ctx.fill(shape); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(shape); }
      return shape;
    };
    const line = (x, y, u, v, col, w = 1) => {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.stroke();
    };
    const rect = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
    const dot = (x, y, r, fill, stroke, w = 1) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); }
    };
    const diamond = (x, y, w, h, col, edge, l = 1) => {
      const p = new Path2D();
      p.moveTo(x, y - h); p.lineTo(x + w, y); p.lineTo(x, y + h); p.lineTo(x - w, y); p.closePath();
      path(p, col, edge, l);
    };
    const star = (x, y, r, col, w = 0.64) => {
      const p = new Path2D();
      p.moveTo(x, y - r);
      p.quadraticCurveTo(x + r * 0.065, y - r * 0.09, x + r * w, y);
      p.quadraticCurveTo(x + r * 0.065, y + r * 0.09, x, y + r);
      p.quadraticCurveTo(x - r * 0.065, y + r * 0.09, x - r * w, y);
      p.quadraticCurveTo(x - r * 0.065, y - r * 0.09, x, y - r);
      path(p, col);
    };
    const gradient = (y, h, cols) => {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col));
      return g;
    };
    const light = (x, y, r, col) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col); g.addColorStop(1, col.slice(0, 7) + '00');
      rect(x - r, y - r, 2 * r, 2 * r, g);
    };
    const clip = (p, fn) => { ctx.save(); ctx.clip(p); fn(); ctx.restore(); };
    const place = (x, y, k, angle, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(k, k); fn(); ctx.restore(); };
    const trace = (fn, step = 2.5, start = -2, end = W + 2) => {
      const p = new Path2D();
      p.moveTo(start, fn(start));
      for (let i = start + step; i <= end; i += step) p.lineTo(i, fn(i));
      return p;
    };
    const below = (fn, step = 2.5) => {
      const p = trace(fn, step);
      p.lineTo(W + 2, Y1 + 4); p.lineTo(-2, Y1 + 4); p.closePath();
      return p;
    };
    const stitches = (curve, num, dy, col, weight, offset = 0) => {
      for (let i = 1; i <= num; i++) {
        path(trace((x) => curve(x + offset * i) + i * dy + 0.56 * sin(x * 0.15 + i * 0.8), 3), null, col, weight + (i % 5 === 0 ? 0.45 : 0));
      }
    };
    const leaf = (x, y, a, len, wid, fill, vein) => {
      place(x, y, 1, a, () => {
        const p = new Path2D();
        p.moveTo(0, 0);
        p.quadraticCurveTo(len * 0.36, -wid, len, 0);
        p.quadraticCurveTo(len * 0.5, wid * 0.84, 0, 0);
        path(p, fill, vein, 0.78);
        line(1, 0, len * 0.82, 0, vein, 0.68);
      });
    };
    return { ctx, path, line, rect, dot, diamond, star, gradient, light, clip, place, trace, below, stitches, leaf };
  }

  // ---------------------------------------------------------------------------
  // Shared tapestry loom layers (border, fringe, linen grain, bare warp)

  let cachedBorder = null, cachedGrain = null, cachedWarp = null;

  function drawBorder() {
    if (cachedBorder) return cachedBorder;
    const { cv, ctx } = mkCanvas(W, H, 2);
    const p = makePen(ctx);
    const r = seed(194), pitch = W / 23;
    // Knotted warp fringe bundles (76 across, matching loom.js)
    for (let i = 0; i < 76; i++) {
      const x = 5 + i * 10, h = 22 + 10 * r(), s = (r() - 0.5) * 6;
      for (let j = 0; j < 6; j++) {
        const z = x + (j - 2.5) * 1.55, v = 456 + h + r() * 10;
        const q = new Path2D();
        q.moveTo(z, 451);
        q.quadraticCurveTo(x, 464, z + s, v);
        p.path(q, null, '#0b142b', 2.5);
        p.path(q, null, ['#d9b77e', '#8e7760', '#f6d6a2', '#c3a682'][j % 4], 1.34 + r() * 0.62);
      }
      for (let j = 0; j < 3; j++) p.line(x - 2.7, 459 + j * 1.25, x + 2.8, 460 + j * 1.23, j % 2 ? '#ca9d5d' : PAPER, 0.9);
    }
    for (const top of [true, false]) {
      const y = top ? 22 : 439;
      p.rect(0, y - 19, W, 38, top ? '#10224b' : '#172e61');
      for (const s of [-1, 1]) {
        p.line(0, y + 18 * s, W, y + 18 * s, '#ffda94', 1.9);
        p.line(0, y + 15.5 * s, W, y + 15.5 * s, '#f2d08f', 0.74);
        p.line(0, y + 14 * s, W, y + 14 * s, '#7ea1cb', 0.93);
      }
      for (let j = 0; j < 23; j++) {
        const x = (j + 0.5) * pitch;
        if (top) {
          p.diamond(x, y, pitch / 2, 12.6, null, PAPER, 1.77);
          p.diamond(x, y, pitch / 2 - 4.4, 9, null, '#bd945b', 0.89);
          if (j % 2 === 1) { p.star(x, y, 7.2, PAPER, 1); p.diamond(x, y, 2.5, 2.42, SHADOW); }
          else { p.diamond(x, y, 5.8, 3.4, PAPER); p.line(x - 2.5, y, x + 2.5, y, SHADOW, 1); }
          p.diamond(x + pitch / 2, y - 9, 3, 3, PAPER);
          p.diamond(x + pitch / 2, y + 9, 3, 3, PAPER);
        } else {
          p.diamond(x, y, pitch / 2, 12, null, '#ddad70', 1.5);
          p.diamond(x, y, 12, 8, null, '#8995ae', 0.82);
          for (const s of [-1, 1]) {
            p.line(x + 1, y + 12.5 * s, x + pitch / 2, y + 12.5 * s, PAPER, 1);
            p.line(x - 1, y + 12.5 * s, x - pitch / 2, y + 12.5 * s, PAPER, 1);
            p.diamond(x + pitch / 2, y + s * 8, 3, 3, '#e6bd80');
          }
        }
      }
    }
    for (let i = 0; i < 380; i++) p.line(i * 2, 456, i * 2, 458, i % 3 === 0 ? '#ffd990' : '#b79161', 1.47);
    cachedBorder = cv;
    return cv;
  }

  function drawGrain() {
    if (cachedGrain) return cachedGrain;
    const { cv, ctx } = mkCanvas(W, H, 2);
    const p = makePen(ctx);
    const r = seed(566);
    for (let i = 0; i < 330; i++) {
      const x = 1.15 + i * 2.31;
      p.line(x, 3, x, 456, '#040d2f42', 1.18);
      p.line(x + 0.77, 3, x + 0.77, 456, '#ffe6af30', 0.63);
      ctx.setLineDash([1.92, 2.7]);
      ctx.lineDashOffset = i % 2 ? 0 : 2.31;
      p.line(x, 3, x, 456, '#ffecc040', 1.14);
      ctx.setLineDash([]);
    }
    for (let i = 0; i < 196; i++) {
      const y = 3 + i * 2.31;
      p.line(0, y, W, y, '#060d2238', 0.9);
      p.line(0, y + 0.83, W, y + 0.83, '#ffebb523', 0.88);
    }
    for (let i = 0; i < 38000; i++) {
      const x = r() * W, y = 4 + 450 * r();
      p.rect(x, y, 0.54 + r() * 1.4, 0.54 + r(), r() > 0.48 ? '#ffedc22d' : '#0808192c');
    }
    cachedGrain = cv;
    return cv;
  }

  function drawWarp() {
    if (cachedWarp) return cachedWarp;
    const { cv, ctx } = mkCanvas(W, H, 2);
    const p = makePen(ctx);
    p.rect(0, Y0, W, Y1 - Y0, '#e8dcc3');
    const r = seed(901);
    for (let i = 0; i < 152; i++) {
      const x = 2.5 + i * 5;
      p.line(x, Y0, x, Y1, i % 3 === 0 ? '#cbb896' : '#d8c8a9', 1.45);
      p.line(x + 0.8, Y0, x + 0.8, Y1, '#f8efe088', 0.7);
    }
    for (let i = 0; i < 38; i++) {
      const y = Y0 + 6 + i * 10;
      p.line(0, y, W, y, '#c7b59528', 0.8);
    }
    for (let i = 0; i < 900; i++) {
      p.rect(r() * W, Y0 + r() * (Y1 - Y0), 1, 2 + r() * 6, '#bda9881c');
    }
    cachedWarp = cv;
    return cv;
  }

  function chapterDiamonds(p, n, sealedCount) {
    for (let i = 0; i < n; i++) {
      const x = (W * (i + 0.5)) / n;
      p.diamond(x, 439, 17, 12, sealedCount >= i + 1 ? '#ce7738' : SHADOW, PAPER, 2);
      p.diamond(x, 439, 11, 8, SHADOW, IVORY, 1.5);
      if (i + 1 <= sealedCount) p.star(x, 439, 6.4, IVORY, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // Shared sky / cypress / barley / ridge helpers

  function drawSky(p, r, D, night, sunX, sunY, radius, print, opts = {}) {
    if (print) {
      const { ground, accent, bright, ink } = print;
      p.rect(0, 0, W, H, ground);
      for (let i = 0; i < 108; i++) {
        const a = (i * TAU) / 108;
        const rad = radius + 6 + (i % 4 === 0 ? 28 : i % 2 === 0 ? 15 : 6) + r() * 5;
        p.line(sunX + cos(a) * (radius + 4), sunY + sin(a) * (radius + 4), sunX + cos(a) * rad, sunY + sin(a) * rad,
          i % 3 ? ink + '88' : accent + 'bd', i % 3 ? 0.65 : 1.05);
      }
      const disk = new Path2D();
      disk.arc(sunX, sunY, radius, 0, TAU);
      p.clip(disk, () => {
        for (let j = -radius; j <= radius; j += 3.1) {
          p.line(sunX - radius - 2, sunY + j, sunX + radius + 2, sunY + j, accent, 0.72 + (1.15 * (j + radius)) / (2 * radius));
        }
        if (night) {
          p.dot(sunX + radius * 0.44, sunY - radius * 0.3, radius * 0.88, ground, accent, 1.15);
          p.star(sunX + radius * 0.46, sunY - radius * 0.2, 8, accent);
        }
      });
      p.path(disk, null, accent, 1.4);
      for (let i = 0; i < (night ? 140 : 90); i++) {
        const x = r() * W, y = 48 + r() * 140;
        if (hypot(x - sunX, y - sunY) < radius + 18) continue;
        if (i % 11 === 0) p.star(x, y, 2.5 + r() * 2.5, bright);
        else p.dot(x, y, 0.5 + r() * 0.7, ink + 'aa');
      }
      if (!night && !opts.noBirds) {
        const birdShapes = [
          'M-16 -5 Q-6 -7 0 0 Q6 -7 16 -5 Q6 -3 0 4 Q-6 -3 -16 -5',
          'M-14 -1 Q-5 -9 0 -1 Q5 -9 14 -1 Q5 -4 0 2 Q-5 -4 -14 -1',
          'M-18 -3 Q-8 -6 0 -2 Q7 -9 17 -6 Q8 -4 0 2 Q-8 -2 -18 -3',
          'M-12 -6 Q-4 -4 0 2 Q4 -4 12 -6 Q4 -1 0 5 Q-4 -1 -12 -6',
        ];
        for (let i = 0; i < 4; i++) {
          const bx = (opts.birdX ?? sunX + 100) + i * 33 + (r() - 0.5) * 10;
          const by = (opts.birdY ?? 108) + 15 * sin(i * 2.1);
          p.place(bx, by, 0.58 + r() * 0.42, (r() - 0.5) * 0.34, () =>
            p.path(birdShapes[i % birdShapes.length], ink));
        }
      }
      return;
    }

    p.rect(0, Y0, W, Y1 - Y0, p.gradient(Y0, 215, D.slice(0, 4)));
    for (let i = 0; i < 1250; i++) {
      const a = W * r(), b = Y0 + 210 * r();
      p.line(a, b, a + r() * 64, b + 0.25, r() > 0.45 ? '#fff4c936' : '#1a1d3d22', 0.38 + r());
    }
    if (opts.stormClouds) {
      // Dramatic layered woodcut storm clouds breaking open over the western sea
      const cloudDefs = [
        [-20, 128, 250, 42, 0.55],
        [40, 108, 210, 36, 0.48],
        [-10, 165, 290, 34, 0.38],
        [240, 96, 170, 26, 0.32],
      ];
      for (const [cx, cy, cw, ch, al] of cloudDefs) {
        const cl = new Path2D();
        cl.moveTo(cx, cy + ch * 0.4);
        cl.bezierCurveTo(cx + cw * 0.15, cy - ch, cx + cw * 0.48, cy - ch * 0.9, cx + cw * 0.65, cy - ch * 0.15);
        cl.bezierCurveTo(cx + cw * 0.82, cy - ch * 0.7, cx + cw * 0.98, cy - ch * 0.1, cx + cw, cy + ch * 0.45);
        cl.bezierCurveTo(cx + cw * 0.7, cy + ch * 0.85, cx + cw * 0.3, cy + ch * 0.65, cx, cy + ch * 0.4);
        cl.closePath();
        p.path(cl, night ? '#0e1942aa' : '#26436288', IVORY + '55', 1.2);
        p.clip(cl, () => {
          for (let j = 0; j < 7; j++) {
            const yy = cy - ch * 0.5 + j * (ch * 0.18);
            p.line(cx + j * 10, yy, cx + cw - j * 8, yy + sin(j) * 4, j % 2 ? '#e9f2f244' : '#09182d55', 1.1 + al);
          }
        });
      }
    }
    if (night) {
      for (let i = 0; i < 165; i++) {
        const a = r() * W, b = 49 + r() * 148;
        if (hypot(sunX - a, sunY - b) < radius + 16) continue;
        if (i % 6 === 0) p.star(a, b, 2.8 + r() * 4, IVORY);
        else p.dot(a, b, 0.55 + r(), PAPER);
      }
    }
    p.light(sunX, sunY, radius * 2.55, night ? '#7ea5ff4e' : '#ffde85cc');
    for (let i = 0; i < 114; i++) {
      const a = (i * TAU) / 114;
      const s = radius + 8;
      const t = s + (i % 4 === 0 ? 29 : i % 2 === 0 ? 15 : 7) + r() * 5;
      p.line(sunX + cos(a) * s, sunY + sin(a) * s, sunX + cos(a) * t, sunY + sin(a) * t, IVORY + 'd4', i % 2 ? 1.1 : 1.72);
    }
    p.dot(sunX, sunY, radius + 4.5, null, IVORY, 1.4);
    const disk = new Path2D();
    disk.arc(sunX, sunY, radius, 0, TAU);
    p.clip(disk, () => {
      const lit = new Path2D(disk);
      if (night) {
        lit.moveTo(sunX + radius * 1.35, sunY - radius * 0.3);
        lit.arc(sunX + radius * 0.45, sunY - radius * 0.3, radius * 0.88, 0, TAU, true);
      }
      p.ctx.fillStyle = p.gradient(sunY - radius, 2 * radius, ['#fffac9', '#ffe49a', '#ffbe59']);
      p.ctx.fill(lit, 'evenodd');
      p.ctx.save();
      p.ctx.clip(lit, 'evenodd');
      for (let i = 0; i < radius * 2; i += 3.5) {
        p.line(sunX - radius, sunY - radius + i, sunX + radius, sunY - radius + i, '#b75b3266', 1.25);
      }
      p.ctx.restore();
    });
    if (night) {
      p.star(sunX + radius * 0.45, sunY - radius * 0.2, 9.5, IVORY);
    } else if (!opts.noBirds) {
      const birdShapes = [
        'M-16 -5 Q-6 -7 0 0 Q6 -7 16 -5 Q6 -3 0 4 Q-6 -3 -16 -5',
        'M-14 -1 Q-5 -9 0 -1 Q5 -9 14 -1 Q5 -4 0 2 Q-5 -4 -14 -1',
        'M-18 -3 Q-8 -6 0 -2 Q7 -9 17 -6 Q8 -4 0 2 Q-8 -2 -18 -3',
        'M-12 -6 Q-4 -4 0 2 Q4 -4 12 -6 Q4 -1 0 5 Q-4 -1 -12 -6',
      ];
      for (let i = 0; i < 4; i++) {
        const a = (opts.birdX ?? sunX + 104) + 38 * i + (r() - 0.5) * 12;
        if (a > W - 18) continue;
        p.place(a, (opts.birdY ?? 108) + 17 * cos(i * 2.2) + r() * 14, 0.62 + r() * 0.46, (r() - 0.5) * 0.38, () =>
          p.path(birdShapes[i % birdShapes.length], D[4]));
      }
    }
  }

  function cypress(p, x, y, h, r, lit, D, print) {
    const wide = h * (0.088 + r() * 0.032), lean = (r() - 0.5) * h * 0.055;
    const turn = (t) => x + sin(5 * t) * wide * 0.085 + lean * (1 - t);
    const outer = (t) => wide * pow(max(0, sin(t * PI)), 0.62) * (0.48 + 0.78 * t);
    const ground = print?.ground ?? D[4];
    const edge = print?.ink ?? PAPER;
    const ink = lit ? ground : edge;
    const bark = lit ? edge : ground;
    const q = new Path2D();
    q.moveTo(turn(0), y - h);
    for (const side of [1, -1]) {
      for (let i = 0; i <= 52; i++) {
        const t = side === 1 ? i / 52 : 1 - i / 52;
        q.lineTo(turn(t) + side * outer(t) * (0.86 + r() * 0.24), y - h + t * 0.93 * h);
      }
    }
    q.closePath();
    p.line(x, y, x, y - h * 0.5, ground, max(2.2, h * 0.044));
    p.line(x, y, x, y - h * 0.52, edge, max(1.0, h * 0.018));
    p.path(q, bark, lit ? (print?.bright ?? '#edc987') : edge, h > 60 ? 1.32 : 0.78);
    if (h < 32) return;
    p.clip(q, () => {
      for (let i = 0; i < round(h * 0.32); i++) {
        const t = r() * 0.85 + 0.08, u = turn(t), v = y - h + 0.93 * t * h, s = i % 2 ? -1 : 1;
        p.line(u - 0.2, v, u + s * outer(t) * 1.25, v - h * (0.045 + r() * 0.11), ink + (s < 0 ? '55' : 'a5'), 0.38 + r() * 0.72);
      }
      for (let i = -3; i < 4; i += 2) {
        const c2 = new Path2D();
        for (let j = 0; j <= 36; j++) {
          const t = j / 36;
          if (j === 0) c2.moveTo(turn(t) + i * outer(t) * 0.185, y - h + t * h * 0.95);
          else c2.lineTo(turn(t) + i * outer(t) * 0.185, y - h + t * h * 0.95);
        }
        p.path(c2, null, ink + (i < 0 ? '40' : '99'), 0.55);
      }
    });
    p.line(turn(0.66), y - h * 0.08, turn(0.27), y - h * 0.62, ink, 0.85);
  }

  function barleyStalk(p, x, y, k, tilt, r, D, print) {
    const vein = print?.ink ?? D[4];
    p.place(x, y, k, tilt, () => {
      p.path('M0 2 Q-3 -42 1 -124', null, print?.ground ?? vein, 5.2);
      p.path('M0 2 Q-3 -42 1 -124', null, print?.ink ?? GOLD, print ? 1.5 : 2.5);
      for (const s of [-1, 1]) {
        p.leaf(0, -10 + s * 6, -PI / 2 + s * 0.52, 58, 10.5, print?.ground ?? '#e2b55c', vein);
        for (let j = 0; j < 7; j++) {
          const v = -50 - j * 9.5;
          // Long bearded barley awns (distinct from wheat!)
          p.line(12 * s, v - 14, 24 * s, v - 48, print?.ink ?? PAPER, 0.9);
          p.leaf(0, v, -PI / 2 + s * (0.62 + (0.5 - r()) * 0.18), 23, 10.5, print?.ground ?? '#ffda7d', vein);
        }
      }
      p.line(0, -118, 2, -158, print?.ink ?? PAPER, 0.92);
      p.leaf(0, -109, -PI / 2, 26, 10.5, print?.ground ?? IVORY, vein);
    });
  }

  // ---------------------------------------------------------------------------
  // RUTH · Bespoke Continuous Landscape (760 × 504)
  // Moab ridges -> Bethlehem city gate on eastern ridge -> stone threshing floor
  // & lone terebinth tree -> sweeping terraced golden barley fields

  function barleyStalk(p, x, y, k, tilt, r, D, print, bend = 0) {
    const vein = print?.ink ?? D[4];
    p.place(x, y, k, tilt, () => {
      const cx = bend * 28;
      const topX = bend * 46;
      const stalk = new Path2D();
      stalk.moveTo(0, 2);
      stalk.quadraticCurveTo(cx * 0.45, -56, topX * 0.5, -96);
      stalk.quadraticCurveTo(topX * 0.85, -118, topX, -124);
      p.path(stalk, null, print?.ground ?? vein, 5.2);
      p.path(stalk, null, print?.ink ?? GOLD, print ? 1.5 : 2.5);
      const leafA = -PI / 2 + bend * 0.25;
      p.leaf(cx * 0.12, -16, leafA - 0.54, 54, 9.8, print?.ground ?? '#e2b55c', vein);
      p.leaf(cx * 0.18, -24, leafA + 0.56, 48, 9.2, print?.ground ?? '#d6a44b', vein);
      for (let j = 0; j < 7; j++) {
        const t = 0.38 + j * 0.088;
        const u = (1 - t) * (1 - t) * 0 + 2 * (1 - t) * t * (cx * 0.5) + t * t * topX;
        const v = (1 - t) * (1 - t) * 2 + 2 * (1 - t) * t * -64 + t * t * -124;
        const ang = -PI / 2 + bend * (0.4 + t * 0.7);
        for (const s of [-1, 1]) {
          const awnLen = 28 + (j % 3) * 8;
          const ax = u + cos(ang + s * 0.55) * awnLen;
          const ay = v + sin(ang + s * 0.55) * awnLen;
          p.line(u + s * 9, v - 10, ax, ay, print?.ink ?? PAPER, 0.86);
          p.leaf(u, v, ang + s * (0.62 + (0.5 - r()) * 0.16), 21 + (j < 2 ? 3 : 0), 9.6, print?.ground ?? (j % 2 ? '#ffda7d' : '#f1bc53'), vein);
        }
      }
      const tipAng = -PI / 2 + bend * 0.9;
      p.line(topX, -118, topX + cos(tipAng) * 38, -118 + sin(tipAng) * 38, print?.ink ?? PAPER, 0.92);
      p.leaf(topX, -110, tipAng, 25, 9.8, print?.ground ?? IVORY, vein);
    });
  }

  function wildBloom(p, x, y, k, kind, print) {
    // Tiny Judean field wildflowers (scarlet poppy or pale flax) tucked among barley
    p.place(x, y, k, (kind === 'flax' ? 0.12 : -0.1), () => {
      p.path('M0 18 Q-2 6 0 -4', null, print?.ink ?? SHADOW, 2.6);
      p.path('M0 18 Q-2 6 0 -4', null, print?.bright ?? '#6d915c', 1.2);
      if (kind === 'poppy') {
        for (const [dx, dy, a] of [[-5, -5, -0.5], [5, -5, 0.5], [0, -8, 0]]) {
          p.place(dx, dy, 1, a, () => {
            p.dot(0, 0, 5.2, print ? print.ground : '#c94c38', print?.ink ?? SHADOW, 1.0);
          });
        }
        p.dot(0, -5, 2.4, print?.ink ?? SHADOW, print?.accent ?? GOLD, 0.6);
      } else {
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5 - PI / 2;
          p.dot(cos(a) * 4.5, -5 + sin(a) * 4.5, 3.1, print ? print.ground : '#8fb6dc', print?.ink ?? SHADOW, 0.85);
        }
        p.dot(0, -5, 1.9, print?.accent ?? GOLD);
      }
    });
  }

  function datePalm(p, x, y, h, lean, D, print) {
    const dark = print?.ink ?? D[4];
    const trunkCol = print?.ground ?? '#704b2d';
    const frondCol = print ? print.soft : '#2a5f45';
    const frondLit = print ? print.mid : '#53865b';
    p.place(x, y, h / 72, 0, () => {
      const topX = lean * 14, topY = -72;
      const tr = new Path2D();
      tr.moveTo(-4, 0);
      tr.quadraticCurveTo(topX * 0.4 - 3, -36, topX - 2.2, topY);
      tr.lineTo(topX + 2.2, topY);
      tr.quadraticCurveTo(topX * 0.4 + 4, -36, 5, 0);
      tr.closePath();
      p.path(tr, trunkCol, dark, 1.4);
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const rx = topX * 0.4 * (2 * (1 - t) * t) + topX * t * t;
        const ry = -72 * t;
        p.line(rx - 3.5, ry, rx + 3.5, ry, print?.ink ?? PAPER, 0.9);
      }
      const fronds = [
        [-2.8, 30], [-2.25, 33], [-1.7, 26], [-1.15, 29],
        [-0.55, 34], [-0.08, 29], [0.35, 24], [2.45, 23],
      ];
      for (let i = 0; i < fronds.length; i++) {
        const [a, len] = fronds[i];
        p.place(topX, topY, 1, a, () => {
          const fp = new Path2D();
          fp.moveTo(0, 0);
          fp.quadraticCurveTo(len * 0.48, -11, len, 6);
          fp.quadraticCurveTo(len * 0.5, -2, 0, 0);
          fp.closePath();
          p.path(fp, i % 2 ? frondCol : frondLit, dark, 1.0);
        });
      }
    });
  }

  // ---------------------------------------------------------------------------
  // RUTH · Bespoke Continuous Landscape (760 × 504)
  // Moab ridges -> authentic clustered Judean hillside village of Bethlehem
  // -> rustic flagstone threshing floor & lone terebinth -> varied barley fields

  function drawBethlehemVillage(p, x, y, k, D, print) {
    // Clustered Judean hillside town (distinct from Assyrian Nineveh!)
    const dark = print?.ink ?? D[4];
    const stone = print?.ground ?? '#e6c286';
    const stoneLit = print?.mid ?? '#f9e9c4';
    const stoneShade = print?.soft ?? '#c49257';
    const roofTerra = print ? print.soft : '#b85c37';
    const edge = print?.ink ?? PAPER;
    p.place(x, y, k, 0, () => {
      // Curved dry-stone terraced retaining wall hugging the hilltop
      p.path('M-112 6 Q-60 -6 0 -4 Q62 -6 112 6 L118 16 Q0 6 -118 16 Z', print ? print.ground : '#364654', edge, print ? 1.3 : 1.7);
      // Varied stepped stone retaining blocks
      for (let bx = -104; bx < 104; bx += 16) {
        p.line(bx, 0, bx, 12, print ? dark + '66' : '#0f1c2e66', 0.9);
      }

      // Upper hillside homes peeking behind the main village street (drawn back-to-front)
      // Far-left pitched terracotta cottage
      p.path('M-94 -26 V-54 H-54 V-26 Z', stone, dark, 1.4);
      p.path('M-64 -26 V-54 H-54 V-26 Z', stoneShade, dark, 0.9);
      p.path('M-98 -53 L-74 -70 L-50 -53 Z', roofTerra, dark, 1.4);
      p.path('M-94 -26 V-54 H-54 V-26 Z', null, dark, 1.4);
      // Upper-center domed stone house (distinct Judean roof silhouette!)
      p.path('M-34 -34 V-64 H20 V-34 Z', stoneLit, dark, 1.45);
      p.path('M4 -34 V-64 H20 V-34 Z', stoneShade, dark, 0.95);
      p.path('M-34 -34 V-64 H20 V-34 Z', null, dark, 1.45);
      p.path('M-26 -64 A20 18 0 0 1 12 -64 Z', stoneLit, dark, 1.45);
      p.path('M-4 -64 A20 18 0 0 1 12 -64 L0 -64 Z', stoneShade, dark, 0.7);
      p.path('M-26 -64 A20 18 0 0 1 12 -64 Z', null, dark, 1.45);
      // Upper-right flat-roofed stone house with terrace parapet
      p.path('M30 -28 V-62 H86 V-28 Z', stone, dark, 1.45);
      p.path('M68 -28 V-62 H86 V-28 Z', stoneShade, dark, 0.95);
      p.path('M28 -62 H88 V-66 H28 Z', stoneLit, dark, 1.25);
      p.path('M30 -28 V-62 H86 V-28 Z', null, dark, 1.45);

      // Lower front clustered stone houses flanking the arched town gate
      // Left lower house + wooden balcony awning
      p.path('M-104 0 V-38 H-42 V0 Z', stoneLit, dark, 1.5);
      p.path('M-56 0 V-38 H-42 V0 Z', stoneShade, dark, 0.95);
      p.path('M-104 0 V-38 H-42 V0 Z', null, dark, 1.5);
      p.path('M-106 -38 H-40 V-42 H-106 Z', stone, dark, 1.2);
      // Diagonal exterior stone stairway descending left of the gate
      p.path('M-76 0 L-44 -22 V0 Z', print ? print.soft : '#d0ab73', dark, 1.15);
      for (let s = 1; s <= 5; s++) {
        const sx = -76 + s * 5.3, sy = -s * 3.6;
        p.line(sx, sy, sx + 5.3, sy, dark, 1.0);
      }

      // Right lower house with smaller rounded vault roof
      p.path('M42 0 V-40 H102 V0 Z', stone, dark, 1.5);
      p.path('M82 0 V-40 H102 V0 Z', stoneShade, dark, 0.95);
      p.path('M42 0 V-40 H102 V0 Z', null, dark, 1.5);
      p.path('M40 -40 H104 V-44 H40 Z', stoneLit, dark, 1.2);
      p.path('M56 -44 A16 12 0 0 1 88 -44 Z', stoneLit, dark, 1.3);

      // Subtle irregular dressed stone courses (varied ashlar widths, no uniform grid)
      for (const [ry, x0, x1] of [[-12, -102, -46], [-26, -102, -46], [-14, 44, 100], [-28, 44, 100], [-48, 32, 84]]) {
        p.line(x0, ry, x1, ry, dark + '48', 0.8);
      }

      // Humble central Town Gatehouse of Bethlehem (exact concentric arches centered at 0, -18)
      p.path('M-44 0 V-46 H44 V0 Z', stone, dark, print ? 1.6 : 2.1);
      p.path('M28 0 V-46 H44 V0 Z', stoneShade, dark, 0.9);
      p.path('M-44 0 V-46 H44 V0 Z', null, dark, print ? 1.6 : 2.1);
      p.path('M-46 -46 H46 V-51 H-46 Z', stoneLit, dark, 1.35);
      // Concentric outer (r=24) & inner (r=16) arches centered at (0, -18)
      p.path('M-24 0 V-18 A24 24 0 0 1 24 -18 V0 H16 V-18 A16 16 0 0 0 -16 -18 V0 Z',
        print ? print.soft : '#cfa366', dark, print ? 1.4 : 1.9);
      p.path('M-16 0 V-18 A16 16 0 0 1 16 -18 V0 Z', print ? print.ground : '#1a273d', dark, 1.35);
      if (!print) {
        p.path('M-10 0 V-15 A10 10 0 0 1 10 -15 V0 Z', '#f6ba5c88', '#ffdfa1', 0.95);
      } else {
        p.line(-7, -2, -7, -15, print.accent, 1.1);
        p.line(7, -2, 7, -15, print.accent, 1.1);
      }
      // Exact radial voussoirs from (0, -18)
      for (let i = 0; i <= 6; i++) {
        const a = PI + (i * PI) / 6;
        p.line(cos(a) * 16, -18 + sin(a) * 16, cos(a) * 24, -18 + sin(a) * 24, dark, 1.05);
      }

      // Varied small hearth-lit village windows (arched & rectangular)
      const rectWins = [[-88, -28, 6, 10], [-76, -46, 5, 8], [52, -26, 6, 10], [72, -26, 5, 9], [46, -54, 6, 8], [62, -54, 5, 8]];
      for (const [wx, wy, ww, wh] of rectWins) {
        p.rect(wx, wy, ww, wh, dark);
        p.line(wx + ww / 2, wy + 2, wx + ww / 2, wy + wh - 2, print?.accent ?? GOLD, 1.5);
      }
      // Tiny arched attic window above gate
      p.path('M-3 -34 V-40 A3 3 0 0 1 3 -40 V-34 Z', print?.accent ?? GOLD, dark, 0.9);
      // Small Bethlehem star floating quietly in the night/day sky above the dome
      p.star(-7, -92, 4.4, print?.accent ?? IVORY);

      // Rounded olive/fig garden shrub tucked beside the left retaining wall
      const shrubLeaves = print ? [print.ground, print.soft, print.mid] : ['#23513f', '#3c7151', '#658f61'];
      for (let i = 0; i < 9; i++) {
        const ang = -PI + (i / 8) * PI;
        const lx = -104 + cos(ang) * 10, ly = -2 + sin(ang) * 8;
        p.dot(lx, ly, 5.2, shrubLeaves[i % shrubLeaves.length], dark, 0.9);
      }
    });
  }

  function drawTerebinth(p, x, y, k, r, D, print) {
    const ground = print?.ground ?? D[4];
    const edge = print?.ink ?? PAPER;
    const trim = print?.ink ?? GOLD;
    const leaves = print
      ? [ground, ground, print.shade, print.soft, print.mid]
      : ['#163932', '#265848', '#417860', '#709869', '#f0dca0'];
    p.place(x, y, k, 0, () => {
      // Root mound gripping terrace with soft ground shadow
      p.path('M-58 4 Q-20 -9 22 -7 T62 5 Q10 11 -58 4 Z', ground, trim, print ? 1.4 : 2);
      // Curved knotted trunk with bark contour hatch lines
      const trunk = new Path2D();
      trunk.moveTo(-22, 2);
      trunk.quadraticCurveTo(-12, -30, -18, -72);
      trunk.quadraticCurveTo(-8, -92, 4, -100);
      trunk.quadraticCurveTo(16, -86, 12, -64);
      trunk.quadraticCurveTo(16, -24, 28, 3);
      trunk.closePath();
      p.path(trunk, ground, trim, print ? 1.8 : 2.5);
      p.clip(trunk, () => {
        for (const ox of [-8, 0, 8, 15]) {
          p.path(`M${ox} 2 Q${ox - 4} -34 ${ox - 2} -74`, null, print ? print.ink + '88' : '#7b6344aa', 1.1);
        }
      });
      // Spreading branches
      const branches = [
        [-10, -76, -68, -118, -104, -108, 13],
        [-4, -84, -36, -138, -72, -148, 10],
        [4, -86, 12, -142, 4, -162, 11],
        [8, -78, 54, -124, 96, -116, 12],
        [10, -66, 62, -96, 108, -88, 8],
      ];
      const tips = [];
      for (const [ax, ay, cx, cy, ex, ey, w] of branches) {
        const bp = new Path2D();
        bp.moveTo(ax, ay);
        bp.quadraticCurveTo(cx, cy, ex, ey);
        p.path(bp, null, edge, w + 2.4);
        p.path(bp, null, ground, w);
        p.line(ax, ay, (ax + cx) / 2, (ay + cy) / 2, print?.mid ?? '#be8c54', 1.4);
        tips.push([ex, ey, Math.atan2(ey - cy, ex - cx)]);
        tips.push([mix(ax, ex, 0.65), mix(ay, ey, 0.65) - 10, -PI / 2 + (r() - 0.5) * 1.1]);
      }
      // Dense rounded oak/terebinth canopy sprays
      for (const [ux, uy, ang] of tips) {
        const cnt = 12 + floor(r() * 5);
        for (let j = 0; j < cnt; j++) {
          const t = ang - 2.9 + (j * 5.8) / cnt + (r() - 0.5) * 0.2;
          const dx = ux + (r() * 14 - 7) + 9 * cos(t);
          const dy = uy + (r() * 12 - 6) + 7 * sin(t);
          const fill = leaves[floor(r() * leaves.length)];
          p.leaf(dx, dy, t, 15 + r() * 19, 6.2 + r() * 6.5, fill, fill === '#f0dca0' ? ground : (print?.bright ?? '#eed394'));
        }
        // Occasional clustered olive/acorn fruits nestled inside canopy
        if (r() > 0.35) {
          p.dot(ux + (r() - 0.5) * 14, uy + 5, 3.6, print?.ground ?? '#1d2d3b', print?.ink ?? GOLD, 1.0);
          p.dot(ux + (r() - 0.5) * 14 - 1, uy + 3.8, 1.0, print?.bright ?? IVORY);
        }
      }
    });
  }

  function drawThreshingFloor(p, x, y, D, print, withBuiltInPile = true) {
    const dark = print?.ink ?? D[4];
    const stoneTones = print ? [print.soft, print.mid, print.ground] : ['#c8b28c', '#a99577', '#dbc9a4'];
    const floorCol = print?.shade ?? '#e9cb85';
    p.place(x, y, 1, 0, () => {
      // Strictly concentric outer dark rim (rx=90, ry=25) & inner limestone floor (rx=80, ry=19)
      const outer = new Path2D();
      outer.ellipse(0, 0, 90, 25, 0, 0, TAU);
      p.path(outer, print ? print.ground : '#1f3040', dark, print ? 1.5 : 2.1);

      const inner = new Path2D();
      inner.ellipse(0, 0, 80, 19, 0, 0, TAU);
      p.path(inner, floorCol, print?.bright ?? IVORY, print ? 1.25 : 1.6);

      // Strictly concentric threshing track grooves
      for (const s of [0.34, 0.56, 0.78, 0.92]) {
        const ep = new Path2D();
        ep.ellipse(0, 0, 78 * s, 18 * s, 0, 0, TAU);
        p.path(ep, null, print ? print.ink + '6a' : '#9c6c2d72', 0.92);
      }

      // Varied hand-laid flat limestone flagstones along the front curb arc (no uniform dots!)
      const flagArcs = [
        [0.06, 0.14], [0.15, 0.21], [0.22, 0.30], [0.31, 0.39], [0.40, 0.46],
        [0.47, 0.56], [0.57, 0.65], [0.66, 0.73], [0.74, 0.82], [0.83, 0.94],
      ];
      flagArcs.forEach(([a0, a1], idx) => {
        const t0 = a0 * PI, t1 = a1 * PI;
        const rOut = 90 + (idx % 2 ? 1.5 : -0.5);
        const rIn = 80 - (idx % 3 === 0 ? 1 : 0);
        const stone = new Path2D();
        stone.moveTo(cos(t0) * rIn, sin(t0) * (rIn * 0.24));
        stone.lineTo(cos(t0) * rOut, sin(t0) * (rOut * 0.29));
        stone.lineTo(cos(t1) * rOut, sin(t1) * (rOut * 0.29));
        stone.lineTo(cos(t1) * rIn, sin(t1) * (rIn * 0.24));
        stone.closePath();
        p.path(stone, stoneTones[idx % stoneTones.length], dark, 1.05);
      });

      // Only draw built-in grain pile when flourish layer is off (no duplicate mounds!)
      if (withBuiltInPile) {
        p.path('M-18 6 Q10 -22 38 5 Q10 13 -18 6 Z', print?.ground ?? '#f3c558', dark, 1.5);
        for (let i = 0; i < 6; i++) {
          p.line(-10 + i * 7, 4 - (i % 3) * 2.5, 10, -13, print?.accent ?? '#fff2bd', 0.9);
        }
      }
    });
  }

  function renderRuthPlate(D, night, print, showFlourishes) {
    const { cv, ctx } = mkCanvas(W, H, 2);
    const p = makePen(ctx);
    const r = seed(3104);

    // 1. Sky with sun over Moab hills
    drawSky(p, r, D, night, 205, 134, 52, print, { birdX: 300, birdY: 102 });

    // 2. Three layered Moab mountain ridges
    for (let j = 0; j < 3; j++) {
      const ph = r() * 6;
      const fn = (x) => 192 + j * 15 + 12 * sin(x * 0.015 + ph) + 6 * cos(x * 0.032 + j) + 2.2 * sin(x * 0.11);
      const fill = print ? print.ground : [D[6], D[5], D[4]][j];
      p.path(p.below(fn), fill, print?.ink ?? PAPER, 1.35);
      p.stitches(fn, 15, 3.3, print ? print.ink + 'a8' : IVORY + '77', 0.95, 0.72);
    }

    // 3. Eastern hill carrying Bethlehem & its arched gate
    const bethHill = (x) => 242 - 34 * Math.exp(-(((x - 585) / 145) ** 2)) + 8 * sin(x * 0.02 + 1.1);
    p.path(p.below(bethHill), print ? print.ground : D[5], print?.ink ?? IVORY, print ? 1.5 : 2.1);
    p.stitches(bethHill, 10, 3.8, print ? print.ink + 'b8' : IVORY + '88', 1.0, 0.9);

    // Flanking cypresses seated cleanly on bethHill(x) outside the retaining wall
    cypress(p, 450, bethHill(450) + 4, 60, r, false, D, print);
    cypress(p, 470, bethHill(470) + 4, 44, r, true, D, print);
    cypress(p, 706, bethHill(706) + 4, 70, r, false, D, print);
    cypress(p, 726, bethHill(726) + 4, 48, r, true, D, print);
    drawBethlehemVillage(p, 588, 228, 0.92, D, print);

    // 4. Sweeping terraced barley fields (5 layered strips, woodcut furrow stitches)
    const fieldCols = [D[7], D[8], D[7], D[5], D[4]];
    const fieldSurf = (j) => (x) =>
      258 + j * 34 + 13 * sin(x * 0.011 + 0.6 - j * 1.15) + 5 * cos(x * 0.025 + j * 0.7) - (j === 0 ? 10 * sin(x * 0.008) : 0);

    for (let j = 0; j < 5; j++) {
      const fn = fieldSurf(j);
      if (j === 0) {
        // Winding dusty road from Moab valley meeting exact Bethlehem gate threshold (588, 232)
        const road = new Path2D();
        road.moveTo(42, 272);
        road.bezierCurveTo(210, 260, 446, 268, 575, 232);
        road.lineTo(601, 232);
        road.bezierCurveTo(476, 282, 225, 278, 42, 294);
        road.closePath();
        p.path(road, print ? print.shade : '#f2d393aa', print?.ink ?? IVORY, 1.0);
      }
      if (print) {
        p.path(p.below(fn), print.ground, print.bright, 1.85);
        p.stitches(fn, 14, 4.1, j % 2 ? print.ink : print.ink + 'c8', j % 2 ? 1.18 : 0.82, 1.35);
      } else {
        const col = fieldCols[j];
        const tone = j === 1 || j === 2 ? D[4] : IVORY;
        p.path(p.below(fn), col, IVORY, 2.5);
        p.stitches(fn, 18, 3.85, tone + 'd6', 1.4, 1.3);
        for (let x = 0; x < W; x += 6) {
          const b = fn(x);
          p.line(x, b, x + r() * 9, b + 5 + r() * 20, tone + '66', 0.88);
        }
      }
      if (j === 1) {
        // Terebinth drawn AFTER terrace 1 so its root mound sits naturally on the terrace!
        drawTerebinth(p, 160, fn(160) + 14, 0.76, r, D, print);
      }
      if (j === 2) {
        // Varied standing & gently nodding barley tufts across midground terrace
        for (let i = 0; i < 18; i++) {
          const bx = 26 + i * 41 + (r() - 0.5) * 16;
          if (bx > 292 && bx < 494) continue;
          const bend = (r() - 0.5) * 0.45;
          barleyStalk(p, bx, fn(bx) + 9, 0.21 + r() * 0.19, (r() - 0.5) * 0.25, r, D, print, bend);
        }
        // Single concentric flagstone threshing floor above terrace 2
        drawThreshingFloor(p, 392, 310, D, print, !showFlourishes || !!print);
      }
    }

    // 5. Foreground framing barley stalks (varied heights & nodding ripe heads) + tiny wild blooms
    const fore = print
      ? [[18, 0.90, -0.10, -0.18], [52, 1.04, 0.14, 0.22], [96, 0.70, 0.34, 0.32], [734, 1.05, 0.14, 0.16], [696, 0.84, -0.26, -0.24], [656, 0.66, -0.40, -0.35]]
      : [[26, 0.92, -0.12, -0.18], [56, 1.12, 0.16, 0.20], [98, 0.76, 0.38, 0.30], [148, 0.54, 0.18, 0.24], [728, 1.12, 0.16, 0.16], [694, 0.88, -0.28, -0.24], [658, 0.68, -0.42, -0.32]];
    const baseY = print ? 394 : 422;
    for (const [bx, k, ang, bend] of fore) barleyStalk(p, bx, baseY, k, ang, r, D, print, bend);
    // Wild Judean crimson poppies & pale blue flax tucked among foreground barley
    const blooms = [[124, 394, 0.95, 'poppy'], [178, 404, 0.8, 'flax'], [628, 402, 0.9, 'poppy'], [678, 392, 0.75, 'flax']];
    for (const [fx, fy, fk, kind] of blooms) wildBloom(p, fx, print ? fy - 24 : fy, fk, kind, print);

    // 6. Optional woven Tier-2 verse flourishes seated on clear terrace pockets
    if (showFlourishes && !print) {
      drawMotifAt(p, 'bread', 244, 354, 0.70, false);
      drawMotifAt(p, 'sheaf', 574, 352, 0.80, false);
      drawMotifAt(p, 'threshing', 392, 304, 0.72, false);
      drawMotifAt(p, 'sandal', 474, 378, 0.58, false);
    }
    return cv;
  }

  // ---------------------------------------------------------------------------
  // JONAH · Bespoke Continuous Landscape (760 × 504)
  // Stormy western sky & Tarshish ship -> rolling Mediterranean swells & rocky
  // coastal breakers -> monumental walled Nineveh on east bluff -> vine-draped booth

  function drawTarshishShip(p, x, y, k, tilt, D, print) {
    const dark = print?.ink ?? D[4];
    const sailCol = print ? print.ground : '#f8e6bd';
    const hullCol = print ? print.ground : '#5e3523';
    const edge = print?.ink ?? PAPER;
    p.place(x, y, k, tilt, () => {
      // Mast & curved Phoenician yardarm
      p.line(0, -6, 0, -96, dark, 5.2);
      p.line(0, -6, 0, -96, edge, 2.2);
      p.path('M-44 -74 Q0 -80 46 -68', null, dark, 4.4);
      p.path('M-44 -74 Q0 -80 46 -68', null, edge, 1.9);
      // Pennant streaming east in the gale
      p.path('M0 -96 Q20 -106 44 -94 Q24 -88 0 -88 Z', print?.accent ?? '#d25e36', dark, 1.4);
      // Billowing panelled square sail with reefing rope ties
      const sail = new Path2D();
      sail.moveTo(-40, -72);
      sail.quadraticCurveTo(2, -77, 43, -66);
      sail.quadraticCurveTo(58, -34, 32, -14);
      sail.quadraticCurveTo(-8, -22, -41, -18);
      sail.quadraticCurveTo(-25, -44, -40, -72);
      sail.closePath();
      p.path(sail, sailCol, dark, 2.1);
      p.clip(sail, () => {
        for (let i = -3; i <= 3; i++) {
          const sx = i * 11;
          const q = new Path2D();
          q.moveTo(sx, -76);
          q.quadraticCurveTo(sx + 16, -42, sx - 2, -14);
          p.path(q, null, print ? print.ink + 'aa' : '#6e492e88', 1.15);
        }
        p.line(-40, -48, 48, -42, print ? print.accent : '#c96537', 2.3);
        // Horizontal reefing rope ties
        for (const rx of [-22, -4, 14, 30]) {
          p.line(rx, -52, rx + 2, -43, dark, 1.1);
        }
      });
      // Stay rigging connected cleanly to exact sternpost (-54,-18) & bow (54,-22)
      p.line(-54, -18, 0, -90, dark, 1.1);
      p.line(54, -22, 0, -90, dark, 1.1);
      // Curved Phoenician hull with bird/horse-head prow figurehead & high sternpost
      const hull = new Path2D();
      hull.moveTo(-54, -18);
      hull.quadraticCurveTo(-60, -2, -38, 12);
      hull.quadraticCurveTo(6, 18, 44, 10);
      hull.quadraticCurveTo(60, -2, 54, -22);
      hull.quadraticCurveTo(46, -24, 48, -16);
      hull.quadraticCurveTo(34, -5, 0, -4);
      hull.quadraticCurveTo(-34, -4, -54, -18);
      hull.closePath();
      p.path(hull, hullCol, edge, 2.0);
      // Carved prow figurehead curve & stern ornament
      p.path('M54 -22 Q60 -28 56 -32 Q50 -31 52 -24', null, edge, 2.2);
      p.dot(55, -28, 1.3, print?.accent ?? GOLD);
      // Hull plank lines
      p.path('M-46 -6 Q4 2 48 -8', null, edge, 1.1);
      p.path('M-40 2 Q4 10 43 2', null, print?.accent ?? GOLD, 1.1);
      // Angled steering rudder oar at stern
      p.line(-42, 4, -58, 22, dark, 3.2);
      p.line(-42, 4, -58, 22, edge, 1.4);
      // Four staggered rowing oars
      const oars = [[-22, 6, -34, 21], [-6, 7, -19, 23], [10, 7, -2, 22], [26, 6, 15, 20]];
      for (const [ox, oy, ex, ey] of oars) {
        p.line(ox, oy, ex, ey, dark, 2.5);
        p.line(ox, oy, ex, ey, edge, 1.15);
      }
      // Integrated curling bow wave hugging the waterline under the prow
      p.path('M28 11 Q52 5 68 12 Q52 17 26 14 Z', print ? print.ground : '#eef9f6cc', print?.ink ?? '#e7f8f5', 1.15);
    });
  }

  function drawNineveh(p, x, y, k, D, print) {
    // Monumental ancient Assyrian Nineveh (battered ziggurat, glazed Ishtar-style gate, palaces)
    const dark = print?.ink ?? D[4];
    const wall = print?.ground ?? '#dfbe88';
    const lit = print?.mid ?? '#f7e5be';
    const shade = print?.soft ?? '#b88550';
    const glaze = print ? print.ink : '#1e5a7a';
    const edge = print?.ink ?? PAPER;
    p.place(x, y, k, 0, () => {
      // Broad masonry terrace seated solidly on plateau
      p.path('M-136 2 H136 L140 12 H-140 Z', print ? print.ground : '#263847', edge, print ? 1.3 : 1.7);

      // Soaring asymmetric 4-tier battered ziggurat on left-center
      const tiers = [
        [-84, -38, 12, 30, shade],
        [-72, -68, -2, 28, wall],
        [-59, -96, -15, 24, lit],
        [-47, -120, -27, 20, wall],
      ];
      for (let t = 0; t < tiers.length; t++) {
        const [x0, y0, x1, h, col] = tiers[t];
        const y1 = y0 - h;
        const inset = 3;
        const poly = new Path2D();
        poly.moveTo(x0, y0);
        poly.lineTo(x0 + inset, y1);
        poly.lineTo(x1 - inset, y1);
        poly.lineTo(x1, y0);
        poly.closePath();
        p.path(poly, col, dark, 1.45);
        // Right shaded side face
        const shX = x1 - (x1 - x0) * 0.24;
        const shPoly = new Path2D();
        shPoly.moveTo(shX, y0);
        shPoly.lineTo(shX - 1, y1);
        shPoly.lineTo(x1 - inset, y1);
        shPoly.lineTo(x1, y0);
        shPoly.closePath();
        p.path(shPoly, print ? print.soft : '#8d6238', dark, 0.7);
        // Re-stroke full outer border cleanly
        p.path(poly, null, dark, 1.45);
        // Subtle vertical mudbrick niches
        const span = x1 - x0 - 16;
        for (let n = 0; n < 4; n++) {
          const nx = x0 + 8 + (n * span) / 4;
          p.line(nx, y0 - 4, nx, y1 + 4, dark + '44', 0.8);
        }
      }
      // Diagonal processional ramp climbing the ziggurat front
      p.path('M-96 -38 L-58 -96 L-50 -96 L-86 -38 Z', lit, dark, 1.15);

      // Asymmetric terraced eastern palace wing
      p.path('M24 -38 V-72 H94 V-38 Z', wall, dark, 1.45);
      p.path('M76 -38 V-72 H94 V-38 Z', shade, dark, 0.8);
      p.path('M24 -38 V-72 H94 V-38 Z', null, dark, 1.45);
      p.path('M42 -72 V-92 H80 V-72 Z', lit, dark, 1.4);
      p.path('M68 -72 V-92 H80 V-72 Z', wall, dark, 0.8);
      p.path('M42 -72 V-92 H80 V-72 Z', null, dark, 1.4);

      // Outer monumental Mesopotamian curtain wall
      p.path('M-126 0 V-40 H126 V0 Z', wall, dark, print ? 1.5 : 2.1);
      // Glazed Assyrian blue-and-gold horizontal frieze along upper ramparts
      p.rect(-125, -34, 250, 6, glaze);
      for (let gx = -120; gx <= 120; gx += 12) {
        p.dot(gx, -31, 1.2, print?.accent ?? GOLD);
      }

      // Curtain-wall battlements STRICTLY in the genuine gaps BETWEEN the 4 towers (ZERO overlap!)
      const leftGap = [-88, -79, -70];
      const rightGap = [60, 69, 78, 85];
      for (const cx of [...leftGap, ...rightGap]) {
        p.path(`M${cx} -40 V-47 h5 v7`, print ? lit : '#ebd299', dark, 1.05);
      }
      // Subtle ashlar courses across lower rampart
      for (let row = 0; row < 3; row++) {
        p.line(-124, -8 - row * 8, 124, -8 - row * 8, dark + '48', 0.8);
      }

      // Four watchtowers (each width 32: [-124..-92], [-64..-32], [24..56], [92..124])
      const towers = [[-124, 56], [-64, 62], [24, 62], [92, 54]];
      for (const [tx, th] of towers) {
        p.path(`M${tx} 0 V-${th} H${tx + 32} V0 Z`, lit, dark, print ? 1.4 : 1.9);
        p.rect(tx + 22, -th, 10, th, print ? print.soft : shade);
        p.path(`M${tx} 0 V-${th} H${tx + 32} V0 Z`, null, dark, print ? 1.4 : 1.9);
        // Exact symmetric 4 merlons of width 5 across 32-wide tower: offsets [0, 9, 18, 27] (27+5=32!)
        for (const off of [0, 9, 18, 27]) {
          p.path(`M${tx + off} -${th} V-${th + 8} h5 v8`, print ? lit : '#f2d9a2', dark, 1.1);
        }
        // Glazed band across tower
        p.rect(tx + 1, -th + 10, 30, 4, glaze);
        // Narrow arrow-slits
        p.rect(tx + 12, -32, 4, 11, dark);
        if (!print) p.dot(tx + 14, -27, 1.3, GOLD);
      }

      // Grand Ishtar-style arched city gateway nested cleanly between inner pylons (-32..24 -> center -4)
      const gcx = -4;
      p.path(`M${gcx - 24} 0 V-22 A24 24 0 0 1 ${gcx + 24} -22 V0 H${gcx + 16} V-21 A16 16 0 0 0 ${gcx - 16} -21 V0 Z`,
        shade, dark, 1.6);
      p.path(`M${gcx - 16} 0 V-21 A16 16 0 0 1 ${gcx + 16} -21 V0 Z`, print?.ground ?? '#132036', dark, 1.35);
      if (!print) p.path(`M${gcx - 9} 0 V-14 A9 9 0 0 1 ${gcx + 9} -14 V0 Z`, '#e8a85266', '#ffdfa1', 0.85);
      // Glazed archway rosette stars
      for (let i = 0; i <= 4; i++) {
        const a = PI + (i * PI) / 4;
        p.dot(gcx + cos(a) * 20, -21 + sin(a) * 20, 1.4, print?.accent ?? GOLD);
      }
      // Small decorative parapet above central gate arch
      for (const ox of [-26, -15, -4, 7, 18]) {
        p.path(`M${gcx + ox} -40 V-47 h6 v7`, print ? lit : '#f2d9a2', dark, 1.05);
      }
    });
  }

  function drawGourdLeaf(p, x, y, ang, sz, fill, dark, veinCol) {
    p.place(x, y, 1, ang, () => {
      // Pointed heart/lobed gourd leaf (no circular coin silhouette!)
      const lp = new Path2D();
      lp.moveTo(0, 0);
      lp.bezierCurveTo(-sz * 0.14, -sz * 0.38, sz * 0.28, -sz * 0.62, sz * 0.56, -sz * 0.34);
      lp.quadraticCurveTo(sz * 0.78, -sz * 0.24, sz, 0);
      lp.quadraticCurveTo(sz * 0.78, sz * 0.24, sz * 0.56, sz * 0.34);
      lp.bezierCurveTo(sz * 0.28, sz * 0.62, -sz * 0.14, sz * 0.38, 0, 0);
      lp.closePath();
      p.path(lp, fill, dark, 1.4);
      p.line(2, 0, sz * 0.88, 0, veinCol, 0.9);
      p.line(sz * 0.26, 0, sz * 0.5, -sz * 0.27, veinCol + 'cc', 0.68);
      p.line(sz * 0.26, 0, sz * 0.5, sz * 0.27, veinCol + 'cc', 0.68);
      p.line(sz * 0.56, 0, sz * 0.74, -sz * 0.14, veinCol + 'aa', 0.58);
      p.line(sz * 0.56, 0, sz * 0.74, sz * 0.14, veinCol + 'aa', 0.58);
    });
  }

  function drawVineBooth(p, x, y, k, r, D, print) {
    const dark = print?.ink ?? D[4];
    const poleCol = print?.ground ?? '#6b4426';
    const leaves = print
      ? [print.ground, print.shade, print.soft, print.mid]
      : ['#1b4c39', '#2f6a4d', '#4b8658', '#6f9d64'];
    const veinCol = print?.bright ?? '#e7d79d';
    p.place(x, y, k, 0, () => {
      // Flat cut-earth/stone terrace pad grounding BOTH rough-hewn timber posts
      p.path('M-56 0 Q0 -6 56 0 L62 10 H-62 Z', print ? print.soft : '#9a7141', dark, 1.3);
      // Woven timber booth frame overlooking Nineveh with shaded thatched roof beam
      p.path('M-52 -66 L48 -72 L42 -82 L-46 -75 Z', print ? print.soft : '#9c6e3d', dark, 1.5);
      p.line(-44, 0, -40, -68, dark, 6.2); p.line(-44, 0, -40, -68, poleCol, 3.2);
      p.line(40, 0, 38, -74, dark, 6.2); p.line(40, 0, 38, -74, poleCol, 3.2);
      p.line(-48, -66, 46, -72, dark, 5.5); p.line(-48, -66, 46, -72, poleCol, 2.8);
      // Crossed reed lattice slats on back wall
      for (let i = 0; i < 6; i++) {
        p.line(-38 + i * 14, -4, -35 + i * 14, -66, print ? dark + '88' : '#b78d5788', 1.4);
      }
      for (let j = 0; j < 4; j++) {
        p.line(-40, -16 - j * 15, 38, -18 - j * 15, print ? dark + '70' : '#d8ba83aa', 1.2);
      }
      // Broad-leafed arching gourd vine rooted right beside the right post base (40, 0)
      const vineStem = new Path2D();
      vineStem.moveTo(41, 0);
      vineStem.bezierCurveTo(60, -38, 52, -74, 24, -84);
      vineStem.bezierCurveTo(-4, -92, -32, -80, -56, -54);
      p.path(vineStem, null, dark, 5.4);
      p.path(vineStem, null, print ? print.ink : '#497848', 2.4);
      // Hanging ribbed golden-green gourds beneath the pergola
      const gourds = [[-16, -62, 0.9], [16, -60, 1.05], [32, -46, 0.72]];
      for (const [gx, gy, gk] of gourds) {
        p.place(gx, gy, gk, 0.08, () => {
          p.line(0, -12, 0, -4, dark, 1.6);
          p.path('M0 -4 C-8 0 -10 14 0 16 C10 14 8 0 0 -4 Z', print ? print.mid : '#7da356', dark, 1.2);
          p.line(-3, -1, -3, 13, print?.bright ?? '#e5eab8', 0.8);
          p.line(3, -1, 3, 13, print?.bright ?? '#e5eab8', 0.7);
        });
      }
      // Natural cluster of varied-size pointed heart-shaped gourd leaves
      const pts = [
        [44, -18, -0.7, 28], [50, -44, -1.1, 33], [36, -70, -1.85, 36],
        [14, -82, -2.35, 34], [-10, -82, -2.65, 33], [-34, -72, -2.85, 27],
        [-50, -56, 2.75, 22], [26, -60, 2.15, 24], [2, -62, 1.85, 22],
        [-22, -60, 2.0, 19], [44, -78, -0.45, 27], [56, -94, -0.95, 22],
      ];
      for (const [lx, ly, ang, sz] of pts) {
        drawGourdLeaf(p, lx, ly, ang, sz, leaves[floor(r() * leaves.length)], print?.ink ?? SHADOW, veinCol);
      }
      // Two tiny pale-gold gourd blossoms tucked among the canopy
      for (const [bx, by] of [[-4, -76], [30, -80]]) {
        p.dot(bx, by, 3.8, print ? print.ground : '#f8da7f', dark, 0.9);
        p.dot(bx, by, 1.5, print?.accent ?? '#c96f32');
      }
      // Outward-curling tendrils in open space
      p.path('M-56 -54 Q-68 -42 -60 -32 Q-52 -24 -60 -18', null, print?.ink ?? '#b7d48c', 1.35);
      p.path('M24 -84 Q30 -102 42 -96 Q50 -90 44 -82', null, print?.ink ?? '#b7d48c', 1.25);
    });
  }

  function renderJonahPlate(D, night, print, showFlourishes) {
    const { cv, ctx } = mkCanvas(W, H, 2);
    const p = makePen(ctx);
    const r = seed(4011);

    // 1. Stormy breaking sky (sun/moon on west-left)
    drawSky(p, r, D, night, 162, 126, 48, print, { stormClouds: true, birdX: 254, birdY: 96 });

    // 2. Distant hazy ridges behind eastern bluff
    for (let j = 0; j < 2; j++) {
      const fn = (x) => 204 + j * 14 + 10 * sin(x * 0.017 + j * 2.1) + 5 * cos(x * 0.04) - (x > 360 ? (x - 360) * 0.06 : 0);
      p.path(p.below(fn), print ? print.ground : [D[6], D[5]][j], print?.ink ?? PAPER, 1.25);
      p.stitches(fn, 11, 3.2, print ? print.ink + '9a' : IVORY + '66', 0.88, 0.7);
    }

    // 3. Mediterranean stormy sea across west & center
    const seaTop = 224;
    if (print) {
      p.rect(0, seaTop, W, Y1 - seaTop, print.ground);
      p.line(0, seaTop, W, seaTop, print.bright, 1.7);
      for (let i = 0; i < 420; i++) {
        const sx = r() * 520, sy = seaTop + 4 + r() * 170;
        const glint = abs(sx - 162 + 12 * sin(sy * 0.08)) < r() * 55;
        p.line(sx, sy, sx + 4 + r() * 18, sy, glint ? print.accent + 'c0' : print.ink + '7a', glint ? 1.5 : 0.75);
      }
    } else {
      p.rect(0, seaTop, W, Y1 - seaTop, p.gradient(seaTop, Y1 - seaTop, [D[6], D[5], D[4]]));
      p.line(0, seaTop, W, seaTop, PAPER, 1.9);
      for (let i = 0; i < 1400; i++) {
        const sx = r() * 580, q = r(), sy = seaTop + q * (Y1 - seaTop);
        const lit = abs(sx - 162 + sin(sy * 0.15) * 16) < 12 + r() * (28 + q * 48);
        p.line(sx, sy, sx + r() * (14 + q * 22), sy - 0.5, lit ? IVORY + 'f0' : r() > 0.45 ? '#b3e6df72' : '#00152e88', 0.4 + r() * 1.6);
      }
    }

    // Varied pitching storm waves (asymmetric frequencies, curled whitecaps; ship drawn after row 2!)
    const waveFreqs = [0.026, 0.032, 0.029, 0.036, 0.027, 0.033];
    for (let j = 0; j < 6; j++) {
      const ph = r() * 6;
      const fq = waveFreqs[j];
      const fn = (x) => seaTop + 18 + j * 30 + (6 + j * 2.0) * sin(fq * x + ph) + 4.2 * sin(fq * 2.4 * x + j * 1.7) + 1.8 * cos(0.12 * x + j);
      if (print) {
        p.path(p.below(fn), print.ground, print.ink, 1.45);
        p.stitches(fn, 7, 3.8, print.ink + 'b8', 0.9, 1.15);
      } else {
        p.path(p.below(fn), j % 2 ? D[4] + 'b8' : D[5] + 'ad', j % 2 ? IVORY : '#aee5df', 2.0);
        p.stitches(fn, 9, 3.6, j % 2 ? '#7fc4c8d0' : '#ffe4afbb', 1.35, 1.2);
        // Scattered curled storm whitecap flecks
        for (let k = 0; k < 5; k++) {
          const wx = 18 + k * 66 + r() * 28;
          if (wx < 305) p.path(`M${wx} ${fn(wx) - 1} q8 -5 16 1`, null, IVORY + 'cc', 1.25);
        }
      }
      if (j === 2) {
        drawTarshishShip(p, 174, fn(174) - 4, 0.92, -0.15, D, print);
      }
    }

    // 4. Stepped Mediterranean rocky cliffside reaching flat plateau (y=236) by x=404!
    // Guarantees Nineveh (x=422..694) & flanking trees rest 100% on solid bedrock.
    const bluff = (x) => {
      if (x < 300) return Y1 + 20;
      if (x >= 404) return 236 + 2.5 * sin(x * 0.045);
      const t = clamp((x - 300) / 104);
      const step = 10 * sin(t * PI * 3.0) * (1 - t);
      return mix(Y1 + 10, 236, pow(t, 0.66)) + step + 4 * cos(x * 0.11);
    };
    const bluffPath = p.trace(bluff, 3, 298, W + 2);
    bluffPath.lineTo(W + 2, Y1 + 4);
    bluffPath.lineTo(298, Y1 + 4);
    bluffPath.closePath();
    p.path(bluffPath, print ? print.ground : D[4], print?.ink ?? PAPER, print ? 1.8 : 2.5);
    p.clip(bluffPath, () => {
      // Varied rocky outcrop facets, layered ledges & shadowed crevices (not uniform stripes)
      for (let i = 0; i < 14; i++) {
        const yOff = 10 + i * 12;
        const sf = (x) => bluff(x) + yOff + 5 * sin(x * 0.045 + i * 0.85) + 2.5 * cos(x * 0.14 + i);
        p.path(p.trace(sf, 4, 298, W + 2), null, print ? print.ink + '88' : (i % 3 === 0 ? GOLD + '99' : '#7ba6a36e'), i % 4 === 0 ? 1.45 : 0.9);
      }
      // Subtle diagonal rocky crevice cracks
      for (const [cx, cy, ch] of [[428, 252, 42], [492, 274, 58], [588, 260, 48], [660, 286, 52]]) {
        p.path(`M${cx} ${cy} l-8 ${ch * 0.45} l6 ${ch * 0.55}`, null, print ? print.ink + '77' : '#08152988', 1.4);
      }
      // Tiny coastal scrub tufts gripping rocky ledges
      if (!print) {
        for (const [sx, sy] of [[432, 268], [516, 298], [612, 276], [718, 258]]) {
          p.path(`M${sx} ${sy} q-4 -6 -8 -4 m8 4 q2 -8 7 -5`, null, '#6f9662aa', 1.6);
        }
      }
    });

    // Tapered organic surf-foam ribbon hugging water-to-cliff intersection (x=300..402)
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const sx = mix(304, 400, t);
      const sy = bluff(sx) + 2;
      const w = mix(6.8, 1.8, t);
      const ex = sx + 5;
      const ey = bluff(ex) + 2;
      p.line(sx - 6 * (1 - t), sy, ex - 5 * (1 - t), ey, print ? print.ink : '#e6f9f4dd', w);
      if (i % 2 === 0 && t < 0.75) {
        p.line(sx - 14, sy + 5, sx - 6, sy + 8, print ? print.ink + '99' : '#c9f3eacc', 2.0 * (1 - t * 0.6));
      }
    }

    // 5. Monumental Assyrian Nineveh + cypresses & date palms seated 100% on solid bedrock plateau!
    cypress(p, 412, 238, 52, r, false, D, print);
    datePalm(p, 706, 240, 68, 0.25, D, print);
    datePalm(p, 732, 242, 50, -0.18, D, print);
    drawNineveh(p, 560, 236, 0.96, D, print);

    // 6. Sun-baked eastern hillside terrace sloping down to the vine-draped booth
    const eastSlope = (x) => 332 + (760 - x) * 0.36 + 9 * sin(x * 0.02 + 0.5);
    const slopePath = p.trace(eastSlope, 3, 450, W + 2);
    slopePath.lineTo(W + 2, Y1 + 4); slopePath.lineTo(450, Y1 + 4); slopePath.closePath();
    p.path(slopePath, print ? print.ground : D[7], print?.ink ?? IVORY, print ? 1.7 : 2.3);
    p.clip(slopePath, () => {
      p.stitches(eastSlope, 12, 4.0, print ? print.ink + 'a8' : D[4] + '99', 1.1, 1.0);
    });

    // 7. Foreground right: woven booth grounded on flat earth/stone terrace pad
    drawVineBooth(p, 666, print ? 378 : 396, 0.92, r, D, print);

    // 8. Optional woven verse flourishes in situ on Jonah's cloth (grounded cleanly!)
    if (showFlourishes && !print) {
      drawMotifAt(p, 'fish', 206, 356, 0.90, false);
      drawMotifAt(p, 'sackcloth', 554, 390, 0.58, false);
    }
    return cv;
  }

  // ---------------------------------------------------------------------------
  // 7 NEW STRICTLY-ADDITIVE TIER-2 REUSABLE MOTIFS (WORD_MAP_V2)

  const MOTIFS_V2 = [
    {
      key: 'sheaf',
      title: 'Tied Barley Sheaf',
      phrases: 'sheaf · sheaves',
      wave1: 'Ruth 2:7, 2:15',
      reach: '7 books · 9 verses',
      note: 'Bound stalks of bearded barley tied with twine at the waist.',
    },
    {
      key: 'threshing',
      title: 'Winnowing Fork & Grain',
      phrases: 'threshing floor · threshing floors · winnowing',
      wave1: 'Ruth 3:3, 3:6, 3:14',
      reach: '13 books · 25 verses',
      note: 'Wooden fork leaning beside a golden winnowed mound and drifting chaff.',
    },
    {
      key: 'sandal',
      title: 'Leather Sandal',
      phrases: 'sandal · sandals',
      wave1: 'Ruth 4:7, 4:8',
      reach: '16 books · 32 verses',
      note: 'Stitched leather sole with crossed straps resting on stone.',
    },
    {
      key: 'gate',
      title: 'Arched City Gate',
      phrases: 'city gate · gate · gates',
      wave1: 'Ruth 4:1, 4:10, 4:11',
      reach: '34 books · 247 verses',
      note: 'Cut stone archway with keystone, double doors and twin lintel stars.',
    },
    {
      key: 'bread',
      title: 'Loaves of Bread',
      phrases: 'bread · loaf · loaves',
      wave1: 'Ruth 1:6',
      reach: '38 books · 301 verses',
      note: 'Woven reed basket holding scored hearth loaves.',
    },
    {
      key: 'vine',
      title: 'Broad-Leafed Vine',
      phrases: 'vine · vines',
      wave1: 'Jonah 4:6, 4:9, 4:10',
      reach: '22 books · 44 verses',
      note: 'Climbing gourd/vine stem with broad veined leaves and curling tendrils.',
    },
    {
      key: 'sackcloth',
      title: 'Sackcloth & Ashes',
      phrases: 'sackcloth',
      wave1: 'Jonah 3:5, 3:6, 3:8',
      reach: '20 books · 40 verses',
      note: 'Folded coarse woven cloth beside a small clay bowl of ashes.',
    },
  ];

  function drawMotifAt(p, key, x, y, k = 1, specimen = true) {
    p.place(x, y, k, 0, () => {
      if (key === 'sheaf') {
        // Six organically varied nodding & upright barley stalks with crossed double twine tie
        const stalks = [
          [-0.48, 0.92, -10], [-0.27, 0.98, -4], [-0.08, 1.04, 0],
          [0.09, 1.02, 2], [0.28, 0.96, 6], [0.47, 0.90, 11],
        ];
        for (const [a, sc, curve] of stalks) {
          p.place(0, 14, sc, a, () => {
            p.path(`M0 30 Q${curve * 0.4} 0 ${curve} -46`, null, SHADOW, 4.2);
            p.path(`M0 30 Q${curve * 0.4} 0 ${curve} -46`, null, '#f2c65e', 1.9);
            for (let j = 0; j < 5; j++) {
              const t = j / 4;
              const u = curve * t;
              const vy = -16 - j * 7.5;
              const awn = 16 + (j % 2) * 5;
              p.line(u - 5, vy - 5, u - 11, vy - awn, PAPER, 0.82);
              p.line(u + 5, vy - 5, u + 11, vy - awn, PAPER, 0.82);
              p.leaf(u, vy, -PI / 2 - 0.52, 13.5, 5.4, j % 2 ? '#ffda7d' : '#f1bc53', SHADOW);
              p.leaf(u, vy, -PI / 2 + 0.52, 13.5, 5.4, '#f1bc53', SHADOW);
            }
          });
        }
        // Splayed straw stubble peeking below tie
        for (const sx of [-10, -4, 3, 9]) p.line(sx * 0.7, 22, sx * 1.4, 36, '#e2b55c', 1.6);
        // Crossed double twine waist tie & knot
        p.path('M-16 8 Q0 14 16 8 L15 17 Q0 23 -15 17 Z', '#b56c36', SHADOW, 1.8);
        p.line(-14, 12, 14, 12, PAPER, 1.1);
        p.path('M-12 10 L12 15 M-12 15 L12 10', null, '#f4d394', 0.9);
        p.path('M14 14 Q24 22 18 32 M14 14 Q28 16 26 26', null, '#e9b974', 2.0);
      } else if (key === 'threshing') {
        // Varied flat limestone flagstones grounding the golden grain mound
        const flags = [[-52, 26, 20, 6], [-30, 29, 22, 6.5], [-6, 30, 24, 6.5], [18, 28, 20, 6]];
        flags.forEach(([fx, fy, fw, fh], i) => {
          p.path(`M${fx} ${fy} Q${fx + fw / 2} ${fy - fh * 0.4} ${fx + fw} ${fy} Q${fx + fw / 2} ${fy + fh} ${fx} ${fy} Z`,
            i % 2 ? '#8d7f6c' : '#b2a189', SHADOW, 1.15);
        });
        // Heaped golden mound of winnowed barley
        p.path('M-50 26 Q-12 -18 26 26 Z', '#f3c558', SHADOW, 2.2);
        for (let i = 0; i < 9; i++) {
          p.line(-40 + i * 7.5, 24 - (i < 4 ? i * 5 : (8 - i) * 5), -12, 2, '#fff1bdcc', 1.05);
        }
        // Hand-carved slightly curved wooden winnowing fork (compact height stays cleanly inside frame!)
        p.place(18, 25, 1, 0.28, () => {
          p.path('M0 8 Q2 -18 0 -44', null, SHADOW, 6.0);
          p.path('M0 8 Q2 -18 0 -44', null, '#c58a48', 3.2);
          p.line(-0.5, -4, 0.5, -36, '#f1cf8a66', 0.9);
          p.path('M-15 -44 Q0 -37 15 -44', null, SHADOW, 4.4);
          p.path('M-15 -44 Q0 -37 15 -44', null, '#dca562', 2.2);
          for (const tx of [-14, -4.5, 4.5, 14]) {
            p.path(`M${tx} -43 Q${tx * 1.12} -56 ${tx * 1.2} -68`, null, SHADOW, 3.4);
            p.path(`M${tx} -43 Q${tx * 1.12} -56 ${tx * 1.2} -68`, null, '#ecc07d', 1.7);
          }
        });
        // Delicate drifting golden chaff streaks staying well inside border
        for (const [cx, cy] of [[26, -34], [40, -44], [50, -28], [32, -20]]) {
          p.line(cx, cy, cx + 9, cy - 2.5, IVORY, 1.4);
          p.dot(cx + 10, cy - 3, 1.3, GOLD);
        }
      } else if (key === 'sandal') {
        // Soft stone ground shadow
        p.path('M-52 24 Q0 17 54 24 Q20 33 -52 24 Z', '#10213b66');
        // Seamless closed heel counter path meeting sole top edge cleanly
        p.path('M-42 15 Q-40 -14 -24 -22 Q-12 -18 -8 8 Q-25 10 -42 15 Z', '#b87641', SHADOW, 2.0);
        // Contoured foot-shaped stitched leather sole
        p.path('M-46 14 Q-18 4 24 6 Q48 8 50 18 Q48 25 22 25 Q-20 26 -46 21 Z', '#8f552e', SHADOW, 2.3);
        p.path('M-44 18 Q-18 11 22 12 Q44 13 46 18', null, '#d49d60', 1.2);
        // Braided leather instep straps & toe loop
        p.path('M-24 -20 Q-2 -26 24 6', null, SHADOW, 6.2);
        p.path('M-24 -20 Q-2 -26 24 6', null, '#e8be7d', 3.4);
        p.path('M-10 -6 Q12 -18 36 8', null, SHADOW, 5.4);
        p.path('M-10 -6 Q12 -18 36 8', null, '#d4985a', 2.8);
        p.path('M32 10 Q42 -2 40 12', null, '#e8be7d', 2.8);
        // Tiny brass/gold buckle stud on strap crossing
        p.dot(-4, -14, 3.0, GOLD, SHADOW, 1.0);
        // Sole perimeter stitch marks
        for (let i = -34; i <= 36; i += 8) p.line(i, 21, i + 3, 21, PAPER, 1.0);
      } else if (key === 'gate') {
        // Distinct ancient Judean carved stone city gate (exact 7 symmetric merlons across -52..+52!)
        const wallPoly = new Path2D();
        wallPoly.moveTo(-54, 34); wallPoly.lineTo(-52, -28); wallPoly.lineTo(52, -28); wallPoly.lineTo(54, 34); wallPoly.closePath();
        p.path(wallPoly, '#dfbf88', SHADOW, 2.3);
        p.clip(wallPoly, () => {
          // Irregular dressed ashlar blocks of varied widths
          const rows = [[-14, [-54, -22, 18, 54]], [0, [-54, -14, 24, 54]], [16, [-54, -26, 20, 54]]];
          for (const [ry, xs] of rows) {
            p.line(-54, ry, 54, ry, '#7d5b3466', 0.9);
            for (const xk of xs) p.line(xk, ry, xk, ry + 14, '#7d5b3455', 0.8);
          }
        });
        p.path(wallPoly, null, SHADOW, 2.3);
        // Exact 7 symmetric merlons: width 10, x = -52 + i * (94 / 6) -> starts -52, ends +52!
        for (let i = 0; i < 7; i++) {
          const mx = -52 + i * (94 / 6);
          p.path(`M${mx} -28 V-38 h10 v10`, '#f0d49c', SHADOW, 1.5);
        }
        // Concentric archway voussoirs centered at (0, -3)
        p.path('M-30 34 V-3 A30 30 0 0 1 30 -3 V34 H21 V-3 A21 21 0 0 0 -21 -3 V34 Z', '#b88d56', SHADOW, 1.8);
        for (let i = 0; i <= 6; i++) {
          const a = PI + (i * PI) / 6;
          p.line(cos(a) * 21, -3 + sin(a) * 21, cos(a) * 30, -3 + sin(a) * 30, SHADOW, 1.0);
        }
        // Olive-leaf keystone accent at crown
        p.dot(0, -29, 3.6, '#f6d899', SHADOW, 1.0);
        // Inner dark iron-studded double timber doors with bronze pull rings
        p.path('M-21 34 V-3 A21 21 0 0 1 21 -3 V34 Z', '#213147', SHADOW, 1.8);
        p.line(0, -24, 0, 34, PAPER, 1.25);
        p.line(-17, 4, 17, 4, '#c89b5a', 1.4);
        p.line(-17, 18, 17, 18, '#c89b5a', 1.4);
        for (const sx of [-13, -7, 7, 13]) { p.dot(sx, 4, 1.2, GOLD); p.dot(sx, 18, 1.2, GOLD); }
        p.dot(-6, 11, 2.5, null, GOLD, 1.2); p.dot(6, 11, 2.5, null, GOLD, 1.2);
        // Twin lintel stars
        p.star(-38, -14, 4.2, IVORY); p.star(38, -14, 4.2, IVORY);
      } else if (key === 'bread') {
        // Tapered reed basket with CLIPPED herringbone weave (ZERO protruding lines!)
        const basket = new Path2D();
        basket.moveTo(-46, 6); basket.lineTo(46, 6); basket.lineTo(36, 32); basket.lineTo(-36, 32); basket.closePath();
        p.path(basket, '#b57b3c', SHADOW, 2.2);
        p.clip(basket, () => {
          for (let i = -36; i <= 36; i += 10) p.line(i, 6, i * 0.78, 32, SHADOW + '88', 1.15);
          for (let j = 11; j <= 28; j += 6.5) p.line(-48, j, 48, j, '#f1cf8a', 1.2);
        });
        p.path(basket, null, SHADOW, 2.2);
        p.path('M-48 6 H48', null, '#f1cf8a', 2.4);
        // Three DISTINCT artisan loaves: scored boule, braided oblong, sesame rustic loaf
        // Left: braided oblong loaf
        p.place(-18, 0, 0.9, -0.14, () => {
          p.path('M-26 9 Q-22 -12 0 -12 Q22 -12 26 9 Q0 14 -26 9 Z', '#dfa04a', SHADOW, 1.9);
          p.path('M-16 -2 Q-6 -9 0 0 Q6 -9 16 -2', null, '#945622', 1.6);
        });
        // Right: sesame-flecked rustic hearth loaf
        p.place(18, 0, 0.9, 0.14, () => {
          p.path('M-25 9 Q-24 -11 0 -12 Q24 -11 25 9 Q0 14 -25 9 Z', '#d99640', SHADOW, 1.9);
          for (const [dx, dy] of [[-10, -4], [-3, -7], [5, -6], [11, -3], [0, -1]]) p.dot(dx, dy, 1.1, IVORY);
        });
        // Center front: tall scored round boule
        p.place(0, -12, 1.02, -0.02, () => {
          p.path('M-26 10 Q-26 -14 0 -14 Q26 -14 26 10 Q0 15 -26 10 Z', '#e8aa54', SHADOW, 2.0);
          p.path('M-21 2 Q-12 -10 0 -10 Q12 -10 21 2', null, IVORY + 'cc', 1.2);
          for (const sx of [-9, 0, 9]) p.line(sx - 3, -6, sx + 4, 2, '#8b4e1e', 1.6);
        });
      } else if (key === 'vine') {
        // Climbing woody stem
        p.path('M-34 34 Q-16 -6 8 -14 Q28 -19 36 -38', null, SHADOW, 5.0);
        p.path('M-34 34 Q-16 -6 8 -14 Q28 -19 36 -38', null, '#4d8251', 2.3);
        // Four varied-size pointed heart leaves + one small curled young leaf bud
        const leaves = [
          [-24, 14, -2.5, 29, '#265c42'],
          [-14, -10, -2.05, 35, '#3e7d53'],
          [8, -15, -1.2, 36, '#659862'],
          [22, -20, -0.45, 28, '#2f6d4a'],
        ];
        for (const [lx, ly, la, sz, col] of leaves) drawGourdLeaf(p, lx, ly, la, sz, col, SHADOW, PAPER);
        // Small curled young leaf bud sprouting low right
        drawGourdLeaf(p, 4, 2, 0.45, 18, '#7eb06a', SHADOW, PAPER);
        // Two tiny golden-cream vine blossoms
        for (const [bx, by] of [[-4, -3], [16, 4]]) {
          p.dot(bx, by, 3.6, '#f8da7f', SHADOW, 0.9);
          p.dot(bx, by, 1.4, '#c96f32');
        }
        // Outward-curling tendrils routed cleanly into OPEN space (never crossing leaf faces!)
        p.path('M-32 10 Q-50 6 -52 -8 Q-54 -18 -44 -18', null, '#c7e5a1', 1.5);
        p.path('M32 -28 Q48 -32 52 -20 Q54 -10 46 -8', null, '#c7e5a1', 1.5);
      } else if (key === 'sackcloth') {
        // Soft draped coarse cloth with CLIPPED burlap cross-hatch weave (ZERO whiskers outside!)
        const backFold = new Path2D();
        backFold.moveTo(-48, 18); backFold.quadraticCurveTo(-38, -2, -26, -16);
        backFold.quadraticCurveTo(0, -14, 22, -12); backFold.quadraticCurveTo(16, 8, 10, 26); backFold.closePath();
        p.path(backFold, '#6b5742', SHADOW, 2.1);
        p.clip(backFold, () => {
          for (let i = -52; i <= 28; i += 8) p.line(i, -20, i + 10, 30, '#3c2e2188', 1.0);
          for (let j = -16; j <= 26; j += 6) p.line(-52, j, 28, j + 2, '#ead4b344', 0.85);
        });
        p.path(backFold, null, SHADOW, 2.1);

        const frontFold = new Path2D();
        frontFold.moveTo(-48, 18); frontFold.quadraticCurveTo(-24, 28, -10, 30);
        frontFold.lineTo(10, 26); frontFold.quadraticCurveTo(-12, 2, -26, -16); frontFold.closePath();
        p.path(frontFold, '#9b836a', SHADOW, 1.9);
        p.clip(frontFold, () => {
          for (let i = -52; i <= 16; i += 7) p.line(i, -18, i + 8, 32, '#44352677', 0.95);
          for (let j = -12; j <= 30; j += 6) p.line(-50, j, 16, j + 3, '#f3dfc055', 0.85);
        });
        p.path(frontFold, null, SHADOW, 1.9);
        // Subtle frayed hem fringe threads along left-bottom edge
        for (let i = 0; i < 6; i++) p.line(-44 + i * 6, 20 + i * 1.4, -46 + i * 6, 25 + i * 1.4, '#d8be98', 1.0);

        // Hand-thrown rounded terracotta ash bowl with rim highlight & gentle ash mound
        p.path('M18 16 H56 Q53 34 37 34 Q21 34 18 16 Z', '#b86842', SHADOW, 2.0);
        p.path('M18 16 Q37 22 56 16 Q37 5 18 16 Z', '#c9c2b8', SHADOW, 1.5);
        p.path('M21 16 Q37 20 53 16', null, PAPER + 'bb', 1.0);
        p.path('M24 15 Q37 9 50 15', '#dcd6cc', '#8b8378', 0.8);
        p.dot(32, 14, 1.9, '#8b8378'); p.dot(41, 13, 1.6, '#e8e2d8');
      } else if (key === 'fish') {
        // Arching great-fish silhouette with curved dorsal fin, ribbed belly pleats & spray arcs
        p.place(0, 0, 1, -0.14, () => {
          p.path('M-10 -9 Q-2 -22 10 -12 Z', '#a8472a', PAPER, 1.3);
          p.path('M-34 2 Q-10 -19 24 -5 Q34 -1 42 4 Q30 13 20 11 Q-10 21 -34 2 Z', '#c95c38', PAPER, 1.7);
          p.path('M-34 2 L-50 -13 L-43 2 L-50 15 Z', '#e28848', PAPER, 1.4);
          p.dot(21, -1, 3.2, SHADOW, IVORY, 0.9);
          p.path('M11 -10 Q7 0 11 10', null, SHADOW, 1.6);
          p.path('M-14 11 Q2 15 16 10', null, '#f3ca8c99', 1.2);
          for (let sx = -18; sx <= 4; sx += 9) {
            p.path(`M${sx} -6 Q${sx - 4} 1 ${sx} 7`, null, IVORY + 'cc', 1.1);
          }
          p.path('M26 -14 q8 -6 16 -2', null, '#e8f8f5aa', 1.1);
        });
      }
      if (specimen) return;
    });
  }

  function renderMotifSpecimen(canvas, key) {
    const { cv, ctx } = mkCanvas(260, 170, 2);
    const p = makePen(ctx);
    // Warm tapestry indigo woven background swatch
    p.rect(0, 0, 260, 170, p.gradient(0, 170, ['#152f59', '#1d496e', '#102542']));
    const r = seed(700 + key.length * 13);
    for (let i = 0; i < 120; i++) {
      const lx = r() * 260, ly = r() * 170;
      p.line(lx, ly, lx + 12 + r() * 28, ly, r() > 0.5 ? '#ffefc416' : '#09152928', 0.9);
    }
    p.path('M8 8 H252 V162 H8 Z', null, '#ffda9444', 1.2);
    // Balanced consistent scale & vertical centering so all 7 motifs breathe evenly
    drawMotifAt(p, key, 130, 96, 1.30, true);
    // Subtle linen weave lines
    for (let x = 3; x < 260; x += 6) p.line(x, 0, x, 170, '#040d2f18', 0.7);
    for (let y = 3; y < 170; y += 6) p.line(0, y, 260, y, '#ffebb512', 0.7);
    canvas.width = 520; canvas.height = 340;
    const out = canvas.getContext('2d');
    out.drawImage(cv, 0, 0);
  }

  // ---------------------------------------------------------------------------
  // Composite tapestry renderer (supports full light, mixed 4-band, partial bare warp)

  function renderTapestry(canvas, book, mode, showFlourishes) {
    const paletteSet = book === 'ruth' ? RUTH_DYES : JONAH_DYES;
    const baseKey = mode === 'mixed' ? 'day' : mode === 'partial' ? 'dawn' : mode;
    const night = baseKey === 'night';
    const renderBook = (D, isNight) => (book === 'ruth' ? renderRuthPlate(D, isNight, null, showFlourishes) : renderJonahPlate(D, isNight, null, showFlourishes));

    const { cv, ctx } = mkCanvas(W, H, 2);
    const p = makePen(ctx);
    ctx.drawImage(drawWarp(), 0, 0, W, H);

    const bandY = (idx) => Y1 - ((idx + 1) * (Y1 - Y0)) / 4; // 0 = bottom, 3 = top
    const wave = (y, x, s) => y + 5 * sin(x * 0.019 + s * 1.4);

    if (mode === 'mixed') {
      const order = ['dawn', 'day', 'dusk', 'night'];
      order.forEach((lt, idx) => {
        const layer = renderBook(paletteSet[lt], lt === 'night');
        const top = idx === 3 ? Y0 : bandY(idx);
        const bot = idx === 0 ? Y1 : bandY(idx - 1);
        const clipPath = new Path2D();
        clipPath.moveTo(-2, wave(top, -2, idx));
        for (let x = 0; x <= W + 2; x += 6) clipPath.lineTo(x, wave(top, x, idx));
        for (let x = W + 2; x >= -2; x -= 6) clipPath.lineTo(x, wave(bot, x, idx - 1));
        clipPath.closePath();
        p.clip(clipPath, () => ctx.drawImage(layer, 0, 0, W, H));
      });
    } else if (mode === 'partial') {
      const layer = renderBook(paletteSet.dawn, false);
      const cut = bandY(1); // 2 of 4 chapters woven (bottom half), top half bare warp
      const clipPath = new Path2D();
      clipPath.moveTo(-2, wave(cut, -2, 2));
      for (let x = 0; x <= W + 2; x += 6) clipPath.lineTo(x, wave(cut, x, 2));
      clipPath.lineTo(W + 2, Y1 + 2); clipPath.lineTo(-2, Y1 + 2); clipPath.closePath();
      p.clip(clipPath, () => ctx.drawImage(layer, 0, 0, W, H));
      const fell = new Path2D();
      fell.moveTo(0, wave(cut, 0, 2));
      for (let x = 4; x <= W; x += 4) fell.lineTo(x, wave(cut, x, 2));
      p.path(fell, null, SHADOW, 4.5);
      p.path(fell, null, PAPER, 2.0);
    } else {
      ctx.drawImage(renderBook(paletteSet[baseKey], night), 0, 0, W, H);
    }

    ctx.drawImage(drawBorder(), 0, 0, W, H);
    chapterDiamonds(p, 4, mode === 'partial' ? 2 : 4);
    ctx.save(); ctx.globalAlpha = 0.48; ctx.drawImage(drawGrain(), 0, 0, W, H); ctx.restore();

    canvas.width = W * 2;
    canvas.height = H * 2;
    const out = canvas.getContext('2d');
    out.drawImage(cv, 0, 0);
  }

  function renderEngraving(canvas, book, chapter, lightMode) {
    const print = PRINTS[lightMode] ?? PRINTS.night;
    const full = book === 'ruth' ? renderRuthPlate(RUTH_DYES.day, lightMode === 'night', print, false)
      : renderJonahPlate(JONAH_DYES.day, lightMode === 'night', print, false);
    const [left, top, span] = VIEWS[book][chapter - 1];
    const h = (span * 292) / W;
    canvas.width = 760;
    canvas.height = 292;
    const out = canvas.getContext('2d');
    out.imageSmoothingQuality = 'high';
    out.fillStyle = print.ground;
    out.fillRect(0, 0, 760, 292);
    out.drawImage(full, left * 2, top * 2, span * 2, h * 2, 0, 0, 760, 292);
  }

  // ---------------------------------------------------------------------------
  // SVG Covers & Opening Bookmarks (exact geometry.ts 156×200 & -11 -6 178 313)

  function svgStar(x, y, r, fill = 'currentColor') {
    return `<path d="M${x - r} ${y}q${r} 0 ${r} ${-r * 1.5}q0 ${r * 1.5} ${r} ${r * 1.5}q-${r} 0 -${r} ${r * 1.5}q0 -${r * 1.5} -${r} -${r * 1.5}" fill="${fill}" stroke="none"/>`;
  }

  function emblemSVG(theme) {
    if (theme === 'ruth-sheaf') {
      // Bespoke Ruth emblem: organically varied nodding barley sheaf & Bethlehem star
      const specs = [
        [-32, 0.80, -8], [-16, 0.88, -3], [0, 0.94, 0], [16, 0.88, 3], [32, 0.80, 8],
      ];
      const stalks = specs.map(([deg, sc, bend], i) => {
        const grains = [0, 1, 2, 3, 4].map((j) => {
          const y = -4 - j * 6.8;
          const u = (bend * j) / 4;
          return `<path d="M${u} ${y}Q${u - 5.5} ${y - 2} ${u - 4.5} ${y - 7.5}Q${u} ${y - 4.5} ${u} ${y}ZM${u} ${y}Q${u + 5.5} ${y - 2} ${u + 4.5} ${y - 7.5}Q${u} ${y - 4.5} ${u} ${y}Z"/>`;
        }).join('');
        const awnShift = i === 2 ? 0 : i < 2 ? -3 : 3;
        return `<g transform="translate(0 26) rotate(${deg}) scale(${sc}) translate(0 -26)">
          <path d="M0 40Q${bend * 0.4} 10 ${bend} -38"/>
          ${grains}
          <path d="M${bend} -36l${-4 + awnShift * 0.4} -9m${4 - awnShift * 0.4} 9l${4 + awnShift * 0.4} -9m0 9v-10" stroke-width="0.72"/>
        </g>`;
      }).join('');
      return `${stalks}
        <path d="M-12 22Q0 28 12 22M-11 27Q0 33 11 27" stroke-width="1.4"/>
        <path d="M-9 24L9 27M-9 27L9 24" stroke-width="0.75"/>
        <path d="M11 25Q20 33 15 41M11 25Q22 28 20 36" stroke-width="0.85"/>
        ${svgStar(0, -48, 4.0)}
        ${svgStar(-25, -30, 2.0)}
        ${svgStar(25, -30, 2.0)}`;
    }
    if (theme === 'jonah-fish') {
      // Bespoke Jonah emblem: strictly centered x=-33..+33 great fish arc, waves & vine sprig
      return `
        <path d="M-6 -16Q4 -26 14 -16Z" stroke-width="1.1"/>
        <path d="M-18 -2C-6 -22 18 -22 32 -4C20 12 -6 14 -18 -2Z" stroke-width="1.5"/>
        <path d="M-17 -2L-32 -14L-26 -2L-32 10Z" stroke-width="1.25"/>
        <path d="M14 -11Q10 -2 14 7" stroke-width="1.1"/>
        <circle cx="21" cy="-5" r="2.0" fill="currentColor" stroke="none"/>
        <path d="M-4 7Q8 10 18 6" stroke-width="0.85"/>
        <path d="M-6 -6q3 -3 6 0m2 4q3 -3 6 0" stroke-width="0.75"/>
        <path d="M-31 20q10 -6 20 0t20 0 22 0" stroke-width="1.1"/>
        <path d="M-27 29q9 -5 18 0t18 0 18 0" stroke-width="0.92"/>
        <path d="M-20 37q10 -4 20 0t20 0" stroke-width="0.8"/>
        <path d="M-16 -34Q-2 -47 16 -37Q2 -26 -16 -34ZM-16 -34L10 -37M-6 -35l5 -5M2 -36l4 4" stroke-width="1.1"/>
        <path d="M16 -37Q24 -36 22 -28" stroke-width="0.8"/>
        ${svgStar(-26, -34, 2.3)}
        ${svgStar(26, -24, 1.9)}`;
    }
    if (theme === 'harp') {
      return `
        <path d="M0 31C-15 31-28 23-23 4S-15-17-24-26Q-31-35-22-35Q-18-35-19-31C-28-32-18-25-15-21C-6-5-29 13-9 20L0 22" stroke-width="1.5"/>
        <path d="M0 31C15 31 28 23 23 4S15-17 24-26Q31-35 22-35Q18-35 19-31C28-32 18-25 15-21C6-5 29 13 9 20L0 22" stroke-width="1.5"/>
        <path d="M-18-15H18M-18-12H18M-12 34H12M-12-15v36M-6-15v36M0-15v36M6-15v36M12-15v36" stroke-width="0.9"/>
        ${svgStar(0, -40, 4.2)}`;
    }
    if (theme === 'boat') {
      return `
        <path d="M-32 10Q0 17 33 5L22 19H-21ZM0 10V-40l15 5L0-30M-3-29Q-14-7-29 5L-3 7ZM4-25Q25-8 27 2L4 6Z" stroke-width="1.55"/>
        <path d="M-40 24q10-4 20 0t20 0 20 0 20 0M-34 32q10-4 20 0t20 0 20 0" stroke-width="0.9"/>
        ${svgStar(-26, -30, 3.8)}${svgStar(26, -24, 2.2)}`;
    }
    // Genesis star
    return `
      <circle cx="0" cy="0" r="28" stroke-width="0.9"/>
      <path d="M0 -38V-32M0 32V38M-38 0H-32M32 0H38M-27 -27l4 4M23 23l4 4M27 -27l-4 4M-23 23l-4 4" stroke-width="0.85"/>
      <path d="M0 -28Q18 0 0 28Q-18 0 0 -28M-28 0Q0 -18 28 0Q0 18 -28 0" stroke-width="0.85"/>
      ${svgStar(0, 0, 7.5)}`;
  }

  function coverSVG(dye, theme) {
    const foil = '#efce8a';
    const corners = [0, 1, 2, 3].map((i) =>
      `<g transform="scale(${i % 2 ? -1 : 1} ${i > 1 ? -1 : 1})">
        <path d="M-46-82q1 10-9 10M-55-63q19-1 19-19M-55-69q13 0 13-13"/>
        ${svgStar(-45, -72, 2.6, foil)}
      </g>`
    ).join('');
    return `<svg viewBox="0 0 156 200" xmlns="http://www.w3.org/2000/svg">
      <rect width="156" height="200" rx="4" fill="${dye}"/>
      <rect x="0" y="0" width="10" height="200" fill="#000" opacity="0.18"/>
      <path d="M3 0v200M12 0v200" stroke="#fff" opacity="0.24" stroke-width="1"/>
      <path d="M10 0v200" stroke="#000" opacity="0.3" stroke-width="2"/>
      <g transform="translate(83 100)" fill="none" stroke="${foil}" stroke-width="1.05" color="${foil}">
        <path d="M-58-85H58V85H-58ZM-55-82H55V82H-55Z" stroke-width="0.7"/>
        ${corners}
        ${svgStar(-38, -46, 2.5, foil)}${svgStar(38, 46, 2.5, foil)}${svgStar(33, -51, 1.8, foil)}${svgStar(-33, 51, 1.8, foil)}
        ${emblemSVG(theme)}
        ${svgStar(0, 68, 2.5, foil)}
        <path d="M-18 68h12m12 0h12"/>
      </g>
    </svg>`;
  }

  function bookmarkSVG(dye, theme) {
    const foil = '#efce8a';
    const braid = (y) => Array.from({ length: 12 }, (_, i) => {
      const x = i * 13;
      return `<path d="M${x} ${y}l6.5 -5.2 6.5 5.2 -6.5 5.2zM${x + 3.9} ${y}h5.2" fill="none" stroke="${foil}" stroke-width="1"/>`;
    }).join('');
    const fringe = Array.from({ length: 78 }, (_, i) => {
      const x = i * 2 + 1;
      const col = i % 4 ? '#ead0a1' : '#aa8353';
      return `<path d="M${x} 270q0 6 ${((i * 7) % 5) - 2} ${22 + (i % 9)}" stroke="${col}" stroke-width="1.45" opacity="0.88" fill="none"/>`;
    }).join('');
    return `<svg viewBox="-11 -6 178 313" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="156" height="270" fill="${dye}"/>
      <rect x="0" y="0" width="156" height="28" fill="#111b48"/>
      <rect x="0" y="242" width="156" height="28" fill="#111b48"/>
      <path d="M2 3h152v264H2zM5 6h146v258H5zM3 23h150M3 27h150M3 243h150M3 247h150" fill="none" stroke="${foil}" stroke-width="1" opacity="0.85"/>
      ${braid(15)}${braid(255)}
      <path d="M13 30h130v210H13zM78 40l63 94 -63 95 -63 -95zM78 50l56 84 -56 85 -56 -85z" fill="none" stroke="${foil}" stroke-width="0.9"/>
      <g transform="translate(78 135) scale(0.90)" fill="none" stroke="${foil}" stroke-width="1.15" color="${foil}">
        ${emblemSVG(theme)}
      </g>
      ${svgStar(78, 67, 4, foil)}${svgStar(78, 201, 4, foil)}
      ${fringe}
    </svg>`;
  }

  // ---------------------------------------------------------------------------
  // Zoomed in-situ flourish swatches (216:156) & supports/protected overlay map

  const CLOSEUP_SWATCHES = {
    ruth: [
      { key: 'bread', title: 'Loaves of bread · Ruth 1:6', crop: [244, 354, 150], note: 'Terrace 3 left · clear of barley stalks & threshing rim' },
      { key: 'threshing', title: 'Threshing floor & fork · Ruth 3:3', crop: [392, 304, 190], note: 'Centered on concentric flagstone terrace pad' },
      { key: 'sandal', title: 'Leather sandal · Ruth 4:7', crop: [474, 378, 140], note: 'Terrace 3–4 pocket · grounded contact shadow' },
      { key: 'sheaf', title: 'Tied barley sheaf · Ruth 2:7', crop: [574, 352, 160], note: 'Terrace 3 right · beside framing barley stalks' },
    ],
    jonah: [
      { key: 'fish', title: 'Great fish · Jonah 1:17 / 2:1', crop: [206, 356, 170], note: 'Open storm swells · clear of ship & cliff surf' },
      { key: 'sackcloth', title: 'Sackcloth & ashes · Jonah 3:5', crop: [554, 390, 145], note: 'Sunlit ochre eastern slope below Nineveh' },
      { key: 'booth', title: 'Vine-draped booth · Jonah 4:5–6', crop: [666, 358, 185], note: 'Flat terrace pad · gourds, blossoms & heart leaves' },
    ],
  };

  function renderFlourishCloseups(container, book) {
    const paletteSet = book === 'ruth' ? RUTH_DYES : JONAH_DYES;
    const renderBook = book === 'ruth'
      ? renderRuthPlate(paletteSet.day, false, null, true)
      : renderJonahPlate(paletteSet.day, false, null, true);
    const { cv: fullCv, ctx: fullCtx } = mkCanvas(W, H, 2);
    fullCtx.drawImage(renderBook, 0, 0, W, H);
    fullCtx.save(); fullCtx.globalAlpha = 0.42; fullCtx.drawImage(drawGrain(), 0, 0, W, H); fullCtx.restore();

    container.innerHTML = '';
    for (const sw of CLOSEUP_SWATCHES[book]) {
      const [cx, cy, w] = sw.crop;
      const h = (w * 156) / 216;
      const left = clamp(cx - w / 2, 0, W - w);
      const top = clamp(cy - h / 2, Y0, Y1 - h);

      const card = document.createElement('div');
      card.className = 'motif-card';
      const cv = document.createElement('canvas');
      cv.width = 432; cv.height = 312;
      const out = cv.getContext('2d');
      out.imageSmoothingQuality = 'high';
      out.drawImage(fullCv, left * 2, top * 2, w * 2, h * 2, 0, 0, 432, 312);
      const body = document.createElement('div');
      body.className = 'motif-body';
      body.innerHTML = `<h3>${sw.title}</h3><p class="motif-meta">crop [${cx}, ${cy}, ${w}] → 216:156</p><p>${sw.note}</p>`;
      card.appendChild(cv);
      card.appendChild(body);
      container.appendChild(card);
    }
  }

  function renderSupportsOverlay(canvas, book) {
    const paletteSet = book === 'ruth' ? RUTH_DYES : JONAH_DYES;
    const base = book === 'ruth'
      ? renderRuthPlate(paletteSet.day, false, null, true)
      : renderJonahPlate(paletteSet.day, false, null, true);
    const { cv, ctx } = mkCanvas(W, H, 2);
    const p = makePen(ctx);
    ctx.fillStyle = '#091221';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = 0.56;
    ctx.drawImage(base, 0, 0, W, H);
    ctx.drawImage(drawBorder(), 0, 0, W, H);
    ctx.restore();

    const drawBox = (x, y, w, h, strokeCol, fillCol, label, lx, ly) => {
      ctx.save();
      if (fillCol) { ctx.fillStyle = fillCol; ctx.fillRect(x, y, w, h); }
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.9;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(label).width;
      const bx = lx ?? x + 4;
      const by = ly ?? y + 14;
      ctx.fillStyle = 'rgba(9,18,33,0.88)';
      ctx.fillRect(bx - 3, by - 10, tw + 6, 14);
      ctx.fillStyle = strokeCol;
      ctx.fillText(label, bx, by);
      ctx.restore();
    };

    const drawCircleZone = (cx, cy, rad, strokeCol, fillCol, label) => {
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU);
      if (fillCol) { ctx.fillStyle = fillCol; ctx.fill(); }
      ctx.strokeStyle = strokeCol; ctx.lineWidth = 2.0; ctx.setLineDash([5, 4]); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(9,18,33,0.88)';
      ctx.fillRect(cx - tw / 2 - 4, cy - 8, tw + 8, 15);
      ctx.fillStyle = strokeCol;
      ctx.fillText(label, cx - tw / 2, cy + 3);
      ctx.restore();
    };

    if (book === 'ruth') {
      // Supports (cyan dashed)
      drawBox(8, 46, 744, 140, '#5eead4', 'rgba(94,234,212,0.06)', 'support: sky/open', 360, 62);
      drawBox(8, 186, 444, 62, '#7dd3fc', 'rgba(125,211,252,0.06)', 'support: hills/ridge0..2', 260, 204);
      drawBox(8, 250, 744, 164, '#fde68a', 'rgba(253,230,138,0.04)', 'support: field/0..4 (terrace inlay)', 18, 404);
      drawBox(302, 286, 180, 48, '#38bdf8', 'rgba(56,189,248,0.12)', 'support: threshing/ledge', 306, 280);
      drawBox(573, 210, 30, 24, '#38bdf8', 'rgba(56,189,248,0.18)', 'bethlehem/door', 540, 252);
      // Protected zones (coral/red hatched)
      drawCircleZone(205, 134, 60, '#fb7185', 'rgba(251,113,133,0.12)', 'protected: sun');
      drawBox(480, 138, 212, 102, '#fb7185', 'rgba(251,113,133,0.10)', 'protected: bethlehem', 506, 154);
      drawBox(82, 178, 156, 122, '#fb7185', 'rgba(251,113,133,0.10)', 'protected: terebinth', 90, 194);
      drawBox(304, 287, 176, 46, '#f97316', null, 'protected: threshing/rim', 310, 348);
    } else {
      // Supports (cyan dashed)
      drawBox(8, 46, 744, 170, '#5eead4', 'rgba(94,234,212,0.06)', 'support: sky/open', 340, 62);
      drawBox(8, 224, 322, 190, '#38bdf8', 'rgba(56,189,248,0.08)', 'support: water/sea + water/flow', 18, 404);
      drawBox(300, 236, 452, 178, '#7dd3fc', 'rgba(125,211,252,0.05)', 'support: cliff/ridge', 340, 272);
      drawBox(450, 332, 302, 82, '#fde68a', 'rgba(253,230,138,0.08)', 'support: hill/slope', 458, 348);
      drawBox(610, 388, 114, 18, '#38bdf8', 'rgba(56,189,248,0.16)', 'booth/ledge', 610, 412);
      drawBox(540, 214, 34, 24, '#38bdf8', 'rgba(56,189,248,0.18)', 'nineveh/door', 514, 254);
      // Protected zones (coral/red hatched)
      drawCircleZone(162, 126, 56, '#fb7185', 'rgba(251,113,133,0.12)', 'protected: sun');
      drawBox(112, 216, 122, 108, '#fb7185', 'rgba(251,113,133,0.10)', 'protected: boat', 120, 232);
      drawBox(424, 108, 272, 138, '#fb7185', 'rgba(251,113,133,0.10)', 'protected: nineveh', 488, 124);
      drawBox(604, 304, 124, 98, '#fb7185', 'rgba(251,113,133,0.10)', 'protected: booth', 612, 320);
    }

    // Subtle grid markers
    p.path(`M0 ${Y0} H${W} M0 ${Y1} H${W}`, null, '#efce8a88', 1.0);
    canvas.width = W * 2;
    canvas.height = H * 2;
    const out = canvas.getContext('2d');
    out.drawImage(cv, 0, 0);
  }

  global.BookEditionsStudy = {
    W, H, VIEWS, VIEW_LABELS, MOTIFS_V2, CLOSEUP_SWATCHES,
    renderTapestry, renderEngraving, renderMotifSpecimen, renderFlourishCloseups, renderSupportsOverlay,
    coverSVG, bookmarkSVG,
  };
})(window);
