import { h, clock, tip, untip } from './util.js'
import { isMouse } from './input.js'
const C = { key: '#0735e8', click: '#f15822', move: '#00958a', wait: '#c3c9d6', mask: '#dfe3ec', ink: '#11182c', dim: '#46506a', quiet: '#667089', speech: '#11182c', sound: '#a7aec0', accent: '#f15822', rawkey: '#cdd8fc', rawmouse: '#fcd2c0', tapkey: '#4a6ef0', tapmouse: '#f15822', text: '#e2e8fd', pic: '#a9bbf8', fresh: '#0735e8', hold: '#cfd4df', lost: '#c77700', draw: '#8b5cf6', person: '#8f98ae', dash: '#bcc3d1', line: 'rgba(17,24,44,.1)', blank: '#e9ebf1' }
const FONT = '"DM Sans",system-ui,sans-serif', MONO = 'Digits,ui-monospace,Menlo,monospace'
export const NAMES = { time: 'Time', text: 'Text', audio: 'Audio', screen: 'Screen', control: 'Control' }
// Four rows, one for each stream, always the same. What they hold depends on the process picked in the history.
export function timeline(rec, st, inp, { seek, film }) {
  const T = rec.count.ticks, mini = matchMedia('(max-width:720px)').matches; let as = {}
  const env = Uint8Array.from(atob(rec.audio), c => c.charCodeAt(0))
  const still = new Uint8Array(T); { let t = 0; for (const [n, , f] of st?.time || []) for (let i = 0; i < n && t < T; i++) still[t++] = f ? 1 : 0 }
  const fresh = new Uint8Array(T), knows = !!rec.frame; if (knows) { let t = 0; for (const [, n] of rec.frame) { fresh[Math.min(T - 1, t)] = 1; t += n } }
  const saying = t => rec.asks.find(q => t / 5 >= q[0] - .1 && t / 5 < q[1])
  // Long-held keys get a row each, short taps share what is left.
  const long = inp.keys.filter(k => k[2] >= 5).slice(0, 4), taps = inp.keys.filter(k => !long.includes(k)).flatMap(([k, v]) => v.map(x => [x[0], x[1], k])).sort((a, b) => a[0] - b[0]), rows = long.map(([k, v]) => v.map(x => [x[0], x[1], k])), shared = []
  for (const x of taps) { let r = shared.find(r => r.at(-1)[1] <= x[0]); if (!r) { if (shared.length < 2) shared.push(r = []); else r = shared[0] } r.push(x) } rows.push(...shared)
  const speed = new Float32Array(T); for (let t = 0; t < T; t++) speed[t] = inp.path ? inp.moved[t] : inp.turn ? Math.hypot(inp.turn[t * 2], inp.turn[t * 2 + 1]) : 0
  const top98 = Math.max(1, [...speed].sort((a, b) => a - b)[Math.floor(T * .98)] || 1), mouse = speed.some(Boolean) || inp.wheel.some(Boolean) || inp.nopath
  const draws = inp.extra.length ? 17 : 0
  // The person's own mouse and keys, if they used them: one grey row of their own under the model's.
  const hand = inp.person, theirs = hand ? hand.keys.flatMap(([k, v]) => v.map(x => [x[0], x[1], k])).sort((a, b) => a[0] - b[0]) : []
  const lanes = [['time', 22], ['text', 27], ['audio', 46], ['screen', 62], ['control', Math.max(48, 7 + draws + rows.length * 15 + (mouse ? 24 : 0) + (hand ? 20 : 0))]], top = {}; let H = 0; for (const l of lanes) { top[l[0]] = H; H += l[1] }
  const canvas = h('canvas', { tabIndex: 0, role: 'slider', 'aria-label': 'Timeline', 'aria-valuemin': 0, 'aria-valuemax': T - 1, style: { height: H + 'px' } }), strips = lanes.slice(1).map(([id, hh]) => h('div', { 'data-part': 'lane-' + id, style: { position: 'absolute', left: 0, right: 0, top: top[id] + 'px', height: hh + 'px' } })), names = h('ul', {}, lanes.map(([id, hh]) => h('li', { style: { height: hh + 'px' } }, id === 'time' ? '' : NAMES[id])))
  let W = 600, span = T, from = 0, cur = 0, hover = null, drag = false, frame = 0, following = true, asked = 0
  const x = t => (t - from) / span * W, at = px => Math.max(0, Math.min(T - 1, Math.floor(from + px / W * span))), laneAt = y => lanes.findLast(l => y >= top[l[0]])?.[0]
  function draw() {
    frame = 0; const dpr = devicePixelRatio || 1; const w = canvas.clientWidth; if (!w) return; W = w
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr) }
    const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.textBaseline = 'middle'; const F = '500 13px ' + FONT; g.font = F
    const a = Math.max(0, Math.floor(from)), b = Math.min(T, Math.ceil(from + span)), px = W / span, gap = px > 5 ? 1 : px > 2.4 ? .5 : 0
    const text = (s, l, w, yy, color, font) => { if (w < 16) return; g.save(); g.beginPath(); g.rect(l, yy - 13, w - 3, 26); g.clip(); g.fillStyle = color; g.font = font || F; g.fillText(s, l + 6, yy + .5); g.restore() }
    const bar = (s, e, yy, hh, color, label, ink = C.ink, font) => { const l = x(s), r = x(e); if (r < 0 || l > W) return; g.fillStyle = color; box(g, l, yy, Math.max(2, r - l - 1), hh, Math.min(4, hh / 3)); const ll = Math.max(0, l); if (label) text(label, ll - 1, r - ll, yy + hh / 2, ink, font) }
    // An empty stretch is only dashes. Amber dashes mean it should have been there.
    const dash = (l, r, yy, color = C.dash) => { g.strokeStyle = color; g.lineWidth = 1; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(Math.max(0, l), yy); g.lineTo(Math.min(W, r), yy); g.stroke(); g.setLineDash([]) }, none = (yy, color) => dash(0, W, yy, color)
    // ---- time
    { const step = [1, 2, 5, 10, 15, 30, 60, 120, 300].find(v => v * 5 * px > 64) || 600; g.fillStyle = C.quiet; g.font = '12px ' + FONT; for (let q = Math.ceil(from / 5 / step) * step; q * 5 <= from + span; q += step) { const l = x(q * 5); g.fillRect(l, 17, 1, 5); g.fillText(clock(q).replace(/\.0$/, ''), l + 4, 10) } }
    // ---- text
    { const y = top.text, m = y + 13
      if (as.text === 'spoken' || as.text === 'none') none(m)
      else if (as.text === 'task') bar(0, T, y + 3, 20, C.text, st.src.task); else rec.asks.forEach(([s, , t], i) => bar(s * 5, rec.asks[i + 1] ? rec.asks[i + 1][0] * 5 : Math.min(T, Math.max(s * 5 + 40, s * 5 + (t || '').length * 7 / px)), y + 3, 20, C.text, t || 'Words not saved')) }
    // ---- audio
    { const y = top.audio, hh = 46, voice = as.audio === 'voice', m = y + 23, size = 38
      if (as.audio === 'none') none(y + 23); else {
        for (let i = a * 4; i < b * 4; i++) { const said = saying(i / 4); if (said && as.audio === 'own') continue; g.fillStyle = said && voice ? C.speech : C.sound; const v = env[i] / 255 * size; g.fillRect(x(i / 4), m - v / 2, Math.max(.8, px / 4 - (px > 8 ? .6 : 0)), Math.max(1, v)) } } }
    // ---- screen: one cell for every step, with small pictures above
    { const y = top.screen, cy = y + 48
      if (!as.screen) none(y + 31); else {
        // Pictures at even steps.
        const tw = 40 * film.ratio + 3, need = [], put = (k, l, w, tint) => { need.push(k); const c = film.get(k); g.fillStyle = C.blank; g.fillRect(l, y + 4, w, 40); if (!c) return; g.save(); g.beginPath(); g.rect(l, y + 4, w, 40); g.clip(); g.drawImage(c, l, y + 4, tw - 3, 40); if (tint) { g.fillStyle = '#cfd4df8c'; g.fillRect(l, y + 4, w, 40) } g.restore() }, stride = Math.max(1, Math.ceil(tw / px))
        for (let t = Math.floor(a / stride) * stride; t < b; t += stride) if (!still[t] || as.held) put(t, x(t), Math.min(tw - 3, stride * px - 1), still[t])
        clearTimeout(asked); asked = setTimeout(() => film.want(need), 60)
        for (let t = a; t < b; t++) { let col = fresh[t] ? C.fresh : C.pic, v = 9; if (still[t]) { if (!as.held) continue; col = C.hold } g.fillStyle = col; g.fillRect(x(t), cy + 10 - v, px - gap + (gap ? 0 : .3), v) }
        let s = 0; for (let t = 1; t <= T; t++) if (t === T || still[t] !== still[s]) { if (still[s] && !as.held && s < b && t > a) dash(x(s), x(t) - 3, y + 31); s = t } } }
    // ---- control
    { const y = top.control, hh = lanes[4][1]
      if (!as.control) none(y + hh / 2); else {
        for (const [s, e, ks, , name] of inp.blind) if (e >= a && s <= b) { g.fillStyle = C.mask; g.globalAlpha = .55; g.fillRect(x(s), y + 1, x(e) - x(s), hh - 2); g.globalAlpha = 1; text(name[0].toUpperCase() + name.slice(1), x(s), x(e) - x(s), ks.includes('move') ? y + hh - 12 : y + 12, C.quiet, '11.5px ' + FONT) }
        inp.extra.forEach(([t, w], i) => { const l = x(t), r = inp.extra[i + 1] ? x(inp.extra[i + 1][0]) : W; g.fillStyle = C.draw; g.fillRect(l, y + 4, 3, 14); text(w, l, r - l, y + 11, C.draw, '12px ' + FONT) })
        rows.forEach((r, i) => { for (const [s, e, k] of r) if (e >= a && s <= b) bar(s, e, y + 4 + draws + i * 15, 13, x(e) - x(s) < 14 ? isMouse(k) ? C.tapmouse : C.tapkey : isMouse(k) ? C.rawmouse : C.rawkey, k, C.ink, '550 11.5px ' + FONT) })
        if (mouse) { const base = y + 4 + draws + rows.length * 15 + 21; if (inp.nopath) none(base - 9); g.fillStyle = C.move; for (let t = a; t < b; t++) { const v = Math.min(1, Math.sqrt(speed[t] / top98)) * 19; if (v > .5) g.fillRect(x(t), base - v, Math.max(1, px - gap), v) } g.fillStyle = C.click; for (let t = a; t < b; t++) if (inp.wheel[t]) { const l = x(t + .5), u = inp.wheel[t] > 0 ? -1 : 1; g.beginPath(); g.moveTo(l - 4, base - 9 - 3 * u); g.lineTo(l + 4, base - 9 - 3 * u); g.lineTo(l, base - 9 + 4 * u); g.fill() } }
        if (hand) { const l = y + hh - 19; g.fillStyle = C.person; for (let t = a; t < b; t++) if (hand.moved[t] > 20 || hand.wheel[t]) g.fillRect(x(t), l + 11, Math.max(1, px - gap), 3); for (const [s, e, k] of theirs) if (e >= a && s <= b) bar(s, e, l, 13, C.person, k, C.ink, '550 11.5px ' + FONT) }
        let s = 0; for (let t = 1; t <= T; t++) if (t === T || still[t] !== still[s]) { if (still[s] && s < b && t > a) dash(x(s), x(t) - 3, y + hh / 2); s = t } } }
    g.fillStyle = C.line; for (const l of lanes.slice(1)) g.fillRect(0, top[l[0]] - 1, W, 1)
    if (hover != null) { g.fillStyle = '#11182c40'; g.fillRect(x(hover + .5), 0, 1, H) }
    g.fillStyle = '#f158221f'; g.fillRect(x(cur), 0, Math.max(2, px), H); g.fillStyle = C.accent; g.fillRect(x(cur), 0, 1.5, H)
  }
  const box = (g, l, t, w, hh, r) => { g.beginPath(); g.roundRect(l, t, w, hh, r); g.fill() }
  const part = () => { whole.hidden = span >= T; view.style.left = from / T * 100 + '%'; view.style.width = span / T * 100 + '%'; head.style.left = cur / T * 100 + '%' }
  const paint = () => { frame ||= requestAnimationFrame(() => { draw(); part() }) }, place = v => { from = Math.max(0, Math.min(T - span, v)) }
  function zoom(f, mid = cur + .5) { const next = Math.max(Math.min(T, 25), Math.min(T, span * f)); const k = (mid - from) / span; span = next; place(mid - k * span); following = true; paint(); label() }
  const out = h('span', { style: { minWidth: '104px' } }), label = () => { out.textContent = span >= T ? 'All of it' : `${(span / 5).toFixed(0)} s in view` }
  // What one stream holds at one step, in words.
  function say(id, t) {
    if (still[t] && !as.held && id !== 'text') return '–'
    if (id === 'text') return { spoken: '–', none: '–', task: st?.src?.task }[as.text] || rec.asks.findLast(q => q[0] * 5 <= t + 1)?.[2] || '–'
    if (id === 'audio') { if (as.audio === 'none') return '–'; const q = saying(t); return (q && as.audio !== 'room' ? as.audio === 'voice' ? 'Someone is speaking' : 'Original sound' : env.slice(t * 4, t * 4 + 4).some(v => v > 12) ? 'Sound, no words' : 'Quiet') }
    if (id === 'screen') { if (!as.screen) return '–'; return still[t] ? (still.slice(0, t).every(Boolean) ? 'The first picture again, held' : 'The same picture, held') : knows ? fresh[t] ? 'New picture' : 'Picture, same as before' : 'New picture' }
    if (!as.control) return '–'; const dark = inp.blind.find(u => u[0] < t + 1 && u[1] > t), known = inp.does(t).join('. '); if (dark) return `${known || '–'} (${dark[4]}: ${dark[3]})`; return known || (inp.nopath && '– (path of the mouse not known)') || (st?.src?.coverage?.keyboard === false ? '– (key presses missing)' : '–')
  }
  function words(id, a, b) {
    const hit = (s, e) => s < b + 1 && e > a, uniq = v => [...new Set(v)], steps = Array.from({ length: b - a + 1 }, (_, i) => a + i)
    if (id === 'text' || id === 'audio') return rec.asks.filter(q => hit(q[0] * 5, q[1] * 5)).map(q => q[2] || 'words not saved').join(' / ')
    if (id === 'screen') return `${steps.length} pictures`
    if (inp.extra.some(([t]) => hit(t, t + .01))) return inp.extra.filter(([t]) => hit(t, t + .01)).map(q => q[1]).join(', ')
    return uniq([...rows.flat().filter(r => hit(r[0], r[1])).map(r => r[2]), ...steps.map(t => inp.way(t) && 'mouse ' + inp.way(t)).filter(Boolean)]).join(', ')
  }
  canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); drag = true; seek(at(e.offsetX)); paint() })
  canvas.addEventListener('pointermove', e => { const t = at(e.offsetX), id = laneAt(e.offsetY); hover = t; if (drag) seek(t); if (e.pointerType === 'touch') return paint(); tip(e, id && id !== 'time' ? say(id, t) : clock(t / 5), `${clock(t / 5)}, step ${t}`); paint() })
  for (const e of ['pointerup', 'pointercancel']) canvas.addEventListener(e, () => { drag = false }); canvas.addEventListener('pointerleave', () => { hover = null; untip(); paint() })
  canvas.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2, at(e.offsetX)) } else if (span < T && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); following = false; place(from + e.deltaX / W * span); paint() } }, { passive: false })
  addEventListener('resize', paint); const dot = (c, t) => h('span', {}, h('i.sw', { style: { background: c } }), t), key = h('div.key')
  const legend = () => key.replaceChildren(...([as.screen && dot(knows ? C.fresh : C.pic, knows ? 'Picture changed' : 'Picture'), as.held && still.some(Boolean) && dot(C.hold, 'Held picture'), as.control && inp.known && dot(C.tapkey, 'Key down'), as.control && inp.known && dot(C.tapmouse, 'Button down'), as.control && mouse && !inp.nopath && dot(C.move, 'Mouse moving'), as.control && draws > 0 && dot(C.draw, 'Drawing'), as.control && hand && dot(C.person, 'The person’s own hands')]).filter(Boolean))
  // The whole session in one thin bar, when the rows only show a part of it: where someone speaks, what is in view, where we are. Drag it to go anywhere.
  const view = h('i.view'), head = h('i.head'), whole = h('div.whole', { hidden: true, title: 'The whole session. Drag to go anywhere.', 'data-part': 'whole' }, rec.asks.map(q => h('i.said', { style: { left: q[0] * 500 / T + '%', width: `max(2px, ${(q[1] - q[0]) * 500 / T}%)` } })), view, head); let pull = false
  const go = e => { const b = whole.getBoundingClientRect(); seek(Math.max(0, Math.min(T - 1, Math.floor((e.clientX - b.left) / b.width * T)))) }
  whole.addEventListener('pointerdown', e => { if (e.button) return; whole.setPointerCapture(e.pointerId); pull = true; go(e) }); whole.addEventListener('pointermove', e => { if (pull) go(e) }); for (const e of ['pointerup', 'pointercancel']) whole.addEventListener(e, () => { pull = false })
  const el = h('div', {}, whole, h('div.lanes', {}, names, h('div.canvas', {}, canvas, h('div.strips', {}, strips))), h('div.zoom', {}, key, out, h('button.btn', { type: 'button', 'aria-label': 'Zoom out', onclick: () => zoom(1.6) }, '−'), h('button.btn', { type: 'button', 'aria-label': 'Zoom in', onclick: () => zoom(1 / 1.6) }, '+'), h('button.btn', { type: 'button', onclick: () => zoom(99) }, 'Fit')))
  if (T > 900 || mini && T > 200) span = mini ? 150 : 600; label()
  return { el, canvas, say, repaint: paint, close: () => { removeEventListener('resize', paint); clearTimeout(asked) },
    set(show, tail) { as = show; for (const s of strips) s.dataset.part = s.dataset.part.replace(/-at-.*/, '') + tail; legend(); paint() },
    // A box on a row is kept as a stretch of time, so it lands on the same moments at any zoom. It quotes every row it covers.
    read(id, r, b) { const a = at(r.x - b.x), z = Math.max(a, at(r.x + r.w - b.x - 1)), y0 = r.y - b.y + top[id], y1 = y0 + r.h, over = lanes.filter(([k, hh]) => k !== 'time' && Math.min(y1, top[k] + hh) - Math.max(y0, top[k]) > hh * .3).map(l => l[0]); return { tick: a, upto: z > a ? z : null, quote: (over.length > 1 ? over.map(k => `${NAMES[k]}: ${words(k, a, z) || 'nothing'}`).join('. ') : words(id, a, z)).slice(0, 240) } },
    rect(c, b) { const l = Math.max(0, x(c.tick)), r = Math.min(W, x((c.upto ?? c.tick) + 1)); return r < 0 || l > W ? null : { x: b.x + l - 2, y: b.y + c.box[1] * b.height, w: Math.max(12, r - l + 4), h: c.box[3] * b.height } },
    at(t) { cur = t; canvas.setAttribute('aria-valuenow', t); canvas.setAttribute('aria-valuetext', clock(t / 5)); if (span < T && following !== false && (t < from + span * .08 || t > from + span * .86)) place(t - span * .25); if (t < from || t > from + span) following = true; paint() } }
}

