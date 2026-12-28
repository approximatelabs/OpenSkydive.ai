import { h } from './util.js'
// Small pictures for the Screen row, taken from the same video one at a time.
export function film(files, ratio, ready) {
  const v = h('video.shadow', { muted: true, preload: 'none', playsInline: true, tabIndex: -1, 'aria-hidden': 'true' }, files), have = new Map(); let queue = [], now = null, on = false, dead = false, timer
  const next = () => { clearTimeout(timer); now = null; if (dead || !queue.length || v.readyState < 1) return; now = queue.shift(); if (have.has(now)) return next(); timer = setTimeout(next, 2500); v.currentTime = (now + .5) / 5 }
  v.addEventListener('seeked', () => { if (dead || now == null) return; const c = h('canvas', { width: Math.round(88 * ratio), height: 88 }); try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); have.set(now, c) } catch { /* a missing picture stays blank */ } if (have.size > 400) have.delete(have.keys().next().value); ready(); next() })
  v.addEventListener('loadeddata', next)
  return { el: v, get: t => have.get(t), want(steps) { queue = steps.filter(t => !have.has(t)); if (!queue.length) return; if (!on) { on = true; v.preload = 'auto'; v.load() } else if (now == null) next() }, close() { dead = true; clearTimeout(timer); v.replaceChildren(); v.removeAttribute('src'); v.load() } }
}
