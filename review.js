'use strict';
(() => {
  const paths = Object.freeze({
    illustrated: './prototypes/illustrated/index.html',
    geometry: './prototypes/geometry/index.html'
  });
  const storageKey = 'the-locket.review-choice';
  const frame = document.getElementById('study');
  const status = document.getElementById('status');
  const controls = document.getElementById('review-controls');
  const settings = document.getElementById('settings');
  const menu = document.getElementById('study-menu');
  const buttons = [...document.querySelectorAll('[data-study]')];
  const known = key => Object.hasOwn(paths, key);
  let available = {};
  let active = null;
  let finalMode = null;

  function savedChoice() {
    try { return localStorage.getItem(storageKey); } catch { return null; }
  }
  function recordChoice(key) {
    try { localStorage.setItem(storageKey, key); } catch { /* optional */ }
    try {
      const url = new URL(location.href);
      url.searchParams.set('prototype', key);
      history.replaceState(null, '', url);
    } catch { /* choice still works */ }
  }
  function choose(key, remember = true) {
    if (!known(key) || !available[key] || (finalMode && key !== finalMode)) return false;
    if (active !== key) {
      active = key;
      frame.src = paths[key];
      frame.hidden = false;
      status.hidden = true;
    }
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.study === key));
    }
    if (remember && !finalMode) recordChoice(key);
    return true;
  }
  function closeMenu(returnFocus = false) {
    menu.hidden = true;
    settings.setAttribute('aria-expanded', 'false');
    if (returnFocus) settings.focus();
  }
  settings.addEventListener('click', () => {
    if (!menu.hidden) { closeMenu(); return; }
    menu.hidden = false;
    settings.setAttribute('aria-expanded', 'true');
    (buttons.find(b => b.dataset.study === active && !b.disabled)
      ?? buttons.find(b => !b.disabled) ?? settings).focus();
  });
  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (choose(button.dataset.study)) closeMenu(true);
    });
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      closeMenu(true);
    }
  });
  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && !controls.contains(event.target)) closeMenu();
  });
  window.addEventListener('blur', () => {
    if (!menu.hidden && document.activeElement === frame) closeMenu();
  });

  async function loadConfig() {
    try {
      const response = await fetch('./availability.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('No build manifest');
      const config = await response.json();
      available = Object.fromEntries(Object.keys(paths).map(key => [key, config.available?.[key] === true]));
      finalMode = known(config.final) ? config.final : null;
    } catch {
      // A source checkout served by a static server can be previewed without a build.
      // Treat a missing route (including a generic static host fallback page) as unavailable.
      await Promise.all(Object.keys(paths).map(async key => {
        try {
          const response = await fetch(paths[key], { cache: 'no-store' });
          const content = response.ok ? await response.text() : '';
          available[key] = response.ok && content.length > 0 && !content.includes('id="study-menu"');
        } catch { available[key] = false; }
      }));
    }
    for (const button of buttons) {
      const key = button.dataset.study;
      button.disabled = !available[key];
      if (button.disabled) button.querySelector('small').textContent = 'Not ready yet';
    }
    if (finalMode) {
      if (!choose(finalMode, false)) status.textContent = 'The keepsake is being prepared.';
      return;
    }
    const requested = new URLSearchParams(location.search).get('prototype');
    const initial = [requested, savedChoice(), 'illustrated', 'geometry'].find(key => known(key) && available[key]);
    if (!initial) {
      status.textContent = 'The studies are still being prepared.';
      return;
    }
    controls.hidden = false;
    choose(initial, false);
  }
  loadConfig();
})();
