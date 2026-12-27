// Christmas Dinner Planner — Home screen (Phase 2).
(function () {
  const cfg = window.XMAS_DINNER_CONFIG;
  let supabase = null;
  try {
    if (window.supabase) {
      supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        db: { schema: cfg.schema }
      });
    }
  } catch (e) {
    console.error('Supabase client failed to initialize:', e);
  }

  const DINNER_DATE = new Date(2026, 11, 25); // Dec 25, 2026, per the spec

  let dishes = [];
  let appLocked = false;

  // ---------- Boot ----------
  document.addEventListener('DOMContentLoaded', () => {
    renderTreeSparks();
    renderGarlandGlints();
    loadHomeData();
  });

  async function loadHomeData() {
    if (!supabase) {
      document.getElementById('sleeps-headline').textContent = 'Not connected to Supabase.';
      return;
    }
    const [dishRes, settingsRes] = await Promise.all([
      supabase.from('dishes').select('*, ingredients(*), tasks(*)').order('sort_order'),
      supabase.from('app_settings').select('locked').eq('id', 1).maybeSingle()
    ]);

    if (dishRes.error) {
      document.getElementById('sleeps-headline').textContent = 'Could not load dishes.';
      showToast('Load failed: ' + dishRes.error.message);
      return;
    }

    dishes = dishRes.data || [];
    appLocked = !!(settingsRes.data && settingsRes.data.locked);
    renderAll();
  }

  function renderAll() {
    renderHeadline();
    renderStatsLine();
    renderDishGrid();
    renderReadyToDo();
    renderLockBanner();
  }

  function renderLockBanner() {
    const el = document.getElementById('lock-banner');
    if (el) el.style.display = appLocked ? 'flex' : 'none';
    document.querySelectorAll('.theme-toggle, .theme-toggle-phone').forEach(btn => {
      btn.classList.toggle('app-locked', appLocked);
    });
  }

  // ---------- Headline ----------
  function renderHeadline() {
    const msUntil = DINNER_DATE.setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0);
    const days = Math.max(0, Math.ceil(msUntil / 86400000));
    const label = days === 1 ? 'One sleep till dinner' : `${days} sleeps till dinner`;
    document.getElementById('sleeps-headline').textContent = days === 0 ? "It's dinner day!" : label;
  }

  // ---------- Progress math ----------
  // bought/done are 0 (an empty track, not NaN%) whenever a dish has no
  // ingredients/tasks yet — true for every dish until the Dish page (Phase 3)
  // lets you add them.
  function dishProgress(dish) {
    const ingredients = dish.ingredients || [];
    const tasks = dish.tasks || [];
    const boughtCount = ingredients.filter(i => i.bought).length;
    const boughtPct = ingredients.length ? Math.round((boughtCount / ingredients.length) * 100) : 0;

    const doneCount = tasks.filter(t => t.done).length + (dish.goal_done ? 1 : 0);
    const doneTotal = tasks.length + 1; // +1 for the goal itself
    const donePct = Math.round((doneCount / doneTotal) * 100);

    return { boughtCount, boughtTotal: ingredients.length, boughtPct, doneCount, doneTotal, donePct };
  }

  function renderStatsLine() {
    let boughtCount = 0, boughtTotal = 0, doneCount = 0, doneTotal = 0;
    dishes.forEach(d => {
      const p = dishProgress(d);
      boughtCount += p.boughtCount; boughtTotal += p.boughtTotal;
      doneCount += p.doneCount; doneTotal += p.doneTotal;
    });
    document.getElementById('stats-line').innerHTML = `
      <div class="bought"><b>${boughtCount}</b> / ${boughtTotal} bought</div>
      <div class="done"><b>${doneCount}</b> / ${doneTotal} tasks done</div>
    `;
  }

  // ---------- Dish grid ----------
  function renderDishGrid() {
    const el = document.getElementById('dish-grid');
    if (dishes.length === 0) {
      el.innerHTML = `<div class="ready-empty">No dishes yet.</div>`;
      return;
    }
    el.innerHTML = dishes.map(d => {
      const p = dishProgress(d);
      const who = d.people ? escapeHtml(d.people.name) : '';
      const complete = p.donePct === 100;
      return `
        <a href="dishes.html?id=${d.id}" class="dish-tile ${complete ? 'dish-tile-complete' : ''}">
          <div class="dish-tile-top">
            <span class="emoji">${d.emoji}</span>
            <span class="name">${escapeHtml(d.name)}</span>
            ${complete ? `<span class="dish-tile-done-badge" title="Done">✓</span>` : (who ? `<span class="who">${who}</span>` : '')}
          </div>
          <div class="dish-bars">
            <div class="bar-track"><div class="bar-fill bought" style="width:${p.boughtPct}%"></div></div>
            <div class="bar-track"><div class="bar-fill done" style="width:${p.donePct}%"></div></div>
          </div>
        </a>
      `;
    }).join('');
  }

  // ---------- Ready to do ----------
  // A task is ready when it's not done, not flagged, and every ref in its
  // waits_for is satisfied (ingredient bought / task done).
  function isTaskReady(task, allIngredientsById, allTasksById) {
    if (task.done || task.flagged) return false;
    const waits = task.waits_for || [];
    return waits.every(ref => {
      if (ref.type === 'ingredient') return allIngredientsById.get(ref.id)?.bought;
      if (ref.type === 'task') return allTasksById.get(ref.id)?.done;
      return true;
    });
  }

  function renderReadyToDo() {
    const allIngredientsById = new Map();
    const allTasksById = new Map();
    dishes.forEach(d => {
      (d.ingredients || []).forEach(i => allIngredientsById.set(i.id, i));
      (d.tasks || []).forEach(t => allTasksById.set(t.id, t));
    });

    const ready = [];
    dishes.forEach(d => {
      (d.tasks || []).forEach(t => {
        if (isTaskReady(t, allIngredientsById, allTasksById)) {
          ready.push({ task: t, dish: d });
        }
      });
    });

    const el = document.getElementById('ready-list');
    if (ready.length === 0) {
      el.innerHTML = `<div class="ready-empty">Nothing ready yet — add some tasks on a dish page to see them here.</div>`;
      return;
    }
    el.innerHTML = ready.map(({ task, dish }) => `
      <label class="ready-row">
        <input type="checkbox" onchange="window.completeTask('${task.id}')">
        ${dish.emoji} ${escapeHtml(task.name)}
      </label>
    `).join('');
  }

  window.completeTask = async function (taskId) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('tasks').update({ done: true }).eq('id', taskId);
    if (error) return showToast('Could not update task: ' + error.message);
    await loadHomeData();
    showToast('Nice work!');
  };

  // ---------- Decorative sparks/glints (positions generated client-side,
  // same spirit as the mockup's own randomized renderVals()) ----------
  function seededRandom(seed) {
    return ((Math.sin(seed) * 43758.5453) % 1 + 1) % 1;
  }

  function renderTreeSparks() {
    const container = document.getElementById('tree-sparks');
    const cols = [['#FF4D4D', 'rgba(255,77,77,.55)'], ['#FFC93C', 'rgba(255,201,60,.55)'], ['#4DA3FF', 'rgba(77,163,255,.55)'], ['#4CD97B', 'rgba(76,217,123,.5)'], ['#FF7AD9', 'rgba(255,122,217,.5)']];
    let html = '';
    for (let i = 0; i < 30; i++) {
      const r = n => seededRandom(i * 3.7 + n * 91.1);
      const y = 30 + r(1) * 230;
      const half = (y - 20) * 0.42;
      const x = Math.round(135 + (r(2) * 2 - 1) * half);
      const size = 7 + Math.round(r(3) * 5);
      const dur = (1.6 + r(4) * 2.4).toFixed(1);
      const delay = (-r(5) * 3).toFixed(1);
      const [c, g] = cols[i % 5];
      html += `<span class="tw" style="left:${x}px;top:${Math.round(y)}px;width:${size}px;height:${size}px;background:radial-gradient(circle,#FFFFFF 0%,${c} 30%,transparent 70%);box-shadow:0 0 10px 2px ${g};animation-duration:${dur}s;animation-delay:${delay}s"></span>`;
    }
    container.innerHTML = html;
  }

  function renderGarlandGlints() {
    const container = document.getElementById('garland-glints');
    let html = '';
    for (let i = 0; i < 34; i++) {
      const r = n => seededRandom(i * 5.3 + n * 47.7);
      const x = Math.round(20 + i * 34 + r(1) * 18);
      const y = Math.round(18 + r(2) * 70);
      const size = 8 + Math.round(r(3) * 6);
      const dur = (1.4 + r(4) * 2).toFixed(1);
      const delay = (-r(5) * 3).toFixed(1);
      html += `<span class="tw" style="position:absolute;z-index:3;left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:radial-gradient(circle,#FFFDF0 0%,#FFE6A0 35%,transparent 70%);box-shadow:0 0 12px 3px rgba(255,220,140,.55);animation-duration:${dur}s;animation-delay:${delay}s;pointer-events:none"></span>`;
    }
    container.innerHTML = html;
  }

  // ---------- Utilities ----------
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }
})();
