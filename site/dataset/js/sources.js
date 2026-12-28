import { h, s, fill, fmt, pct, tip, untip } from './util.js'
// From source to trajectory: every source on the left, how complete its trajectories are on the right. The height of a band is its hours.
export const COLOR = { many: 'var(--l-many)', one: 'var(--l-one)', old: 'var(--l-old)', wait: 'var(--l-wait)', stuck: 'var(--l-stuck)', lost: 'var(--l-lost)', sealed: 'var(--l-sealed)', raw: 'var(--l-raw)' }, DONE = ['many', 'one', 'old']
export const hrs = v => v >= 100 ? fmt(Math.round(v)) : v >= 9.95 ? String(Math.round(v)) : v >= .05 ? String(+v.toFixed(1)) : v > 0 ? '0.1' : '0'
const sum = (a, f = x => x) => a.reduce((t, x) => t + (f(x) || 0), 0), about = x => (x.about ? '~' : '') + hrs(x.hours)
const watch = (el, make) => { let w = 0; new ResizeObserver(() => requestAnimationFrame(() => { const n = Math.floor(el.clientWidth); if (n && Math.abs(n - w) > 1) { w = n; el.replaceChildren(make(Math.max(n, 760))) } })).observe(el); return el }

function sankey(d, list, pick) {
  const levels = d.levels.filter(l => list.some(x => x.levels[l.id])), groups = [...new Set(list.map(x => x.group))], total = sum(list, x => x.hours), into = Object.fromEntries(levels.map(l => [l.id, sum(list, x => x.levels[l.id])]))
  return W => {
    const gap = 8, slot = 36, bar = 11, L = 252, R = Math.min(320, W * .34), scale = 560 / total, at = {}, heads = []; let y = 2
    for (const g of groups) { const xs = list.filter(x => x.group === g); heads.push(s('text', { x: L + bar, y: y + 15, 'text-anchor': 'end', class: 'group' }, `${g}, ${hrs(sum(xs, x => x.hours))} h`)); y += 26; for (const x of xs) { const v = Math.max(2, x.hours * scale), room = Math.max(v, slot); at[x.id] = { x: L, y: y + (room - v) / 2, h: v, src: x }; y += room + gap } y += 12 }
    let tall = y; y = 28; heads.push(s('text', { x: W - R - bar, y: 17, class: 'group' }, 'Where it is now'))
    for (const l of levels) { const v = Math.max(2, into[l.id] * scale), room = Math.max(v, slot); at[l.id] = { x: W - R - bar, y: y + (room - v) / 2, h: v, level: l }; y += room + gap } tall = Math.max(tall, y)
    const from = {}, to = {}, bands = levels.flatMap(l => list.filter(x => x.levels[l.id]).map(x => { const v = x.levels[l.id], A = at[x.id], B = at[l.id], t = Math.max(1, v * scale), y0 = A.y + (from[x.id] || 0), y1 = B.y + (to[l.id] || 0), x0 = L + bar, x1 = B.x, m = (x0 + x1) / 2; from[x.id] = (from[x.id] || 0) + v * scale; to[l.id] = (to[l.id] || 0) + v * scale
      return s('path', { d: `M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}V${y1 + t}C${m} ${y1 + t} ${m} ${y0 + t} ${x0} ${y0 + t}Z`, class: 'band', style: { fill: COLOR[l.id], opacity: DONE.includes(l.id) ? .8 : .5 }, onpointermove: e => tip(e, `${hrs(v)} hours`, `${x.name} → ${l.name}`, `${pct(v / x.hours)} of this source`), onpointerleave: untip }) }))
    const nodes = Object.entries(at).map(([id, q]) => { const y = q.y + q.h / 2, x = q.src, over = x ? e => tip(e, x.name, `${x.who}. ${x.has}.`, `${about(x)} hours, ${hrs(x.done)} finished`) : e => tip(e, q.level.name, q.level.say), go = () => x && pick(x.id)
      return s('g', { class: 'node' + (x ? ' can' : ''), 'data-id': id, onpointermove: over, onpointerleave: untip, ...(x && { tabindex: 0, role: 'button', 'aria-label': `${x.name}, ${about(x)} hours, ${hrs(x.done)} finished. Open its page`, onclick: go, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } }) },
        s('rect', { x: x ? 0 : q.x, y: y - 18, width: x ? L + bar : R + bar, height: 36, fill: 'transparent' }), s('rect', { x: q.x, y: q.y, width: bar, height: q.h, rx: 2, class: 'post', style: x ? null : { fill: COLOR[id] } }),
        x ? [s('text', { x: L - 10, y: y - 1, 'text-anchor': 'end', class: 'strong' }, x.name), s('text', { x: L - 10, y: y + 15, 'text-anchor': 'end' }, `${about(x)} h, ${x.done > 0 ? hrs(x.done) + ' finished' : 'none finished'}`)]
          : s('foreignObject', { x: q.x + bar + 10, y: y - 19, width: R - 12, height: 42 }, h('div.end' + (DONE.includes(id) ? '.good' : ''), {}, h('span', {}, q.level.name), h('small', {}, `${hrs(into[id])} h, ${pct(into[id] / total)}`)))) })
    return s('svg', { width: W, height: tall + 2, role: 'group', 'aria-label': 'From source to trajectory, in hours' }, heads, bands, nodes)
  }
}
const cell = v => h('td.has', {}, v == null ? '–' : [h('i', { style: { '--v': v } }), h('span.num', {}, pct(v))])
function table(d, list) {
  const strip = x => h('div.strip2', { role: 'img', 'aria-label': d.levels.filter(l => x.levels[l.id]).map(l => `${l.name} ${hrs(x.levels[l.id])} hours`).join(', ') }, d.levels.filter(l => x.levels[l.id] / x.hours > .002).map(l => h('i', { style: { flex: x.levels[l.id], background: COLOR[l.id] } })))
  const go = x => e => { if (!e.target.closest('a') && !String(getSelection())) location.hash = '#/pipeline/' + x.id }, site = x => x.here ? h('a.link', { href: '#/browse?source=' + x.id }, fmt(x.here.recordings)) : h('span.quiet', {}, x.done > 0 ? 'Not yet' : '–'), why = x => { const w = x.stop?.[0]; return w ? [w.reason, h('small', {}, `${w.about ? '~' : ''}${hrs(w.hours)} h`)] : x.levels.raw > 0 ? ['Not started', h('small', {}, `${hrs(x.levels.raw)} h`)] : '–' }
  const row = x => h('tr.can', { 'data-source': x.id, onclick: go(x) }, h('th', { scope: 'row' }, h('a.link', { href: '#/pipeline/' + x.id }, x.name), h('small', {}, x.who, x.licence && ', ' + x.licence)), h('td', {}, x.has), h('td.num', {}, x.n ? fmt(x.n) : '–'), h('td.num', {}, about(x)), h('td.done', {}, h('p', {}, h('b', {}, hrs(x.done), x.done > 0 && ' h'), x.done > 0 && h('small', {}, pct(x.done / x.hours))), strip(x)),
    cell(x.props?.real), cell(x.props?.voice), cell(x.props?.several), cell(x.props?.fresh), cell(x.props?.drawing), h('td.num', {}, site(x)), h('td.way', {}, why(x)))
  return h('div.scroll', {}, h('table.matrix', {}, h('thead', {}, h('tr', {}, h('th', { colSpan: 4 }, 'The source'), h('th', {}, 'Finished'), h('th', { colSpan: 5 }, 'Of the finished hours, how many have'), h('th', { colSpan: 2 }, '')),
    h('tr', {}, ['Name', 'Comes with', 'Recordings', 'Hours', '', 'Real apps', 'Voice', 'Several requests', 'Up to date', 'Drawing', 'To watch here', 'What is missing most'].map((t, i) => h('th' + (i > 1 && i < 4 || i === 10 ? '.num' : ''), { scope: 'col' }, t)))), h('tbody', {}, list.map(row))))
}
// What did not make it, the most hours first.
function piles(d) {
  const list = d.todo, most = list[0].hours, tint = { refused: 'lost', new: 'raw', aside: 'sealed' }, name = Object.fromEntries(d.levels.map(l => [l.id, l.name]))
  return h('section', { 'data-part': 'todo' }, h('h2', {}, 'What is not in, and why'), h('p.lead', {}, 'The biggest parts, by hours.'),
    h('div.scroll', {}, h('table.piles', {}, h('thead', {}, h('tr', {}, ['Hours', 'Source', 'Why', ''].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, list.map(x => { const l = tint[x.state] || x.state; return h('tr', {}, h('td.size', {}, h('b.num', {}, (x.about ? '~' : '') + hrs(x.hours)), h('span.meter', {}, h('i', { style: { width: Math.max(.6, x.hours / most * 100) + '%', background: COLOR[l] } }))),
      h('td', {}, x.source ? h('a.link', { href: '#/pipeline/' + x.source }, x.name) : x.name, x.n > 0 && h('small', {}, fmt(x.n) + ' recordings')), h('td', {}, x.reason), h('td.quiet', {}, name[l])) })))))
}
// What we do to every recording, in order, and with what.
const DO = [
  ['Take the source', 'A public dataset at a fixed version, a task we wrote, or something sent in by the community. Tasks that come near a public test are left out.', ''],
  ['Make a recording of it', 'The original video is cut to the clear parts. If a source has only steps, we do them again on a fresh desktop. If it has only screenshots, we build the seconds in between.', 'A mouse model for the paths no source has'],
  ['Check the recording', 'Is the picture there, can the pointer be seen, is any key lost, does something happen after the input?', ''],
  ['Write the words', 'A model looks at what happens and writes what a person would say for it. A second pass checks that words and work fit.', 'Qwen4-35B-A3B'],
  ['Speak them', 'One voice for each trajectory. All voices are made up from descriptions, none is a copy of a real person.', 'VoxCPM2'],
  ['Join voice and work', 'The first request is said over a still picture. Later ones come just before what they ask for. Sound, picture and input move together.', ''],
  ['Check everything', 'All four streams once more, on one clock. What fails is left out, with the reason written down.', '']]
const process = () => h('section', { 'data-part': 'process' }, h('h2', {}, 'What we do to a recording'), h('div.scroll', {}, h('table.does', {}, h('thead', {}, h('tr', {}, ['', 'Process', 'What happens', 'Made with'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, DO.map(([a, b, c], i) => h('tr', {}, h('td.num', {}, i + 1), h('th', { scope: 'row' }, a), h('td', {}, b), h('td', {}, c || h('span.quiet', {}, 'Our own programs'))))))), h('p.quiet.foot', {}, 'Every trajectory shows its own history: which of these it went through, with version and result. The 20-second clips come from our first pipeline, which had fewer steps.'))
export function sourcesView(d, start, change) {
  let tab = start === 'games' ? 'games' : 'use'; const chart = h('div.flow-chart', { 'data-part': 'flow' }), under = h('div'), lead = h('div'), tabs = h('div.tabs.wide', { role: 'tablist', 'aria-label': 'Kind' })
  const of = t => d.sources.filter(x => x.tab === t), done = (f) => sum(d.sources.filter(f), x => x.done), ours = done(x => x.group === 'Made by us')
  const pick = id => { location.hash = '#/pipeline/' + id }
  function paint() {
    const list = of(tab), pub = list.filter(x => x.group !== 'Made by us'), held = sum(pub, x => x.hours), got = sum(pub, x => x.done)
    fill(tabs, [['use', 'Computer use'], ['games', 'Games']].map(([k, t]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; paint(); change?.(k) } }, t)))
    fill(lead, h('p.lead', {}, tab === 'use' ? `Public datasets hold about ${fmt(Math.round(held / 50) * 50)} hours of computer use that we can work with. ${hrs(got)} hours of trajectories came out so far, and ${hrs(ours)} more from tasks we made ourselves.`
      : `About ${fmt(Math.round(held / 50) * 50)} hours of people and agents playing games. ${hrs(got)} hours of trajectories came out so far. Computer use comes first.`))
    const box = h('div'); fill(chart, watch(box, sankey(d, list, pick)))
    fill(under, h('dl.levels', {}, d.levels.filter(l => list.some(x => x.levels[l.id])).map(l => h('div', {}, h('dt', {}, h('i', { style: { background: COLOR[l.id] } }), l.name), h('dd', {}, l.say)))), process(), h('h2.gap', {}, 'Every source'), h('p.lead', {}, 'Open one to follow it step by step, with every reason something was left out.'), table(d, list),
      tab === 'use' && piles(d), h('h2.gap', {}, 'Datasets we have and do not use'), h('ul.aside', {}, [...d.aside[tab], ...(tab === 'use' ? d.aside.drawing : [])].map(([a, b, c]) => h('li', {}, h('b', {}, a), h('span.num', {}, b), h('span', {}, c)))), h('p.quiet.foot', {}, `${tab === 'games' ? 'Games are counted in hours and clips.' : fmt(d.counted) + ' raw recordings, each counted at exactly one place. "~" marks hours worked out from the number of actions, because the source has no clock.'} Counted on ${new Date(d.at * 1000).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}.`))
  }
  paint(); return h('div', { 'data-part': 'sources' }, tabs, lead, chart, under)
}
