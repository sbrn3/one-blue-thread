// Offline Wave 2 study. Pen, weave and binding frames follow the Wave 1 study and tapestry-art loom.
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
  function svgStar(x, y, r, fill = 'currentColor') {
    return `<path d="M${x - r} ${y}q${r} 0 ${r} ${-r * 1.5}q0 ${r * 1.5} ${r} ${r * 1.5}q-${r} 0 -${r} ${r * 1.5}q0 -${r * 1.5} -${r} -${r * 1.5}" fill="${fill}" stroke="none"/>`;
  }
  function coverSVG(dye, theme) {
    const foil = '#ffd489';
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
        ${window.emblemSVG(theme)}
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
        ${window.emblemSVG(theme)}
      </g>
      ${svgStar(78, 67, 4, foil)}${svgStar(78, 201, 4, foil)}
      ${fringe}
    </svg>`;
  }
  global.Loom = {W,H,Y0,Y1,seed,mix,mkCanvas,makePen,cypress,drawWarp,drawBorder,drawGrain,chapterDiamonds,coverSVG,bookmarkSVG};
})(window);
