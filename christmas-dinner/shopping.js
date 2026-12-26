// Christmas Dinner Planner — Shopping page (Phase 4).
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

  let ingredients = [];
  let groupBy = 'store'; // matches the mockup's default
  let appLocked = false;

  document.addEventListener('DOMContentLoaded', () => {
    renderShopSparks();
    loadIngredients();
  });

  async function loadIngredients() {
    if (!supabase) {
      document.getElementById('shop-groups').innerHTML = `<div class="dyn-empty">Not connected to Supabase.</div>`;
      return;
    }
    const [ingRes, settingsRes] = await Promise.all([
      supabase.from('ingredients').select('*, dishes(id, name, emoji), stores(id, name)').order('name'),
      supabase.from('app_settings').select('locked').eq('id', 1).maybeSingle()
    ]);

    if (ingRes.error) {
      document.getElementById('shop-groups').innerHTML = `<div class="dyn-empty">Could not load ingredients: ${escapeHtml(ingRes.error.message)}</div>`;
      return;
    }
    ingredients = ingRes.data || [];
    appLocked = !!(settingsRes.data && settingsRes.data.locked);
    renderAll();
  }

  function renderAll() {
    renderStat();
    renderGroupButtons();
    renderGroups();
    renderLockBanner();
  }

  function renderLockBanner() {
    const el = document.getElementById('lock-banner');
    if (el) el.style.display = appLocked ? 'flex' : 'none';
    document.querySelectorAll('.theme-toggle, .theme-toggle-phone').forEach(btn => {
      btn.classList.toggle('app-locked', appLocked);
    });
    const form = document.getElementById('add-loose-form');
    if (form) form.style.display = appLocked ? 'none' : '';
  }

  function renderStat() {
    const bought = ingredients.filter(i => i.bought).length;
    document.getElementById('shop-bought-count').textContent = bought;
    document.getElementById('shop-total-count').textContent = ingredients.length;
  }

  window.setGroupBy = function (g) {
    groupBy = g;
    renderGroupButtons();
    renderGroups();
  };

  window.printShoppingList = function () {
    if (ingredients.length === 0) return showToast('No ingredients yet.');
    const groups = computeGroups().map(g => ({
      label: g.label,
      rows: g.items.map(i => ({
        name: i.name + (i.amount ? ` (${i.amount})` : ''),
        note: groupBy !== 'store' && i.stores ? i.stores.name : '',
        done: i.bought
      }))
    }));
    window.XmasPrint.printChecklist({ typeLabel: 'Shopping', title: 'Shopping List', groups });
  };

  function renderGroupButtons() {
    ['dish', 'store', 'none'].forEach(g => {
      document.getElementById('group-' + g).classList.toggle('active', groupBy === g);
    });
  }

  function computeGroups() {
    if (groupBy === 'none') {
      return [{ key: 'all', label: 'All ingredients', items: ingredients }];
    }
    if (groupBy === 'store') {
      const byStore = new Map();
      ingredients.forEach(i => {
        const key = i.stores ? i.stores.id : '__none__';
        const label = i.stores ? i.stores.name : 'No store assigned';
        if (!byStore.has(key)) byStore.set(key, { key, label, items: [] });
        byStore.get(key).items.push(i);
      });
      return [...byStore.values()];
    }
    // dish
    const byDish = new Map();
    ingredients.forEach(i => {
      const key = i.dishes ? i.dishes.id : '__none__';
      const label = i.dishes ? `${i.dishes.emoji} ${i.dishes.name}` : '✨ Extras';
      if (!byDish.has(key)) byDish.set(key, { key, label, items: [] });
      byDish.get(key).items.push(i);
    });
    return [...byDish.values()];
  }

  function renderGroups() {
    const el = document.getElementById('shop-groups');
    if (ingredients.length === 0) {
      el.innerHTML = `<div class="dyn-empty">No ingredients yet — add some from a dish page.</div>`;
      return;
    }

    const groups = computeGroups();

    el.innerHTML = `<div class="shop-groups-grid">${groups.map(g => {
      const boughtCount = g.items.filter(i => i.bought).length;
      return `
        <section class="shop-group">
          <div class="shop-group-head">
            <div class="shop-group-title">
              <h2>${escapeHtml(g.label)}</h2>
              ${!appLocked && groupBy === 'store' && g.key !== '__none__' ? `<button class="group-rename-btn" title="Rename store" onclick="openRenameStoreModal('${g.key}', '${escapeHtml(g.label).replace(/'/g, "\\'")}')">✏️</button>` : ''}
            </div>
            <span>${boughtCount} of ${g.items.length}</span>
          </div>
          <div class="dyn-list">
            ${g.items.map(i => `
              <label class="dyn-row ${i.bought ? 'is-done' : ''} ${appLocked ? 'dyn-row-frozen' : ''}">
                <input type="checkbox" ${i.bought ? 'checked' : ''} ${appLocked ? 'disabled' : `onchange="toggleBought('${i.id}', this.checked)"`}>
                <span class="dyn-row-name">${escapeHtml(i.name)}${i.amount ? ` <span class="dyn-row-amount">(${escapeHtml(i.amount)})</span>` : ''}</span>
                ${groupBy !== 'store' && i.stores ? `<span class="store-tag">${escapeHtml(i.stores.name)}</span>` : ''}
                ${groupBy !== 'dish' && i.dishes ? `<span class="store-tag">${i.dishes.emoji} ${escapeHtml(i.dishes.name)}</span>` : ''}
              </label>
            `).join('')}
          </div>
        </section>
      `;
    }).join('')}</div>`;
  }

  let renameStoreTargetId = null;
  window.openRenameStoreModal = function (storeId, currentName) {
    renameStoreTargetId = storeId;
    document.getElementById('rs-name').value = currentName;
    document.getElementById('rename-store-overlay').classList.add('open');
  };
  window.closeRenameStoreModal = function () {
    renameStoreTargetId = null;
    document.getElementById('rename-store-overlay').classList.remove('open');
  };
  window.submitRenameStore = async function () {
    if (!renameStoreTargetId) return;
    if (!supabase) return showToast('Not connected to Supabase.');
    const name = document.getElementById('rs-name').value.trim();
    if (!name) return showToast('Give this store a name.');
    const { error } = await supabase.from('stores').update({ name }).eq('id', renameStoreTargetId);
    if (error) return showToast('Could not rename store: ' + error.message);
    closeRenameStoreModal();
    showToast('Store renamed.');
    await loadIngredients();
  };

  window.addLooseIngredient = async function (evt) {
    evt.preventDefault();
    if (!supabase) {
      showToast('Not connected to Supabase.');
      return false;
    }
    const nameEl = document.getElementById('add-loose-name');
    const amountEl = document.getElementById('add-loose-amount');
    const name = nameEl.value.trim();
    if (!name) return false;
    const { error } = await supabase
      .from('ingredients')
      .insert({ dish_id: null, name, amount: amountEl.value.trim() || null });
    if (error) {
      showToast('Could not add item: ' + error.message);
      return false;
    }
    nameEl.value = '';
    amountEl.value = '';
    await loadIngredients();
    return false;
  };

  window.toggleBought = async function (id, bought) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('ingredients').update({ bought }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadIngredients();
  };

  // ---------- Decorative sparks (fixed positions, matching the mockup) ----------
  function renderShopSparks() {
    const container = document.getElementById('shop-sparks');
    const sparks = [
      [150, 60, 8, 1.4, 0], [200, 40, 12, 1.9, -0.37], [230, 95, 16, 2.4, -0.74],
      [290, 30, 8, 2.9, -1.11], [305, 120, 12, 1.4, -1.48], [355, 70, 16, 1.9, -1.85],
      [385, 25, 8, 2.4, -0.22], [185, 135, 12, 2.9, -0.59], [330, 150, 16, 1.4, -0.96],
      [255, 165, 8, 1.9, -1.33]
    ];
    container.innerHTML = sparks.map(([x, y, s, d, dl]) =>
      `<span class="tw" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;background:radial-gradient(circle,#FFFDF0 0%,#F5D57A 35%,transparent 70%);box-shadow:0 0 10px 2px rgba(245,213,122,.55);animation-duration:${d}s;animation-delay:${dl}s"></span>`
    ).join('');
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
