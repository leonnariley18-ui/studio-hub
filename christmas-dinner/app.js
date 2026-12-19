// Christmas Dinner Planner — Phase 1: just confirm the xmas_dinner schema
// is reachable (read the seeded dishes, prove a write round-trips) before
// any real screens get built on top of it.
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

  const statusEl = document.getElementById('status');
  const dishListEl = document.getElementById('dish-list');
  const writeTestBtn = document.getElementById('write-test-btn');

  async function loadDishes() {
    if (!supabase) {
      statusEl.textContent = 'Could not create a Supabase client — check config.js.';
      statusEl.className = 'status-line error';
      return;
    }

    const { data, error } = await supabase
      .from('dishes')
      .select('id, name, emoji, goal_name, goal_done, people(name)')
      .order('sort_order');

    if (error) {
      statusEl.textContent = 'Could not read xmas_dinner.dishes: ' + error.message;
      statusEl.className = 'status-line error';
      return;
    }

    statusEl.textContent = `Connected — ${data.length} dish${data.length === 1 ? '' : 'es'} loaded from xmas_dinner.`;
    statusEl.className = 'status-line ok';

    dishListEl.innerHTML = data.map(d => `
      <div class="dish-tile">
        <span class="emoji">${d.emoji}</span>
        <span>${escapeHtml(d.name)}</span>
        ${d.people ? `<span class="who">${escapeHtml(d.people.name)}</span>` : ''}
      </div>
    `).join('');

    if (data.length > 0) {
      writeTestBtn.dataset.dishId = data[0].id;
      writeTestBtn.dataset.wasGoalDone = data[0].goal_done;
      writeTestBtn.style.display = '';
    }
  }

  window.runWriteTest = async function () {
    const resultEl = document.getElementById('write-result');
    const dishId = writeTestBtn.dataset.dishId;
    const original = writeTestBtn.dataset.wasGoalDone === 'true';

    const { error: upErr } = await supabase.from('dishes').update({ goal_done: !original }).eq('id', dishId);
    if (upErr) {
      resultEl.textContent = 'Write failed: ' + upErr.message;
      resultEl.className = 'status-line error';
      return;
    }

    const { error: revertErr } = await supabase.from('dishes').update({ goal_done: original }).eq('id', dishId);
    if (revertErr) {
      resultEl.textContent = 'Wrote successfully but revert failed: ' + revertErr.message;
      resultEl.className = 'status-line error';
      return;
    }

    resultEl.textContent = 'Write + revert round-tripped cleanly. The data layer is solid.';
    resultEl.className = 'status-line ok';
  };

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  document.addEventListener('DOMContentLoaded', loadDishes);
})();
