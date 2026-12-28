// Text from recordings is untrusted, so everything is built with textContent, never innerHTML.
export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'); const el = document.createElement(name || 'div')
  if (cls.length) el.className = cls.join(' ')
  apply(el, props); add(el, kids); return el
}
const NS = 'http://www.w3.org/2000/svg'
export function s(name, props = {}, ...kids) { const el = document.createElementNS(NS, name); apply(el, props); add(el, kids); return el }
function apply(el, props) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue
    if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : el.style[a] = b
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k in el && !(el instanceof SVGElement) && !['list', 'form', 'type'].includes(k)) el[k] = v
    else el.setAttribute(k, v === true ? '' : v)
  }
}
function add(el, kids) { for (const k of kids.flat(3)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k)) }
export function fill(el, ...kids) { el.replaceChildren(); add(el, kids); return el }
export const $ = (q, el = document) => el.querySelector(q)
export const fmt = n => Math.round(n).toLocaleString('en-US')
export const hours = v => v >= 100 ? fmt(v) : v >= 10 ? v.toFixed(1) : v.toFixed(2)
export const pct = v => v > 0 && v < .01 ? '<1%' : v < .1 && v > 0 ? (v * 100).toFixed(1).replace(/\.0$/, '') + '%' : Math.round(v * 100) + '%'
export const plural = (n, one, many = one + 's') => fmt(n) + ' ' + (n === 1 ? one : many)
export const clock = sec => { const m = Math.floor(sec / 60); return m + ':' + (sec % 60).toFixed(1).padStart(4, '0') }
export const length = ticks => { const v = Math.round(ticks / 5); return v < 60 ? v + ' s' : Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0') }
export const size = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB'
export function toast(text, action, run) { const t = $('#toast'); fill(t, text, action && h('button', { type: 'button', onclick: () => { t.classList.remove('on'); run() } }, action)); t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), action ? 7000 : 2600) }
export function tip(e, lead, ...lines) {
  const t = $('#tip'); t.replaceChildren(h('b', {}, lead), ...lines.filter(Boolean).map(l => l instanceof Node ? l : h('span', {}, l))); t.hidden = false
  const r = t.getBoundingClientRect(); let x = e.clientX, y = e.clientY
  if (x == null || e.type === 'focus') { const b = e.target.getBoundingClientRect(); x = b.x + b.width / 2; y = b.y + b.height / 2 }
  t.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x + 14)) + 'px'; t.style.top = (y + r.height + 22 > innerHeight ? Math.max(8, y - r.height - 12) : y + 16) + 'px'
}
export const untip = () => { $('#tip').hidden = true }
export async function get(path) { const r = await fetch(path); if (!r.ok) throw Object.assign(Error('Could not load ' + path), { status: r.status }); return r.json() }
export async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({}))
  if (!r.ok) throw Error(d.error || 'Could not save'); return d
}
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sky.' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('sky.' + k, JSON.stringify(v)) } catch {} } }
export function shuffle(a, seed) { let x = seed || 1; const r = () => ((x = Math.imul(x ^ x >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a }
