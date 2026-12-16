// Canvas effects: celebrations and ambient overlays. Particle counts are capped and every loop can be stopped.
const R = (a, b) => a + Math.random() * (b - a), pickOf = a => a[Math.floor(Math.random() * a.length)];
function canvas(host, w, h, z) { const c = document.createElement('canvas'), k = Math.min(1, 1920 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); c.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:${z}`; host.append(c); const g = c.getContext('2d'); return { c, g, W: c.width, H: c.height }; }
const shade = (hex, l) => { const n = parseInt(hex.slice(1, 7).padEnd(6, '0'), 16), f = v => Math.max(0, Math.min(255, Math.round(v * l))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
const full = h => h.length < 7 ? '#' + [...h.slice(1, 4)].map(x => x + x).join('') : h;

export function celebrate(host, { type, ms, intensity, confetti, particles, w, h }) {
  if (type === 'none') return () => {}; const { c, g, W, H } = canvas(host, w, h, 50), u = H / 1080, list = []; let raf, t0 = performance.now(), prev = t0, stop = false, nextBurst = 0; confetti = confetti.map(full); particles = particles.map(full);
  const conf = (x, y, vx, vy) => list.push({ k: 'c', x, y, vx, vy, s: R(8, 17) * u, r: R(0, 6), vr: R(-7, 7), f: R(0, 6), vf: R(5, 12), col: pickOf(confetti), life: R(4, 8), round: Math.random() < .25 });
  const part = (x, y, a, v, life) => list.push({ k: 'p', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: R(1.5, 5) * u, col: pickOf(particles), life, age: 0, tw: R(0, 6) });
  const isC = type === 'confetti' || type === 'both', isP = type === 'particles' || type === 'both';
  if (isC) for (let i = 0; i < 130 * intensity; i++) { const l = i % 2; conf(l ? -20 : W + 20, H * R(.75, .95), (l ? 1 : -1) * R(250, 1150) * u, R(-1500, -650) * u); }
  if (isP) for (let i = 0; i < 260 * intensity; i++) part(W / 2, H / 2, R(0, 6.28), R(80, 900) * u, R(1.5, 3.8));
  const frame = now => { const dt = Math.min(.05, (now - prev) / 1000), on = now - t0 < ms && !stop; prev = now; g.clearRect(0, 0, W, H);
    if (on && list.length < 700) { if (isC && Math.random() < dt * 70 * intensity) for (let i = 0; i < 2; i++) conf(R(0, W), -20, R(-60, 60) * u, R(80, 260) * u); if (isP && Math.random() < dt * 45 * intensity) for (let i = 0; i < 2; i++) part(R(0, W), H + 10, R(-1.9, -1.2), R(90, 320) * u, R(2, 5));
      if (type === 'fireworks' && now > nextBurst) { nextBurst = now + R(350, 800) / intensity; const x = R(.12, .88) * W, y = R(.12, .5) * H, n = 70, v = R(260, 480) * u; for (let i = 0; i < n; i++) part(x, y, i / n * 6.283, v * R(.7, 1), R(1, 1.9)); } }
    for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; p.life -= dt; if (p.k === 'c') { p.vx *= 1 - 1.3 * dt; p.vy += (620 * u - p.vy * 1.5) * dt; p.r += p.vr * dt; p.f += p.vf * dt; } else { p.age += dt; p.vx *= 1 - 1.1 * dt; p.vy = p.vy * (1 - 1.1 * dt) + 60 * u * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; if (p.life <= 0 || p.y > H + 40) { list[i] = list.at(-1); list.pop(); continue; }
      if (p.k === 'c') { g.save(); g.translate(p.x, p.y); g.rotate(p.r); const q = Math.cos(p.f); g.scale(1, q); g.globalAlpha = Math.min(1, p.life); g.fillStyle = shade(p.col, q > 0 ? 1 : .72); if (p.round) { g.beginPath(); g.arc(0, 0, p.s * .5, 0, 7); g.fill(); } else g.fillRect(-p.s / 2, -p.s * .32, p.s, p.s * .64); g.restore(); }
      else { g.globalAlpha = Math.min(1, p.life) * (.55 + .45 * Math.sin(p.age * 14 + p.tw)); g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); } }
    g.globalAlpha = 1; if (on || (list.length && !stop)) raf = requestAnimationFrame(frame); else c.remove(); };
  raf = requestAnimationFrame(frame); return () => { stop = true; list.length = 0; cancelAnimationFrame(raf); c.width = c.height = 0; c.remove(); };
}
export function ambient(host, { effect, color, density, speed, w, h, still }) {
  const { c, g, W, H } = canvas(host, w, h, 0), u = Math.min(W, H) / 400, n = Math.round(effect === 'rays' ? 7 : effect === 'bokeh' ? density * .5 : density * 1.6), col = full(color).slice(0, 7); let raf, prev = 0, t = R(0, 50);
  const ps = Array.from({ length: n }, () => ({ x: R(0, W), y: R(0, H), s: R(.4, 1), a: R(0, 6.28), v: R(.4, 1) }));
  const draw = dt => { t += dt * speed; g.clearRect(0, 0, W, H); g.fillStyle = g.strokeStyle = col;
    if (effect === 'rays') { g.globalCompositeOperation = 'lighter'; for (const p of ps) { const a = Math.PI / 2 + Math.sin(t * .25 * p.v + p.a) * .75, l = Math.hypot(W, H), x = W * (.5 + (p.x / W - .5) * .5), gr = g.createRadialGradient(x, 0, 0, x, 0, l); gr.addColorStop(0, col + '50'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, -10); g.lineTo(x + Math.cos(a - .06) * l, Math.sin(a - .06) * l); g.lineTo(x + Math.cos(a + .06) * l, Math.sin(a + .06) * l); g.fill(); } g.globalCompositeOperation = 'source-over'; return; }
    for (const p of ps) { if (effect === 'snow') { p.y += p.v * 42 * u * dt * speed; p.x += Math.sin(t + p.a) * 9 * u * dt; if (p.y > H + 5) { p.y = -5; p.x = R(0, W); } g.globalAlpha = p.s * .85; g.beginPath(); g.arc(p.x, p.y, p.s * 2.1 * u, 0, 7); g.fill(); }
      if (effect === 'embers') { p.y -= p.v * 34 * u * dt * speed; p.x += Math.sin(t * 1.4 + p.a) * 11 * u * dt; if (p.y < -5) { p.y = H + 5; p.x = R(0, W); } g.globalAlpha = p.s * (.5 + .5 * Math.sin(t * 3 + p.a)) * Math.min(1, p.y / H * 1.6); g.beginPath(); g.arc(p.x, p.y, p.s * 1.5 * u, 0, 7); g.fill(); }
      if (effect === 'bokeh') { p.y -= p.v * 5 * u * dt * speed; if (p.y < -40 * u) p.y = H + 40 * u; g.globalAlpha = .05 + .13 * (1 + Math.sin(t * .7 * p.v + p.a)) / 2; g.beginPath(); g.arc(p.x, p.y, p.s * 22 * u, 0, 7); g.fill(); g.globalAlpha *= 1.4; g.lineWidth = u * .6; g.stroke(); }
      if (effect === 'sparkle') { const k = Math.max(0, Math.sin(t * 1.5 * p.v + p.a)), s = p.s * 5.5 * u * k; if (k < .03) { p.x = R(0, W); p.y = R(0, H); } g.globalAlpha = k * .9; g.beginPath(); g.moveTo(p.x, p.y - s); g.quadraticCurveTo(p.x, p.y, p.x + s, p.y); g.quadraticCurveTo(p.x, p.y, p.x, p.y + s); g.quadraticCurveTo(p.x, p.y, p.x - s, p.y); g.quadraticCurveTo(p.x, p.y, p.x, p.y - s); g.fill(); } } g.globalAlpha = 1; };
  const loop = now => { if (now - prev > 30) { draw(Math.min(.06, (now - prev) / 1000)); prev = now; } raf = requestAnimationFrame(loop); };
  draw(.03); if (!still) raf = requestAnimationFrame(loop); return () => { cancelAnimationFrame(raf); c.width = c.height = 0; c.remove(); };
}
