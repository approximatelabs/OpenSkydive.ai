import { get } from './util.js'
import { FILES } from './config.js'
let list, stats, text
// Every update is a new folder, and now.json names the present one.
const root = get(`${FILES}/data/now.json?${Math.floor(Date.now() / 6e4)}`).then(x => `${FILES}/data/${x.at}/`)
export const data = name => root.then(r => get(r + name))
export const WHO = { people: 'Done by a person', agent: 'Done by an AI agent', script: 'Done by a script' }
// One object per recording, built from the column file.
export function recordings() {
  return list ??= Promise.all([data('list.json'), overview()]).then(([d, o]) => {
    const c = d.col, src = Object.fromEntries(o.sources.map(x => [x.id, x]))
    const all = c.id.map((id, i) => ({ i, id, title: d.named?.[i] || c.title[i] || '', v: c.v[i], source: d.sources[c.s[i]], dir: 'made', app: d.apps[c.a[i]], ticks: c.n[i], asks: c.q[i], follow: c.fu[i], click: c.c[i], right: c.rc[i], key: c.k[i], scroll: c.sc[i], active: c.act[i], still: c.p?.[i], language: d.languages[c.l[i]] }))
    return { all, by: new Map(all.map(r => [r.id, r])), source: src }
  })
}
export const overview = () => stats ??= data('stats.json')
export const words = () => text ??= Promise.all([data('text.json'), recordings()]).then(([a, { all }]) => { for (const r of all) r.title ||= cut(a[r.i].split('\n')[0]); return a.map(t => t.toLowerCase()) })
export const cut = t => (t = t.replace(/\s+/g, ' ').trim()).length < 130 ? t : t.slice(0, 127).trimEnd() + '…'
export const media = (r, ext) => `${FILES}/media/made/${r.id}.${ext}${r.v ? '?v=' + r.v : ''}`
export const record = r => get(`${FILES}/record/${r.dir}/${r.id}.json`)
// How it was made.
export const stage = async r => get(`${FILES}/stage/${r.dir}/${r.id}.json`).catch(() => null)
