-- Comments on the trajectories. Cloudflare D1.
create table if not exists users(id text primary key, kind text not null, name text not null, created real not null, blocked real);
create table if not exists sessions(hash text primary key, user text not null, created real not null);
create table if not exists comments(id text primary key, user text not null, rec text not null, parent text, about text not null, tick integer, upto integer, box text, quote text not null default '', label text not null default '', body text not null, version text not null default '', created real not null, edited real, resolved real, deleted real, deleted_by text, held real);
create index if not exists comments_rec on comments(rec);
create index if not exists comments_user on comments(user, created);
create table if not exists gates(who text not null, what text not null, at real not null);
create index if not exists gates_who on gates(who, what, at);
create index if not exists comments_new on comments(created);
