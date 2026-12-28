import { h, fill, fmt, length, plural, shuffle, store } from './util.js'
import { recordings, words, media, WHO } from './data.js'
import { comments, team } from './overlay.js'
import { API } from './config.js'
export const queue = { ids: [], from: '#/browse', narrowed: false }
// Random: every source has its turn, in a new order each round, so a few presses show them all. Inside a filtered list it stays there, with even odds.
export const inList = () => { if (!/^#\/(r\/|browse)/.test(location.hash)) queue.narrowed = false; return queue.narrowed && queue.ids.length > 0 }
const draw = (rows, odds = () => 1) => { let left = Math.random() * rows.reduce((a, r) => a + odds(r), 0); return rows.find(r => (left -= odds(r)) < 0) || rows.at(-1) }
export const evenly = rows => { const all = [...new Set(rows.map(r => r.source))], had = store.get('kinds', []), left = all.filter(w => !had.includes(w)), next = all.filter(w => w !== had.at(-1)), w = draw(left.length ? left : next.length ? next : all); store.set('kinds', left.length ? [...had, w] : [w]); return draw(rows.filter(r => r.source === w), r => r.ticks) }
let every // all in mixed order, which Next and Previous follow after a random one
export async function random() {
  const { all, by } = await recordings(), here = /^#\/r\/([^/?]+)/.exec(location.hash)?.[1], had = store.get('random', []), old = new Set(had), stay = inList()
  const pool = (stay ? queue.ids.map(i => by.get(i)).filter(Boolean) : all).filter(r => r.id !== here), fresh = pool.filter(r => !old.has(r.id)), from = fresh.length ? fresh : pool; if (!from.length) return
  const r = stay ? draw(from) : evenly(from); if (!stay) Object.assign(queue, { ids: every ??= ordered(all).map(x => x.id), from: '#/browse' })
  store.set('random', [...had.filter(i => i !== r.id), r.id].slice(-3000)); location.hash = '#/r/' + r.id
}
const LENGTHS = { '': 'Any length', a: 'Under 20 s', b: '20 to 60 s', c: '1 to 2 min', d: 'Over 2 min' }
const SHOWS = { '': 'Anything in it', click: 'Has clicks', right: 'Has right clicks', key: 'Has keys', scroll: 'Has scrolling', follow: 'Has several requests', film: 'Continuous recordings', still: 'Only screenshots, no real times' }
const SORTS = { mixed: 'Mixed order', long: 'Longest first', short: 'Shortest first', busy: 'Most input', asks: 'Most requests' }
const SEEN = { '': 'With or without comments', any: 'Has comments', open: 'Has open comments', held: 'Has a comment to allow', none: 'No comments yet' }
const PAGE = 48
export function matches(all, q, seen, source) {
  const t = q.get('q')?.toLowerCase().trim(), len = q.get('length'), show = q.get('shows'), rev = q.get('comments'), src = q.get('source'), who = q.get('who'), app = q.get('app'), lang = q.get('language')
  const inLen = { a: n => n < 100, b: n => n >= 100 && n < 300, c: n => n >= 300 && n < 600, d: n => n >= 600 }[len], need = { click: r => r.click, key: r => r.key, right: r => r.right, scroll: r => r.scroll, follow: r => r.follow, film: r => !r.still, still: r => r.still }[show]
  return all.filter(r => (!src || r.source === src) && (!who || source[r.source].who === who) && (!app || r.app.split(', ').includes(app)) && (!lang || r.language === lang) && (!inLen || inLen(r.ticks)) && (!need || need(r)) &&
    (!rev || (rev === 'none' ? !seen.has(r.id) : rev === 'open' ? seen.get(r.id)?.open : rev === 'held' ? seen.get(r.id)?.held : seen.has(r.id))) && (!t || t.split(/\s+/).every(w => seen.text[r.i].includes(w) || r.id.toLowerCase().includes(w) || r.app.toLowerCase().includes(w))))
}
export function ordered(rows, sort) {
  const by = { long: (a, b) => b.ticks - a.ticks, short: (a, b) => a.ticks - b.ticks, busy: (a, b) => b.active - a.active, asks: (a, b) => b.asks - a.asks }[sort]
  if (by) return [...rows].sort((a, b) => by(a, b) || a.i - b.i)
  // Mixed: deal one from each source in turn, so the first page shows every kind.
  const g = new Map(); for (const r of shuffle([...rows], 26)) (g.get(r.source) || g.set(r.source, []).get(r.source)).push(r)
  const out = [], piles = [...g.values()]; for (let i = 0; out.length < rows.length; i++) for (const p of piles) if (i < p.length) out.push(p[i])
  return out
}
export async function reviewed(text) {
  const m = new Map(); for (const c of await comments(true)) { if (c.parent) continue; const x = m.get(c.rec) || m.set(c.rec, { n: 0, open: 0 }).get(c.rec); x.n++; if (!c.resolved) x.open++; if (c.held) x.held = true; x.last ??= c }
  m.text = text; return m
}
export function card(r, source, seen) {
  const mark = seen?.get(r.id)
  return h('a.item', { href: `#/r/${r.id}` }, h('div.still', {}, h('img', { src: media(r, 'webp'), alt: '', loading: 'lazy', decoding: 'async' }), h('span.len', {}, length(r.ticks)), mark && h('span.mark.tag' + (mark.open ? '.flag' : ''), {}, plural(mark.n, 'comment'))),
    h('p', {}, r.title || 'Untitled'), h('small', {}, [source.name, r.app, r.asks > 1 && plural(r.asks, 'request')].filter(Boolean).join(' · ')), mark && h('small.last', {}, [mark.last.label, mark.last.body].filter(Boolean).join(': ')))
}
export default async function (box, _, q) {
  const [{ all, source }, text] = await Promise.all([recordings(), words()]); const seen = await reviewed(text); let shown = PAGE, rows = []
  document.title = 'Trajectories | OpenSkydive'
  const go = () => { history.replaceState(null, '', '#/browse' + (q.size ? '?' + q : '')); shown = PAGE; paint() }, set = (k, v) => { v ? q.set(k, v) : q.delete(k); go() }
  const pick = (k, label, o, first = '') => h('select', { 'aria-label': label, onchange: e => set(k, e.target.value) }, Object.entries(o).map(([v, t]) => h('option', { value: v, selected: (q.get(k) || first) === v }, t)))
  const S = Object.values(source), srcPick = h('select', { 'aria-label': 'Source', onchange: e => set('source', e.target.value) }, h('option', { value: '' }, 'All sources'), Object.entries(WHO).map(([k, t]) => { const l = S.filter(x => x.who === k); return l.length > 0 && h('optgroup', { label: t }, l.map(x => h('option', { value: x.id, selected: q.get('source') === x.id }, `${x.name} (${fmt(x.here.recordings)})`))) }))
  const count1 = f => { const m = new Map(); for (const r of all) for (const a of f(r)) if (a) m.set(a, (m.get(a) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]) }, lang = new Intl.DisplayNames('en', { type: 'language' })
  const apps = count1(r => r.app.split(', ')).filter(a => a[1] >= 20), langs = count1(r => [r.language])
  let wait; const find = h('input', { type: 'search', placeholder: 'Search what was said, programs, games', 'aria-label': 'Search', value: q.get('q') || '', oninput: e => { clearTimeout(wait); wait = setTimeout(() => set('q', e.target.value.trim()), 160) } })
  const grid = h('div.grid'), count = h('p.dim', { role: 'status' }), about = h('p.lead'), more = h('div.more', {}, h('button.btn', { onclick: () => { shown += PAGE; paint(true) } }, 'Show more')), none = h('div.empty', { hidden: true }, h('p', {}, 'Nothing matches.'), h('p', { style: { marginTop: '12px' } }, h('button.btn', { onclick: () => { location.hash = '#/browse' } }, 'Clear filters')))
  let live = false; const publish = () => { if (live) { queue.ids = rows.map(r => r.id); queue.from = '#/browse' + (q.size ? '?' + q : ''); queue.narrowed = [...q.keys()].some(k => k !== 'sort'); dispatchEvent(new Event('listed')) } }
  function paint(keep) {
    if (!keep) rows = ordered(matches(all, q, seen, source), q.get('sort')); const src = source[q.get('source')]
    count.textContent = plural(rows.length, 'trajectory', 'trajectories') + (rows.length ? ', ' + (t => t >= 3600 ? (t / 3600).toFixed(1) + ' hours' : plural(Math.round(t / 60), 'minute'))(rows.reduce((a, r) => a + r.ticks, 0) / 5) : '')
    about.textContent = src ? src.about : ''; about.hidden = !src
    const from = keep ? grid.children.length : 0; const add = rows.slice(from, shown).map(r => card(r, source[r.source], seen)); keep ? grid.append(...add) : grid.replaceChildren(...add)
    more.hidden = shown >= rows.length; none.hidden = rows.length > 0; publish()
  }
  box.append(h('div.plainhead', {}, h('h1', {}, 'Trajectories')), about, h('div.filters', {}, find, srcPick, pick('app', 'Program, website or game', { '': 'Any program or game', ...Object.fromEntries(apps.map(([a, n]) => [a, `${a} (${fmt(n)})`])) }), pick('language', 'Language', { '': 'Any language', ...Object.fromEntries(langs.map(([l, n]) => [l, `${lang.of(l)} (${fmt(n)})`])) }), pick('shows', 'What is in it', SHOWS), pick('length', 'Length', LENGTHS), pick('comments', 'Comments', team() ? SEEN : (({ held, ...x }) => x)(SEEN)), pick('sort', 'Order', SORTS, 'mixed')),
    h('div.row.spread', {}, count, seen.size > 0 && team() && h('a.link', { href: API + '/export.jsonl', style: { marginLeft: 'auto' } }, 'Download all comments')), grid, none, more)
  paint(); const leave = () => { live = false; clearTimeout(wait) }; leave.shown = () => { live = true; publish() }; return leave
}
