import { h } from './util.js'
const code = t => h('code', {}, t)
export default async function (box) {
  document.title = 'Format | OpenSkydive'
  const rows = (...r) => h('div.scroll', { style: { marginTop: '14px' } }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Meaning'))), h('tbody', {}, r.map(([a, ...b]) => h('tr', {}, h('td', { style: { whiteSpace: 'nowrap', verticalAlign: 'top' } }, code(a)), h('td.dim', {}, b))))))
  box.append(h('div.prose.plainhead', {}, h('h1', {}, 'Format'),
    h('p', {}, 'A trajectory is four streams on one clock, one step every 0.2 s. Every source is turned into this same shape.'),
    h('div.scroll', { style: { marginTop: '14px' } }, h('table.four', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Stream'), h('th', {}, ''), h('th', {}, 'What one step holds'))), h('tbody', {}, [['Text', 'In', 'Typed words, if the request is typed. Nothing when it is spoken.'], ['Audio', 'In', 'The last 0.2 s of sound.'], ['Screen', 'In', 'One picture, every step, even when nothing on the screen moved.'], ['Control', 'Out', 'Every key, button, wheel and pointer event in the next 0.2 s with its exact time, and which keys were already down. Also lines the model draws on the screen.']].map(r => h('tr', {}, r.map(t => h('td', {}, t))))))),
    h('h2', {}, 'Files'), h('p', {}, 'Each trajectory has a button for every one of its files.'), rows(['ID.av1.mp4', 'Video at 5 pictures a second and original size, with the sound. AV1 and Opus. Picture n is step n.'], ['ID.h264.mp4', 'The same for older devices, in H.264 and AAC.'], ['ID.webp', 'Still image.'], ['ID.json', 'The requests and Control, step by step.'], ['ID.history.json', 'Its history: where it is from, and every process that changed it.']),
    h('h2', {}, 'The trajectory file'), rows(['asks', 'Requests as start second, end second, words, kind.'], ['input.keys', 'Each key or mouse button with when it went down and came up, in steps. 40.5 is halfway through step 40.'], ['input.path', 'Pointer position, six a step, from 0 to 10,000 across and down. −1 is not known.'], ['input.wheel', 'Scrolling as step and amount.'], ['input.ink', 'Lines drawn on the screen as an answer: from step, to step, points, words.'], ['person', 'What the person’s own hands did, if they used the mouse or keys themselves. Not part of Control.'], ['count', 'Number of steps, and seconds of speech.'], ['audio', 'Sound level for drawing, four values a step. The real sound is in the video.']),
    h('h2', {}, 'Read one'), h('pre', {}, `import av, json

rec = json.load(open('ID.json'))
with av.open('ID.av1.mp4') as video:
    for step, frame in enumerate(video.decode(video=0)):
        screen = frame.to_ndarray(format='rgb24')
        down = [key for key, spans in rec['input']['keys']
                if any(a < step + 1 and b > step for a, b in spans)]`)))
}
