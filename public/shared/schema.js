// Visual theme model shared by the server (validation) and every browser page (rendering).
// Nothing in this file knows about eligibility, odds or winner records.

export const SCENES = [
  { id: 'welcome', name: 'Welcome' }, { id: 'prize', name: 'Prize intro' }, { id: 'ready', name: 'Ready to draw' },
  { id: 'rolling', name: 'Rolling' }, { id: 'reveal', name: 'Winner reveal' }, { id: 'congrats', name: 'Congratulations' },
  { id: 'multi', name: 'Multiple winners' }, { id: 'grand', name: 'Grand prize' }, { id: 'intermission', name: 'Intermission' },
  { id: 'completed', name: 'Draw completed' } ];
export const SCENE_IDS = SCENES.map(s => s.id);

export const FONTS = ['Montserrat', 'Poppins', 'Inter', 'Josefin Sans', 'Oswald', 'Bebas Neue', 'Orbitron', 'Playfair Display',
  'DM Serif Display', 'Cormorant Garamond', 'Cinzel', 'Limelight', 'Monoton', 'Great Vibes', 'Noto Sans SC', 'Noto Sans JP', 'Noto Sans KR', 'Noto Sans Tamil'];
export const FALLBACK = `'Noto Sans SC','Noto Sans JP','Noto Sans KR','Noto Sans Tamil','PingFang SC','Microsoft YaHei','Nirmala UI',system-ui,sans-serif`;

export const ROLLS = { slot: 'Slot-style reels', splitflap: 'Split-flap display', flip: 'Mechanical flip board', digital: 'Digital number revolution',
  revolve: 'Revolving cylinder', vcarousel: 'Vertical carousel', hcarousel: 'Horizontal carousel', static: 'Static (no rolling)' };
export const REVEALS = { cinematic: 'Cinematic text reveal', fadescale: 'Elegant fade and scale', spotlight: 'Spotlight reveal', particles: 'Metallic particle reveal',
  flip: 'Flip reveal', slam: 'Impact', confetti: 'Confetti reveal', static: 'Static (no animation)' };
export const CELEBRATIONS = { none: 'None', confetti: 'Confetti', particles: 'Metallic particles', fireworks: 'Fireworks', both: 'Confetti and particles' };
export const TRANSITIONS = { cut: 'Cut', fade: 'Crossfade', slide: 'Slide', zoom: 'Zoom', wipe: 'Wipe' };
export const FITS = { fill: 'Fill', fit: 'Fit', stretch: 'Stretch', centre: 'Centre', crop: 'Crop', tile: 'Tile' };
export const ARTS = ['luxury', 'dinnerdance', 'tech', 'casino', 'cny', 'christmas', 'hollywood', 'tropical', 'oriental', 'artdeco', 'disco', 'world', 'minimal', 'blacktie', 'garden'];
export const OVERLAYS = { sparkle: 'Sparkles', bokeh: 'Bokeh lights', snow: 'Snow', embers: 'Rising embers', rays: 'Light rays' };
export const IMAGE_BINDS = { '': 'Uploaded file', 'logo.event': 'Event logo', 'logo.client': 'Client logo', 'prize.image': 'Prize image', 'prize.sponsorLogo': 'Prize sponsor logo' };

// Winner fields. Anything not approved for an event is stripped on the server before it reaches a display.
export const WINNER_FIELDS = { ticketNumber: 'Ticket number', fullName: 'Full name', firstName: 'First name', lastName: 'Last name',
  department: 'Department', division: 'Division', staffId: 'Staff ID', tableNumber: 'Table number' };
export const DEFAULT_PUBLIC = ['ticketNumber', 'fullName', 'firstName', 'lastName', 'department'];
export const EVENT_FIELDS = { 'event.name': 'Event name', 'event.date': 'Event date', 'event.venue': 'Venue' };
export const PRIZE_FIELDS = { 'prize.number': 'Prize number', 'prize.name': 'Prize name', 'prize.description': 'Prize description', 'prize.value': 'Prize value',
  'prize.sponsor': 'Prize sponsor', 'prize.presenter': 'Prize presenter', 'prize.category': 'Prize category', 'prize.quantity': 'Number of winners' };
export const TERMS = { prize: 'Prize', drawTitle: 'Lucky Draw', congrats: 'Congratulations', ready: 'Are you ready?', rolling: 'Good luck!', thanks: 'Thank you', intermission: 'We will be right back', welcome: 'Welcome', winners: 'Our winners' };

const HOLE = /\{\{\s*([\w.]+)\s*\}\}/g;
export const fieldsIn = text => [...String(text || '').matchAll(HOLE)].map(m => m[1]);
export const fillText = (text, ctx) => String(text || '').replace(HOLE, (_, k) => ctx[k] ?? '');
export const slug = s => String(s).trim().replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => c ? c.toUpperCase() : '').replace(/^[A-Z]/, c => c.toLowerCase()).slice(0, 40);
export const isWinnerField = k => k.startsWith('winner.');

// ---------- validation ----------
const r2 = v => Math.round(v * 100) / 100;
const num = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const str = (v, n, d = '') => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n) : d;
const one = (v, list, d) => (Array.isArray(list) ? list : Object.keys(list)).includes(v) ? v : d;
const bool = (v, d = false) => typeof v === 'boolean' ? v : d;
const COLOR = /^(#[0-9a-f]{3,8}|token:(primary|secondary|text|muted|surface))$/i;
const col = (v, d) => typeof v === 'string' && COLOR.test(v) ? v : d;
const sha = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v) ? v : '';
const font = (v, d) => typeof v === 'string' && (/^token:(heading|body|number)$/.test(v) || FONTS.includes(v) || /^asset:[0-9a-f]{64}$/.test(v)) ? v : d;
const ident = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : uid();
export const uid = () => 'e' + Math.random().toString(36).slice(2, 10);

const background = b => b && typeof b === 'object' ? {
  type: one(b.type, ['color', 'gradient', 'image', 'video', 'art'], 'color'), color: col(b.color, '#0b1020'),
  g1: col(b.g1, '#0f2438'), g2: col(b.g2, '#2a5763'), g3: col(b.g3, ''), angle: num(b.angle, 0, 360, 135), radial: bool(b.radial),
  art: one(b.art, ARTS, 'luxury'), asset: sha(b.asset), fallback: sha(b.fallback), fit: one(b.fit, FITS, 'fill'),
  x: num(b.x, 0, 100, 50), y: num(b.y, 0, 100, 50), scale: num(b.scale, 10, 500, 100), brightness: num(b.brightness, 0, 300, 100),
  contrast: num(b.contrast, 0, 300, 100), blur: num(b.blur, 0, 100, 0), opacity: num(b.opacity, 0, 100, 100),
  overlay: col(b.overlay, '#000000'), overlayOpacity: num(b.overlayOpacity, 0, 100, 0),
  loop: bool(b.loop, true), muted: bool(b.muted, true), rate: num(b.rate, 0.25, 2, 1) } : null;
export const defaultBackground = (o = {}) => background({ type: 'color', ...o });

export const textStyle = (s = {}) => ({
  font: font(s.font, 'token:body'), size: num(s.size, 6, 2000, 60), minSize: num(s.minSize, 4, 1000, 20), weight: num(s.weight, 100, 900, 700), italic: bool(s.italic),
  spacing: num(s.spacing, -50, 200, 0), line: num(s.line, 0.6, 3, 1.15), align: one(s.align, ['left', 'center', 'right'], 'center'), valign: one(s.valign, ['top', 'middle', 'bottom'], 'middle'),
  color: col(s.color, 'token:text'), gradient: bool(s.gradient), color2: col(s.color2, 'token:primary'), gradientAngle: num(s.gradientAngle, 0, 360, 180),
  outline: num(s.outline, 0, 60, 0), outlineColor: col(s.outlineColor, '#000000'), shadow: bool(s.shadow), shadowX: num(s.shadowX, -100, 100, 0), shadowY: num(s.shadowY, -100, 100, 6),
  shadowBlur: num(s.shadowBlur, 0, 200, 18), shadowColor: col(s.shadowColor, '#00000099'), glow: num(s.glow, 0, 200, 0), glowColor: col(s.glowColor, 'token:primary'),
  case: one(s.case, ['none', 'upper', 'lower', 'title'], 'none'), fit: one(s.fit, ['shrink', 'wrap', 'ellipsis', 'visible'], 'shrink') });

export const ELEMENT_TYPES = ['text', 'image', 'shape', 'overlay', 'winners'];
function element(e) {
  if (!e || typeof e !== 'object' || !ELEMENT_TYPES.includes(e.type)) return null;
  const o = { id: ident(e.id), type: e.type, name: str(e.name, 80, 'Layer') || 'Layer', x: r2(num(e.x, -20000, 20000, 0)), y: r2(num(e.y, -20000, 20000, 0)),
    w: r2(num(e.w, 4, 20000, 400)), h: r2(num(e.h, 4, 20000, 120)), rot: num(e.rot, -360, 360, 0), opacity: num(e.opacity, 0, 100, 100),
    visible: bool(e.visible, true), locked: bool(e.locked), group: typeof e.group === 'string' && /^[\w-]{1,40}$/.test(e.group) ? e.group : '',
    enter: one(e.enter, ['auto', 'none', 'fade', 'up', 'down', 'left', 'right', 'scale'], 'auto'), delay: num(e.delay, 0, 10000, 0) };
  if (e.type === 'text') { o.text = str(e.text, 2000); o.style = textStyle(e.style); }
  if (e.type === 'image') { o.src = sha(e.src); o.bind = one(e.bind, IMAGE_BINDS, ''); o.fit = one(e.fit, ['contain', 'cover', 'fill'], 'contain'); o.radius = num(e.radius, 0, 1000, 0); }
  if (e.type === 'shape') { o.shape = one(e.shape, ['rect', 'ellipse', 'line', 'frame'], 'rect'); o.fill = col(e.fill, 'token:primary'); o.stroke = col(e.stroke, 'token:primary'); o.strokeW = num(e.strokeW, 0, 200, 0); o.radius = num(e.radius, 0, 1000, 0); o.blur = num(e.blur, 0, 200, 0); }
  if (e.type === 'overlay') { o.effect = one(e.effect, OVERLAYS, 'sparkle'); o.color = col(e.color, 'token:primary'); o.density = num(e.density, 1, 200, 50); o.speed = num(e.speed, 0.1, 5, 1); }
  if (e.type === 'winners') { o.layout = one(e.layout, ['grid', 'list'], 'grid'); o.cols = num(e.cols, 0, 10, 0); o.gap = num(e.gap, 0, 200, 24); o.line1 = str(e.line1, 300, '{{winner.ticketNumber}}'); o.line2 = str(e.line2, 300, '{{winner.fullName}}');
    o.style = textStyle(e.style); o.style2 = textStyle(e.style2); o.cardFill = col(e.cardFill, '#00000055'); o.cardBorder = col(e.cardBorder, 'token:primary'); o.radius = num(e.radius, 0, 400, 14); }
  return o;
}
const elements = list => (Array.isArray(list) ? list : []).slice(0, 200).map(element).filter(Boolean);

const colorList = v => (Array.isArray(v) ? v : []).map(c => col(c, null)).filter(Boolean).slice(0, 12);
export const animation = a => a && typeof a === 'object' ? {
  roll: one(a.roll, ROLLS, 'slot'), reveal: one(a.reveal, REVEALS, 'cinematic'), speed: num(a.speed, 0.2, 4, 1), direction: one(a.direction, ['up', 'down', 'left', 'right'], 'up'),
  intensity: num(a.intensity, 0.1, 3, 1), decel: num(a.decel, 300, 15000, 2800), revealMs: num(a.revealMs, 100, 8000, 1300), celebration: one(a.celebration, CELEBRATIONS, 'confetti'),
  celebrationMs: num(a.celebrationMs, 500, 60000, 7000), confettiColors: colorList(a.confettiColors), particleColors: colorList(a.particleColors), staticText: str(a.staticText, 40, '? ? ? ?') } : null;
const transition = t => t && typeof t === 'object' ? { type: one(t.type, TRANSITIONS, 'fade'), ms: num(t.ms, 0, 5000, 700) } : null;
const sound = s => s && typeof s === 'object' ? { enter: sha(s.enter), roll: sha(s.roll), land: sha(s.land), volume: num(s.volume, 0, 100, 80), builtin: bool(s.builtin) } : null;
const colors = c => c && typeof c === 'object' ? { primary: hex(c.primary, '#f7d9a3'), secondary: hex(c.secondary, '#8fb8c4'), text: hex(c.text, '#ffffff'), muted: hex(c.muted, '#c3ccd6'), surface: hex(c.surface, '#0f2438') } : null;
const hex = (v, d) => typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d;
const fonts = f => f && typeof f === 'object' ? { heading: face(f.heading, 'Montserrat'), body: face(f.body, 'Montserrat'), number: face(f.number, 'Montserrat') } : null;
const face = (v, d) => FONTS.includes(v) || /^asset:[0-9a-f]{64}$/.test(v) ? v : d;
const logos = l => l && typeof l === 'object' ? { event: sha(l.event), client: sha(l.client) } : null;

const scene = s => ({ background: background(s?.background), colors: colors(s?.colors), fonts: fonts(s?.fonts), animation: animation(s?.animation), transition: transition(s?.transition),
  sound: sound(s?.sound), hideMaster: bool(s?.hideMaster), elements: elements(s?.elements) });
export const emptyScene = () => scene({});

function variant(v) {
  if (!v || typeof v !== 'object') return null;
  const m = v.match || {}, scenes = {};
  for (const id of SCENE_IDS) if (v.scenes?.[id]) scenes[id] = scene(v.scenes[id]);
  return { id: ident(v.id), name: str(v.name, 80, 'Prize theme') || 'Prize theme',
    match: { type: one(m.type, ['range', 'category', 'sponsor', 'grand'], 'range'), from: num(m.from, 1, 9999, 1), to: num(m.to, 1, 9999, 1), value: str(m.value, 120) },
    background: background(v.background), colors: colors(v.colors), fonts: fonts(v.fonts), animation: animation(v.animation), transition: transition(v.transition), sound: sound(v.sound), logos: logos(v.logos), scenes };
}

/** Rebuilds a theme from known properties only, so imports and API writes can never smuggle extra data in. */
export function normalizeTheme(t) {
  t = t && typeof t === 'object' ? t : {};
  const m = t.master || {}, out = { v: 1, name: str(t.name, 100, 'Untitled theme') || 'Untitled theme',
    canvas: { w: Math.round(num(t.canvas?.w, 320, 16384, 1920)), h: Math.round(num(t.canvas?.h, 180, 8640, 1080)), safe: num(t.canvas?.safe, 0, 25, 4) },
    watermark: bool(t.watermark),
    master: { background: background(m.background) || defaultBackground(), colors: colors(m.colors || {}), fonts: fonts(m.fonts || {}), animation: animation(m.animation || {}),
      transition: transition(m.transition || {}), sound: sound(m.sound || {}), logos: logos(m.logos || {}), elements: elements(m.elements) }, scenes: {}, variants: [] };
  for (const id of SCENE_IDS) out.scenes[id] = scene(t.scenes?.[id]);
  out.variants = (Array.isArray(t.variants) ? t.variants : []).slice(0, 60).map(variant).filter(Boolean);
  return out;
}

// ---------- resolution ----------
export function matchVariant(theme, prize) {
  if (!prize) return null;
  return theme.variants.find(({ match: m }) =>
    m.type === 'grand' ? !!prize.grand :
    m.type === 'range' ? prize.number >= Math.min(m.from, m.to) && prize.number <= Math.max(m.from, m.to) :
    !!m.value && String(prize[m.type] || '').trim().toLowerCase() === m.value.trim().toLowerCase()) || null;
}
/** Precedence: prize-theme scene, then prize theme, then event scene, then master. */
export function resolveScene(theme, id, prize, forced) {
  const v = forced === undefined ? matchVariant(theme, prize) : forced, vs = v?.scenes[id], s = vs || theme.scenes[id], m = theme.master;
  const pick = k => vs?.[k] || v?.[k] || theme.scenes[id][k] || m[k];
  const lg = v?.logos || {};
  return { id, canvas: theme.canvas, background: pick('background'), colors: pick('colors'), fonts: pick('fonts'), animation: pick('animation'), transition: pick('transition'), sound: pick('sound'),
    logos: { event: lg.event || m.logos.event, client: lg.client || m.logos.client }, elements: [...(s.hideMaster ? [] : m.elements), ...s.elements] };
}

/** Calls fn(node) for every element list owner so callers can walk all text, whatever scene or prize theme it lives in. */
export function walkElements(theme, fn) {
  const run = (list, where) => list.forEach(e => fn(e, where));
  run(theme.master.elements, 'Master');
  for (const s of SCENES) run(theme.scenes[s.id].elements, s.name);
  for (const v of theme.variants) for (const s of SCENES) if (v.scenes[s.id]) run(v.scenes[s.id].elements, `${v.name}: ${s.name}`);
}
export const elementTexts = e => e.type === 'text' ? [e.text] : e.type === 'winners' ? [e.line1, e.line2] : [];

/** Every uploaded file a theme needs: [{sha, use}] */
export function themeAssets(theme) {
  const out = new Map(), add = (s, use) => { if (s) (out.get(s) || out.set(s, new Set()).get(s)).add(use); };
  const part = (p, w) => { if (!p) return;
    if (p.background?.type === 'image') add(p.background.asset, `${w} background`);
    if (p.background?.type === 'video') { add(p.background.asset, `${w} video`); add(p.background.fallback, `${w} video fallback`); }
    for (const f of Object.values(p.fonts || {})) if (f.startsWith('asset:')) add(f.slice(6), `${w} font`);
    for (const k of ['enter', 'roll', 'land']) add(p.sound?.[k], `${w} sound`);
    add(p.logos?.event, `${w} event logo`); add(p.logos?.client, `${w} client logo`); };
  part(theme.master, 'Master'); for (const s of SCENES) part(theme.scenes[s.id], s.name);
  for (const v of theme.variants) { part(v, v.name); for (const s of SCENES) part(v.scenes[s.id], `${v.name}: ${s.name}`); }
  walkElements(theme, (e, w) => { add(e.src, `${w}: ${e.name}`); for (const st of [e.style, e.style2]) if (st?.font.startsWith('asset:')) add(st.font.slice(6), `${w}: ${e.name} font`); });
  return [...out].map(([s, uses]) => ({ sha: s, uses: [...uses] }));
}
/** Winner fields used anywhere in the theme (including {{winner.custom.x}}). */
export function themeWinnerFields(theme, ids) {
  const set = new Set(); const take = e => e.visible && elementTexts(e).forEach(t => fieldsIn(t).forEach(k => isWinnerField(k) && set.add(k.slice(7))));
  if (!ids) walkElements(theme, take);
  else { theme.master.elements.forEach(take); for (const id of ids) { theme.scenes[id].elements.forEach(take); theme.variants.forEach(v => v.scenes[id]?.elements.forEach(take)); } }
  return set;
}
/** What the audience screen is allowed to receive: hidden layers removed, unapproved fields removed, editor-only names removed. */
export function publicTheme(theme, approved) {
  const t = structuredClone(theme), ok = new Set(approved);
  const scrub = s => s.replace(HOLE, (m, k) => isWinnerField(k) && !ok.has(k.slice(7)) ? '' : m);
  const clean = list => list.filter(e => e.visible).map(e => { const o = { ...e, name: '' }; delete o.locked; delete o.group; if (o.text != null) o.text = scrub(o.text); if (o.line1 != null) { o.line1 = scrub(o.line1); o.line2 = scrub(o.line2); } return o; });
  t.name = ''; t.master.elements = clean(t.master.elements);
  for (const id of SCENE_IDS) { t.scenes[id].elements = clean(t.scenes[id].elements); for (const v of t.variants) { if (v.scenes[id]) v.scenes[id].elements = clean(v.scenes[id].elements); } }
  t.variants.forEach(v => { v.name = ''; });
  return t;
}
