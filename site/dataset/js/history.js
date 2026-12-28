import { h, clock, fmt, plural } from './util.js'
// The life of one trajectory: the original, then every process that changed it. Always the same four streams.
export const STREAMS = [['text', 'Text'], ['audio', 'Audio'], ['screen', 'Screen'], ['control', 'Control']]
export function history(rec, st, inp, { seek }) {
  const asks = rec.asks, out = []
  const go = (t, text) => h('button.link', { type: 'button', onclick: () => seek(t) }, text ?? clock(t / 5)), p = (...t) => h('p', {}, ...t)
  const fact = (k, v) => v != null && v !== '' && v !== false && [h('dt', {}, k), h('dd', {}, v)], facts = (...f) => { const l = f.filter(Boolean); return l.length > 0 && h('dl.facts', {}, l) }
  // cells: what a process did to each stream. w = wrote it, r = only read it. "off" = the stream is there but empty from here on.
  const add = (id, name, by, cells, show, body, more) => out.push({ id, name, by, cells, show: { ...out.at(-1)?.show, ...show }, body, ...more })
  const lines = () => asks.length > 0 && h('ol.events', {}, asks.map(a => h('li', {}, go(Math.floor(a[0] * 5), `${clock(a[0])} to ${clock(a[1])}`), p(`“${a[2]}”`))))
  const table = () => inp.keys.length > 0 && [h('table.mini', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Key or button'), h('th.r', {}, 'Times'), h('th.r', {}, 'Held'))), h('tbody', {}, inp.keys.slice(0, 12).map(([k, q, n]) => h('tr', {}, h('td', {}, k), h('td.r', {}, q.length), h('td.r', {}, n < 5 ? Math.round(n * 200) + ' ms' : (n / 5).toFixed(1) + ' s'))))), inp.keys.length > 12 && h('p.quiet', {}, `And ${inp.keys.length - 12} more keys.`)]
  const did = () => st.steps?.length > 0 && [h('h4', {}, 'What happens'), h('ol.events', {}, st.steps.map(([a, b, t]) => h('li', {}, go(a, b > a ? `${clock(a / 5)} to ${clock((b + 1) / 5)}` : clock(a / 5)), p(t))))]
  if (st?.chain) for (const s of st.chain) add(s.id, s.name, s.by, s.cells, s.show, () => [s.text && p(s.text), facts(s.facts.map(f => fact(...f))), s.lines > 0 && lines(), s.events > 0 && s.id !== 'done' && did(), s.events > 0 && table()])
  else add('done', 'Finished trajectory', '', { text: {}, audio: { w: 'Voice' }, screen: { w: plural(rec.count.ticks, 'picture') }, control: { w: 'As recorded' } }, { text: 'spoken', audio: 'voice', screen: 1, control: 1, held: 1 }, () => [lines(), table()])
  out.forEach((s, i) => { s.n = i + 1 }); return out
}
// The graph: four lines, one for each stream, running through every process from left to right.
export function graph(list, choose) {
  const el = h('div.graph', { role: 'group', 'aria-label': 'History of this trajectory' }), names = h('div.rail', {}, h('span'), STREAMS.map(([, t]) => h('span', {}, t))), cols = {}, alive = Object.fromEntries(STREAMS.map(([k]) => [k, 0]))
  el.append(names, ...list.map((s, i) => {
    const last = i === list.length - 1, touched = STREAMS.map(([k], n) => s.cells[k]?.w || s.cells[k]?.r ? n : -1).filter(n => n >= 0), reads = touched.some(n => { const q = s.cells[STREAMS[n][0]]; return q.r }), links = reads && touched.length > 1
    const cells = STREAMS.map(([k], n) => { const q = s.cells[k] || {}, was = alive[k]; if (!s.ghost) { if (q.off) alive[k] = 2; else if (q.w) alive[k] = 1 }; const now = alive[k], text = typeof q.w === 'string' ? q.w : typeof q.r === 'string' ? q.r : ''
      return h('div.cell' + (s.ghost ? '.ghost' : ''), { title: text }, h('i.in' + (was === 1 ? '.on' : was === 2 ? '.empty' : '')), h('i.out' + (now === 1 ? '.on' : now === 2 ? '.empty' : '') + (last ? '.end' : '')), (q.w || q.r) && h('i.dot' + (q.w ? '.w' : '.r') + (q.bad ? '.bad' : '')), text && h('span' + (q.bad ? '.bad' : q.w ? '' : '.dimmer'), {}, text)) })
    const col = cols[s.id] = h('section.col' + (s.ghost ? '.never' : '') + (s.copy ? '.copy' : ''), { 'data-part': 'stage-' + s.id, onclick: e => { if (!e.target.closest('a')) choose(s.id) } }, h('button.name', { type: 'button', 'aria-pressed': 'false' }, h('b', {}, s.name), h('small', {}, s.by)), cells, links && h('i.link', { style: { '--a': touched[0], '--b': touched.at(-1) } })); return col
  }))
  return { el, mark(id) { for (const [k, c] of Object.entries(cols)) { const on = k === id; c.classList.toggle('on', on); c.firstChild.setAttribute('aria-pressed', String(on)); if (on) { const a = c.offsetLeft, b = a + c.offsetWidth; if (a - 90 < el.scrollLeft || b > el.scrollLeft + el.clientWidth) el.scrollLeft = a - 100 } } } }
}
