// Rolling animations. Purely visual: each roller is told the final text and must end on exactly that text.
const CHARSET = '0123456789', GLYPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
const rnd = s => s[Math.floor(Math.random() * s.length)];
const numeric = vs => vs.length && vs.every(v => /^[\d-]{1,14}$/.test(v));
const ease = x => 1 - Math.pow(1 - x, 3);
const el = (css, text) => { const d = document.createElement('div'); d.style.cssText = css; if (text != null) d.textContent = text; return d; };

/** A looping strip that recycles a handful of nodes, so eight hours of rolling never grows memory. */
class Reel {
  constructor(box, { size, axis, sign, radius, cyl, item, fade }) {
    Object.assign(this, { size, axis, sign, cyl, item, fade, p: Math.floor(Math.random() * 10), n: radius * 2 + 1, radius, land: null });
    this.nodes = Array.from({ length: this.n }, () => { const d = el('position:absolute;inset:0;display:flex;align-items:center;justify-content:center;white-space:nowrap;will-change:transform;backface-visibility:hidden'); d.k = null; box.append(d); return d; });
    this.fix = new Map();
  }
  stopAt(text, ms, v, now) { const d = Math.max(2, Math.round(v * ms / 3000)), end = Math.ceil(this.p) + d; this.fix.set(end, text); this.l = { from: this.p, to: end, t0: now, ms }; }
  frame(now, dt, v) {
    if (this.l) { const x = Math.min(1, (now - this.l.t0) / this.l.ms); this.p = this.l.from + (this.l.to - this.l.from) * ease(x); if (x === 1) this.done = true; } else this.p += v * dt;
    const c = Math.round(this.p);
    for (let i = 0; i < this.n; i++) { const k = c - this.radius + i, node = this.nodes[((k % this.n) + this.n) % this.n]; if (node.k !== k) { node.k = k; node.textContent = this.fix.get(k) ?? this.item(k); }
      const o = (k - this.p) * this.sign; node.style.transform = this.cyl ? `perspective(${this.size * 6}px) translateZ(${-this.size}px) rotateX(${-o * 48}deg) translateZ(${this.size}px)` : this.axis === 'x' ? `translateX(${o * this.size}px)` : `translateY(${o * this.size}px)`;
      node.style.opacity = this.cyl ? Math.max(0, 1 - Math.abs(o) * .75) : this.fade ? Math.max(0, 1 - Math.abs(o) * .42) : 1; }
  }
}

export class Roller {
  /** host: positioned box; css: text styling; size: font px that fits every value */
  constructor(host, { values, style, anim, css, size, align }) {
    this.host = host; this.values = values.length ? values : ['0000']; this.anim = anim; this.style = style; this.speed = anim.speed; this.finished = null; this.final = null; this.i = Math.floor(Math.random() * this.values.length);
    const chars = numeric(this.values), just = { left: 'flex-start', right: 'flex-end', center: 'center' }[align];
    this.box = el(`position:absolute;inset:0;display:flex;align-items:center;justify-content:${just};white-space:nowrap;${css};font-size:${size}px;line-height:1.15`); host.append(this.box); this.size = size;
    const sign = anim.direction === 'down' || anim.direction === 'right' ? -1 : 1, at = k => this.values[((k % this.values.length) + this.values.length) % this.values.length];
    const cells = n => { const m = el('position:absolute;visibility:hidden;width:auto'), w = []; this.box.append(m); for (const c of '0123456789') { m.textContent = c; w.push(m.offsetWidth); } m.remove(); this.cw = Math.max(...w) * 1.04; return Array.from({ length: n }, () => { const c = el(`position:relative;height:${size * 1.2}px;width:${this.cw}px;overflow:hidden;flex:none`); this.box.append(c); return c; }); };
    this.len = Math.max(...this.values.map(v => [...v].length));
    if (style === 'static') { this.box.textContent = anim.staticText; this.rate = 0; }
    else if (style === 'slot' && chars) { this.rate = 16; this.reels = cells(this.len).map((c, i) => { c.style.webkitMaskImage = c.style.maskImage = 'linear-gradient(transparent,#000 14%,#000 86%,transparent)'; return new Reel(c, { size: size * 1.2, axis: 'y', sign, radius: 1, item: k => CHARSET[(((k * 7 + i * 3) % 10) + 10) % 10] }); }); }
    else if (style === 'splitflap') { this.rate = 14; this.tiles = this.flaps(Math.min(this.len, 22), chars); }
    else if (style === 'digital') { this.rate = 22; this.chars = chars; if (chars) this.cell = cells(this.len); }
    else if (style === 'flip') { this.rate = 9; this.card = el('transform-style:preserve-3d;backface-visibility:hidden', at(this.i)); this.box.style.perspective = size * 5 + 'px'; this.box.append(this.card); }
    else { const x = style === 'hcarousel', H = host.offsetHeight, W = host.offsetWidth; this.rate = x ? 4 : style === 'vcarousel' ? 7 : 9; const clip = el(`position:absolute;inset:0;overflow:hidden;${x ? 'mask-image:linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent)' : `mask-image:linear-gradient(transparent,#000 ${H > size * 1.8 || style !== 'slot' ? 22 : 12}%,#000 ${H > size * 1.8 || style !== 'slot' ? 78 : 88}%,transparent)`}`); this.box.append(clip);
      this.reels = [new Reel(clip, { size: x ? Math.max(W * .62, size * 4) : size * 1.3, axis: x ? 'x' : 'y', sign, radius: 2, cyl: style === 'revolve', fade: x || style === 'vcarousel', item: at })]; }
    this.at = at; this.next = 0;
  }
  flaps(n, chars) { const s = this.size * .82, w = s * .82, h = s * 1.3; this.set = chars ? CHARSET : GLYPH; this.box.style.gap = s * .07 + 'px'; const half = (t, txt) => { const d = el(`position:absolute;left:0;right:0;height:50%;overflow:hidden;background:linear-gradient(${t ? '#2b2f3a,#1d2029' : '#171a22,#242833'});${t ? `top:0;border-radius:${s * .09}px ${s * .09}px 0 0` : `bottom:0;border-radius:0 0 ${s * .09}px ${s * .09}px`}`), x = el(`position:absolute;left:0;right:0;height:${h}px;${t ? 'top:0' : 'bottom:0'};display:flex;align-items:center;justify-content:center;font-size:${s}px;line-height:1`, txt); d.append(x); d.t = x; return d; };
    const total = n * (w + s * .07), k = Math.min(1, this.host.offsetWidth / total); if (k < 1) this.box.style.zoom = k;
    return Array.from({ length: n }, () => { const c = el(`position:relative;width:${w}px;height:${h}px;flex:none;perspective:${s * 5}px;box-shadow:0 ${s * .05}px ${s * .16}px #0008;border-radius:${s * .09}px`), ch = rnd(this.set), top = half(1, ch), bot = half(0, ch), flap = half(1, ch); flap.style.transformOrigin = 'bottom'; flap.style.backfaceVisibility = 'hidden'; c.append(top, bot, flap, el(`position:absolute;left:0;right:0;top:calc(50% - ${Math.max(1, s * .008)}px);height:${Math.max(2, s * .016)}px;background:#05060a`)); this.box.append(c); return { top, bot, flap, ch }; }); }
  flapTo(t, ch, ms) { if (t.ch === ch) return; t.flap.t.textContent = t.ch; t.top.t.textContent = ch; t.anim?.cancel(); const a = t.anim = t.flap.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(-90deg)' }], { duration: ms, easing: 'ease-in', fill: 'forwards' }); const old = t.ch; t.ch = ch; t.bot.t.textContent = old; a.onfinish = () => { t.bot.t.textContent = ch; }; }
  land(text, ms, now) { this.final = text; this.t0 = now; this.ms = ms; const n = this.reels?.length || 1, f = text;
    if (this.reels) { const ch = n > 1 ? [...f.padStart(n, '0')] : [f]; this.reels.forEach((r, i) => r.stopAt(ch[i] ?? '', n > 1 ? ms * (.55 + .45 * (i + 1) / n) : ms, this.rate * this.speed, now)); if (n === 1 && f.length > this.len) { this.box.style.fontSize = this.size * this.len / f.length + 'px'; } }
    return new Promise(r => { this.resolve = r; }); }
  finish() { if (this.finished) return; this.finished = true; this.resolve?.(); }
  frame(now, dt) {
    if (this.finished) return; const p = this.final == null ? 0 : Math.min(1, (now - this.t0) / this.ms), slow = 1 + p * p * 9, due = this.rate && now >= this.next;
    if (this.reels) { this.reels.forEach(r => r.frame(now, dt, this.rate * this.speed)); if (this.final != null && this.reels.every(r => r.done)) this.finish(); return; }
    if (p === 1) { if (this.tiles) { const f = [...this.final.toUpperCase()]; if (!this.settle) { this.settle = now + 180; this.tiles.forEach((t, i) => this.flapTo(t, f[i] ?? ' ', 120)); } else if (now > this.settle) this.finish(); return; } this.finish(); return; }
    if (!due) return; this.next = now + 1000 / (this.rate * this.speed) * (this.style === 'flip' ? slow : 1);
    if (this.style === 'flip') { this.i++; this.card.textContent = this.at(this.i); const d = Math.min(420, 1000 / (this.rate * this.speed) * slow * .9), s = this.anim.direction === 'down' ? -1 : 1; this.turn?.cancel(); this.turn = this.card.animate([{ transform: `rotateX(${80 * s}deg)`, opacity: .35 }, { transform: 'rotateX(0)', opacity: 1 }], { duration: d, easing: 'ease-out' }); }
    if (this.style === 'digital') { const f = this.final == null ? null : [...this.final], n = f ? f.length : this.len, fixed = f ? Math.floor(Math.max(0, p - .25) / .75 * n) : 0, base = [...this.at(++this.i)], set = this.chars ? CHARSET : GLYPH; const out = Array.from({ length: n }, (_, i) => f && i < fixed ? f[i] : this.chars ? rnd(set) : (f || base)[i] === ' ' ? ' ' : rnd(set)); if (this.cell) this.cell.forEach((c, i) => { c.textContent = out[i] ?? ''; c.style.textAlign = 'center'; }); else this.box.textContent = out.join(''); }
    if (this.tiles) { const f = this.final == null ? null : [...this.final.toUpperCase()], n = this.tiles.length, fixed = f ? Math.floor(Math.max(0, p - .2) / .8 * (n + 1)) : 0, gap = 1000 / (this.rate * this.speed) * .9; this.tiles.forEach((t, i) => this.flapTo(t, f && i < fixed ? f[i] ?? ' ' : rnd(this.set), gap)); }
  }
  destroy() { this.finish(); this.tiles?.forEach(t => t.anim?.cancel()); this.turn?.cancel(); this.box.remove(); this.reels = this.tiles = this.cell = null; }
}
