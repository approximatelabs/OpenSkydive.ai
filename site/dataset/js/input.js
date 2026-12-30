// The recorded input of one trajectory: keys, buttons, wheel, pointer path or mouse turn, on the same 0.2 s steps as the picture.
const VK = { 16: 'Shift', 20: 'Caps Lock', 37: 'Left', 38: 'Up', 39: 'Right', 40: 'Down', 46: 'Delete', 164: 'Alt', 165: 'Right Alt', 186: ';', 187: '=', 188: ',', 189: '-', 190: '.', 191: '/', 192: '`', 219: '[', 220: '\\', 221: ']', 222: "'", 107: 'Num +', 109: 'Num -', 110: 'Num .' }
const SYM = { 65513: 'Alt', 65514: 'Alt', 65505: 'Shift', 65506: 'Shift', 65507: 'Ctrl', 65508: 'Ctrl', 65515: 'Super', 65365: 'Page Up', 65366: 'Page Down', 65307: 'Esc', 65289: 'Tab', 65293: 'Enter', 65288: 'Backspace' }
export function keyName(k) {
  const v = /^VK (\d+)$/.exec(k); if (v) return VK[v[1]] || (v[1] >= 112 && v[1] <= 123 ? 'F' + (v[1] - 111) : v[1] >= 96 && v[1] <= 105 ? 'Num ' + (v[1] - 96) : 'Key code ' + v[1])
  if (/^mouse \d$/.test(k)) return ['', 'Left mouse', 'Middle mouse', 'Right mouse'][k.slice(6)] || k
  if (/^cmd(_[lr])?$/i.test(k)) return 'Windows' // only the Windows recordings have it, under a Mac name
  return SYM[k] || (k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k.replace(/^Left (Shift|Ctrl|Alt)$/, '$1'))
}
export const isMouse = k => / mouse$/.test(k)
const blank = T => Array.from({ length: T }, () => [])
// The recorded input, per step: what was pressed, what stayed down, how the mouse moved.
export function inputs(rec) {
  const T = rec.count.ticks, i = rec.input, press = blank(T), hold = blank(T), wheel = new Float32Array(T), turn = i?.turn && !i.path ? new Int32Array(T * 2) : null, moved = new Float32Array(T); let raw = i?.keys
  if (!raw && rec.raw) { const m = {}; let t = 0; for (const [names, n] of rec.raw.held) { for (const k of names.split(/, |\+/).filter(Boolean)) (m[k] ||= []).push([t, t + n]); t += n } raw = Object.entries(m) }
  const by = new Map(); for (const [k, v] of raw || []) { const n = keyName(k); by.set(n, [...by.get(n) || [], ...v]) }
  const keys = [...by].map(([k, v]) => [k, v.sort((a, b) => a[0] - b[0]), v.reduce((a, x) => a + x[1] - x[0], 0)]).sort((a, b) => b[2] - a[2])
  for (const [k, v] of keys) for (const [a, b] of v) { const t = Math.min(T - 1, Math.floor(a)); (a > 0 ? press : hold)[t].push(k); for (let j = t + 1; j < Math.min(T, Math.ceil(b)); j++) if (!hold[j].includes(k)) hold[j].push(k) }
  for (const [t, dy] of i?.wheel || []) wheel[Math.min(T - 1, Math.floor(t))] += dy
  if (turn) for (let q = 0; q < T * 6; q++) { const t = Math.floor(q / 6); turn[t * 2] += i.turn[q * 2]; turn[t * 2 + 1] += i.turn[q * 2 + 1] }
  if (i?.path) { let px = -1, py = -1; for (let q = 0; q < T * 6; q++) { const x = i.path[q * 2], y = i.path[q * 2 + 1]; if (x < 0) { if (i.blind) px = -1; continue } if (px >= 0) moved[Math.floor(q / 6)] += Math.hypot(x - px, y - py); px = x; py = y } }
  const extra = blank(T); for (const [t, w] of i?.extra || []) extra[Math.min(T - 1, Math.floor(t))].push(w)
  const known = !!(raw && (i || rec.raw)), way = t => { if (!turn) return ''; const x = turn[t * 2], y = turn[t * 2 + 1]; if (Math.hypot(x, y) < 3) return ''; return [Math.abs(x) > Math.abs(y) * .4 && (x > 0 ? 'right' : 'left'), Math.abs(y) > Math.abs(x) * .4 && (y > 0 ? 'down' : 'up')].filter(Boolean).join(' and ') }
  const person = rec.person ? inputs({ count: rec.count, input: rec.person }) : null, own = t => person?.does(t).map((x, i) => i ? x.toLowerCase() : x).join(', ')
  const does = t => [...extra[t], press[t].length && 'Pressed ' + [...new Set(press[t])].join(', '), hold[t].length && 'Holding ' + hold[t].join(', '), way(t) && 'Mouse turning ' + way(t), moved[t] > 20 && 'Pointer moving', wheel[t] && 'Scrolling ' + (wheel[t] > 0 ? 'up' : 'down'), own(t) && 'The person: ' + own(t)].filter(Boolean)
  return { keys, press, hold, extra: i?.extra || [], taps: !!i?.taps, wheel, turn, moved, known, does, way, path: i?.path, nopath: !!i?.unknown?.includes('move'), blind: (i?.blind || []).map(([a, b, k, why]) => [a, b, k, why, [k.includes('move') && 'mouse', k.includes('button') && 'clicks', k.includes('press') && 'keys'].filter(Boolean).join(', ') + ' not known']), person }
}
