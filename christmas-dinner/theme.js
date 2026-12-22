// Christmas Dinner Planner — day/night toggle (Phase 8).
// Remembered per device via localStorage; defaults to the device's own
// light/dark setting the first time. Prints are unaffected — this never
// touches print.css's own always-light templates.
(function () {
  const STORAGE_KEY = 'xmas-dinner-theme';

  function getStoredTheme() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function getPreferredTheme() {
    const stored = getStoredTheme();
    if (stored === 'light' || stored === 'dark') return stored;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('.theme-toggle, .theme-toggle-phone').forEach(btn => {
      btn.textContent = theme === 'dark' ? '☀️' : '🌙';
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to day' : 'Switch to night');
    });
    updateSnow(theme);
  }

  window.toggleTheme = function () {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(STORAGE_KEY, next); } catch (e) { /* ignore */ }
    applyTheme(next);
  };

  // A few slow falling snowflakes, night-only, skipped under reduced-motion.
  function updateSnow(theme) {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let layer = document.getElementById('night-snow');
    if (theme !== 'dark' || reduced) {
      if (layer) layer.remove();
      return;
    }
    if (layer) return;
    layer = document.createElement('div');
    layer.id = 'night-snow';
    layer.className = 'night-snow';
    const flakes = 14;
    let html = '';
    for (let i = 0; i < flakes; i++) {
      const left = Math.round((i / flakes) * 100 + (i % 3) * 2);
      const dur = (14 + (i % 5) * 4).toFixed(1);
      const delay = (-(i * 2.3)).toFixed(1);
      const size = 4 + (i % 3) * 2;
      html += `<span class="snowflake" style="left:${left}%;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${delay}s"></span>`;
    }
    layer.innerHTML = html;
    document.body.appendChild(layer);
  }

  document.addEventListener('DOMContentLoaded', () => applyTheme(getPreferredTheme()));
})();
