import { h, fill, fmt, pct, plural, length } from './util.js'
import { data, media } from './data.js'
import { hrs, COLOR } from './sources.js'
import { queue } from './browse.js'
// One source, from raw recording to trajectory: every step, how many stopped there and why, what is real, and some to watch.
const HOW = { recorded: 'Recorded', found: 'Worked out', made: 'Made by us' }, TINT = { done: COLOR.many, old: COLOR.old, wait: COLOR.wait, stuck: COLOR.stuck, refused: COLOR.lost, aside: COLOR.sealed, new: COLOR.raw }
const dot = c => h('i.dot', { style: { background: c } })
export default async function (box, id) {
  const d = await data(`pipeline/${encodeURIComponent(id)}.json`), at = '#/pipeline/' + id; document.title = `${d.name} | OpenSkydive`
  const open = (list, i) => { Object.assign(queue, { ids: list.map(x => x.id), from: at, narrowed: false }); location.hash = '#/r/' + list[i].id }, short = t => !t || t.length < 160 ? t : t.slice(0, t.lastIndexOf(' ')) + '…'
  const cards = list => h('div.grid', {}, list.map((x, i) => h('a.item', { href: '#/r/' + x.id, onclick: e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); open(list, i) } }, h('div.still', {}, h('img', { src: media(x, 'webp'), alt: '', loading: 'lazy', decoding: 'async' }), h('span.len', {}, length(x.ticks))), h('p', {}, short(x.title) || 'No request'), x.asks > 1 && h('small', {}, plural(x.asks, 'request')))))
  const here = d.here?.recordings || 0, clips = d.steps[0]?.unit === 'clips', n = clips ? d.steps[0].on : d.pieces || d.done_n || 0
  const facts = [d.n ? ['Raw recordings', fmt(d.n), d.hours && d.id !== 'quickdraw' ? `${d.about ? 'about ' : ''}${hrs(d.hours)} hours` : null] : ['Raw recordings', hrs(d.hours) + ' h', null], ['Finished', hrs(d.done) + ' h', d.hours && d.group === 'Public data' && d.id !== 'quickdraw' ? `${pct(d.done / d.hours)} of the hours` : null], ['Trajectories', fmt(n), d.done > 0 ? `${length(d.done / n * 18000)} long on average` : null],
    ['To watch here', fmt(here), here ? hrs(d.here.hours) + ' hours' : n ? 'Not on this site yet' : null]]
  // What is real
  const streams = h('section', { 'data-part': 'streams' }, h('h2', {}, 'What is real, and what did we make?'), h('div.scroll', {}, h('table.streams', {}, h('thead', {}, h('tr', {}, ['', 'In the source', 'In our trajectory', ''].map(t => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, d.streams.map(([n, a, b, how]) => h('tr', {}, h('th', { scope: 'row' }, n), h('td', { class: a ? '' : 'none' }, a || 'Nothing'), h('td', { class: b ? '' : 'none' }, b || 'Nothing'), h('td', {}, how && h('span.how.' + how, {}, HOW[how]))))))))
  // The steps
  const reason = (x, most) => h('div.stop', { 'data-state': x.state }, h('span', {}, dot(TINT[x.state]), x.reason), h('span.meter', {}, h('i', { style: { width: Math.max(.4, x.n / most * 100) + '%', background: TINT[x.state] } })), h('span.num', {}, fmt(x.n)), h('span.num.quiet', {}, x.hours > 0 ? (d.about ? '~' : '') + hrs(x.hours) + ' h' : ''))
  const step = (s, last) => { const most = Math.max(...s.stop.map(x => x.n)), by = {}; for (const x of s.stop) by[x.state] = (by[x.state] || 0) + x.n
    return h('li.step', { 'data-step': s.id }, h('div.top', {}, h('div', {}, h('h3', {}, s.name), h('p', {}, s.say)), h('p.num.count', {}, h('b', {}, fmt(s.on)), h('span', {}, ` of ${fmt(s.into)} ${s.unit || ''} ${last ? 'finished' : 'went on'}`))),
      h('div.through', { role: 'img', 'aria-label': `${fmt(s.on)} went on, ${Object.entries(by).map(([k, n]) => `${fmt(n)} ${d.states[k][0].toLowerCase()}`).join(', ')}` }, s.on > 0 && h('i', { style: { flex: s.on, background: TINT.done } }), Object.entries(by).map(([k, n]) => h('i', { style: { flex: n, background: TINT[k] } }))),
      s.stop.length > 0 && h('div.stops', {}, s.stop.map(x => reason(x, most)))) }
  const used = [...new Set(d.steps.flatMap(s => s.stop.map(x => x.state)))]
  const road = d.steps.length > 0 && h('section', { 'data-part': 'steps' }, h('h2', {}, clips ? 'What we kept of the clips' : `Where all ${fmt(d.n)} went`), h('p.lead', {}, clips ? `${hrs(d.done + (d.levels.lost || 0))} of ${hrs(d.hours)} hours were tried so far, cut into 20-second clips.` : 'Every recording is at exactly one place, and the numbers add up.'),
    h('div.keys', {}, [['done', 'Went on'], ...used.map(k => [k, d.states[k][0]])].map(([k, t]) => h('span', { title: d.states[k]?.[1] }, dot(TINT[k]), t))), h('ol.steps', {}, d.steps.map((s, i) => step(s, i === d.steps.length - 1))))
  const none = !d.steps.length && !n && h('p.lead', {}, 'Nobody has started on it yet.')
  const cut = d.cuts?.length > 0 && h('section', { 'data-part': 'cuts' }, h('h2', {}, 'Hours that were cut away, and why'), h('div.stops.flat', {}, d.cuts.map(([t, v]) => h('div.stop', {}, h('span', {}, t), h('span.meter', {}, h('i', { style: { width: v / d.cuts[0][1] * 100 + '%', background: TINT.refused } })), h('span.num', {}, hrs(v) + ' h'), h('span')))))
  const say = { real: ['Real programs', 'Not a website or program we made up'], voice: ['Voice', 'The request is spoken'], several: ['Several requests', 'Not only one command'], fresh: ['Up to date', 'Made with the present words and format'], drawing: ['Drawing', 'Something is drawn on the screen'] }
  const came = d.props && h('section', { 'data-part': 'came' }, h('h2', {}, 'What came out'), h('p.lead', {}, 'Share of the finished hours that have it.'), h('div.props', {}, Object.entries(say).map(([k, [t, w]]) => h('div', {}, h('span', {}, h('b', {}, t), h('small', {}, w)), h('span.meter', {}, h('i', { style: { width: (d.props[k] || 0) * 100 + '%' } })), h('span.num', {}, pct(d.props[k] || 0))))))
  const some = d.examples.length > 0 && h('section', {}, h('div.row.spread', { style: { margin: '30px 0 14px' } }, h('h2', {}, 'Some of them'), h('a.link', { href: '#/browse?source=' + id }, `All ${fmt(here)}`)), cards(d.examples.slice(0, 12)))
  fill(box, h('div.crumb', {}, h('span', {}, h('a.link', { href: '#/pipeline' + (d.tab === 'games' ? '/games' : '') }, 'Pipeline'), ' / ', d.name)), h('h1', {}, d.name),
    h('p.lead', {}, `${d.who}. ${d.way} `, d.licence && `Licence: ${d.licence}. `, d.link && h('a.link', { href: d.link, target: '_blank', rel: 'noopener' }, 'Original')), h('dl.kpis', {}, facts.map(([k, v, w]) => h('div', {}, h('dt', {}, k), h('dd', {}, v, w && h('small', {}, w))))), none, road, cut, streams, came, some,
    h('p.quiet.foot', {}, `Counted on ${new Date(d.at * 1000).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}. `, d.about && '"~" marks hours worked out from the number of recordings, because the source has no clock.'))
}
