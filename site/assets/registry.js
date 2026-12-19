(() => {
  const registry = document.querySelector('.registry');
  const form = registry.querySelector('form');
  const fields = [...form.querySelectorAll('select')];
  const rows = [...registry.querySelectorAll('article')];
  const matches = registry.querySelector('#matches');
  const reset = registry.querySelector('button');
  const empty = registry.querySelector('.no-results');

  function filter() {
    const active = fields.filter(field => field.value);
    let count = 0;
    for (const row of rows) {
      row.hidden = !active.every(field => row.dataset[field.name].split('|').includes(field.value));
      if (!row.hidden) count++;
    }
    matches.textContent = active.length ? count + ' of ' + rows.length : rows.length;
    empty.hidden = count > 0;
    registry.querySelector('.registry-labels').hidden = !count;
    reset.hidden = !active.length;
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    for (const field of fields) {
      field.value = params.get(field.name) || '';
      if (field.selectedIndex < 0) field.selectedIndex = 0;
    }
    filter();
  }

  function update() {
    const url = new URL(location.href);
    for (const field of fields) {
      if (field.value) url.searchParams.set(field.name, field.value);
      else url.searchParams.delete(field.name);
    }
    filter();
    if (url.hash && document.getElementById(url.hash.slice(1))?.hidden) url.hash = '';
    if (location.protocol !== 'file:') history.replaceState(null, '', url);
  }

  form.addEventListener('change', update);
  reset.addEventListener('click', () => {
    form.reset();
    update();
    fields[0].focus({preventScroll: true});
  });
  window.addEventListener('pageshow', restore);
  window.addEventListener('popstate', restore);
  restore();
  form.hidden = false;
})();
