// Hardware fit: the tier header over "Choosing a project" sticks while you read
// the rows. Open a tier for its details; its column stays lit after you close it.
(() => {
  const guide = document.getElementById('which-to-pick');
  const bar = guide && guide.querySelector('.fit-bar');
  const modal = document.getElementById('tier-modal');
  if (!bar || !modal || typeof modal.showModal !== 'function') return;

  const tierButtons = [...bar.querySelectorAll('button[data-tier]')];
  const rows = [...guide.querySelectorAll('.guide-row')];
  const title = modal.querySelector('#tier-modal-title');
  const list = modal.querySelector('.tier-projects');
  let opener = null;

  function highlight(tier) {
    if (tier) guide.dataset.tier = tier;
    else delete guide.dataset.tier;
    for (const b of tierButtons) b.setAttribute('aria-pressed', String(b.dataset.tier === tier));
    for (const li of guide.querySelectorAll('.fit li')) li.classList.toggle('on', li.dataset.tier === tier);
  }

  function open(button) {
    const tier = button.dataset.tier;
    opener = button;
    title.textContent = button.querySelector('b').textContent;
    for (const d of modal.querySelectorAll('.tier-detail')) d.hidden = d.dataset.tier !== tier;
    list.replaceChildren(...rows.map(row => {
      const cell = row.querySelector(`.fit li[data-tier="${tier}"]`);
      const h3 = row.querySelector('h3').cloneNode(true);
      const org = h3.querySelector('span');
      if (org) org.remove();
      const li = document.createElement('li');
      const go = document.createElement('button');
      go.type = 'button';
      go.innerHTML = `<span class="mark" role="img"></span><b></b><span></span>`;
      go.querySelector('.mark').setAttribute('aria-label', cell.querySelector('.mark').getAttribute('aria-label'));
      go.querySelector('.mark').parentElement.dataset.fit = cell.dataset.fit;
      go.querySelector('b').textContent = h3.textContent.trim();
      const os = document.createElement('small');
      os.textContent = row.querySelector('.fit-os').lastChild.textContent;
      go.querySelector('b').append(os);
      go.querySelector('span:not(.mark)').textContent = cell.querySelector('.fit-note').textContent;
      go.addEventListener('click', () => {
        modal.close();
        row.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
      });
      li.append(go);
      return li;
    }));
    highlight(tier);
    modal.showModal();
    modal.scrollTop = 0;
  }

  for (const b of tierButtons) b.addEventListener('click', () => open(b));
  modal.querySelector('.tier-clear').addEventListener('click', () => { highlight(null); modal.close(); });
  // A click on the backdrop lands on the dialog element itself.
  modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
  modal.addEventListener('close', () => { if (opener && document.contains(opener)) opener.focus({preventScroll: true}); });

  // Shadow once the bar is pinned to the top of the viewport.
  if ('IntersectionObserver' in window) {
    const sentinel = document.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    bar.before(sentinel);
    new IntersectionObserver(([entry]) => {
      bar.classList.toggle('stuck', !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }).observe(sentinel);
  }

  // Arriving from "Choose a project": draw the eye to the bar.
  function arrive() {
    if (location.hash !== '#which-to-pick') return;
    bar.classList.remove('flash');
    void bar.offsetWidth;
    bar.classList.add('flash');
  }
  window.addEventListener('hashchange', arrive);
  document.querySelectorAll('a[href="#which-to-pick"]').forEach(a => a.addEventListener('click', () => setTimeout(arrive)));
  arrive();
})();

(() => {
  const bar = document.querySelector('.dir-controls');
  if (!bar) return;
  bar.hidden = false;

  const searchInput = bar.querySelector('#dir-search');
  const catButtons = [...bar.querySelectorAll('[data-filter-cat]')];
  const osSelect = bar.querySelector('#dir-os');
  const weightsToggle = bar.querySelector('#dir-weights');
  const countEl = bar.querySelector('.dir-count');
  const emptyEl = document.querySelector('.dir-empty');
  const resetBtn = document.querySelector('.dir-reset');

  const itemSelector = 'article[data-cat], aside[data-resource]';
  const items = [...document.querySelector('.entries').querySelectorAll(itemSelector)];
  const shellRows = [...document.querySelectorAll('#shells-entry tbody tr[data-os]')];
  const sections = [...document.querySelectorAll('.entries > section[id]')].filter(s => s.id !== 'contribute');
  const groups = [...document.querySelectorAll('.entries .group-label')];

  const shellIntro = document.querySelector('.shell-intro');
  const links = [...document.querySelectorAll('.index a[href^="#"]')];

  // A project can mention another repository in its caveats. For an exact
  // owner/repo query, use the source links instead of those mentions.
  const repositories = new Map();
  for (const link of document.querySelectorAll('.entries a[href^="https://github.com/"]')) {
    const key = link.pathname.toLowerCase().split('/').slice(1, 3).join('/');
    const entry = link.closest(`tr[data-os], .shell-intro, ${itemSelector}`);
    if (!entry || !key.includes('/')) continue;
    if (!repositories.has(key)) repositories.set(key, new Set());
    repositories.get(key).add(entry);
  }

  function markSection() {
    for (const link of links) {
      if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  markSection();
  window.addEventListener('hashchange', markSection);

  let activeCat = 'all';

  function apply() {
    const q = (searchInput.value || '').trim().toLowerCase();
    const repo = repositories.get(q.replace(/^(https?:\/\/)?github\.com\//, '').replace(/\/$/, ''));
    const matchesSearch = el => repo ? repo.has(el) : !q || (el.dataset.search || el.textContent).toLowerCase().includes(q);
    const os = osSelect.value;
    const onlyWeights = weightsToggle.checked;

    let visibleCount = 0;
    let hasResources = false;

    for (const el of items) {
      const cat = el.dataset.cat || el.dataset.resource;
      const hasWeights = el.dataset.weights === 'true';
      const elOs = (el.dataset.os || '').toLowerCase();

      const matchCat = activeCat === 'all' || cat === activeCat;
      const matchWeights = !onlyWeights || hasWeights;
      const matchOs = os === 'all' || elOs.includes(os) || elOs === 'any';

      // Special handling for the shells container that holds the "More open shells" table
      if (el.id === 'shells-entry') {
        let matchedRows = 0;
        for (const row of shellRows) {
          const rOs = (row.dataset.os || '').toLowerCase();
          const ok = matchCat && !onlyWeights && (os === 'all' || rOs.includes(os)) && matchesSearch(row);
          row.hidden = !ok;
          if (ok) matchedRows++;
        }
        const leadMatches = matchCat && !onlyWeights && matchOs && matchesSearch(shellIntro);
        shellIntro.hidden = !leadMatches;
        const showEl = leadMatches || matchedRows > 0;
        el.hidden = !showEl;
        const tableWrap = el.querySelector('.dir-table-wrap');
        if (tableWrap) tableWrap.hidden = matchedRows === 0;
        // The feed groups the voice shells into one directory entry.
        if (showEl) visibleCount++;
        continue;
      }

      const ok = matchCat && matchWeights && matchOs && matchesSearch(el);
      el.hidden = !ok;
      if (ok && el.dataset.resource) hasResources = true;
      else if (ok) visibleCount++;
    }

    // Hide empty group labels
    for (const grp of groups) {
      let next = grp.nextElementSibling;
      let anyVisible = false;
      while (next && !next.classList.contains('group-label')) {
        if (next.tagName === 'ARTICLE' && !next.hidden) {
          anyVisible = true;
          break;
        }
        next = next.nextElementSibling;
      }
      grp.hidden = !anyVisible;
    }

    // Hide empty top-level sections
    for (const sec of sections) {
      const anyVisible = [...sec.querySelectorAll(itemSelector)].some(a => !a.hidden);
      sec.hidden = !anyVisible;
    }

    // Keep the index in sync with filtered sections, headings and projects.
    for (const link of links) {
      const target = document.getElementById(link.hash.slice(1));
      link.hidden = !target || !!target.closest('[hidden]');
    }

    if (countEl) {
      countEl.textContent = visibleCount === 1 ? '1 entry' : `${visibleCount} entries`;
      if (!visibleCount && hasResources) countEl.textContent = 'Community lists';
    }
    if (emptyEl) emptyEl.hidden = visibleCount > 0 || hasResources;
  }

  for (const btn of catButtons) {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.filterCat;
      for (const b of catButtons) b.setAttribute('aria-pressed', String(b === btn));
      apply();
    });
  }
  searchInput.addEventListener('input', apply);
  osSelect.addEventListener('change', apply);
  weightsToggle.addEventListener('change', apply);

  function reset() {
    activeCat = 'all';
    for (const b of catButtons) b.setAttribute('aria-pressed', String(b.dataset.filterCat === 'all'));
    searchInput.value = '';
    osSelect.value = 'all';
    weightsToggle.checked = false;
    apply();
  }
  resetBtn.addEventListener('click', () => {
    reset();
    searchInput.focus();
  });

  // Matrix links, citations and browser history can target filtered entries.
  function revealProject(hash) {
    const target = document.getElementById(hash.slice(1));
    if (!target?.closest('.entries [hidden]')) return;
    reset();
    target.scrollIntoView();
  }
  document.querySelector('.directory').addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey) revealProject(link.hash);
  });
  window.addEventListener('hashchange', () => revealProject(location.hash));

  apply();
  revealProject(location.hash);
})();
