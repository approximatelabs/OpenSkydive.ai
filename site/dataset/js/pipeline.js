import { h, fill } from './util.js'
import { data } from './data.js'
import { sourcesView } from './sources.js'
// From source to trajectory. #/pipeline and #/pipeline/games show all sources, #/pipeline/procua shows one.
export default async function (box, [first]) {
  const d = await data('pipeline.json'); if (d.sources.some(x => x.id === first)) return (await import('./source.js')).default(box, first)
  document.title = 'Pipeline | OpenSkydive'
  fill(box, h('h1', {}, 'From source to trajectory'), sourcesView(d, first, k => history.replaceState(null, '', '#/pipeline' + (k === 'games' ? '/games' : ''))))
}
