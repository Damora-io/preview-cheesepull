/* Cheese Pull: drawing, input and sound. The rules live in round.js; the screens around the game are the kit's.
   Look (from our 7th Gate film rules): flat cut shapes, two tones each, no outlines, one colour owns the scene, the light
   sits behind, fast in and long soft out, and the cheese always arrives late. Everything is drawn in code. Damora, 2026-12-31. */
(() => {
  'use strict';
  const Rd = window.Round, cv = document.getElementById('stage'), cx = cv.getContext('2d');
  const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname), TEST = LOCAL && new URLSearchParams(location.search).get('test') === '1';
  let kit = null, G = null, C = null, R = null, playing = false, DISPLAY = 'sans-serif', BODY = 'sans-serif', TOP = 64;
  let W = 1, H = 1, DPR = 1, bowlY = 0, RX = 100, PPC = 6;
  const TAU = Math.PI * 2;
  const S = {};
  function reset() { Object.assign(S, { t: S.t || 0, thumb: null, queued: false, strands: [], halves: [], parts: [], pops: [], eat: null, out: null, inT: 9, wallT: 9, wallPrev: null, sway: 0, swayV: 0, fx: 0, zoom: 1, kick: 0, flash: 0, flashCol: '#fff', snapT: 9, shownK: -1, lvlT: 9, lvlName: '', first: S.first !== false, embers: S.embers || [] }); }
  reset();

  // ---------- colour ----------
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
  const rgba = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, out3 = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3), out5 = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 5);
  // the same hue, brighter: light in a scene is the scene's own colour, never a grey mix
  const lift = (h, k) => { const c = rgb(h), mx = Math.max(...c), t = Math.min(255, mx * k), f = c.map((v) => v * t / mx), over = clamp((mx * k - 255) / 255, 0, 0.6); return hex(f.map((v) => v + (255 - v) * over)); };
  const DEEP = '#160B12', WARM = '#FFDFA3', CH = { hi: '#FFE48A', main: '#FFC338', low: '#E08F1C' };

  // ---------- size ----------
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth || 1; H = cv.clientHeight || 1;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    const t = document.querySelector('.dg-top'); TOP = t ? t.getBoundingClientRect().bottom : 64;
    RX = Math.min(W * 0.4, H * 0.235, 200); bowlY = H - Math.max(RX * 1.16, H * 0.215); PPC = (bowlY - RX * 0.3 - TOP - 62) / 66;
    walls.clear(); bowls.clear(); clumps.clear(); warm();
  }
  // paint every dish before it is needed, one per beat, so nothing is painted in the middle of a round
  let warmT = 0; function warm(i = 0) { clearTimeout(warmT); if (!R || i >= G.macs.length) return; warmT = setTimeout(() => { const o = [wall(i), bowl(i), clumpFor(i)]; cx.save(); cx.globalAlpha = 0.004; for (const q of o) cx.drawImage(q.c, 0, 0, 2, 2); cx.restore(); warm(i + 1); }, 30); }

  // ---------- the wall: one hue, a pale opening behind the fork, the dish name cut in outline (their poster idea) ----------
  const walls = new Map();
  function wall(k) {
    const m = Rd.macAt(R, k), key = m.name; if (walls.has(key)) return walls.get(key);
    const q = Math.min(1.5, DPR), c = document.createElement('canvas'), pad = 24; c.width = Math.ceil((W + pad * 2) * q); c.height = Math.ceil((H + pad * 2) * q);
    const g = c.getContext('2d'); g.scale(q, q); const w = W + pad * 2, h = H + pad * 2, ox = w / 2, oy = bowlY * 0.56 + pad;
    const base = m.wall, dark = mix(base, DEEP, 0.5), glow = lift(base, 1.55), light = mix(lift(base, 2.1), '#FFF3DE', 0.5);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rg = g.createRadialGradient(ox, oy, 10, ox, oy, Math.max(w, h) * 0.72); rg.addColorStop(0, light); rg.addColorStop(0.3, glow); rg.addColorStop(0.62, base); rg.addColorStop(1, dark); g.fillStyle = rg; g.fillRect(0, 0, w, h);
    g.save(); g.translate(ox, oy); g.fillStyle = rgba(lift(base, 2.2), 0.13);                       // cut beams, uneven on purpose
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + (i % 3) * 0.09, d = 0.07 + (i % 4) * 0.025, r = Math.max(w, h) * 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - d) * r, Math.sin(a - d) * r); g.lineTo(Math.cos(a + d) * r, Math.sin(a + d) * r); g.fill(); }
    g.restore();
    const words = m.name.toUpperCase().split(' ').filter((x) => x !== 'MAC'); words.push('MAC');
    g.save(); g.translate(ox, 0); g.rotate(-0.09); g.lineWidth = 1.6; g.strokeStyle = rgba('#FFFFFF', 0.17); g.lineJoin = 'round'; g.textAlign = 'center';
    let y = TOP + pad + 74, i = 0; while (y < bowlY + 60) { const tx = words[i % words.length]; let fs = 150; g.font = `700 ${fs}px ${DISPLAY}`; fs = Math.min(168, fs * (w * 0.98) / g.measureText(tx).width); g.font = `700 ${fs}px ${DISPLAY}`; y += fs * 0.42; g.strokeText(tx, (i % 2 ? 14 : -14), y); y += fs * 0.5; i++; }
    g.restore();
    // the table: near, so dark; one lit strip where the light spills over its far edge
    const ty = bowlY + RX * 0.3 + pad, tab = mix(base, DEEP, 0.74);
    g.fillStyle = tab; g.beginPath(); g.moveTo(0, ty + 5); g.quadraticCurveTo(ox, ty - 5, w, ty + 3); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = glow; g.beginPath(); g.moveTo(0, ty + 5); g.quadraticCurveTo(ox, ty - 5, w, ty + 3); g.lineTo(w, ty + 6); g.quadraticCurveTo(ox, ty + 3, 0, ty + 7); g.fill();
    // a still grain so the soft light never bands
    const n = 96, gr = document.createElement('canvas'); gr.width = gr.height = n; const gg = gr.getContext('2d'), id = gg.createImageData(n, n); let s = 7; for (let p = 0; p < id.data.length; p += 4) { s = (s * 16807) % 2147483647; const v = s & 1 ? 255 : 0; id.data[p] = id.data[p + 1] = id.data[p + 2] = v; id.data[p + 3] = 3 + (s >> 4) % 6; } gg.putImageData(id, 0, 0); g.fillStyle = g.createPattern(gr, 'repeat'); g.fillRect(0, 0, w, h);
    const o = { c, pad }; walls.set(key, o); return o;
  }

  // ---------- food ----------
  function noodle(g, x, y, s, rot, m, flip, dim) {      // cavatappi: a ridged corkscrew bend
    const lo = mix(mix('#D07F18', m.wall, 0.2), DEEP, dim), md = mix('#F5AE34', DEEP, dim * 0.75), hi = mix('#FFD873', DEEP, dim * 0.8);
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(flip ? -s : s, s);
    const P = []; for (let i = 0; i < 8; i++) { const a = -1.15 + i * 0.33; P.push([Math.sin(a) * 1.02, 0.72 - Math.cos(a) * 1.02, a]); }
    g.fillStyle = lo; for (const [px, py, a] of P) { g.beginPath(); g.ellipse(px + 0.05, py + 0.12, 0.23, 0.35, a, 0, TAU); g.fill(); }
    P.forEach(([px, py, a], i) => { g.fillStyle = lo; g.beginPath(); g.ellipse(px, py, 0.225, 0.335, a, 0, TAU); g.fill(); g.fillStyle = md; g.beginPath(); g.ellipse(px + Math.cos(a) * 0.035, py + Math.sin(a) * 0.035, 0.185, 0.325, a, 0, TAU); g.fill(); if (i > 0 && i < 7) { g.fillStyle = hi; g.beginPath(); g.ellipse(px - Math.sin(a) * -0.17, py - Math.cos(a) * 0.17, 0.085, 0.075, a, 0, TAU); g.fill(); } });
    const [ex, ey, ea] = P[7]; g.fillStyle = lo; g.beginPath(); g.ellipse(ex + Math.cos(ea) * 0.1, ey + Math.sin(ea) * 0.1, 0.1, 0.2, ea, 0, TAU); g.fill();
    g.restore();
  }
  function bit(g, b, x, y, s, rot, m) {
    const lo = mix(mix(b.colour, m.wall, 0.18), DEEP, 0.36), hi = mix(b.colour, '#FFF4DC', 0.42);
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    const poly = (pts, c, dx = 0, dy = 0) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, d], i) => i ? g.lineTo(a + dx, d + dy) : g.moveTo(a + dx, d + dy)); g.fill(); };
    if (b.shape === 'chunk') { const p = [[-0.9, -0.2], [-0.35, -0.72], [0.55, -0.6], [0.95, 0.02], [0.5, 0.58], [-0.55, 0.52]]; poly(p, lo, 0.02, 0.2); poly(p, b.colour); poly([[-0.62, -0.22], [-0.3, -0.52], [0.3, -0.46], [0.02, -0.2]], hi); }
    else if (b.shape === 'curd') { g.fillStyle = lo; g.beginPath(); g.ellipse(0.04, 0.16, 0.8, 0.52, 0, 0, TAU); g.fill(); g.fillStyle = b.colour; g.beginPath(); g.ellipse(0, 0, 0.8, 0.52, 0, 0, TAU); g.fill(); }
    else if (b.shape === 'slice') { g.fillStyle = lo; g.beginPath(); g.ellipse(0, 0.13, 0.98, 0.56, 0, 0, TAU); g.fill(); g.fillStyle = b.colour; g.beginPath(); g.ellipse(0, 0, 0.98, 0.56, 0, 0, TAU); g.fill(); g.fillStyle = hi; for (const [a, d] of [[-0.4, -0.1], [0.3, -0.2], [0.05, 0.18], [0.55, 0.12]]) { g.beginPath(); g.ellipse(a, d, 0.1, 0.06, 0, 0, TAU); g.fill(); } }
    else if (b.shape === 'ring') { g.lineWidth = 0.2; g.strokeStyle = lo; g.beginPath(); g.ellipse(0, 0.09, 0.72, 0.4, 0, 0.3, 5.4); g.stroke(); g.strokeStyle = b.colour; g.beginPath(); g.ellipse(0, 0, 0.72, 0.4, 0, 0.3, 5.4); g.stroke(); }
    else if (b.shape === 'leaf') { poly([[-0.7, 0], [-0.2, -0.32], [0.7, -0.05], [0.1, 0.3]], b.colour); poly([[-0.7, 0], [0.7, -0.05], [0.1, 0.3]], lo); }
    else { poly([[-0.3, -0.1], [0.1, -0.28], [0.32, 0.08], [-0.05, 0.26]], b.colour); }
    g.restore();
  }
  const bowls = new Map();
  function bowl(k) {
    const m = Rd.macAt(R, k), key = m.name; if (bowls.has(key)) return bowls.get(key);
    const q = DPR, w = RX * 2.5, h = RX * 2.1, c = document.createElement('canvas'); c.width = Math.ceil(w * q); c.height = Math.ceil(h * q); const g = c.getContext('2d'); g.scale(q, q); g.translate(w / 2, RX * 0.8);
    const r = DGSeed.rng(DGSeed.hash(key)), ry = RX * 0.3, dep = RX * 0.7, dk = mix(m.wall, DEEP, 0.5), cream = '#FFF6E8', body = mix(cream, dk, 0.34), bodyLo = mix(cream, dk, 0.62);
    // contact shadow: the light is behind, so it falls toward us
    g.fillStyle = mix(m.wall, '#080307', 0.9); g.beginPath(); g.ellipse(RX * 0.02, dep + RX * 0.06, RX * 0.98, RX * 0.17, 0, 0, TAU); g.fill();
    const shape = () => { g.beginPath(); g.moveTo(-RX, 0); g.bezierCurveTo(-RX * 0.97, dep * 0.62, -RX * 0.62, dep, -RX * 0.42, dep * 1.02); g.lineTo(RX * 0.42, dep * 1.02); g.bezierCurveTo(RX * 0.62, dep, RX * 0.97, dep * 0.62, RX, 0); g.closePath(); };
    shape(); g.fillStyle = body; g.fill(); g.save(); shape(); g.clip();
    const facets = () => { g.fillStyle = bodyLo; g.beginPath(); g.moveTo(RX * 1.1, -5); g.lineTo(RX * 0.5, ry * 0.8); g.quadraticCurveTo(RX * 0.42, dep * 0.7, -RX * 0.3, dep * 0.9); g.lineTo(-RX * 0.6, dep * 1.2); g.lineTo(RX * 1.1, dep * 1.2); g.fill();
         g.fillStyle = cream; g.beginPath(); g.moveTo(-RX, 0); g.quadraticCurveTo(-RX * 0.9, dep * 0.6, -RX * 0.6, dep * 0.86); g.quadraticCurveTo(-RX * 0.82, dep * 0.45, -RX * 0.86, ry * 0.4); g.fill(); }; facets(); g.restore();
    g.fillStyle = cream; g.beginPath(); g.ellipse(0, 0, RX, ry, 0, 0, TAU); g.fill(); g.fillStyle = bodyLo; g.beginPath(); g.ellipse(0, 0, RX * 0.93, ry * 0.88, 0, 0, TAU); g.fill();
    // the mac: sauce first, then noodles back to front, then what goes on top
    const hm = RX * 0.27, dome = (a, d) => { const x = Math.cos(a) * d, z = Math.sin(a) * d; return [x * RX * 0.86, z * ry * 0.8 - hm * (1 - d * d)]; };
    g.fillStyle = CH.low; g.beginPath(); g.ellipse(0, 0, RX * 0.91, ry * 0.86, 0, 0, Math.PI); g.bezierCurveTo(-RX * 0.86, -hm * 1.35, RX * 0.86, -hm * 1.35, RX * 0.91, 0); g.fill();
    const N = []; for (let i = 0; i < 175; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.99, [x, y] = dome(a, d); N.push([x, y, r() * TAU, r() < 0.5, Math.sin(a) * d]); }
    N.sort((a, b) => a[4] - b[4]); for (const n of N) noodle(g, n[0], n[1], RX * 0.098, n[2], m, n[3], n[4] > 0.25 && n[0] > RX * 0.3 ? 0.16 : 0);
    for (let i = 0; i < 9; i++) { const [x, y] = dome(r() * TAU, r() * 0.75), s = RX * (0.06 + r() * 0.07); g.fillStyle = CH.main; g.beginPath(); g.ellipse(x, y, s * 1.5, s * 0.72, 0, 0, TAU); g.fill(); g.fillStyle = CH.hi; g.beginPath(); g.ellipse(x - s * 0.35, y - s * 0.2, s * 0.7, s * 0.24, 0, 0, TAU); g.fill(); }
    m.bits.forEach((b) => { const n = b.shape === 'crumb' ? 64 : b.shape === 'leaf' ? 15 : 9; for (let i = 0; i < n; i++) { const [x, y] = dome((i + r() * 0.7) / n * TAU * (n > 20 ? 7.3 : 2.4), Math.sqrt((i + 0.5) / n) * 0.84); bit(g, b, x, y, RX * (b.shape === 'crumb' ? 0.034 + r() * 0.02 : b.shape === 'leaf' ? 0.07 : 0.125 + r() * 0.03), r() * 6, m); } });
    if (m.drizzle) for (const pass of [[mix(m.drizzle, DEEP, 0.34), 0.028, 0.052], [m.drizzle, 0, 0.044]]) { g.strokeStyle = pass[0]; g.lineWidth = RX * pass[2]; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60 * 2 - 1, x = u * RX * 0.74, e = Math.sqrt(1 - u * u * 0.98), y = Math.sin(i * 0.95) * ry * 0.62 * e - hm * (1 - u * u) * 0.86 + RX * pass[1]; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    if (m.bits.every((b) => b.shape !== 'crumb')) for (let i = 0; i < 26; i++) { const [x, y] = dome(r() * TAU, Math.sqrt(r()) * 0.85); bit(g, { shape: 'crumb', colour: '#E3A24A' }, x, y, RX * 0.036, r() * 6, m); }
    // nothing hangs through the bowl: the front is painted again over the food, below the rim
    g.save(); g.beginPath(); g.rect(-RX * 1.2, 0, RX * 2.4, RX * 1.2); g.ellipse(0, 0, RX * 0.94, ry * 0.93, 0, 0, TAU, true); g.clip('evenodd'); shape(); g.fillStyle = body; g.fill(); shape(); g.clip(); facets(); g.restore();
    // the near rim sits in front of the food
    g.lineWidth = RX * 0.055; g.strokeStyle = cream; g.beginPath(); g.ellipse(0, 0, RX * 0.965, ry * 0.95, 0, 0.06, Math.PI - 0.06); g.stroke();
    const o = { c, w, h, oy: RX * 0.8 }; bowls.set(key, o); return o;
  }
  const clumps = new Map();
  function clumpFor(k) {
    const m = Rd.macAt(R, k), key = m.name; if (clumps.has(key)) return clumps.get(key);
    const s = RX * 0.9, c = document.createElement('canvas'); c.width = c.height = Math.ceil(s * DPR); const g = c.getContext('2d'); g.scale(DPR, DPR); g.translate(s / 2, s / 2); const r = DGSeed.rng(DGSeed.hash(key) + 5);
    g.fillStyle = CH.low; g.beginPath(); g.ellipse(0, RX * 0.03, RX * 0.27, RX * 0.17, 0, 0, TAU); g.fill();
    for (let i = 0; i < 17; i++) { const a = i * 2.4, d = Math.sqrt(i / 17); noodle(g, Math.cos(a) * d * RX * 0.24, Math.sin(a) * d * RX * 0.14, RX * 0.1, r() * 6, m, r() < 0.5, i % 5 === 0 ? 0.14 : 0); }
    if (m.bits[0] && m.bits[0].shape !== 'crumb') { bit(g, m.bits[0], -RX * 0.1, -RX * 0.05, RX * 0.11, 0.4, m); bit(g, m.bits[0], RX * 0.13, RX * 0.03, RX * 0.1, 2.1, m); }
    const o = { c, s }; clumps.set(key, o); return o;
  }
  function fork(x, y, sc, lean, k, a = 1) {
    const u = RX * 0.01 * sc, m = Rd.macAt(R, k), lo = mix('#8F8A99', m.wall, 0.34), md = mix('#D9D5DE', m.wall, 0.12), hi = '#FFFFFF', q = clumpFor(k);
    cx.save(); cx.globalAlpha = a; cx.translate(x, y); cx.rotate(lean); cx.scale(u, u);
    const handle = (c, dx) => { cx.fillStyle = c; cx.beginPath(); cx.moveTo(-5 + dx, -44); cx.lineTo(5 + dx, -44); cx.lineTo(6 + dx, -190); cx.lineTo(8 + dx, -520); cx.lineTo(-8 + dx, -520); cx.lineTo(-6 + dx, -190); cx.fill(); };
    const head = (c, dx) => { cx.fillStyle = c; cx.beginPath(); cx.moveTo(-5 + dx, -46); cx.bezierCurveTo(-22 + dx, -40, -23 + dx, -26, -22 + dx, -8); cx.lineTo(22 + dx, -8); cx.bezierCurveTo(23 + dx, -26, 22 + dx, -40, 5 + dx, -46); cx.fill(); for (let i = 0; i < 4; i++) { const tx = -22 + i * 12.6 + dx; cx.beginPath(); cx.moveTo(tx, -12); cx.lineTo(tx + 6.2, -12); cx.lineTo(tx + 4.4, 30); cx.lineTo(tx + 1.8, 30); cx.fill(); } };
    handle(lo, 2.4); head(lo, 2.4); handle(md, 0); head(md, 0); cx.fillStyle = hi; cx.fillRect(-5, -168, 2.4, 118);
    cx.restore(); cx.save(); cx.globalAlpha = a; cx.translate(x, y); cx.rotate(lean * 0.4); cx.scale(sc, sc); cx.drawImage(q.c, -q.s / 2, -q.s / 2, q.s, q.s); cx.restore();
  }

  // ---------- cheese ----------
  const forkRest = () => bowlY - RX * 0.3;
  const forkY = (L) => forkRest() - L * PPC;
  function newStrands() {
    const n = 15, r = Math.random, ord = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - 7) - Math.abs(a - 7) + (r() - 0.5) * 6);
    S.halves = []; S.strands = ord.map((slot, i) => { const u = (slot - 7) / 7; return { u, bx: u * 0.6 + (r() - 0.5) * 0.07, by: (r() - 0.45) * 0.17, tx: u * 0.2, w: 0.05 + r() * 0.045 + (1 - Math.abs(u)) * 0.025, thr: i < n - 4 ? 0.36 + 0.56 * (i / (n - 5)) : 9, m: 0, mv: 0, k: 60 + r() * 50, a: r() * 6, live: true }; }).sort((a, b) => a.by - b.by);
  }
  const ends = (s, fx, fy) => ({ x0: W / 2 + s.bx * RX, y0: bowlY - RX * 0.1 + s.by * RX * 0.55, x1: fx + s.tx * RX, y1: fy + RX * 0.1 + (1 - Math.abs(s.u)) * RX * 0.05 });
  function breakStrand(s, fx, fy, all) {
    s.live = false; const e = ends(s, fx, fy), len = Math.hypot(e.x1 - e.x0, e.y1 - e.y0), cut = 0.35 + Math.random() * 0.3, w = s.w * RX * 0.5;
    S.halves.push({ top: true, dx: s.tx * RX, len: len * cut, t: 0, w, a: s.a }, { top: false, x: e.x0, y: e.y0, len: len * (1 - cut), t: 0, w, a: s.a + 2 });
    if (!kit.reduce) for (let i = 0; i < (all ? 3 : 1); i++) drop(e.x0 + (e.x1 - e.x0) * cut, e.y1 + (e.y0 - e.y1) * cut, all ? 300 : 90, CH.main);
  }
  function drop(x, y, v, col, sz) { const a = Math.random() * TAU; S.parts.push({ x, y, vx: Math.cos(a) * v * Math.random(), vy: Math.sin(a) * v * Math.random() - v * 0.35, t: 0, max: 0.5 + Math.random() * 0.4, s: (sz || 1) * (2 + Math.random() * 4), col, a }); }
  function ribbon(x0, y0, mxx, myy, x1, y1, wa, wm, wb, cMain, cLow, cHi) {
    const L = [], Q = [], n = 12; for (let i = 0; i <= n; i++) { const t = i / n, q = 1 - t, x = q * q * x0 + 2 * q * t * mxx + t * t * x1, y = q * q * y0 + 2 * q * t * myy + t * t * y1, e = Math.abs(t * 2 - 1), k = e * e * e, w = (wm + ((t < 0.5 ? wa : wb) - wm) * k) / 2; L.push([x - w, y]); Q.push([x + w, y]); }
    cx.fillStyle = cLow; cx.beginPath(); L.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); for (let i = n; i >= 0; i--) cx.lineTo(Q[i][0], Q[i][1]); cx.fill();
    cx.fillStyle = cMain; cx.beginPath(); L.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); for (let i = n; i >= 0; i--) cx.lineTo(L[i][0] + (Q[i][0] - L[i][0]) * 0.64, Q[i][1]); cx.fill();
    if (cHi && wm > 2.2) { cx.fillStyle = cHi; cx.beginPath(); L.forEach((p, i) => { const x = p[0] + (Q[i][0] - p[0]) * 0.16; i ? cx.lineTo(x, p[1]) : cx.moveTo(x, p[1]); }); for (let i = n; i >= 0; i--) cx.lineTo(L[i][0] + (Q[i][0] - L[i][0]) * 0.32, Q[i][1]); cx.fill(); }
  }
  function drawCheese(fx, fy) {
    const live = S.strands.filter((s) => s.live); if (!live.length) return;
    const st = clamp(R.S, 0, 1), pale = Math.max(0, (st - 0.35) / 0.65), main = mix(CH.main, '#FFF3C4', pale * 0.75), low = mix(CH.low, '#F3C878', pale * 0.8), len = R.L * PPC;
    // the pool: cheese lifting off the mac in one soft, uneven mound, and a cap of it round the fork
    const row = live.slice().sort((a, b) => a.u - b.u), E = row.map((s) => ends(s, fx, fy)), px0 = Math.min(...E.map((e) => e.x0)) - RX * 0.1, px1 = Math.max(...E.map((e) => e.x0)) + RX * 0.1, pc = (px0 + px1) / 2, pw = (px1 - px0) / 2, py = bowlY - RX * 0.1, up = Math.min(RX * 0.2, len * 0.3) * clamp(1.15 - st, 0.35, 1);
    for (const [c, d, k] of [[low, RX * 0.035, 1.03], [main, 0, 1]]) { cx.fillStyle = c; cx.beginPath(); cx.moveTo(pc - pw * k, py + d); cx.bezierCurveTo(pc - pw * 0.72, py - up * 0.5 + d, pc - pw * 0.5, py - up + d, pc, py - up * 1.05 + d); cx.bezierCurveTo(pc + pw * 0.5, py - up + d, pc + pw * 0.72, py - up * 0.5 + d, pc + pw * k, py + d); cx.bezierCurveTo(pc + pw * 0.86, py + RX * 0.12 + d, pc + pw * 0.46, py + RX * 0.05 + d, pc + pw * 0.2, py + RX * 0.13 + d); cx.bezierCurveTo(pc - pw * 0.1, py + RX * 0.19 + d, pc - pw * 0.34, py + RX * 0.05 + d, pc - pw * 0.6, py + RX * 0.11 + d); cx.bezierCurveTo(pc - pw * 0.84, py + RX * 0.13 + d, pc - pw * 0.98, py + RX * 0.07 + d, pc - pw * k, py + d); cx.fill(); }
    cx.fillStyle = low; cx.beginPath(); cx.ellipse(fx, fy + RX * 0.1, RX * 0.25, RX * 0.1 * clamp(1.3 - st, 0.5, 1), 0, 0, TAU); cx.fill();
    for (const s of live) { const e = ends(s, fx, fy), w = s.w * RX * 1.25, thin = clamp(1.05 - st * 0.95, 0.12, 1) * clamp(1.2 - len / (H * 1.1), 0.5, 1), tw = st > 0.7 ? Math.sin(S.t * 60 + s.a) * (st - 0.7) * 5 : 0, sag = Math.max(0, 1 - len / 90) * 10; ribbon(e.x0, e.y0, (e.x0 + e.x1) / 2 + s.m + tw, (e.y0 + e.y1) / 2 + sag, e.x1, e.y1, w * 1.9, w * thin, w * 1.5, main, low, mix(CH.hi, '#FFFFFF', pale * 0.8)); cx.fillStyle = main; cx.beginPath(); cx.ellipse(e.x0, e.y0, w * 1.05, w * 0.42, 0, 0, TAU); cx.fill(); }
  }
  function drawHalves(fx, fy, top) {
    for (const h of S.halves) { if (h.top !== top) continue; const l = h.len * Math.exp(-h.t * 9) + 7, sw = Math.sin(h.t * 24 + h.a) * 20 * Math.exp(-h.t * 5), x = h.top ? fx + h.dx : h.x, y = h.top ? fy + RX * 0.1 : h.y, d = h.top ? 1 : -1, f = clamp(1.7 - h.t * 1.6, 0, 1); cx.globalAlpha = f; ribbon(x, y, x + sw * 0.4, y + d * l * 0.5, x + sw, y + d * l, h.w * 2, h.w, h.w * 0.5, CH.main, CH.low); cx.fillStyle = CH.main; cx.beginPath(); cx.arc(x + sw, y + d * l, h.w * 0.62, 0, TAU); cx.fill(); cx.globalAlpha = 1; }
  }

  // ---------- sound: recorded effects from our own library, through one small player ----------
  const A = { ctx: null, buf: {}, asked: false };
  function sndInit() { try { if (!A.ctx) { const K = window.AudioContext || window.webkitAudioContext; A.ctx = K ? new K() : null; } if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume().catch(() => {}); if (A.ctx && !A.asked) { A.asked = true; for (const n of ['bite1', 'bite2', 'gold', 'snap', 'bowl', 'slide', 'strand1', 'strand2', 'grab', 'level']) fetch('assets/sfx/' + n + '.mp3').then((r) => r.arrayBuffer()).then((b) => new Promise((ok, no) => A.ctx.decodeAudioData(b, ok, no))).then((b) => { A.buf[n] = b; }).catch(() => {}); } } catch (e) { A.ctx = null; } }
  function snd(n, vol = 0.6, rate = 1) { if (TEST) (S.log = S.log || []).push([+S.t.toFixed(3), n, vol, rate]); try { const b = document.getElementById('dg-snd'); if (!A.ctx || !A.buf[n] || (b && b.getAttribute('aria-pressed') !== 'true')) return; const s = A.ctx.createBufferSource(), g = A.ctx.createGain(); s.buffer = A.buf[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(A.ctx.destination); s.start(); } catch (e) { /* silent */ } }
  const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* no */ } };
  document.addEventListener('pointerdown', sndInit, true);

  // ---------- the thumb ----------
  const at = (e) => e.clientY - cv.getBoundingClientRect().top;
  function grab() {
    const y = S.thumb.y; S.thumb.y0 = y; S.thumb.k = Math.min(PPC, Math.max(1.5, (y - 24) / 74)); S.queued = false;
    if (!Rd.input(R, 0)) return; if (S.first) { S.first = false; kit.hint(false); } newStrands(); S.sway = S.swayV = 0;
  }
  function move(y) { const T = S.thumb; T.y = y; if (R.phase === 'pull' && !S.queued && T.on) Rd.input(R, clamp(Math.round((T.y0 - y) / T.k * 2), 0, Rd.MAXV)); }
  cv.addEventListener('pointerdown', (e) => { if (!kit || kit.mode !== 'play' || !R || (S.thumb && S.thumb.id !== e.pointerId)) return; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } S.thumb = { id: e.pointerId, y: at(e), y0: at(e), k: PPC, on: true }; if (Rd.canGrab(R)) grab(); else S.queued = true; });
  cv.addEventListener('pointermove', (e) => { if (S.thumb && S.thumb.id === e.pointerId && playing) move(at(e)); });
  function up(e) { if (!S.thumb || S.thumb.id !== e.pointerId) return; const on = S.thumb.on && !S.queued; S.thumb = null; S.queued = false; if (on && playing && R.phase === 'pull') Rd.input(R, -1); }
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, up);

  // ---------- what happened ----------
  const nextDish = (wait) => { S.inT = -wait; S.wallPrev = wall(R.k - 1); S.wallT = -wait; wall(R.k); bowl(R.k); };
  function onEvents(evs, L0) {
    for (const e of evs) {
      const fx = W / 2 + S.fx, fy = forkY(e.L || L0 || 0);
      if (e.type === 'grab') { snd('grab', 0.35, 1.1); }
      else if (e.type === 'bank') {
        kit.hud('score', R.score); S.eat = { t: 0, x: fx, y: fy, k: e.k, gold: e.gold }; for (const s of S.strands) if (s.live) breakStrand(s, fx, fy, false); S.strands = [];
        S.out = { t: 0, k: e.k }; nextDish(0.1); snd(R.banked % 2 ? 'bite1' : 'bite2', 0.8, 0.96 + Math.random() * 0.1); snd('slide', 0.28);
        S.pops.push({ t: 0, y: clamp(fy + RX * 0.5, TOP + 120, H * 0.6), txt: '+' + e.pts, sub: e.gold ? 'Golden pull' : e.heat ? 'Hot streak' : e.good ? 'Big stretch' : 'Safe', gold: e.gold, big: e.gold || e.heat });
        if (e.gold) { snd('gold', 0.42, 1.25); buzz(30); S.flash = 0.5; S.flashCol = CH.hi; S.kick = 7; if (!kit.reduce) for (let i = 0; i < 34; i++) drop(fx, fy, 520, i % 3 ? CH.hi : '#FFFFFF', 1.3); }
        else buzz(10);
      } else if (e.type === 'snap') {
        for (const s of S.strands) if (s.live) breakStrand(s, fx, fy, true); S.strands = []; S.snapT = 0; S.eat = { t: 0, x: fx, y: fy, k: e.k, snap: true };
        S.out = { t: -0.3, k: e.k }; nextDish(0.34); snd('snap', 0.85); buzz([20, 30, 40]); S.kick = 20; S.flash = 0.4; S.flashCol = C.bad; if (S.thumb) S.thumb.on = false;
        S.pops.push({ t: 0, y: clamp(fy + RX * 0.7, TOP + 130, H * 0.56), txt: 'SNAP!', sub: 'Too far', bad: true, big: true });
      } else if (e.type === 'nibble') { S.strands = []; }
      else if (e.type === 'level') { S.lvlT = 0; S.lvlName = e.name; snd('level', 0.5, 1.1); }
      else if (e.type === 'buzzer') kit.sfx.play('buzzer');
      else if (e.type === 'end') { playing = false; S.thumb = null; const run = { seed: R.seed, log: R.log }; setTimeout(() => { if (kit.mode === 'play') kit.finish(run); }, 650); }
    }
  }

  // ---------- step ----------
  let acc = 0, last = 0, lastStrand = 0;
  function update(dt) {
    S.t += dt;
    if (playing && R && kit.mode === 'play') {
      acc += dt;
      while (acc >= Rd.DT && playing) { acc -= Rd.DT; const L0 = R.L; onEvents(Rd.tick(R), L0); }
      if (S.queued && S.thumb && playing && Rd.canGrab(R)) grab();
      kit.hud('time', Math.ceil(R.left)); kit.tag('heat', R.streak >= 3); kit.tag('last', R.left <= Rd.LAST && R.left > 0);
    }
    const pull = R && R.phase === 'pull', st = pull ? R.S : 0;
    if (pull) {
      const fx = W / 2 + S.fx, fy = forkY(R.L);
      for (const s of S.strands) { if (s.live && st > s.thr) { breakStrand(s, fx, fy, false); if (S.t - lastStrand > 0.05) { lastStrand = S.t; snd(Math.random() < 0.5 ? 'strand1' : 'strand2', 0.16 + st * 0.3, 1 + st * 0.7); buzz(6); } } }
    }
    // late things: the fork leans, the strands bow, then settle
    const push = pull ? Math.sin(S.t * 2.1) * 8 + Math.sin(S.t * 3.7) * 3 : 0; S.swayV += ((push - S.sway) * 40 - S.swayV * 9) * dt; S.sway += S.swayV * dt;
    const shake = kit.reduce ? 0 : Math.max(0, st - 0.55) * 9; S.fx = S.sway + (shake ? Math.sin(S.t * 71) * shake * 0.6 + Math.sin(S.t * 113) * shake * 0.4 : 0);
    for (const s of S.strands) { const bow = -(pull ? R.v : 0) * 0.1 * s.u - S.swayV * 0.16 + s.u * Math.max(0, 1 - st) * RX * 0.12; s.mv += ((bow - s.m) * s.k - s.mv * 7) * dt; s.m += s.mv * dt; }
    for (const k of ['inT', 'wallT', 'snapT', 'lvlT']) S[k] += dt;
    if (S.eat) { S.eat.t += dt; if (S.eat.t > 0.6) S.eat = null; } if (S.out) { S.out.t += dt; if (S.out.t > 0.5) S.out = null; }
    S.halves.forEach((h) => { h.t += dt; }); S.halves = S.halves.filter((h) => h.t < 1.05); S.pops.forEach((p) => { p.t += dt; }); S.pops = S.pops.filter((p) => p.t < 1.05);
    for (const p of S.parts) { p.t += dt; p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } S.parts = S.parts.filter((p) => p.t < p.max);
    S.kick *= Math.exp(-dt * 9); S.flash *= Math.exp(-dt * 8); S.zoom += ((1 + st * 0.045) - S.zoom) * Math.min(1, dt * 5);
    const lvl = R && kit.mode === 'play' ? Rd.levelOf(R.banked) : 0, want = kit.reduce ? 0 : [0, 9, 20, 36][lvl];
    while (S.embers.length < want) S.embers.push({ x: Math.random() * W, y: H + Math.random() * H * 0.5, v: 50 + Math.random() * 110, s: 2 + Math.random() * 4, a: Math.random() * 6 }); if (S.embers.length > want) S.embers.length = want;
    for (const e of S.embers) { e.y -= e.v * dt; e.x += Math.sin(S.t * 1.7 + e.a) * 18 * dt; if (e.y < TOP) { e.y = H + 10; e.x = Math.random() * W; } }
  }

  // ---------- draw ----------
  const putWall = (o, dx) => cx.drawImage(o.c, -o.pad + dx, -o.pad, W + o.pad * 2, H + o.pad * 2);
  const putBowl = (k, dx) => { const b = bowl(k); cx.drawImage(b.c, W / 2 - b.w / 2 + dx, bowlY - b.oy, b.w, b.h); };
  function steam(dx) { if (kit.reduce) return; for (let i = 0; i < 3; i++) { const u = ((S.t * 0.28 + i / 3) % 1), x = W / 2 + dx + (i - 1) * RX * 0.46 + Math.sin(S.t * 0.9 + i * 2 + u * 3) * 14, y = bowlY - RX * 0.4 - u * RX * 1.1, a = Math.sin(u * Math.PI) * 0.13; cx.fillStyle = rgba('#FFF6E4', a); cx.beginPath(); cx.ellipse(x, y, 9 + u * 20, 24 + u * 26, 0.25 * Math.sin(S.t + i), 0, TAU); cx.fill(); } }
  function ruler() {
    if (!R || kit.mode !== 'play') return; cx.textAlign = 'left'; cx.textBaseline = 'middle';
    for (let c = 10; c <= 60; c += 10) { const y = forkY(c), on = R.phase === 'pull' && R.L >= c; cx.fillStyle = rgba('#FFFFFF', on ? 0.85 : 0.26); cx.fillRect(0, y - 1, c % 20 ? 10 : 18, 2.4); if (!(c % 20)) { cx.font = `600 13px ${DISPLAY}`; cx.fillText(String(c), 24, y + 0.5); } }
    if (R.longest) { const y = forkY(R.longest); cx.fillStyle = C.accent; cx.font = `700 14px ${DISPLAY}`; const t = 'Best ' + R.longest, w = cx.measureText(t).width + 16; cx.beginPath(); cx.moveTo(W, y - 11); cx.lineTo(W - w, y - 11); cx.lineTo(W - w - 9, y); cx.lineTo(W - w, y + 11); cx.lineTo(W, y + 11); cx.fill(); cx.fillStyle = C.bg; cx.textAlign = 'left'; cx.fillText(t, W - w + 3, y + 1); cx.strokeStyle = rgba(C.accent, 0.5); cx.lineWidth = 1.5; cx.setLineDash([3, 7]); cx.beginPath(); cx.moveTo(44, y); cx.lineTo(W - w - 13, y); cx.stroke(); cx.setLineDash([]); }
    cx.textBaseline = 'alphabetic';
  }
  let glowG = null, glowH = 0;
  function draw() {
    cx.setTransform(DPR, 0, 0, DPR, 0, 0); if (!R || !G) { cx.fillStyle = '#171515'; cx.fillRect(0, 0, W, H); return; }
    const k = R.k, wIn = kit.reduce ? 1 : out5(S.wallT / 0.62), pull = R.phase === 'pull', kx = kit.reduce ? 0 : Math.sin(S.t * 58) * S.kick * 0.5, ky = kit.reduce ? 0 : S.kick * 0.7 * Math.cos(S.t * 47);
    cx.save(); cx.translate(kx * 0.4, ky * 0.4);
    if (S.wallPrev && wIn < 1) { putWall(S.wallPrev, 0); cx.save(); const e = W * 1.4 * (1 - wIn); cx.beginPath(); cx.moveTo(e, -30); cx.lineTo(W + 40, -30); cx.lineTo(W + 40, H + 30); cx.lineTo(e - W * 0.36, H + 30); cx.clip(); putWall(wall(k), 0); cx.restore(); } else putWall(wall(k), 0);
    cx.restore();
    for (const e of S.embers) { cx.fillStyle = rgba(e.s > 4 ? '#FFC44A' : '#FF7A2E', 0.75); cx.save(); cx.translate(e.x, e.y); cx.rotate(e.a + S.t); cx.fillRect(-e.s / 2, -e.s / 2, e.s, e.s); cx.restore(); }
    ruler();
    cx.save(); const oy = bowlY - RX * 0.2; cx.translate(W / 2 + kx, oy + ky); cx.scale(S.zoom, S.zoom); cx.translate(-W / 2, -oy);
    if (S.out) putBowl(S.out.k, -W * 1.15 * Math.pow(clamp(S.out.t / 0.26, 0, 1), 2));
    const bin = kit.reduce ? 0 : W * 1.2 * (1 - out5(S.inT / 0.5)); if (S.inT < 0 && !S.out) { /* nothing on the table for a beat */ } else putBowl(k, bin);
    if (S.inT > 0.12 && S.shownK !== k && kit.mode === 'play') { S.shownK = k; if (R.banked + R.snaps) snd('bowl', 0.3, 1.05); }
    if (!pull) steam(bin);
    drawHalves(0, 0, false);
    const fx = W / 2 + S.fx;
    if (pull) { const fy = forkY(R.L); drawCheese(fx, fy); fork(fx, fy, 1, 0.1 + S.swayV * 0.0016, k); drawHalves(fx, fy, true); }
    else if (S.eat) { const e = S.eat, u = clamp(e.t / 0.42, 0, 1), q = e.snap ? out3(u) : u * u, x = e.x + (e.snap ? 18 : -20) * q, y = e.y - (e.snap ? 60 * out5(u * 1.4) - 30 * u * u : (e.y + RX) * q), a = e.snap ? clamp(1.9 - u * 1.9, 0, 1) : 1; if (u < 1) { fork(x, y, 1 + (e.snap ? 0 : 0.5 * q), 0.1 + (e.snap ? Math.sin(e.t * 30) * 0.22 * (1 - u) : -0.25 * q), e.k, a); drawHalves(x, y, true); } }
    if (!pull && S.inT >= 0) { const d = kit.reduce ? 1 : out3((S.inT - 0.1) / 0.42), bob = kit.reduce || kit.mode !== 'play' ? 0 : Math.sin(S.t * 3.2) * 3; if (d > 0) { cx.save(); cx.globalAlpha = 1; fork(W / 2, forkRest() - (1 - d) * H * 0.75 + bob, 1, 0.1, k); cx.restore(); } }
    cx.restore();
    if (pull && R.L > 3) {   // the number that matters, beside the fork
      const y = Math.max(TOP + 60, forkY(R.L) + 12), n = Math.floor(R.L + 0.5), sz = Math.min(74, 40 + R.L * 0.55), nx = W / 2 - RX * 0.36 - sz * 0.42; cx.textAlign = 'right'; cx.font = `700 ${sz}px ${DISPLAY}`; cx.fillStyle = rgba(DEEP, 0.55); cx.fillText(n, nx + 2.5, y + 3); cx.fillStyle = '#FFFFFF'; cx.fillText(n, nx, y); cx.textAlign = 'left'; cx.font = `700 ${sz * 0.34}px ${DISPLAY}`; cx.fillText('cm', nx + 3, y);
    }
    for (const p of S.parts) { cx.globalAlpha = clamp((1 - p.t / p.max) * 2, 0, 1); cx.fillStyle = p.col; cx.beginPath(); cx.ellipse(p.x, p.y, p.s, p.s * 0.62, Math.atan2(p.vy, p.vx), 0, TAU); cx.fill(); } cx.globalAlpha = 1;
    if (R.streak >= 3 && kit.mode === 'play') { if (!glowG || glowH !== H) { glowG = cx.createLinearGradient(0, H, 0, H * 0.55); glowG.addColorStop(0, rgba(C.accent, 0.36)); glowG.addColorStop(1, rgba(C.accent, 0)); glowH = H; } cx.globalAlpha = 0.85 + 0.15 * Math.sin(S.t * 6); cx.fillStyle = glowG; cx.fillRect(0, H * 0.55, W, H * 0.45); cx.globalAlpha = 1; }
    if (S.flash > 0.01) { cx.fillStyle = rgba(S.flashCol, S.flash * 0.45); cx.fillRect(0, 0, W, H); }
    label(); pops(); if (S.first && kit.mode === 'play' && !pull) ghost();
  }
  function label() {   // the dish and the heat level, on the table under the bowl
    if (kit.mode === 'end') return; const y = Math.min(H - 34, bowlY + RX * 0.99), n = Rd.mac(R).name, a = out3((S.inT - 0.1) / 0.3), l = G.levels[Rd.levelOf(R.banked)]; cx.textAlign = 'center'; cx.globalAlpha = clamp(a, 0, 1);
    if (S.first && kit.mode === 'play') cx.globalAlpha = 0; let fs = 23; cx.font = `700 ${fs}px ${DISPLAY}`; cx.fillStyle = '#FFFFFF'; cx.fillText(n, W / 2, y - 4); cx.globalAlpha = 1;
    if (kit.mode === 'play' && !S.first) { cx.font = `700 13px ${BODY}`; cx.fillStyle = C.accent; cx.fillText(l + ' level', W / 2, y + 15); }
    if (S.lvlT < 1.3 && S.lvlName) { const u = S.lvlT / 1.3, x = u < 0.7 ? (1 - out5(u / 0.22)) * W : -W * 1.2 * Math.pow((u - 0.7) / 0.3, 2), cy = TOP + 88; cx.save(); cx.translate(W / 2 + x, cy); cx.rotate(-0.06); cx.font = `700 44px ${DISPLAY}`; const t = S.lvlName.toUpperCase(), w = cx.measureText(t).width + 44; cx.fillStyle = mix(C.accent, DEEP, 0.4); cx.fillRect(-w / 2 + 5, -24, w, 56); cx.fillStyle = C.accent; cx.fillRect(-w / 2, -29, w, 56); cx.fillStyle = C.bg; cx.fillText(t, 0, 15); cx.restore(); }
  }
  function pops() {
    cx.textAlign = 'center';
    for (const p of S.pops) { const u = p.t / 1.05, a = 1 - Math.pow(clamp((u - 0.6) / 0.4, 0, 1), 2), s = 0.6 + 0.4 * out5(u / 0.18), y = p.y - out3(u) * 34; cx.save(); cx.globalAlpha = a; cx.translate(W / 2 + (p.bad ? 0 : RX * 0.1), y); cx.rotate(p.bad ? -0.09 : -0.04); cx.scale(s, s); const fs = p.big ? 78 : 58; cx.font = `700 ${fs}px ${DISPLAY}`; cx.fillStyle = rgba(DEEP, 0.7); cx.fillText(p.txt, 3, 4); cx.fillStyle = p.bad ? '#FFFFFF' : p.gold ? CH.hi : '#FFFFFF'; cx.fillText(p.txt, 0, 0); cx.font = `700 19px ${DISPLAY}`; const w = cx.measureText(p.sub).width + 20; cx.fillStyle = p.bad ? '#D8321E' : p.gold ? CH.main : DEEP; cx.fillRect(-w / 2, 11, w, 27); cx.fillStyle = p.gold ? DEEP : '#FFFFFF'; cx.fillText(p.sub, 0, 31); cx.restore(); }
  }
  function ghost() { const u = (S.t % 1.7) / 1.7, y0 = bowlY - RX * 0.05, y = y0 - out3(clamp((u - 0.15) / 0.6, 0, 1)) * H * 0.27, a = u < 0.8 ? clamp(u / 0.12, 0, 1) : clamp((1 - u) / 0.2, 0, 1); cx.globalAlpha = a; cx.fillStyle = rgba('#FFFFFF', 0.24); cx.fillRect(W / 2 - 3, y, 6, y0 - y); cx.fillStyle = rgba('#FFFFFF', 0.3); cx.beginPath(); cx.arc(W / 2, y, 30, 0, TAU); cx.fill(); cx.fillStyle = '#FFFFFF'; cx.beginPath(); cx.arc(W / 2, y, 17, 0, TAU); cx.fill(); cx.globalAlpha = 1; }
  function frame(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; const t0 = performance.now(); update(dt); draw(); S.work = performance.now() - t0; requestAnimationFrame(frame); }

  DGKit.mount({
    round: Rd,
    stats: (v) => [{ label: 'Longest pull', value: (v.longest || 0) + ' cm' }, { label: 'Golden pulls', value: v.golds }, { label: 'Macs eaten', value: v.banked }, { label: 'Snapped', value: v.snaps }],
    tags: [{ id: 'heat', text: 'Hot streak x2' }, { id: 'last', text: 'Last call x2' }],
    hint: 'Drag up. Let go before it snaps',
    onStart(seed) { reset(); R = Rd.create(seed, G); acc = 0; playing = true; },
    onStop() { playing = false; S.thumb = null; if (R && R.phase === 'pull') { R.phase = 'wait'; S.strands = []; } }
  }).then(async (k) => {
    kit = k; G = k.config.game; C = k.colours; await k.fontsReady;
    const cs = getComputedStyle(document.documentElement); DISPLAY = cs.getPropertyValue('--display').trim() || DISPLAY; BODY = cs.getPropertyValue('--body').trim() || BODY;
    R = Rd.create(DGSeed.week(k.config.id, new Date()), G); resize(); window.addEventListener('resize', resize);
    requestAnimationFrame(frame);
    if (TEST) {
      let want = 0; const botStep = (stop = 0.78) => { if (!R || !playing) return; if (Rd.canGrab(R)) { S.thumb = { y: bowlY, on: true, k: PPC }; want = 0; grab(); return; } if (R.phase !== 'pull') return; if (R.S >= stop) { S.thumb = null; Rd.input(R, -1); return; } want += R.S > 0.55 ? 0.35 : 1; Rd.input(R, Math.round(want * 2)); };
      window.__dgBot = () => botStep(); window.__cp = { S, get R() { return R; }, botStep, geo: () => ({ W, H, bowlY, RX, PPC, TOP }), work: () => S.work, playing: () => playing };
    }
  });
})();
