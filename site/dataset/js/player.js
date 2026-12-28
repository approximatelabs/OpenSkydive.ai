import { h, $, fill, clock, fmt, size, plural, toast, untip, store, s as draw } from './util.js'
import { recordings, record, stage as stageFile, media } from './data.js'
import { queue, matches, ordered } from './browse.js'
import { timeline, NAMES } from './timeline.js'
import { inputs } from './input.js'
import { history, graph } from './history.js'
import { film } from './film.js'
import { FILES, save } from './config.js'
import { moved } from './overlay.js'
import { WHO, cut } from './data.js'
const icon = { play: 'M4 2.5v11l9-5.5z', pause: 'M4 2.5h3v11H4zM9 2.5h3v11H9z', back: 'M11 3 5 8l6 5zM3 3h1.6v10H3z', next: 'M5 3l6 5-6 5zM11.4 3H13v10h-1.6z' }
const svg = d => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('viewBox', '0 0 16 16'); e.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(e.namespaceURI, 'path'); p.setAttribute('d', d); e.append(p); return e }
const kindName = { command: 'Request', followup: 'Follow-up', stop: 'Stop', resume: 'Go on', correction: 'Correction', request: 'Request', next: 'Next step', reaction: 'Reaction', question: 'Question', chat: 'Remark', continue: 'Go on', pause: 'Pause', idle: 'Not for the computer' }
let last = null // the process picked on the previous recording, kept while going through a list
export default async function (box, [id, start]) {
  const { all, by, source } = await recordings(), r = by.get(id); if (!r) throw Object.assign(Error('No trajectory has the ID ' + id), { status: 404 })
  const [rec, st] = await Promise.all([record(r), stageFile(r)]), src = source[r.source], T = rec.count.ticks, [W, H] = rec.size, i = rec.info
  let tick = -1, dead = false, as = null; const inp = inputs(rec)
  r.title ||= cut(rec.asks[0]?.[2] || ''); document.title = (r.title || id) + ' | OpenSkydive'

  // ---- video. Each frame is one step, so frame n is shown for the 200 ms after step n begins.
  const films = [['av1', 'AV1', 'av01.0.08M.08, opus'], ['hevc', 'HEVC', 'hvc1.1.6.L120.90, mp4a.40.2'], ['h264', 'H.264', 'avc1.640028, mp4a.40.2']].filter(([k]) => rec.bytes[k]), files = () => films.map(([k, , c]) => h('source', { src: media(r, k + '.mp4'), type: `video/mp4; codecs="${c}"` }))
  const video = h('video', { playsInline: true, preload: 'auto', poster: media(r, 'webp'), 'aria-label': 'Screen recording' }, files()); video.playbackRate = store.get('rate', 1); video.addEventListener('loadeddata', () => video.removeAttribute('poster'), { once: true })
  const over = h('div.over'), wall = h('div.wall', { hidden: true }, h('p', {}, 'This browser cannot play AV1 video.', h('br'), 'Current Chrome, Edge and Firefox can. You can also download it under Files.'))
  // What the model draws is its own answer, so it is on the picture as long as it was on the screen. Nothing else is ever drawn there.
  const strokes = rec.input?.ink || [], ink = draw('svg', { class: 'ink', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', hidden: !strokes.length || !store.get('ink', true) }); let inked = ''
  const paintInk = () => { const now = strokes.filter(m => m[0] < tick + 1 && m[1] > tick), key = now.map(m => m[0]).join(); if (key === inked) return; inked = key
    fill(ink, now.flatMap(([, , p, words]) => { const xy = []; for (let i = 0; i < p.length; i += 2) xy.push(`${(p[i] / 1e4 * W).toFixed(1)},${(p[i + 1] / 1e4 * H).toFixed(1)}`); return [xy.length > 1 && draw('polyline', { points: xy.join(' ') }), words && xy.length && draw('text', { x: xy[0].split(',')[0], y: xy[0].split(',')[1] }, words)] })) }
  const screen = h('div.screen', { 'data-part': 'picture', style: { aspectRatio: `${W}/${H}`, '--ratio': W / H } }, video, over, ink, wall), frame = h('div.stage', { onclick: () => toggle() }, screen)
  video.lastChild?.addEventListener('error', () => { wall.hidden = false })
  const seek = (t, keep) => { t = Math.max(0, Math.min(T - 1, t)); if (!keep) video.pause(); video.currentTime = (t + .5) / 5; show(t) }
  const toggle = () => { if (video.paused) { if (tick >= T - 1) video.currentTime = 0; video.play().catch(e => { if (e.name !== 'AbortError') toast('Playback did not start') }) } else video.pause() }

  // ---- its history: picking a process shows the four streams as they were right after it
  const pics = film(files(), W / H, () => line.repaint()); pics.ratio = W / H; screen.prepend(pics.el)
  const line = timeline(rec, st, inp, { seek: t => seek(t), film: pics }), actTicks = inp.known ? inp.press.flatMap((p, t) => p.length || inp.extra.some(e => Math.floor(e[0]) === t) || inp.wheel[t] ? t : []) : []
  const chain = history(rec, st, inp, { seek: t => seek(t) }), base = chain.at(-1).id, chart = graph(chain, k => pick(k)), detail = h('div.inside', { 'data-part': 'process' })
  function pick(k, quiet) {
    const s = chain.find(x => x.id === k) || chain.find(x => x.id === base); if (as === s) { if (!quiet) choose('process'); return } as = s; last = k
    const tail = s.id === base ? '' : '-at-' + s.id; screen.dataset.part = 'picture' + tail; now.dataset.part = 'step' + tail; detail.dataset.part = 'process-' + s.id; chart.mark(s.id); line.set(s.show, tail); fill(detail, h('h3', {}, s.name), h('p.quiet', {}, s.by), s.body()); if (!quiet) choose('process'); if (tick >= 0) { paintNow(); paintOver() }
  }
  // ---- this step, stream by stream
  const cell = Object.fromEntries(['text', 'audio', 'screen', 'control'].map(k => [k, h('dd')])), stamp = h('span.num'), orig = h('span.quiet.num'), now = h('section.now', { 'data-part': 'step', 'aria-label': 'This step' }, h('div.row.spread', {}, h('b', {}, 'This step ', stamp), orig), h('dl', {}, Object.entries(cell).map(([k, d]) => [h('dt', {}, NAMES[k]), d])))
  const origin = t => { let n = 0; for (const [k, a, still] of st?.time || []) { if (t < n + k) return still ? null : a + (t - n) * .2; n += k } return null }, hms = v => { const m = Math.floor(v / 60); return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + (v % 60).toFixed(1).padStart(4, '0') }
  function paintNow() { stamp.textContent = `${clock(tick / 5)} to ${clock((tick + 1) / 5)}`; const o = origin(tick); orig.textContent = o == null ? '' : `${hms(o)} in the original`; for (const [k, d] of Object.entries(cell)) d.textContent = line.say(k, tick) }

  // ---- every step as a list, quiet stretches folded
  const rows = []; { let t = 0; const asks = [...rec.asks].sort((a, b) => a[0] - b[0]); let q = 0
    while (t < T) {
      while (q < asks.length && asks[q][0] * 5 < t + 1) rows.push({ t, ask: asks[q++] })
      const quiet = n => !inp.does(n).length, stop = q < asks.length ? Math.max(t + 1, Math.floor(asks[q][0] * 5)) : T
      if (quiet(t)) { let e = t + 1; while (e < T && e < stop && quiet(e)) e++; rows.push({ t, n: e - t }); t = e } else rows.push({ t: t++, n: 1 })
    } }
  let steps, lit
  const list = () => steps ||= h('div', { 'data-part': 'steps' }, h('table.ticks', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Time'), h('th', {}, 'Control'))), h('tbody', {}, rows.map(w => { const { t, ask } = w
    if (ask) return w.el = h('tr.said2', { 'data-t': t, onclick: () => seek(t) }, h('td', {}, (t / 5).toFixed(1)), h('td', { colSpan: 3 }, h('span.quiet', {}, (ask[4] ? ask[4] + ', to someone else' : kindName[ask[3]] || ask[3]) + '  '), ask[2] ? `“${ask[2]}”` : 'Words not saved'))
    return w.el = h('tr', { 'data-t': t, onclick: () => seek(t) }, h('td', {}, (t / 5).toFixed(1)), h('td', {}, inp.does(t).join('. ') || '–')) }))))
  const rowAt = t => { let lo = 0, hi = rows.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; rows[m].t <= t ? lo = m : hi = m - 1 } return rows[lo] }
  function paintRow() { if (tab !== 'steps') return; const el = rowAt(tick).el; if (el === lit) return; lit?.removeAttribute('aria-current'); el.setAttribute('aria-current', 'true'); lit = el; bring(el) }
  const bring = (el, top) => { const p = pane.getBoundingClientRect(), b = el.getBoundingClientRect(); if (b.top < p.top + 20 || b.bottom > p.bottom - 40) pane.scrollTop += b.top - p.top - (top ? 4 : p.height * .3) }

  // ---- facts and files
  const fact = (k, v) => v != null && v !== '' && [h('dt', {}, k), h('dd', {}, v)]
  const one = save
  const details = h('div', { 'data-part': 'files' }, h('h3', {}, 'Download'), h('div.row', {}, films.map(([k, t]) => [k + '.mp4', `Video, ${t}, ${size(rec.bytes[k])}`]).map(([e, t]) => h('a.btn', { href: media(r, e), download: `${id}.${e}`, onclick: one }, t)), h('a.btn', { href: `${FILES}/record/${r.dir}/${id}.json`, download: id + '.json', onclick: one }, 'Trajectory, JSON'), st && h('a.btn', { href: `${FILES}/stage/${r.dir}/${id}.json`, download: id + '.history.json', onclick: one }, 'History, JSON')),
    h('h3', {}, 'Where it is from'), h('dl.facts', {}, fact('Dataset', src.link ? h('a.link', { href: src.link, target: '_blank', rel: 'noopener' }, src.name) : src.name), fact('Who did it', WHO[src.who]), fact('Licence', src.licence), fact('Item', i.original_id || i.sid), fact('App', i.app), fact('Language', i.language), fact('Voice', i.voice && `Synthetic, ${i.voice}`)), h('h3', {}, 'Recorded or made'), h('dl.facts', {}, fact('Recorded', src.real), fact('Made by us', src.ours)),
    rec.checks.length > 0 && [h('h3', {}, 'Outcome checks'), h('dl.facts', { style: { gridTemplateColumns: '1fr auto' } }, rec.checks.map(([k, w, t, ok]) => [h('dt', { style: { overflowWrap: 'anywhere' } }, w || k), h('dd', {}, h('button.link', { type: 'button', onclick: () => seek(t) }, clock(t / 5)), ok ? ' passed' : ' failed')]))])

  // ---- tabs
  let tab = 'process'; const tabs = {}, pane = h('div.pane', { role: 'tabpanel', tabIndex: 0 })
  const choose = k => { if (tab === k && pane.firstChild) return; tab = k; for (const [n, b] of Object.entries(tabs)) b.setAttribute('aria-selected', n === k); pane.replaceChildren({ process: () => detail, steps: list, files: () => details }[k]()); pane.scrollTop = 0; lit?.removeAttribute('aria-current'); lit = null; if (tick >= 0) paintRow() }
  const tabRow = h('div.tabs', { role: 'tablist' }, [['process', 'Process'], ['steps', 'Every step'], ['files', 'Files']].map(([k, t]) => tabs[k] = h('button', { type: 'button', role: 'tab', onclick: () => choose(k) }, t)))

  // ---- playhead
  const time = h('span.time'), playIcon = h('span', { style: { display: 'contents' } }), spoken = h('div.words', { 'data-part': 'words' })
  function paintOver() {
    over.replaceChildren(); if (tick < 0 || !as) return; const v = as.show, said = rec.asks.find(q => tick / 5 >= q[0] - .1 && tick / 5 < q[1]), early = !v.screen ? 'No screen yet. It is recorded later.' : null
    video.muted = v.audio === 'none' || v.audio === 'own' && !!said; screen.classList.toggle('blank', !v.screen); if (early) return void over.append(h('p.early', {}, early)), words(v, said)
    words(v, said)
  }
  function words(v, said) {
    const heard = v.audio === 'voice' || v.text === 'words', ask = heard && (said || rec.asks.find(q => tick / 5 >= q[0] - .2 && tick / 5 < q[1] + .5))
    fill(spoken, h('p', {}, ask ? ask[2] ? `“${ask[2]}”` : 'Speaking, words not saved' : ''))
  }
  function show(t) { if (dead || t === tick) return; tick = t; time.replaceChildren(h('b', {}, clock(t / 5)), ` / ${clock(T / 5)}`); time.dataset.step = t; time.title = `Step ${t} of ${T}`; paintNow(); paintRow(); paintOver(); paintInk(); line.at(t); moved() }
  const sync = () => { if (video.seeking) return; show(Math.max(0, Math.min(T - 1, Math.floor(video.currentTime * 5 + 1e-3)))) }
  const each = (_, m) => { if (dead) return; if (!video.paused) show(Math.max(0, Math.min(T - 1, Math.round(m.mediaTime * 5)))); video.requestVideoFrameCallback(each) }
  video.requestVideoFrameCallback ? video.requestVideoFrameCallback(each) : video.addEventListener('timeupdate', sync); video.addEventListener('ended', () => show(T - 1))
  const face = () => { playIcon.replaceChildren(svg(video.paused ? icon.play : icon.pause)); playButton.setAttribute('aria-label', video.paused ? 'Play' : 'Pause') }; for (const e of ['play', 'pause', 'ended']) video.addEventListener(e, face)
  const jump = d => { const t = d > 0 ? actTicks.find(a => a > tick) : actTicks.findLast(a => a < tick); if (t != null) seek(t) }
  const playButton = h('button.btn', { type: 'button', onclick: toggle, title: 'Space' }, playIcon)
  const ctrl = h('div.ctrl', {}, playButton, h('button.btn', { type: 'button', onclick: () => jump(-1), 'aria-label': 'Previous key or click', title: 'Previous key or click (Shift + ←)' }, svg(icon.back)), h('button.btn', { type: 'button', onclick: () => jump(1), 'aria-label': 'Next key or click', title: 'Next key or click (Shift + →)' }, svg(icon.next)), time,
    h('select', { 'aria-label': 'Speed', onchange: e => { video.playbackRate = +e.target.value; store.set('rate', +e.target.value) } }, [.25, .5, 1, 1.5, 2, 4].map(v => h('option', { value: v, selected: video.playbackRate === v }, v + '×'))), strokes.length > 0 && h('label.drawn', {}, h('input', { type: 'checkbox', checked: store.get('ink', true), onchange: e => { store.set('ink', e.target.checked); ink.toggleAttribute('hidden', !e.target.checked); e.target.blur() } }), 'Show drawing'), spoken)

  // ---- moving between recordings
  const same = { source: r.source }
  if (!queue.ids.length) { const first = matches(all, new URLSearchParams(same), new Map(), source); queue.ids = ordered(first, 'mixed').map(x => x.id); queue.from = '#/browse?' + new URLSearchParams(same) }
  const k = queue.ids.indexOf(id), step = d => { const n = queue.ids[k < 0 ? 0 : (k + d + queue.ids.length) % queue.ids.length]; if (n) location.hash = '#/r/' + n }
  box.append(h('div.crumb', {}, h('span', {}, h('a.link', { href: queue.from }, 'Trajectories'), ' / ', h('a.link', { href: '#/browse?' + new URLSearchParams(same) }, src.name), h('span.quiet', {}, ' / ' + id)), h('div.row', {}, k >= 0 && h('span.quiet.num', {}, `${fmt(k + 1)} of ${fmt(queue.ids.length)}`), h('button.btn', { type: 'button', onclick: () => step(-1), title: 'P' }, 'Previous'), h('button.btn', { type: 'button', onclick: () => step(1), title: 'N' }, 'Next'))),
    h('div.head', {}, h('div', { 'data-part': 'title' }, h('h1', {}, r.title || 'Untitled'), h('p.row.dim', { style: { marginTop: '7px' } }, h('span.tag', { 'data-part': 'kind' }, WHO[src.who]), [src.name, r.app, clock(T / 5), plural(rec.asks.filter(q => !q[4]).length, 'request')].filter(Boolean).join(' · ')))),
    chart.el, h('div.play', {}, h('div', {}, frame, ctrl, line.el), h('aside.side', { 'aria-label': 'Details' }, now, tabRow, pane)))
  function keys(e) {
    if (e.target.closest?.('input,textarea,select,dialog') || e.metaKey || e.ctrlKey || e.altKey) return
    const f = { ' ': toggle, k: toggle, ArrowLeft: () => e.shiftKey ? jump(-1) : seek(tick - 1), ArrowRight: () => e.shiftKey ? jump(1) : seek(tick + 1), Home: () => seek(0), End: () => seek(T - 1), n: () => step(1), p: () => step(-1), '[': () => hop(-1), ']': () => hop(1) }[e.key]
    if (f && !(e.key === ' ' && e.target.closest?.('button,a'))) { e.preventDefault(); f() }
  }
  const hop = d => { const n = chain[chain.indexOf(as) + d]; if (n) pick(n.id, true) }
  addEventListener('keydown', keys); { const kept = last; pick(last || base, true); last = kept } requestAnimationFrame(() => chart.mark(as.id)); choose('process'); face()
  const first = Math.max(0, Math.min(T - 1, parseInt(start) || 0)); if (first) { video.readyState ? seek(first) : video.addEventListener('loadedmetadata', () => seek(first), { once: true }) } show(first)

  // ---- what the comment overlay needs to know about this page
  const part = a => a, rowRect = a => { const w = steps && rows.findLast(q => !q.ask && q.t <= a) || rowAt(a); return w.el?.getBoundingClientRect() }
  const rowNames = { picture: 'Picture', step: 'This step', ...Object.fromEntries(['text', 'audio', 'screen', 'control'].map(k => ['lane-' + k, NAMES[k]])) }
  const page = { key: id, version: String(rec.info?.folder || `${rec.v}-${rec.version || 1}`), part, names: { title: 'Request', words: 'Words under the video', steps: 'Every step', files: 'Files', page: 'Page', whole: 'Whole trajectory', ...Object.fromEntries(chain.map(s => ['stage-' + s.id, s.name])), ...Object.fromEntries(chain.map(s => ['process-' + s.id, s.name])), ...rowNames, ...Object.fromEntries(chain.flatMap(s => Object.entries(rowNames).map(([a, b]) => [a + '-at-' + s.id, `${b}, at “${s.name}”`]))) },
    tick: () => Math.max(0, tick), pause: () => video.pause(), seek: t => seek(t),
    read(about, r, b) {
      const [what] = about.split('-at-')
      if (what === 'picture') return { quote: '' }
      if (what.startsWith('lane-')) return { ...line.read(what.slice(5), r, b) }
      if (what === 'steps') { const hit = rows.filter(w => { const q = w.el.getBoundingClientRect(); return q.bottom > r.y + 3 && q.top < r.y + r.h - 3 }); if (hit.length) return { tick: hit[0].t, upto: hit.at(-1).t > hit[0].t ? hit.at(-1).t + (hit.at(-1).n || 1) - 1 : null, quote: hit.map(w => w.el.innerText.replace(/\s+/g, ' ')).join(' / ').slice(0, 240) } }
    },
    async show(c) {
      const [what, at] = part(c.about).split('-at-'); if (what.startsWith('stage-')) pick(what.slice(6)); else if (what === 'steps' || what === 'files') choose(what); else if (/^(lane-|picture|step$)/.test(what)) pick(at || base, true); else if (what.startsWith('process-')) pick(what.slice(8))
      if (c.tick != null) seek(c.tick)
    },
    place(c, b) {
      if (part(c.about).startsWith('lane-')) return line.rect(c, b)
      if (c.about === 'steps' && c.tick != null) { const a = rowRect(c.tick), z = rowRect(c.upto ?? c.tick); if (a && z) return { x: a.x, y: a.y, w: a.width, h: z.bottom - a.y } }
    } }
  const quit = () => { dead = true; removeEventListener('keydown', keys); video.pause(); video.replaceChildren(); video.removeAttribute('src'); video.load(); line.close(); pics.close(); untip() }
  quit.page = page; quit.shown = () => { lit?.removeAttribute('aria-current'); lit = null; paintRow(); line.repaint(); if (queue.play) { queue.play = false; toggle() } }; return quit
}
