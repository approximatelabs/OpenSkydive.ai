import { h, $, fill, clock, get, toast, store } from './util.js'
import { API } from './config.js'
import { join, leave } from './join.js'
// Comments lie over the page, not in it. Hold C and drag a box over anything: the box remembers what it covered.
// A page can describe itself: { key, tick(), pause(), read(part, rect), show(comment), place(comment), names }
let all, list = [], page = { key: 'page-overview' }, picked = null, draft = null, marking = false, held = false, drag = null, open = store.get('tray', false), turn = 0
// Who is here. On the public page a person joins with their first comment. The private one has no names.
let me = null, ways = null, off = false
const learn = d => { me = d.me || null; ways = d.join || ways; off = !!d.off; return d.comments }, may = c => c.mine, runs = () => !!me?.owner
export const team = runs
export const comments = fresh => all = (!fresh && all) || get(API + '/comments').then(learn).catch(() => [])
async function send(path, body, at = '/comments') {
  const go = () => fetch(API + at + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, d: await r.json().catch(() => ({})) }), () => ({ d: { error: 'No connection. Your comment is still here.' } }))
  let r = await go(); if (r.status === 401) { const who = await join(ways); if (!who) return null; me = who; paint(); r = await go() }
  if (r.status !== 200) { toast(r.d.error || 'Could not save'); return null } all = null; return r.d
}
const ago = t => { const s = Date.now() / 1000 - t; return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : new Date(t * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' }) }
const span = c => c.tick == null ? '' : clock(c.tick / 5) + (c.upto != null ? ' to ' + clock((c.upto + 1) / 5) : '')
const name = c => page.names?.[c.about] || (c.id && c.label) || ({ page: 'This page', whole: page.names ? 'Whole trajectory' : 'This page' })[c.about] || c.about
const layer = h('div', { id: 'mark', hidden: true }, h('p', {}, 'Drag a box around what you mean. Esc cancels.')), ring = h('div', { id: 'ring', hidden: true }), pop = h('form', { id: 'pop', hidden: true, 'aria-label': 'New comment' }), tray = h('section', { id: 'tray', 'aria-label': 'Comments' })
const roots = () => list.filter(c => !c.parent).sort((a, b) => a.created - b.created)
const css = (el, r) => Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' })
const typing = e => e.target.closest?.('input,textarea,select,[contenteditable]')

// ---- drawing
export function mark() { if (marking || off || !page) return; page.pause?.(); cancel(); marking = true; layer.hidden = false; ring.hidden = true }
function unmark() { marking = false; drag = null; layer.hidden = true; if (!draft) ring.hidden = true }
layer.addEventListener('pointerdown', e => { if (e.button) return; layer.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY } })
layer.addEventListener('pointermove', e => { if (!drag) return; drag.r = { x: Math.min(drag.x, e.clientX), y: Math.min(drag.y, e.clientY), w: Math.abs(e.clientX - drag.x), h: Math.abs(e.clientY - drag.y) }; ring.hidden = false; ring.dataset.n = ''; css(ring, drag.r) })
layer.addEventListener('pointerup', () => { const d = drag; if (!d) return; let r = d.r; if (!r || r.w < 6 && r.h < 6) r = { x: d.x - 14, y: d.y - 14, w: 28, h: 28 }; unmark(); compose(r) })
// The part of the page a box is about: the smallest marked part under its middle, else the one it covers most.
function under(r) {
  const mx = r.x + r.w / 2, my = r.y + r.h / 2; let best = null, area = Infinity, most = 0, cover = null
  for (const el of document.querySelectorAll('[data-part]')) { const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue; if (mx >= b.x && mx <= b.right && my >= b.y && my <= b.bottom && b.width * b.height < area) { best = el; area = b.width * b.height } const o = Math.max(0, Math.min(r.x + r.w, b.right) - Math.max(r.x, b.x)) * Math.max(0, Math.min(r.y + r.h, b.bottom) - Math.max(r.y, b.y)); if (o > most) { most = o; cover = el } }
  return best || cover || $('#main')
}
// The words the box covers, line by line.
function inside(el, r) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange(), out = []
  while (walk.nextNode()) { const n = walk.currentNode; if (!n.data.trim()) continue; range.selectNodeContents(n); for (const b of range.getClientRects()) { const w = Math.min(r.x + r.w, b.right) - Math.max(r.x, b.x), t = Math.min(r.y + r.h, b.bottom) - Math.max(r.y, b.y); if (w > 4 && t > Math.min(b.height, r.h) * .4) { out.push(n.data.trim()); break } } }
  return out.join(' ').replace(/\s+/g, ' ').slice(0, 240)
}
function compose(r) {
  const el = under(r), b = el.getBoundingClientRect(), about = el.dataset.part || 'page', c4 = v => Math.round(v * 1e4) / 1e4
  draft = { about, tick: page.tick?.() ?? null, upto: null, quote: inside(el, r), box: [(r.x - b.x) / b.width, (r.y - b.y) / b.height, r.w / b.width, r.h / b.height].map(c4), ...page.read?.(about, r, b) }
  write(r)
}
function write(r) {
  const words = h('textarea', { rows: 3, maxLength: 4000, placeholder: 'What is not right here?', 'aria-label': 'Comment', value: draft.body || '' }); ring.hidden = false; ring.dataset.n = ''; css(ring, r)
  fill(pop, h('p', {}, h('b', {}, name(draft)), ' ', h('span.num', {}, span(draft))), words, h('div.row.spread', {}, h('small.quiet', {}, /Mac/.test(navigator.platform) ? '⌘ Enter saves' : 'Ctrl Enter saves'), h('div.row', {}, h('button.dim', { type: 'button', onclick: cancel }, 'Cancel'), h('button.btn.go', { type: 'submit' }, 'Save'))))
  pop.hidden = false; const p = pop.getBoundingClientRect(), below = r.y + r.h + 10; pop.style.left = Math.max(12, Math.min(innerWidth - p.width - 12, r.x)) + 'px'; pop.style.top = (below + p.height < innerHeight - 60 ? below : r.y - p.height - 10 > 12 ? r.y - p.height - 10 : Math.max(12, innerHeight - p.height - 12)) + 'px'
  words.addEventListener('input', () => { draft.body = words.value; store.set('draft', { key: page.key, ...draft }) }); words.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); pop.requestSubmit() } }); words.focus({ preventScroll: true })
}
function cancel() { draft = null; store.set('draft', null); if (pop.contains(document.activeElement)) document.activeElement.blur(); pop.hidden = true; ring.hidden = true }
pop.addEventListener('submit', async e => { e.preventDefault(); const body = $('textarea', pop).value.trim(); if (!body) return $('textarea', pop).focus(); const c = await send('', { ...draft, body, label: name(draft), rec: page.key, version: page.version }); if (!c) return; list.push(c); cancel(); picked = open ? c.id : null; paint(); place(c); saved(c) })

// ---- showing one comment again, where it was made
let landing = false // no box until the page has scrolled to it
async function pick(c) { if (picked === c.id && !ring.hidden) { picked = null; ring.hidden = true; return paint() } picked = c.id; cancel(); landing = true; try { await page.show?.(c); paint() } finally { requestAnimationFrame(() => requestAnimationFrame(() => { landing = false; const now = list.find(x => x.id === picked); if (now) place(now, true) })) } }
function place(c, scroll) {
  if (landing) return ring.hidden = true
  if (!c?.box || picked !== c.id) return ring.hidden = true; const el = c.about === 'page' ? $('#main') : document.querySelector(`[data-part="${CSS.escape(page.part?.(c.about) || c.about)}"]`); if (!el) return ring.hidden = true
  const find = () => { const b = el.getBoundingClientRect(); return page.place?.(c, b) || { x: b.x + c.box[0] * b.width, y: b.y + c.box[1] * b.height, w: c.box[2] * b.width, h: c.box[3] * b.height } }; let r = find()
  const room = innerHeight - tray.offsetHeight; if (scroll && (r.y < 62 || r.y + r.h > room)) { scrollBy(0, r.y - Math.max(70, (room - r.h) / 2)); r = find() }
  ring.hidden = false; ring.dataset.n = roots().indexOf(c) + 1; css(ring, r)
}
export const moved = () => { if (!page) return; const c = list.find(x => x.id === picked); if (!c || draft) return; const t = page.tick?.(); c.tick == null || t >= c.tick && t <= (c.upto ?? c.tick) ? requestAnimationFrame(() => place(c)) : ring.hidden = true }
for (const e of ['scroll', 'resize']) addEventListener(e, () => { if (draft) return; const c = list.find(x => x.id === picked); if (c && !ring.hidden) place(c) }, { passive: true })

// ---- the tray
const saved = c => toast(c.held ? 'Saved. It has a link, so others see it once we have read it.' : 'Saved')
const swap = c => { if (c) { list = list.map(x => x.id === c.id ? c : x); paint() } }
async function remove(c) { if (!await send('/delete', { id: c.id })) return; const was = list; list = list.filter(x => x.id !== c.id && x.parent !== c.id); ring.hidden = true; paint(); toast('Comment deleted', 'Undo', async () => { if (await send('/restore', { id: c.id })) { list = was; paint() } }) }
async function block(c) { if (!await send('', { id: c.id }, '/block')) return; const was = list; list = list.filter(x => x.by !== c.by); ring.hidden = true; paint(); toast(`${c.by} is blocked and their comments are hidden`, 'Undo', async () => { if (await send('', { id: c.id, undo: true }, '/block')) { list = was; paint() } }) }
const linked = t => t.split(/(\b\d{1,2}:\d\d(?:\.\d)?\b)/).map((x, i) => { if (i % 2 === 0 || !page.seek) return x; const [m, s] = x.split(':'); return h('button.link', { type: 'button', onclick: e => { e.stopPropagation(); page.seek(Math.floor((m * 60 + +s) * 5 + 1e-6)) } }, x) })
function line(place, label, run, value = '', keep) {
  const was = keep && store.get('line', null); if (was?.key === keep) value = was?.text || ''
  const box = h('textarea', { rows: 1, maxLength: 4000, placeholder: place, 'aria-label': place, value, oninput: () => { if (keep) store.set('line', { key: keep, text: box.value }); box.style.height = 'auto'; box.style.height = Math.min(140, box.scrollHeight + 2) + 'px' } }), form = h('form.line', { onclick: e => e.stopPropagation(), onsubmit: async e => { e.preventDefault(); if (box.value.trim() && await run(box.value.trim())) { box.value = ''; if (keep) store.set('line', null) } } }, box, h('button.btn', { type: 'submit' }, label))
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit() } }); return form
}
const by = c => h('span.by', {}, h('b', {}, c.by), c.team && h('span.team', {}, 'Team'))
const waits = c => c.held && h('small.held', {}, 'Has a link. Not public yet. ', runs() && h('button.link', { type: 'button', onclick: async e => { e.stopPropagation(); swap(await send('/allow', { id: c.id })) } }, 'Allow'))
function item(c, n) {
  const on = picked === c.id, replies = list.filter(x => x.parent === c.id).sort((a, b) => a.created - b.created), body = h('p', {}, linked(c.body))
  return h('article' + (on ? '.on' : '') + (c.resolved ? '.done' : ''), { 'data-id': c.id }, h('button.top', { type: 'button', 'aria-expanded': String(on), onclick: () => pick(c) }, h('i', {}, n), h('b', {}, name(c)), h('span.num', {}, span(c)), h('small', {}, c.resolved ? 'Resolved' : ago(c.created))), c.by && by(c), body, waits(c),
    on && c.quote ? h('q', {}, c.quote) : null, !on && replies.length ? h('small.quiet', {}, replies.length === 1 ? '1 reply' : replies.length + ' replies') : null,
    on && [replies.map(r => h('div.back', {}, r.by && by(r), h('p', {}, linked(r.body)), waits(r), h('small.quiet', {}, ago(r.created), ' ', (may(r) || runs()) && h('button', { type: 'button', onclick: () => remove(r) }, 'Delete')))), line('Reply', 'Reply', async t => { const r = await send('', { rec: c.rec, parent: c.id, about: c.about, body: t }); if (r) { list.push(r); paint(); if (r.held) saved(r) } return r }),
      h('footer', {}, (may(c) || runs()) && h('button', { type: 'button', onclick: async () => swap(await send(c.resolved ? '/reopen' : '/resolve', { id: c.id })) }, c.resolved ? 'Reopen' : 'Resolve'), may(c) && h('button', { type: 'button', onclick: () => { const f = line('Comment', 'Save', async t => { const x = await send('/edit', { id: c.id, body: t }); swap(x); return x }, c.body); body.replaceWith(f); $('textarea', f).focus() } }, 'Edit'), (may(c) || runs()) && h('button', { type: 'button', onclick: () => remove(c) }, 'Delete'), runs() && !c.mine && h('button', { type: 'button', onclick: () => block(c) }, `Block ${c.by}`))])
}
function paint() {
  tray.hidden = off || !page; if (tray.hidden) return document.body.style.setProperty('--tray', '0px')
  const r = roots(), scroll = $('.list', tray)?.scrollLeft || 0; tray.classList.toggle('open', open)
  fill(tray, open && h('div.list', {}, r.length ? r.map((c, i) => item(c, i + 1)) : h('p.quiet', {}, 'Hold C and drag a box over anything on the page: the picture, the voice, a process, a stretch of the timeline. Then say what is not right.')),
    h('div.bar', {}, h('button.count', { type: 'button', 'aria-expanded': String(open), onclick: () => { open = !open; store.set('tray', open); if (!open) { picked = null; ring.hidden = true } paint() } }, r.length ? `Comments (${r.length})` : 'Comments'),
      whole, me && h('span.me', {}, me.name, h('button', { type: 'button', onclick: async () => { if (await leave()) { me = null; list = list.map(c => ({ ...c, mine: false })); paint(); toast('Signed out') } } }, 'Sign out')), h('button.btn.go', { type: 'button', onclick: mark, title: 'Or hold C and drag' }, 'Draw a box', h('kbd', {}, 'C'))))
  document.body.style.setProperty('--tray', tray.offsetHeight + 'px')
  const l = $('.list', tray); if (l) { l.scrollLeft = scroll; $('article.on', l)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
}
let whole = null
export async function enter(p) {
  const mine = ++turn; page = p || null; picked = null; list = []; cancelQuiet(); if (!page) { tray.hidden = true; return document.body.style.setProperty('--tray', '0px') } whole = line(p.names ? 'Comment on the whole trajectory' : 'Comment on this page', 'Send', async t => { const c = await send('', { rec: page.key, about: 'whole', label: name({ about: 'whole' }), body: t, version: page.version }); if (c) { list.push(c); picked = open ? c.id : null; ring.hidden = true; paint(); saved(c) } return c }, '', p.key); paint(); const d = await get(API + '/comments?rec=' + encodeURIComponent(p.key)).catch(() => null); if (mine !== turn) return; if (!d) return toast('Comments could not be loaded'); list = learn(d); paint()
  const k = store.get('draft', null); if (k?.key === p.key && k.body) { const { key, ...x } = k; if (x.tick != null) await p.show?.(x); draft = x; requestAnimationFrame(() => { const el = x.about === 'page' ? $('#main') : document.querySelector(`[data-part="${CSS.escape(p.part?.(x.about) || x.about)}"]`), b = (el || $('#main')).getBoundingClientRect(); write(page.place?.(x, b) || { x: b.x + x.box[0] * b.width, y: b.y + x.box[1] * b.height, w: x.box[2] * b.width, h: x.box[3] * b.height }) }) }
}
function cancelQuiet() { draft = null; pop.hidden = true; ring.hidden = true; unmark() }
export function mount() {
  document.body.append(ring, layer, pop, tray); paint(); let since = 0
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (marking) unmark(); else if (draft) cancel(); else if (picked) { picked = null; ring.hidden = true; paint() } return } if (held && e.key.toLowerCase() === 'c') return e.preventDefault(); if (e.key.toLowerCase() !== 'c' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e)) return; e.preventDefault(); held = true; since = performance.now(); mark() }, true)
  addEventListener('keyup', e => { if (e.key.toLowerCase() !== 'c' || !held) return; held = false; if (marking && !drag && performance.now() - since > 350) unmark() }, true); addEventListener('blur', () => { held = false; if (!drag) unmark() })
}
