import { h, fmt, hours, pct, length, tip, untip } from './util.js'
import { data, overview, recordings, WHO } from './data.js'
import { card as chart, bars, columns, legend } from './charts.js'
import { card, ordered, random } from './browse.js'
const KINDS = [['people', 'People', 'var(--k-ours)'], ['agent', 'An AI agent', 'var(--k-people)'], ['script', 'Scripts', 'var(--k-public)']]
const bins = e => [`<${e[0]}`, ...e.slice(1).map((v, i) => `${e[i]}–${v}`), `${e.at(-1)}+`]
export default async function (box) {
  document.title = 'Dataset | OpenSkydive'
  const [{ total, sources, length_edges, lengths, apps, languages, made }, { all, source }, raw] = await Promise.all([overview(), recordings(), data('pipeline.json')])
  const more = raw.sources.filter(x => !x.here).sort((a, b) => b.done - a.done || b.hours - a.hours), whose = x => /script/i.test(x.who) && !/people/i.test(x.who) ? 'script' : /agent/i.test(x.who) ? 'agent' : 'people', n = v => v >= 10 ? fmt(v) : v.toFixed(1), kept = id => h('a.link', { href: '#/pipeline/' + id }, 'What we kept')
  const touch = matchMedia('(pointer: coarse)').matches
  const kpi = (t, v, sub) => h('div', {}, h('dt', {}, t), h('dd', {}, v, sub && h('small', {}, sub)))
  const by = Object.fromEntries(KINDS.map(([k]) => [k, sources.filter(s => s.who === k).reduce((a, s) => a + s.here.hours, 0)])), sum = total.hours
  const split = h('div.split', { role: 'img', 'aria-label': KINDS.map(([k, t]) => `${t} ${pct(by[k] / sum)}`).join(', ') }, KINDS.map(([k, t, c]) => h('span', { style: { flex: `${by[k] / sum} 1 0`, background: c, color: '#fff' }, onpointermove: e => tip(e, pct(by[k] / sum), t, hours(by[k]) + ' hours'), onpointerleave: untip }, by[k] / sum > .055 ? pct(by[k] / sum) : '')))
  // A few to start with: one from each source.
  const first = [], seen = new Set(); for (const r of ordered(all.filter(r => r.ticks >= 60))) if (!seen.has(r.source)) { seen.add(r.source); first.push(r) }
  const lang = new Intl.DisplayNames('en', { type: 'language' }), link = (t, u) => h('a.link', { href: u, target: '_blank', rel: 'noopener' }, t)
  box.append(
    h('div.title', {}, h('h1', {}, 'Dataset'), h('p', {}, 'This is the data we are training OpenSkydive on right now. It is a living work in progress: new trajectories come in every few hours, and not all of them are right yet.'), h('p.what', {}, 'In each one, someone says what to do and it gets done on the screen. The voice, the picture and every key and mouse movement are on one clock.'), h('img', { src: '/assets/disks.webp', alt: '' })),
    h('section.help', {}, h('h2', {}, 'Help us make it better'), h('div.ways', {},
      h('button.card', { type: 'button', onclick: () => random() }, h('kbd', {}, 'R'), h('b', {}, 'Watch a random one'), h('span', {}, touch ? 'Tap Random at the top, as often as you like.' : 'Press R anywhere, as often as you like.')),
      h('button.card', { type: 'button', onclick: () => random() }, h('kbd', {}, 'C'), h('b', {}, 'Mark what should change'), h('span', {}, touch ? 'While watching, tap Draw a box and mark it. Then tell us what is wrong.' : 'While watching, press C and draw a box around it. Then tell us what is wrong.')),
      h('a.card', { href: '#/pipeline' }, h('kbd', { 'aria-hidden': 'true' }, '→'), h('b', {}, 'See the whole pipeline'), h('span', {}, 'Every source we started from, what we kept, what we left out, and what we did to it.')))),
    h('dl.kpis', {}, kpi('Trajectories', fmt(total.recordings), `from ${sources.length} sources`), kpi('Hours', hours(total.hours), `${(total.hours * .018).toFixed(1)} million steps`), kpi('Requests', fmt(total.asks), `in ${total.voices} synthetic voices`), kpi('Programs and websites', fmt(total.apps), `and ${total.games} games`)),
    h('section', {}, h('h2', {}, 'Watch one'), h('p.lead', {}, 'One from each source.'), h('div.grid.first', { style: { marginTop: '16px' } }, first.map(r => card(r, source[r.source])))),
    h('section', {}, h('h2', {}, 'Who did the work'), h('div.card', { style: { marginTop: '14px' } }, legend(KINDS.map(([, t, c]) => [t, c])), split)),
    h('section', {}, h('h2', {}, 'Sources'), h('p.lead', {}, 'What was recorded, and what we added. The requests are written by a language model and spoken by synthetic voices in all but ColdTensor’s, which came with its own. ', h('a.link', { href: '#/pipeline' }, 'See the pipeline'), ' for what we kept of each source, what we left out and why.'),
      h('div.scroll', { style: { marginTop: '12px' } }, h('table.sources.made', {}, h('thead', {}, h('tr', {}, ['Source', 'Hours', 'Trajectories', 'Recorded', 'Added by us', 'Licence'].map((t, i) => h(i === 2 ? 'th.r' : 'th', {}, t)))), h('tbody', {}, [...sources].sort((a, b) => b.here.hours - a.here.hours).map(s => h('tr', { onclick: e => { if (!e.target.closest('a')) location.hash = '#/browse?source=' + s.id } },
        h('td', {}, h('i.sw', { style: { background: KINDS.find(k => k[0] === s.who)[2] }, title: WHO[s.who] }), h('a', { href: '#/browse?source=' + s.id }, s.name), h('small', {}, s.about, ' ', kept(s.id), s.link && [' · ', link('Original', s.link)])), h('td.num', {}, hours(s.here.hours)), h('td.r', {}, fmt(s.here.recordings)), h('td.dim', {}, s.real), h('td.dim', {}, s.ours), h('td', {}, s.licence, s.note && h('small', {}, s.note)))), more.map(x => h('tr', { 'data-more': x.id, onclick: e => { if (!e.target.closest('a')) location.hash = '#/pipeline/' + x.id } },
        h('td', {}, h('i.sw', { style: { background: KINDS.find(k => k[0] === whose(x))[2] }, title: WHO[whose(x)] }), h('a', { href: '#/pipeline/' + x.id }, x.name), h('small', {}, x.way, ' ', kept(x.id), x.link && [' · ', link('Original', x.link)])), h('td.num', {}, '–'), h('td.r', {}, '–'), h('td.dim', {}, x.has), h('td.dim', {}, x.done > 0 ? `${n(x.done)} hours finished, not on this site yet` : `Nothing finished yet. ${x.about ? 'About ' : ''}${n(x.hours)} hours in the source`), h('td', {}, x.licence))))))),
    h('section', {}, h('h2', {}, 'Good to know'), h('ul.known', {},
      h('li', {}, h('b', {}, 'Not every movement is recorded.'), ' Where a source did not save it, the path of the mouse is worked out from the video or made by a model. The table says which.'),
      h('li', {}, h('b', {}, 'Checked by programs, not by people.'), ' Most have not been watched by anybody. That is why your comments help.'),
      h('li', {}, h('b', {}, 'Public test tasks are left out.'), ' We compared every task with the ones in OSWorld, WindowsAgentArena, macOSWorld, WebVoyager, WebArena and Mind2Web, and left out what comes near.'),
      h('li', {}, h('b', {}, 'The people are in public datasets.'), ' Recordings where we found a password, or an email address in the text, are left out. If you are in one and want it gone, ', link('tell us on Discord', 'https://discord.gg/c8BhwSZxCK'), '.'))),
    h('section', {}, h('h2', {}, 'Inside them'), h('div.charts.three', {},
      chart('How long they are', 'Trajectories by length.', columns(bins(length_edges), lengths, 'trajectories', undefined, 'Seconds'), ['Seconds', 'Trajectories'], bins(length_edges).map((b, i) => [b, fmt(lengths[i])])),
      chart('Most used programs, websites and games', 'By number of trajectories.', bars(apps.slice(0, 12).map(([name, value]) => ({ name, value, label: fmt(value), lines: ['trajectories'] }))), ['Name', 'Trajectories'], apps.map(([a, n]) => [a, fmt(n)])),
      chart('Languages', 'What the requests are spoken in.', bars(languages.map(([l, value]) => ({ name: lang.of(l), value, label: fmt(value), lines: ['trajectories'] }))), ['Language', 'Trajectories'], languages.map(([l, n]) => [lang.of(l), fmt(n)])))),
    h('footer.foot', {}, h('a.lab', { href: 'https://approximatelabs.com/' }, 'Approximate Labs'), h('div', {}, [['How it works', '/how-it-works/'], ['Ecosystem', '/ecosystem/'], ['Benchmarks', '/benchmarks/'], ['Research', '/research/'], ['Discord', 'https://discord.gg/c8BhwSZxCK']].map(([t, u]) => h('a', { href: u }, t)))))
}
