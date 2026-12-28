import { h } from './util.js'
import { API } from './config.js'
// Asked once, with the first comment: a name and a check that a person is there.
let script
const robot = () => script ??= new Promise((ok, no) => { const s = h('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true, onload: () => ok(window.turnstile), onerror: () => { script = null; s.remove(); no(Error('The check could not load. An ad blocker may be stopping it.')) } }); document.head.append(s) })
const post = (path, body) => fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json())
export const leave = () => post('/leave', {}).then(d => 'me' in d).catch(() => false)
export function join(ways) {
  return new Promise(done => {
    let token = '', id, who = null
    const name = h('input', { type: 'text', maxLength: 30, autocomplete: 'nickname', placeholder: 'Any name you like', required: true }), sorry = h('p.sorry', { role: 'alert' }), box = h('div.robot'), go = h('button.btn.go', { type: 'submit', disabled: true }, 'Post comment')
    const say = t => { sorry.textContent = t }, ready = () => { go.disabled = !token || name.value.trim().length < 2 }
    const form = h('form', { onsubmit: async e => { e.preventDefault(); if (go.disabled) return; go.disabled = true; say(''); const d = await post('/join', { name: name.value, token }).catch(() => ({ error: 'No connection. Try again.' })); if (d.me) { who = d.me; return box1.close() } say(d.error || 'That did not work. Try again.'); token = ''; if (id != null) window.turnstile.reset(id); ready() } },
      h('label', {}, 'Your name', name), box, sorry, h('div.end', {}, h('button.dim', { type: 'button', onclick: () => box1.close() }, 'Cancel'), go))
    const box1 = h('dialog', { id: 'join', 'aria-labelledby': 'join-title' }, h('h2', { id: 'join-title' }, 'Who is this from?'), h('p', {}, 'Your name is shown next to your comments. No email, no password.'), form)
    name.addEventListener('input', ready); box1.addEventListener('close', () => { if (id != null) window.turnstile.remove(id); box1.remove(); done(who) }); document.body.append(box1); box1.showModal(); name.focus()
    robot().then(t => { if (!box1.open) return; id = t.render(box, { sitekey: ways?.sitekey, theme: 'light', size: 'flexible', callback: v => { token = v; ready() }, 'expired-callback': () => { token = ''; ready() }, 'error-callback': () => { say('The check could not finish. Reload the page and try again.'); return true } }) }).catch(e => say(e.message))
  })
}
// The team: #/team/KEY, once in each browser. The key leaves the address bar right away.
export default function (box, [key]) {
  history.replaceState(null, '', '#/team'); document.title = 'Team | OpenSkydive'
  const name = h('input', { type: 'text', maxLength: 30, autocomplete: 'nickname', required: true }), pass = h('input', { type: 'password', required: true, value: key || '', autocomplete: 'off' }), sorry = h('p.sorry', { role: 'alert' })
  box.append(h('div.plainhead', {}, h('h1', {}, 'Team')), h('p.lead', {}, 'Lets you delete, resolve and allow comments, and block people.'), h('form.teamform', { onsubmit: async e => { e.preventDefault(); const d = await post('/join', { name: name.value, key: pass.value }).catch(() => ({ error: 'No connection. Try again.' })); if (!d.me) return sorry.textContent = d.error; location.hash = '#/browse?comments=any'; location.reload() } }, h('label', {}, 'Your name', name), h('label', {}, 'Team key', pass), sorry, h('button.btn.go', { type: 'submit' }, 'Sign in')))
}
