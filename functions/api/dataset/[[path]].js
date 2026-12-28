// Comments on /dataset/. Reading is open. To write, a person gives a name and passes Turnstile. The team opens #/team/KEY once.
// Needs: DATASET_DB (D1), TURNSTILE_SITEKEY, TURNSTILE_SECRET, TEAM_KEY. Without DATASET_DB comments are off.
// Against spam: the human check, few new names and comments for each internet address, a limit for all guests together, and a guest's comment with a link waits for the team.
const HOME = '/dataset/', BASE = '/api/dataset', YEAR = 31536000
const ID = /^[a-z0-9]+-[A-Za-z0-9_.-]{1,80}$/, PART = /^[a-z][a-z0-9-]{0,40}$/
const json = (d, status = 200, head = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...head } })
const no = (error, status = 400) => json({ error }, status), now = () => Date.now() / 1000
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), secret = () => hex(crypto.getRandomValues(new Uint8Array(32))), hash = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))
const text = (v, n) => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n) : ''
const cookie = (req, name) => (req.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1)
const bake = (url, name, value, age) => `${name}=${value}; Path=${BASE}; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}`
const owns = u => u?.kind === 'team'
const LINK = /https?:|www\.|\b[\w-]+\.[a-z]{2,}\/|\bt\.me\b|\S@\S+\.\w/i, SITE = /[a-z0-9-]\.[a-z]{2,}/i

// How often somebody at this address did something. The address is kept for a day, as a hash that changes every day.
async function often(req, env, what, most, span) {
  most *= +env.LIMIT_TIMES || 1   // only the preview sets it, for the test runs
  const ip = req.headers.get('CF-Connecting-IP') || '', near = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip, id = await hash([env.TEAM_KEY, Math.floor(now() / 86400), near].join('|')), DB = env.DATASET_DB
  const { n } = await DB.prepare('select count(*) as n from gates where who = ? and what = ? and at > ?').bind(id, what, now() - span).first(); if (n >= most) return true
  await DB.batch([DB.prepare('insert into gates values(?, ?, ?)').bind(id, what, now()), DB.prepare('delete from gates where at < ?').bind(now() - 86400)]); return false
}

async function who(req, env) {
  const t = cookie(req, 'dataset_session'); if (!t) return null
  return env.DATASET_DB.prepare('select u.* from sessions s join users u on u.id = s.user where s.hash = ? and s.created > ? and u.blocked is null').bind(await hash(t), now() - YEAR).first()
}
async function admit(env, url, user) { const t = secret(); await env.DATASET_DB.prepare('insert into sessions values(?, ?, ?)').bind(await hash(t), user, now()).run(); return bake(url, 'dataset_session', t, YEAR) }
const face = (env, u) => u && { name: u.name, kind: u.kind, owner: owns(u) }
// What the page gets to see of a comment. User IDs stay here.
const show = (env, u) => c => ({ id: c.id, rec: c.rec, parent: c.parent, about: c.about, tick: c.tick, upto: c.upto, box: c.box && JSON.parse(c.box), quote: c.quote, label: c.label, body: c.body, version: c.version, created: c.created, edited: c.edited, resolved: c.resolved, held: !!c.held, by: c.name, team: owns(c), mine: !!u && c.user === u.id })
// A held comment is seen by the one who wrote it and by the team.
const see = (DB, u, more, ...v) => DB.prepare('select c.*, u.name, u.kind from comments c join users u on u.id = c.user where c.deleted is null and u.blocked is null and (c.held is null or c.user = ? or ?)' + more).bind(u?.id || '', owns(u) ? 1 : 0, ...v)

async function join(req, env, url, d) {
  const name = text(d.name, 60).normalize('NFKC').replace(/\s+/g, ' ').trim(); if (name.length < 2 || name.length > 30) return no('Use a name of 2 to 30 letters.')
  if (typeof d.key === 'string') {
    if (await often(req, env, 'key', 10, 3600)) return no('Too many tries. Wait an hour.', 429); if (!env.TEAM_KEY || await hash(d.key) !== await hash(env.TEAM_KEY)) return no('That key is not right.', 403)
    const u = { id: crypto.randomUUID(), kind: 'team', name }; await env.DATASET_DB.prepare('insert into users(id, kind, name, created) values(?, ?, ?, ?)').bind(u.id, u.kind, name, now()).run(); return json({ me: face(env, u) }, 200, { 'Set-Cookie': await admit(env, url, u.id) })
  }
  if (SITE.test(name)) return no('Use a name without a web address.')
  if (typeof d.token !== 'string' || !d.token || d.token.length > 2048) return no('Finish the check first.')
  const form = new FormData(); form.set('secret', env.TURNSTILE_SECRET); form.set('response', d.token); const ip = req.headers.get('CF-Connecting-IP'); if (ip) form.set('remoteip', ip)
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }).then(r => r.json()).catch(() => null); if (!r) return no('The check could not be reached. Try again.', 502); if (!r.success) return no('The check did not pass. Try again.', 403)
  if (await often(req, env, 'name', 5, 3600)) return no('Too many new names from here. Try again in an hour.', 429)
  const u = { id: crypto.randomUUID(), kind: 'guest', name }; await env.DATASET_DB.prepare('insert into users(id, kind, name, created) values(?, ?, ?, ?)').bind(u.id, u.kind, name, now()).run()
  return json({ me: face(env, u) }, 200, { 'Set-Cookie': await admit(env, url, u.id) })
}

async function write(req, env, u, d) {
  const DB = env.DATASET_DB, rec = text(d.rec, 90), body = text(d.body, 4000), parent = d.parent || null, step = v => v == null || Number.isInteger(v) && v >= 0 && v < 100000, box = d.box ?? null
  if (!ID.test(rec) || !PART.test(d.about) || !step(d.tick) || !step(d.upto) || parent && typeof parent !== 'string' || box && !(Array.isArray(box) && box.length === 4 && box.every(v => Number.isFinite(v) && Math.abs(v) <= 100))) return no('Not understood')
  if (!body) return no('Write something first')
  const n = await DB.prepare('select count(*) as day, sum(created > ?) as few from comments where user = ? and created > ?').bind(now() - 300, u.id, now() - 86400).first(); if (!owns(u) && (n.few >= 30 || n.day >= 500)) return no('That is a lot at once. Try again in a few minutes.', 429)
  if (!owns(u)) { if (await often(req, env, 'comment', 60, 3600)) return no('That is a lot at once. Try again in an hour.', 429); if ((await DB.prepare("select count(*) as n from comments c join users u on u.id = c.user where u.kind = 'guest' and c.created > ?").bind(now() - 3600).first()).n >= 400) return no('Very many comments are coming in. Try again in an hour.', 429) }
  if (parent && !await DB.prepare('select 1 from comments where id = ? and rec = ? and parent is null and deleted is null').bind(parent, rec).first()) return no('That comment is gone', 404)
  const id = crypto.randomUUID(); await DB.prepare('insert into comments(id, user, rec, parent, about, tick, upto, box, quote, label, body, version, created, held) values(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, u.id, rec, parent, d.about, d.tick ?? null, d.upto ?? null, box && JSON.stringify(box), text(d.quote, 1000), text(d.label, 60), body, text(d.version, 40), now(), !owns(u) && LINK.test(body) ? now() : null).run()
  return json(show(env, u)(await see(DB, u, ' and c.id = ?', id).first()))
}
async function change(env, u, what, d) {
  const DB = env.DATASET_DB, c = await DB.prepare('select * from comments where id = ?').bind(text(d.id, 60)).first(); if (!c || c.deleted && what !== 'restore') return no('That comment is gone', 404)
  if (c.user !== u.id && !(owns(u) && what !== 'edit')) return no('Only the person who wrote it can do that.', 403)
  if (what === 'allow' && !owns(u)) return no('Only for the team.', 403)
  if (what === 'restore' && c.deleted_by !== u.id && !owns(u)) return no('The team removed that comment.', 403)
  const body = text(d.body, 4000); if (what === 'edit' && !body) return no('Write something first'); if (/resolve|reopen/.test(what) && c.parent) return no('Not understood')
  const [set, v] = { edit: [`body = ?, edited = ${now()}${!owns(u) && LINK.test(body) ? ', held = ' + now() : ''}`, body], allow: ['held = ?', null], delete: ['deleted = ?', now()], restore: ['deleted = ?', null], resolve: ['resolved = ?', now()], reopen: ['resolved = ?', null] }[what]
  await DB.prepare(`update comments set ${set} where id = ?`).bind(v, c.id).run(); if (what === 'delete') await DB.prepare('update comments set deleted_by = ? where id = ?').bind(u.id, c.id).run(); return json(what === 'delete' ? { id: c.id } : show(env, u)(await see(DB, u, ' and c.id = ?', c.id).first()))
}

export async function onRequest({ request: req, env, params }) {
  const url = new URL(req.url), at = [params.path || []].flat().join('/'), DB = env.DATASET_DB, post = req.method === 'POST'
  if (!DB) return at === 'comments' && !post ? json({ off: true, comments: [] }) : no('Comments are off here.', 503)
  try {
    if (req.method === 'GET') {
      if (at === 'comments') {
        const u = await who(req, env), rec = url.searchParams.get('rec'), join = { sitekey: env.TURNSTILE_SITEKEY }
        // Without a trajectory: the start of every comment, for the marks on the list.
        const q = rec ? see(DB, u, ' and c.rec = ? order by c.created limit 1000', rec) : see(DB, u, ' and c.parent is null order by c.created desc limit 3000')
        const short = c => rec ? c : { ...c, box: null, quote: '', body: c.body.slice(0, 160) }
        return json({ comments: (await q.all()).results.map(short).map(show(env, u)), me: face(env, u), join })
      }
      if (at === 'export.jsonl') {
        const u = await who(req, env); if (!owns(u)) return no('Only for the team.', 403); const r = (await see(DB, u, ' order by c.created').all()).results
        return new Response(r.filter(c => !c.parent).map(c => JSON.stringify({ ...show(env, u)(c), mine: undefined, link: `${url.origin}${HOME}#/r/${c.rec}`, replies: r.filter(x => x.parent === c.id).map(x => ({ by: x.name, body: x.body })) }) + '\n').join(''), { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="openskydive-comments.jsonl"' } })
      }
      return no('Not found', 404)
    }
    if (!post) return no('Not allowed', 405)
    // Only the page itself may write, so another site cannot post for someone who is signed in.
    if (req.headers.get('Origin') !== url.origin || !/^application\/json/.test(req.headers.get('Content-Type') || '')) return no('Not allowed', 403)
    const raw = await req.text(); if (raw.length > 20000) return no('Too long', 413); const d = JSON.parse(raw); if (!d || typeof d !== 'object') return no('Not understood')
    if (at === 'join') return await join(req, env, url, d)
    const u = await who(req, env); if (!u) return no('join', 401)
    if (at === 'leave') { await DB.prepare('delete from sessions where hash = ?').bind(await hash(cookie(req, 'dataset_session'))).run(); return json({ me: null }, 200, { 'Set-Cookie': bake(url, 'dataset_session', '', 0) }) }
    if (at === 'comments') return await write(req, env, u, d)
    const what = /^comments\/(edit|delete|restore|resolve|reopen|allow)$/.exec(at)?.[1]; if (what) return await change(env, u, what, d)
    if (at === 'block') { if (!owns(u)) return no('Only for the team.', 403); const c = await DB.prepare('select user from comments where id = ?').bind(text(d.id, 60)).first(); if (!c || c.user === u.id) return no('That comment is gone', 404); await DB.prepare(d.undo ? 'update users set blocked = null where id = ?' : `update users set blocked = ${now()} where id = ?`).bind(c.user).run(); return json({ ok: true }) }
    return no('Not found', 404)
  } catch (e) { if (e instanceof SyntaxError) return no('Not understood'); console.error(e); return no('Something went wrong. Try again.', 500) }
}
