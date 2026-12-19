(() => {
  const controls = document.querySelector('.mask-controls');
  const buttons = controls.querySelectorAll('button');
  // Keep the illustration deterministic. Only the latency and score are measurements.
  const cells = Array.from({length: 880}, (_, index) => {
    const x = index % 40;
    const y = Math.floor(index / 40);
    return {x: x * 8, y: y * 8, distance: Math.hypot(x - 25, y - 8)};
  }).sort((a, b) => a.distance - b.distance);

  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === button));
      const count = Number(button.textContent);
      const path = cells.slice(0, count).map(({x, y}) => 'M' + x + ' ' + y + 'h8v8h-8Z');
      document.querySelector('#mask').setAttribute('d', path.join(''));
      controls.querySelector('[role="status"]').textContent = count + ' tokens · ' +
        button.dataset.latency + ' ms median · ' + button.dataset.score + '% OSWorld-G';
    });
  }
  controls.hidden = false;
})();
