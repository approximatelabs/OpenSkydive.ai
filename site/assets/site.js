const menu = document.querySelector('.menu');
const header = document.querySelector('.mast');

// Sticky masthead hairline + subtle reading progress bar
(() => {
  const bar = document.createElement('div');
  bar.id = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.prepend(bar);
  let raf = 0;
  function updateScroll() {
    raf = 0;
    const y = window.scrollY || 0;
    document.body.classList.toggle('scrolled', y > 8);
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = max > 260 ? Math.min(1, Math.max(0, y / max)) : 0;
    bar.style.transform = `scaleX(${pct.toFixed(4)})`;
  }
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(updateScroll); }, { passive: true });
  window.addEventListener('resize', () => { if (!raf) raf = requestAnimationFrame(updateScroll); }, { passive: true });
  updateScroll();
})();
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  header.classList.toggle('open', open);
  menu.firstChild.data = open ? 'Close' : 'Menu';
}
menu.hidden = false;
menu.addEventListener('click', () => setMenu(!header.classList.contains('open')));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
for (const name of ['click', 'focusin']) {
  document.addEventListener(name, event => {
    if (!header.classList.contains('open')) return;
    if (!header.contains(event.target) || (name === 'click' && event.target.closest('a'))) setMenu(false);
  });
}
// Leave native controls available without JS. With JS, keep them off the
// artwork until play so Chromium does not paint a loading ring over the poster.
for (const video of document.querySelectorAll('video[poster]')) {
  const player = document.createElement('div');
  const play = document.createElement('button');
  const title = video.getAttribute('aria-label') ||
    document.getElementById(video.getAttribute('aria-labelledby'))?.textContent;
  player.className = 'player';
  play.className = 'poster-play';
  play.type = 'button';
  play.setAttribute('aria-label', 'Play ' + (title || 'video'));
  video.before(player);
  player.append(video, play);
  video.controls = false;

  function showControls() {
    const focused = document.activeElement === play;
    video.controls = true;
    play.remove();
    if (focused) video.focus({preventScroll: true});
  }
  video.addEventListener('play', showControls, {once: true});
  play.addEventListener('click', () => video.play().catch(showControls));
}

let chosenIntent = '';
const pulse = document.querySelector('#pulse');
if (pulse) {
  const buttons = [...pulse.querySelectorAll('button[data-intent]')];
  const note = pulse.querySelector('.pulse-note');
  const isPreview = /^(100\.|127\.|localhost$|\[::1\]$)/.test(location.hostname);
  const replies = {
    'use-local-app': ['Noted. Start with ', 'choosing a local project', '/ecosystem/#which-to-pick'],
    'follow-models': ['Noted. Check ', 'OpenSkydive-9B v0.2 preview weights & release notes', '/research/#v02-release'],
    'compare-benchmarks': ['Noted. Jump to ', 'Same-GPU CUA benchmarks', '/benchmarks/#componentbench'],
    'research-collab': ['Noted. Join builders and researchers in ', 'OpenSkydive Discord', 'https://discord.gg/c8BhwSZxCK'],
  };
  let voted = false;
  for (const btn of buttons) {
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      const intent = btn.dataset.intent;
      chosenIntent = intent;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === btn));
      const [prefix, label, href] = replies[intent] || [];
      if (prefix && note) {
        note.hidden = false;
        const a = document.createElement('a');
        a.href = href;
        a.textContent = label;
        if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
        note.replaceChildren(document.createTextNode(prefix), a, document.createTextNode('.'));
      }
      if (!voted && !isPreview) {
        voted = true;
        fetch('/api/interest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ intent }),
        }).catch(() => {});
      }
    });
  }
}

const signup = document.querySelector('#waitlist-form');
if (signup) {
  const input = signup.elements.email;
  const button = signup.querySelector('button');
  const status = document.querySelector('.status');
  const preview = /^(100\.|127\.|localhost$|\[::1\]$)/.test(location.hostname);
  const initial = [...status.childNodes];
  button.disabled = false;
  // A jump to the form should also put the cursor in the email field.
  function focusForm() {
    if (location.hash === '#waitlist-form') input.focus({preventScroll: true});
  }
  window.addEventListener('load', () => requestAnimationFrame(focusForm), {once: true});
  for (const link of document.querySelectorAll('a[href$="#waitlist-form"]')) {
    link.addEventListener('click', () => requestAnimationFrame(focusForm));
  }
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    if (!button.disabled && initial.length && !initial[0].isConnected) status.replaceChildren(...initial);
  });

  signup.addEventListener('submit', async event => {
    event.preventDefault();
    const email = input.value.trim();
    if (button.disabled) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      input.setCustomValidity('Please enter a valid email address.');
      input.reportValidity();
      return;
    }
    if (preview) {
      status.textContent = 'Preview only. Your email hasn’t been saved.';
      return;
    }

    button.disabled = input.readOnly = true;
    status.textContent = 'Joining the waitlist…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, page: location.hostname, interest: chosenIntent }),
        signal: controller.signal
      });
      const result = await res.json();
      if (!res.ok || result.ok !== true) throw new Error();
      status.textContent = result.already_subscribed
        ? 'You’re already on the waitlist.'
        : 'You’re on the waitlist. We’ll email you at release.';
      input.value = '';
    } catch {
      status.textContent = 'We couldn’t confirm your signup. Please try again.';
    } finally {
      clearTimeout(timeout);
      button.disabled = input.readOnly = false;
    }
  });
}

// Instant hover/focus tooltip for SVG scatter plots
const chartPts = document.querySelectorAll('.auto-plot .pt[data-tip], .plot .sample');
if (chartPts.length) {
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.append(tip);
  let active = null;
  function showTip(el, cx, cy) {
    const text = el.getAttribute('data-tip') || el.querySelector('title')?.textContent?.trim();
    if (!text) return;
    active = el;
    tip.textContent = text;
    tip.classList.add('show');
    const r = el.getBoundingClientRect();
    const x0 = typeof cx === 'number' ? cx : (r.left + r.width / 2);
    const y0 = typeof cy === 'number' ? cy : r.top;
    const tw = tip.offsetWidth || 240;
    const th = tip.offsetHeight || 40;
    const left = Math.max(12, Math.min(window.innerWidth - tw - 12, x0 - tw / 2));
    const top = y0 - th - 14 >= 12 ? y0 - th - 14 : Math.min(window.innerHeight - th - 12, y0 + 18);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  function hideTip() {
    active = null;
    tip.classList.remove('show');
  }
  for (const el of chartPts) {
    el.addEventListener('pointerenter', e => showTip(el, e.clientX, e.clientY));
    el.addEventListener('pointermove', e => { if (active === el) showTip(el, e.clientX, e.clientY); });
    el.addEventListener('pointerleave', hideTip);
    el.addEventListener('focusin', () => showTip(el));
    el.addEventListener('focusout', hideTip);
    el.addEventListener('click', e => { e.stopPropagation(); showTip(el); });
  }
  document.addEventListener('click', e => { if (active && !active.contains(e.target)) hideTip(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true });
}
