// Cost & speed calculator for /costs/. Model rows come from the
// AUTO:COSTS_DATA block, which scripts/render_charts.py generates from
// measured_same_hardware in /benchmarks.json. Without JS the page keeps
// its static table.
(() => {
  const source = document.getElementById('cost-data');
  const form = document.getElementById('cost-form');
  if (!source || !form) return;

  const models = JSON.parse(source.textContent);
  const figure = document.querySelector('.cost-figure');
  const chart = document.getElementById('cost-chart');
  const readout = document.getElementById('cost-readout');
  const scaleNote = document.getElementById('cost-scale');
  const split = document.getElementById('token-split');
  const detail = document.getElementById('c-detail');
  const customImage = form.querySelector('.custom');
  const field = id => document.getElementById(id);
  let metric = 'cost';

  const num = (id, fallback = 0) => {
    const v = parseFloat(field(id).value);
    return Number.isFinite(v) && v >= 0 ? v : fallback;
  };
  const count = n => Math.round(n).toLocaleString('en-US');
  const compact = n => n >= 1e6
    ? (n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'M'
    : count(n);
  const money = v => {
    if (v === 0) return '$0';
    if (v < 0.01) return '$' + v.toPrecision(2);
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const duration = ms => {
    if (ms < 1000) return count(ms) + ' ms';
    const s = ms / 1000;
    if (s < 59.95) return s.toFixed(1) + ' s';
    const sec = Math.round(s);
    if (sec < 3600) return Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
    const min = Math.round(s / 60);
    return Math.floor(min / 60) + 'h ' + (min % 60) + 'm';
  };

  function inputs() {
    const image = detail.value === 'custom' ? num('c-img') : Number(detail.value);
    return {
      steps: Math.max(1, Math.round(num('c-steps', 1000))),
      rate: num('c-rate'),
      priceIn: num('c-in'),
      priceOut: num('c-out'),
      image,
      text: num('c-text'),
      out: num('c-outtok'),
      sec: num('c-sec'),
    };
  }

  // One row per bar: { name, value, label, kind: 'own' | 'api' | 'other' }.
  function rows(x) {
    const local = models.map(m => {
      const kind = m.own ? 'own' : 'other';
      const name = m.model;
      if (metric === 'cost') {
        const v = x.steps * m.step_p50_ms / 1000 / 3600 * x.rate;
        return { name, value: v, label: money(v), kind };
      }
      if (metric === 'time') {
        const v = x.steps * m.step_p50_ms;
        return { name, value: v, label: duration(v), kind };
      }
      if (metric === 'tokens') {
        const v = x.steps * m.output_tokens;
        return { name, value: v, label: v ? compact(v) : '0, outputs coordinates', kind };
      }
      return { name, value: m.vram_gb, label: m.vram_gb.toFixed(1) + ' GB', kind };
    });
    const api = { name: 'Your hosted API', kind: 'api' };
    if (metric === 'cost' && (x.priceIn || x.priceOut)) {
      api.value = x.steps * ((x.image + x.text) * x.priceIn + x.out * x.priceOut) / 1e6;
      api.label = money(api.value);
      local.push(api);
    } else if (metric === 'time' && x.sec) {
      api.value = x.steps * x.sec * 1000;
      api.label = duration(api.value);
      local.push(api);
    } else if (metric === 'tokens') {
      api.value = x.steps * x.out;
      api.label = compact(api.value);
      local.push(api);
    }
    return local.sort((a, b) => a.value - b.value);
  }

  function drawBars(list) {
    const positive = list.map(r => r.value).filter(v => v > 0);
    const max = Math.max(...positive, 0);
    const min = Math.min(...positive);
    const log = positive.length > 1 && max / min > 40;
    const floor = log ? Math.log10(min) - 0.5 : 0;
    const width = v => {
      if (!(v > 0) || !(max > 0)) return 0;
      if (!log) return v / max * 100;
      return Math.max(1.5, (Math.log10(v) - floor) / (Math.log10(max) - floor) * 100);
    };
    const ol = document.createElement('ol');
    ol.className = 'cost-bars';
    for (const r of list) {
      const li = document.createElement('li');
      li.className = r.kind;
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = r.name;
      const track = document.createElement('span');
      track.className = 'track';
      track.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('i');
      bar.style.width = width(r.value).toFixed(2) + '%';
      track.append(bar);
      const val = document.createElement('span');
      val.className = 'val';
      val.textContent = r.label;
      li.append(name, track, val);
      ol.append(li);
    }
    chart.replaceChildren(ol);
    return log;
  }

  function describe(x, list) {
    const local = list.filter(r => r.kind !== 'api');
    const lo = local[0];
    const hi = local[local.length - 1];
    const api = list.find(r => r.kind === 'api');
    const steps = count(x.steps) + ' steps';
    if (metric === 'cost') {
      let s = `At ${money(x.rate)} per GPU hour, ${steps} cost ${lo.label} on ${lo.name} and ${hi.label} on ${hi.name}.`;
      if (api) {
        const ratio = lo.value > 0 ? api.value / lo.value : 0;
        s += ` Your API setup costs ${api.label}` + (ratio >= 1.5 ? `, ${count(ratio)}× the cheapest local config.` : '.');
      } else {
        s += ' Add input and output prices to compare a hosted API.';
      }
      return s;
    }
    if (metric === 'time') {
      let s = `Run one after another, ${steps} take ${lo.label} on ${lo.name} and ${hi.label} on ${hi.name}.`;
      if (!api) s += ' Add seconds per step to compare a hosted API.';
      return s;
    }
    if (metric === 'tokens') {
      return `Output tokens for ${steps}. Models that return coordinates from a model head write no text tokens. Input tokens are in the next section.`;
    }
    return `GPU memory used during the timed run, from ${lo.label} to ${hi.label}. A hosted API uses none of yours, so it is not shown.`;
  }

  function drawSplit(x) {
    const parts = [
      ['img', 'Screenshot in', x.image],
      ['txt', 'Instructions in', x.text],
      ['out', 'Action out', x.out],
    ];
    const total = x.image + x.text + x.out;
    const bar = document.createElement('div');
    bar.className = 'split-bar';
    bar.setAttribute('aria-hidden', 'true');
    const legend = document.createElement('p');
    legend.className = 'split-legend';
    for (const [cls, label, n] of parts) {
      const seg = document.createElement('i');
      seg.className = cls;
      seg.style.flexGrow = String(n);
      bar.append(seg);
      const item = document.createElement('span');
      item.className = cls;
      item.textContent = `${label}: ${count(n)}`;
      legend.append(item);
    }
    const sum = document.createElement('strong');
    sum.textContent = `${count(total)} tokens per step`;
    legend.append(sum);
    const nodes = [bar, legend];
    if (x.priceIn || x.priceOut) {
      const perStep = ((x.image + x.text) * x.priceIn + x.out * x.priceOut) / 1e6;
      const share = perStep > 0 ? x.image * x.priceIn / 1e6 / perStep * 100 : 0;
      const note = document.createElement('p');
      note.className = 'fine';
      note.textContent = `At your prices one step costs ${money(perStep)}, and the screenshot is ${Math.round(share)}% of that.`;
      nodes.push(note);
    }
    split.replaceChildren(...nodes);
  }

  function update() {
    const x = inputs();
    customImage.hidden = detail.value !== 'custom';
    const list = rows(x);
    const log = drawBars(list);
    readout.textContent = describe(x, list);
    scaleNote.textContent = log
      ? 'Bar length uses a log scale because the values span a wide range. Orange: OpenSkydive. Blue: your hosted API.'
      : 'Bar length is linear. Orange: OpenSkydive. Blue: your hosted API.';
    drawSplit(x);
  }

  form.addEventListener('input', update);
  form.addEventListener('submit', event => event.preventDefault());
  for (const button of form.querySelectorAll('[data-metric]')) {
    button.addEventListener('click', () => {
      metric = button.dataset.metric;
      for (const b of form.querySelectorAll('[data-metric]')) b.setAttribute('aria-pressed', String(b === button));
      update();
    });
  }
  form.hidden = false;
  figure.hidden = false;
  split.hidden = false;
  update();
})();
