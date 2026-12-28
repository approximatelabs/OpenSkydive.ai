import { h, s, tip, untip, fmt, pct } from './util.js'
const watch = (el, make) => { let w = 0; const ro = new ResizeObserver(() => requestAnimationFrame(() => { const n = Math.floor(el.clientWidth); if (n && Math.abs(n - w) > 1) { w = n; el.replaceChildren(make(n)) } })); ro.observe(el); return el }
const hit = (lead, ...l) => ({ tabindex: 0, 'data-hit': '', role: 'img', 'aria-label': [lead, ...l.filter(x => typeof x === 'string')].join(', '), onpointermove: e => tip(e, lead, ...l), onpointerleave: untip, onfocus: e => tip(e, lead, ...l), onblur: untip })
export function card(title, about, chart, head, rows, wide) {
  const table = h('div.scroll', { hidden: true }, h('table', {}, h('thead', {}, h('tr', {}, head.map((t, i) => h(i ? 'th.r' : 'th', {}, t)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map((v, i) => h(i ? 'td.r' : 'td', {}, v)))))))
  const flip = h('button.flip', { 'aria-pressed': 'false', onclick: () => { table.hidden = !table.hidden; chart.hidden = !table.hidden; flip.textContent = table.hidden ? 'Table' : 'Chart'; flip.setAttribute('aria-pressed', !table.hidden) } }, 'Table')
  return h('div.card' + (wide ? '.wide' : ''), {}, h('header', {}, h('div', {}, h('h3', {}, title), about && h('p', {}, about)), flip), chart, table)
}
export const legend = items => h('div.legend', {}, items.map(([t, c]) => h('span', {}, h('i', { style: { background: c } }), t)))
const fit = (t, w) => { const n = Math.floor((w - 12) / 6.3); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t }
const end = (x, y, w, hh, r = 4) => { r = Math.min(r, w / 2, hh / 2); return `M${x} ${y}h${w - r}a${r} ${r} 0 0 1 ${r} ${r}v${hh - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${r - w}z` }
const cap = (x, y, w, hh, r = 4) => { r = Math.min(r, w / 2, hh); return `M${x} ${y + hh}v${r - hh}a${r} ${r} 0 0 1 ${r} ${-r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${hh - r}z` }
export const nice = m => { const p = 10 ** Math.floor(Math.log10(m || 1)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(v => v >= m / 4) }
const num = v => v < 100 && v % 1 ? v.toFixed(1) : fmt(v)
const short = v => v < 100 && v % 1 ? v.toFixed(1) : v >= 1e6 ? +(v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? +(v / 1e3).toFixed(1) + 'K' : fmt(v)
// Ranked horizontal bars. rows: {name, value, label, lines}
export const bars = (rows, color = 'var(--key)') => watch(h('div'), W => {
  const left = Math.min(190, W * .42), H = 30, max = Math.max(...rows.map(r => r.value), 1e-9), w = W - left - 74
  return s('svg', { width: W, height: rows.length * H + 4 }, s('line', { x1: left, x2: left, y1: 0, y2: rows.length * H, class: 'axis' }), rows.map((r, i) => s('g', hit(r.label, r.name, ...(r.lines || [])), s('rect', { x: 0, y: i * H, width: W, height: H, fill: 'transparent' }), s('text', { x: left - 10, y: i * H + H / 2 + 4.5, 'text-anchor': 'end' }, fit(r.name, left)), r.value > 0 && s('path', { class: 'lift', d: end(left, i * H + 7, Math.max(2, r.value / max * w), 16), fill: color }), s('text', { class: 'strong', x: left + r.value / max * w + 8, y: i * H + H / 2 + 4.5 }, r.label))))
})
// Shares of a whole per row. parts: [name,color]; rows: {name, values}
export const shares = (rows, parts) => h('div', {}, legend(parts), watch(h('div'), W => {
  const left = Math.min(190, W * .42), H = 28, w = W - left - 2
  return s('svg', { width: W, height: rows.length * H + 24 }, [0, .25, .5, .75, 1].map(v => s('g', {}, s('line', { x1: left + v * w, x2: left + v * w, y1: 0, y2: rows.length * H, class: v ? 'grid' : 'axis' }), s('text', { x: left + v * w, y: rows.length * H + 18, 'text-anchor': v === 1 ? 'end' : v ? 'middle' : 'start' }, v * 100 + '%'))), rows.map((r, i) => { const sum = r.values.reduce((a, b) => a + b, 0) || 1; let x = left; const last = r.values.findLastIndex(v => v > 0)
    return s('g', {}, s('text', { x: left - 10, y: i * H + H / 2 + 4.5, 'text-anchor': 'end' }, fit(r.name, left)), r.values.map((v, j) => { if (!v) return null; const ww = v / sum * w, g = s('g', hit(pct(v / sum), `${parts[j][0]}, ${r.name}`, fmt(v) + ' ' + (r.unit || 'steps')), s('rect', { x, y: i * H, width: Math.max(3, ww), height: H, fill: 'transparent' }), s(j === last ? 'path' : 'rect', { class: 'lift', fill: parts[j][1], ...(j === last ? { d: end(x, i * H + 6, Math.max(1.5, ww), 16) } : { x, y: i * H + 6, width: Math.max(1, ww - 2), height: 16 }) })); x += ww; return g })) }))
}))
// Columns over ordered bins
export const columns = (labels, values, unit, color = 'var(--key)', what = '') => watch(h('div'), W => {
  const H = 210, left = 44, top = 14, max = Math.max(...values, 1), step = nice(max), y = v => top + H - v / (Math.ceil(max / step) * step) * H, bw = (W - left) / values.length, sum = values.reduce((a, b) => a + b, 0) || 1, big = values.indexOf(max), tilt = bw < 44
  return s('svg', { width: W, height: H + top + 44 }, Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step).map(v => s('g', {}, s('line', { x1: left, x2: W, y1: y(v), y2: y(v), class: v ? 'grid' : 'axis' }), s('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, short(v)))), values.map((v, i) => s('g', hit(num(v) + ' ' + unit, labels[i], pct(v / sum) + ' of all'), s('rect', { x: left + i * bw, y: top, width: bw, height: H, fill: 'transparent' }), v > 0 && s('path', { class: 'lift', fill: color, d: cap(left + i * bw + Math.max(1, (bw - 24) / 2), y(v), Math.min(24, bw - 2), Math.max(1, top + H - y(v))) }), i === big && s('text', { class: 'strong', x: left + (i + .5) * bw, y: y(v) - 5, 'text-anchor': 'middle' }, short(v)), (!tilt || i % 2 === 0) && s('text', { x: left + (i + .5) * bw, y: H + top + 18, 'text-anchor': 'middle' }, labels[i]))), what && s('text', { x: left + (W - left) / 2, y: H + top + 39, 'text-anchor': 'middle' }, what))
})
// Where clicks land, 32 by 18. One hue, darker means more.
export const heatmap = grid => watch(h('div'), W => {
  const w = W / 32, max = Math.max(...grid, 1), sum = grid.reduce((a, b) => a + b, 0) || 1, ramp = ['#eff1f7', '#d3ddfc', '#a9bbf8', '#7b95f4', '#4a6ef0', '#1f47ea', '#0a2aa6'], tone = v => v ? ramp[Math.min(6, 1 + Math.floor(Math.sqrt(v / max) * 5.99))] : ramp[0]
  return h('div', {}, s('svg', { width: W, height: w * 18, role: 'img', 'aria-label': 'Click positions on the screen', onpointerleave: untip }, grid.map((v, i) => s('rect', { x: (i % 32) * w + .5, y: Math.floor(i / 32) * w + .5, width: w - 1, height: w - 1, rx: 1.5, fill: tone(v), onpointermove: e => tip(e, fmt(v) + (v === 1 ? ' click' : ' clicks'), pct(v / sum) + ' of clicks') }))), h('div.legend', { style: { margin: '10px 0 0', alignItems: 'center' } }, h('span', {}, 'None'), h('span', { style: { display: 'flex', gap: '2px' } }, ramp.map(c => h('i', { style: { background: c, margin: 0, width: '20px' } }))), h('span', {}, `${fmt(max)} in one cell`)))
})
