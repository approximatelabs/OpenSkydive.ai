import { $, h, untip, toast } from './util.js'
import { mount, enter } from './overlay.js'
import { random, inList } from './browse.js'
const pages = { '': () => import('./overview.js'), browse: () => import('./browse.js'), r: () => import('./player.js'), format: () => import('./format.js'), pipeline: () => import('./pipeline.js'), team: () => import('./join.js') }
const nav = { '': 'overview', r: 'browse' }
let leave, turn = 0
async function route() {
  const mine = ++turn; const [path, query] = location.hash.replace(/^#\/?/, '').split('?'); const [page, ...rest] = path.split('/').map(decodeURIComponent); const main = $('#main')
  for (const a of document.querySelectorAll('[data-nav]')) a.dataset.nav === (nav[page] || page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')
  untip()
  try {
    const mod = await (pages[page] || pages[''])(); if (mine !== turn) return
    const box = h('div'); const out = await mod.default(box, rest, new URLSearchParams(query)); if (mine !== turn) { out?.(); return }
    leave?.(); main.replaceChildren(box); main.dataset.at = location.hash; leave = out; out?.shown?.(); enter(out?.page); scrollTo(0, 0); label()
  } catch (e) {
    if (mine !== turn) return; leave?.(); leave = null; enter()
    main.replaceChildren(h('div.empty', {}, h('h1', {}, e.status === 404 ? 'Not found' : 'Could not open this page'), h('p', { style: { marginTop: '8px' } }, e.message), h('p', { style: { marginTop: '16px' } }, h('a.link', { href: '#/browse' }, 'All trajectories')))); console.error(e)
  }
}
// Its label says when it stays inside a filtered list.
const dice = $('#random'), label = () => { $('span', dice).textContent = inList() ? 'Random in this list' : 'Random' }
const roll = () => random().catch(e => toast(e.message))
dice.addEventListener('click', e => { if (e.detail) dice.blur(); roll() }); addEventListener('listed', label)
addEventListener('keydown', e => { if (e.key.toLowerCase() !== 'r' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select,dialog')) return; e.preventDefault(); roll() })
addEventListener('hashchange', route); mount()
$('.skip').addEventListener('click', e => { e.preventDefault(); $('#main').focus() })
route()
