// Christmas Dinner Planner — Dish page (Phase 3).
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

  const dishId = new URLSearchParams(location.search).get('id');
  let dish = null;
  let people = [];
  let stores = [];
  let waitsTarget = null; // { kind: 'task'|'goal', id: <task id, or dish id for the goal> }
  let appLocked = false;

  document.addEventListener('DOMContentLoaded', boot);

  async function boot() {
    if (!dishId) {
      document.getElementById('dish-header').innerHTML = `<div class="dish-not-found">No dish selected — go back to <a href="index.html">Home</a> and pick one.</div>`;
      return;
    }
    if (!supabase) {
      document.getElementById('dish-header').innerHTML = `<div class="dish-not-found">Not connected to Supabase.</div>`;
      return;
    }
    await Promise.all([loadPeople(), loadStores(), loadAppSettings()]);
    await loadDish();
  }

  async function loadAppSettings() {
    const { data } = await supabase.from('app_settings').select('locked').eq('id', 1).maybeSingle();
    appLocked = !!(data && data.locked);
  }

  async function loadPeople() {
    const { data } = await supabase.from('people').select('*').order('name');
    people = data || [];
  }

  async function loadStores(preselectId) {
    const { data } = await supabase.from('stores').select('*').order('name');
    stores = data || [];
    document.getElementById('new-ingredient-store').innerHTML =
      '<option value="">No store</option>' +
      stores.map(s => `<option value="${s.id}" ${s.id === preselectId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('') +
      '<option value="__new__">+ Add new store…</option>';
  }

  window.handleStoreSelect = function (selectEl) {
    if (selectEl.value === '__new__') {
      selectEl.value = '';
      openNewStoreModal();
    }
  };

  let newStoreTargetIngredientId = null;

  window.handleIngredientStoreSelect = async function (ingredientId, selectEl) {
    if (selectEl.value === '__new__') {
      selectEl.value = '';
      newStoreTargetIngredientId = ingredientId;
      openNewStoreModal();
      return;
    }
    if (!supabase) return showToast('Not connected to Supabase.');
    const storeId = selectEl.value || null;
    const { error } = await supabase.from('ingredients').update({ store_id: storeId }).eq('id', ingredientId);
    if (error) return showToast('Could not update store: ' + error.message);
    await loadDish();
  };

  window.openNewStoreModal = function () {
    document.getElementById('ns-name').value = '';
    document.getElementById('new-store-overlay').classList.add('open');
  };
  window.closeNewStoreModal = function () {
    document.getElementById('new-store-overlay').classList.remove('open');
    newStoreTargetIngredientId = null;
  };
  window.submitNewStore = async function () {
    if (!supabase) return showToast('Not connected to Supabase.');
    const name = document.getElementById('ns-name').value.trim();
    if (!name) return showToast('Give this store a name.');
    const { data, error } = await supabase.from('stores').insert({ name }).select().single();
    if (error) return showToast('Could not add store: ' + error.message);
    const targetIngredientId = newStoreTargetIngredientId;
    document.getElementById('new-store-overlay').classList.remove('open');
    newStoreTargetIngredientId = null;
    if (targetIngredientId) {
      await supabase.from('ingredients').update({ store_id: data.id }).eq('id', targetIngredientId);
      await loadStores();
      await loadDish();
    } else {
      await loadStores(data.id);
    }
  };

  async function loadDish() {
    const { data, error } = await supabase
      .from('dishes')
      .select('*, people(id, name), ingredients(*), tasks(*)')
      .eq('id', dishId)
      .single();

    if (error || !data) {
      document.getElementById('dish-header').innerHTML = `<div class="dish-not-found">Couldn't load that dish. ${error ? escapeHtml(error.message) : ''}</div>`;
      return;
    }
    dish = data;
    document.getElementById('dish-body').style.display = '';
    renderAll();
  }

  function renderAll() {
    renderHeader();
    renderIngredients();
    renderTasks();
    renderGoalCard();
    renderLockBanner();
  }

  function renderLockBanner() {
    const el = document.getElementById('lock-banner');
    if (el) el.style.display = appLocked ? 'flex' : 'none';
    document.querySelectorAll('.theme-toggle, .theme-toggle-phone').forEach(btn => {
      btn.classList.toggle('app-locked', appLocked);
    });
    const addIng = document.getElementById('add-ingredient-toggle-btn');
    const addTask = document.getElementById('add-task-toggle-btn');
    if (addIng) addIng.style.display = appLocked ? 'none' : '';
    if (addTask) addTask.style.display = appLocked ? 'none' : '';
  }

  // ---------- Progress ----------
  function dishProgress() {
    const ingredients = dish.ingredients || [];
    const tasks = dish.tasks || [];
    const boughtCount = ingredients.filter(i => i.bought).length;
    const boughtPct = ingredients.length ? Math.round((boughtCount / ingredients.length) * 100) : 0;
    const doneCount = tasks.filter(t => t.done).length + (dish.goal_done ? 1 : 0);
    const doneTotal = tasks.length + 1;
    const donePct = Math.round((doneCount / doneTotal) * 100);
    return { boughtCount, boughtTotal: ingredients.length, boughtPct, doneCount, doneTotal, donePct };
  }

  // ---------- Header ----------
  function renderHeader() {
    const p = dishProgress();
    document.getElementById('dish-header').innerHTML = `
      <img src="assets/garland-dish.png" alt="" class="garland-dish-img">
      <div id="dish-sparks"></div>
      <a href="index.html" class="back-link">‹ The menu</a>
      <div class="dish-header-row">
        <div class="dish-emoji-tile">${dish.emoji}</div>
        <div class="dish-title-col">
          <h1 id="dish-name" class="dish-name" ${appLocked ? '' : 'onclick="editDishName()"'}>${escapeHtml(dish.name)}</h1>
          <div class="owner-row laptop-only">Made by
            ${people.map(p2 => `<button class="owner-btn ${dish.owner_id === p2.id ? 'active' : ''}" ${appLocked ? 'disabled' : `onclick="setOwner('${p2.id}')"`}>${escapeHtml(p2.name)}</button>`).join('')}
          </div>
          <div class="phone-note">Edit this on your laptop.</div>
          <div class="recipe-photo-row">
            ${appLocked
              ? (dish.recipe_photo_url
                  ? `<img src="${escapeHtml(dish.recipe_photo_url)}" class="recipe-thumb" alt="Recipe photo" onclick="openRecipeLightbox()"><span style="font-size:12px;color:var(--muted-2);">🔒 Locked</span>`
                  : `<span style="font-size:12px;color:var(--muted-2);">🔒 Recipe photo locked</span>`)
              : (dish.recipe_photo_url
                  ? `<img src="${escapeHtml(dish.recipe_photo_url)}" class="recipe-thumb" alt="Recipe photo" onclick="openRecipeLightbox()">
                     <button type="button" class="recipe-remove-btn" title="Remove recipe photo" onclick="removeRecipePhoto()">×</button>`
                  : `<label class="recipe-add-btn">+ Recipe photo<input type="file" accept="image/*" style="display:none" onchange="handleRecipePhotoUpload(event)"></label>`)}
          </div>
        </div>
        <div class="dish-progress-card">
          <div class="progress-row">
            <div class="progress-label"><span>🛒 Bought</span><span>${p.boughtCount} of ${p.boughtTotal}</span></div>
            <div class="bar-track"><div class="bar-fill bought" style="width:${p.boughtPct}%"></div></div>
          </div>
          <div class="progress-row">
            <div class="progress-label"><span>🔪 Done</span><span>${p.doneCount} of ${p.doneTotal}</span></div>
            <div class="bar-track"><div class="bar-fill done" style="width:${p.donePct}%"></div></div>
          </div>
        </div>
      </div>
    `;
    renderDishSparks();
  }

  function seededRandom(seed) {
    return ((Math.sin(seed) * 43758.5453) % 1 + 1) % 1;
  }

  function renderDishSparks() {
    const container = document.getElementById('dish-sparks');
    if (!container) return;
    let html = '';
    for (let i = 0; i < 40; i++) {
      const r = n => seededRandom(i * 7.1 + n * 33.3);
      const x = Math.round(10 + i * 30 + r(1) * 12);
      const y = Math.round(18 + r(2) * 18);
      const size = 7 + Math.round(r(3) * 5);
      const dur = (1.3 + r(4) * 1.8).toFixed(1);
      const delay = (-r(5) * 3).toFixed(1);
      html += `<span class="tw" style="left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:radial-gradient(circle,#FFFBEA 0%,#F5D57A 35%,transparent 70%);box-shadow:0 0 12px 3px rgba(245,213,122,.6);animation-duration:${dur}s;animation-delay:${delay}s"></span>`;
    }
    container.innerHTML = html;
  }


  window.editDishName = function () {
    const el = document.getElementById('dish-name');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = dish.name;
    input.className = 'dish-name-input';
    el.replaceWith(input);
    input.focus();
    input.select();
    const save = async () => {
      const newName = input.value.trim();
      if (newName && newName !== dish.name) {
        dish.name = newName;
        await supabase.from('dishes').update({ name: newName }).eq('id', dishId);
      }
      renderHeader();
    };
    input.addEventListener('blur', save);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  };

  window.setOwner = async function (personId) {
    dish.owner_id = personId;
    dish.people = people.find(p => p.id === personId) || null;
    renderHeader();
    await supabase.from('dishes').update({ owner_id: personId }).eq('id', dishId);
  };

  // ---------- Ingredients ----------
  function renderIngredients() {
    const el = document.getElementById('ingredient-list');
    const ingredients = dish.ingredients || [];
    if (ingredients.length === 0) {
      el.innerHTML = `<div class="dyn-empty">No ingredients yet.</div>`;
      return;
    }
    el.innerHTML = ingredients.map(i => {
      return `
        <label class="dyn-row ${i.bought ? 'is-done' : ''} ${appLocked ? 'dyn-row-frozen' : ''}">
          <input type="checkbox" ${i.bought ? 'checked' : ''} ${appLocked ? 'disabled' : `onchange="toggleIngredientBought('${i.id}', this.checked)"`}>
          <span class="dyn-row-name">${escapeHtml(i.name)}${i.amount ? ` <span class="dyn-row-amount">(${escapeHtml(i.amount)})</span>` : ''}</span>
          <select class="store-tag-select" ${appLocked ? 'disabled' : `onclick="event.stopPropagation()" onchange="handleIngredientStoreSelect('${i.id}', this)"`}>
            <option value="">No store</option>
            ${stores.map(s => `<option value="${s.id}" ${i.store_id === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
            ${appLocked ? '' : '<option value="__new__">+ Add new store…</option>'}
          </select>
          ${appLocked ? '' : `<button type="button" class="row-remove" onclick="deleteIngredient('${i.id}')">×</button>`}
        </label>
      `;
    }).join('');
  }

  window.toggleAddIngredient = function () {
    const row = document.getElementById('add-ingredient-row');
    row.style.display = row.style.display === 'none' ? 'flex' : 'none';
  };

  window.submitIngredient = async function () {
    const name = document.getElementById('new-ingredient-name').value.trim();
    if (!name) return;
    const amount = document.getElementById('new-ingredient-amount').value.trim() || null;
    const storeId = document.getElementById('new-ingredient-store').value || null;
    const { error } = await supabase.from('ingredients').insert({ dish_id: dishId, name, amount, store_id: storeId });
    if (error) return showToast('Could not add ingredient: ' + error.message);
    document.getElementById('new-ingredient-name').value = '';
    document.getElementById('new-ingredient-amount').value = '';
    document.getElementById('add-ingredient-row').style.display = 'none';
    await loadDish();
  };

  window.toggleIngredientBought = async function (id, bought) {
    const { error } = await supabase.from('ingredients').update({ bought }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadDish();
    if (!bought) await flagDownstreamIfUnmet();
  };

  window.deleteIngredient = function (id) {
    const row = (dish.ingredients || []).find(i => i.id === id);
    if (!row) return;
    deleteRowWithUndo({ table: 'ingredients', row, list: dish.ingredients, label: row.name || 'ingredient' });
  };

  // ---------- Tasks ----------
  function refsSatisfied(waitsFor, ingredientsById, tasksById) {
    return (waitsFor || []).every(ref => {
      if (ref.type === 'ingredient') return ingredientsById.get(ref.id)?.bought;
      if (ref.type === 'task') return tasksById.get(ref.id)?.done;
      return true;
    });
  }

  // A task left checked off after one of its own dependencies got unchecked
  // isn't silently un-completed (the work may still be done) — it's flagged
  // so the user notices the dependency reopened underneath it.
  async function flagDownstreamIfUnmet() {
    const ingredientsById = new Map((dish.ingredients || []).map(i => [i.id, i]));
    const tasksById = new Map((dish.tasks || []).map(t => [t.id, t]));
    const toFlag = (dish.tasks || []).filter(t =>
      t.done && !t.flagged && !refsSatisfied(t.waits_for, ingredientsById, tasksById));
    if (!toFlag.length) return;
    await supabase.from('tasks').update({ flagged: true }).in('id', toFlag.map(t => t.id));
    toFlag.forEach(t => { t.flagged = true; });
    renderAll();
  }

  function waitingOnLabel(waitsFor, ingredientsById, tasksById) {
    const names = (waitsFor || [])
      .filter(ref => !(ref.type === 'ingredient' ? ingredientsById.get(ref.id)?.bought : tasksById.get(ref.id)?.done))
      .map(ref => (ref.type === 'ingredient' ? ingredientsById.get(ref.id)?.name : tasksById.get(ref.id)?.name))
      .filter(Boolean);
    return names.length ? `Waiting on: ${names.join(', ')}` : '';
  }

  function renderTasks() {
    const el = document.getElementById('task-list');
    const tasks = dish.tasks || [];
    const ingredientsById = new Map((dish.ingredients || []).map(i => [i.id, i]));
    const tasksById = new Map(tasks.map(t => [t.id, t]));

    if (tasks.length === 0) {
      el.innerHTML = `<div class="dyn-empty">No tasks yet.</div>`;
      return;
    }

    el.innerHTML = tasks.map(t => {
      const ready = refsSatisfied(t.waits_for, ingredientsById, tasksById);
      const locked = !t.done && !ready;
      const waitingText = locked ? waitingOnLabel(t.waits_for, ingredientsById, tasksById) : '';
      return `
        <div class="dyn-row task-row ${t.done ? 'is-done' : ''} ${locked ? 'is-locked' : ''} ${appLocked ? 'dyn-row-frozen' : ''}">
          ${locked
            ? `<span class="lock-icon" title="Locked">🔒</span>`
            : `<input type="checkbox" ${t.done ? 'checked' : ''} ${appLocked ? 'disabled' : `onchange="toggleTaskDone('${t.id}', this.checked)"`}>`}
          <div class="task-row-main">
            <span class="dyn-row-name">${escapeHtml(t.name)}</span>
            ${waitingText ? `<div class="waiting-text">${escapeHtml(waitingText)}</div>` : ''}
            ${t.flagged ? `<div class="recheck-flag">⚠️ Dependency reopened — recheck this</div>` : ''}
          </div>
          ${appLocked ? '' : `<button type="button" class="waits-edit-btn laptop-only" title="Set waits-for" onclick="openWaitsModal('task', '${t.id}')">⛓</button>
          <button type="button" class="row-remove" onclick="deleteTask('${t.id}')">×</button>`}
        </div>
      `;
    }).join('');
  }

  window.toggleAddTask = function () {
    const row = document.getElementById('add-task-row');
    row.style.display = row.style.display === 'none' ? 'flex' : 'none';
  };

  window.submitTask = async function () {
    const name = document.getElementById('new-task-name').value.trim();
    if (!name) return;
    const { error } = await supabase.from('tasks').insert({ dish_id: dishId, name });
    if (error) return showToast('Could not add task: ' + error.message);
    document.getElementById('new-task-name').value = '';
    document.getElementById('add-task-row').style.display = 'none';
    await loadDish();
  };

  window.toggleTaskDone = async function (id, done) {
    const { error } = await supabase.from('tasks').update({ done, flagged: false }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadDish();
    if (!done) await flagDownstreamIfUnmet();
  };

  window.deleteTask = function (id) {
    const row = (dish.tasks || []).find(t => t.id === id);
    if (!row) return;
    deleteRowWithUndo({ table: 'tasks', row, list: dish.tasks, label: row.name || 'task' });
  };

  // ---------- Goal card ----------
  function renderGoalCard() {
    const tasksById = new Map((dish.tasks || []).map(t => [t.id, t]));
    const waitsFor = (dish.goal_waits_for || []).map(id => ({ type: 'task', id }));
    const ready = waitsFor.every(ref => tasksById.get(ref.id)?.done);
    const locked = !dish.goal_done && !ready;
    const waitingNames = waitsFor
      .filter(ref => !tasksById.get(ref.id)?.done)
      .map(ref => tasksById.get(ref.id)?.name)
      .filter(Boolean);

    document.getElementById('goal-card').innerHTML = `
      <div class="goal-candycane">
        <div class="goal-inner">
          <span class="goal-icon">🎯</span>
          <div class="goal-text">
            <div class="goal-eyebrow">Goal${dish.people ? ' · ' + escapeHtml(dish.people.name) : ''}</div>
            <div class="goal-name">${escapeHtml(dish.goal_name)}</div>
            ${locked && waitingNames.length ? `<div class="goal-waiting">Waiting on ${escapeHtml(waitingNames.join(', '))}</div>` : ''}
          </div>
          ${locked
            ? `<span class="lock-icon" title="Locked">🔒</span>`
            : `<input type="checkbox" ${dish.goal_done ? 'checked' : ''} ${appLocked ? 'disabled' : `onchange="toggleGoalDone(this.checked)"`}>`}
          ${appLocked ? '' : `<button type="button" class="waits-edit-btn goal-waits-btn laptop-only" title="Set waits-for" onclick="openWaitsModal('goal', '${dishId}')">⛓</button>`}
        </div>
      </div>
    `;
  }

  window.toggleGoalDone = async function (done) {
    const { error } = await supabase.from('dishes').update({ goal_done: done }).eq('id', dishId);
    if (error) return showToast('Could not update goal: ' + error.message);
    await loadDish();
  };

  // ---------- Waits-for picker (shared by tasks and the goal) ----------
  // Cycle prevention: a task can't wait on anything that (directly or
  // transitively, within this dish) already waits on it.
  function wouldCreateCycle(candidateTaskId, targetTaskId) {
    const tasks = dish.tasks || [];
    const visited = new Set();
    const stack = [candidateTaskId];
    while (stack.length) {
      const current = stack.pop();
      if (current === targetTaskId) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      const t = tasks.find(x => x.id === current);
      (t?.waits_for || []).forEach(ref => { if (ref.type === 'task') stack.push(ref.id); });
    }
    return false;
  }

  window.openWaitsModal = function (kind, id) {
    waitsTarget = { kind, id };
    const isGoal = kind === 'goal';
    document.getElementById('waits-modal-title').textContent = isGoal ? 'Goal waits for' : 'Task waits for';

    const currentTask = isGoal ? null : (dish.tasks || []).find(t => t.id === id);
    const currentRefs = isGoal ? (dish.goal_waits_for || []).map(tid => ({ type: 'task', id: tid })) : (currentTask?.waits_for || []);
    const currentKeys = new Set(currentRefs.map(r => `${r.type}:${r.id}`));

    const ingredientOptions = isGoal ? [] : (dish.ingredients || []);
    const taskOptions = (dish.tasks || []).filter(t => {
      if (!isGoal && t.id === id) return false; // a task can't wait on itself
      if (!isGoal && wouldCreateCycle(t.id, id)) return false; // would create a cycle
      return true;
    });

    const el = document.getElementById('waits-picker-list');
    el.innerHTML = [
      ...ingredientOptions.map(i => `
        <label class="dyn-row"><input type="checkbox" value="ingredient:${i.id}" ${currentKeys.has(`ingredient:${i.id}`) ? 'checked' : ''}> 🧾 ${escapeHtml(i.name)}</label>
      `),
      ...taskOptions.map(t => `
        <label class="dyn-row"><input type="checkbox" value="task:${t.id}" ${currentKeys.has(`task:${t.id}`) ? 'checked' : ''}> ✅ ${escapeHtml(t.name)}</label>
      `)
    ].join('') || `<div class="dyn-empty">Nothing else on this dish yet to wait on.</div>`;

    document.getElementById('waits-modal-overlay').classList.add('open');
  };

  window.closeWaitsModal = function () {
    document.getElementById('waits-modal-overlay').classList.remove('open');
    waitsTarget = null;
  };

  window.saveWaitsFor = async function () {
    if (!waitsTarget) return;
    const checked = [...document.querySelectorAll('#waits-picker-list input:checked')].map(i => i.value);
    const refs = checked.map(v => { const [type, id] = v.split(':'); return { type, id }; });

    if (waitsTarget.kind === 'goal') {
      const taskIds = refs.filter(r => r.type === 'task').map(r => r.id);
      await supabase.from('dishes').update({ goal_waits_for: taskIds }).eq('id', dishId);
    } else {
      await supabase.from('tasks').update({ waits_for: refs }).eq('id', waitsTarget.id);
    }
    closeWaitsModal();
    await loadDish();
  };

  // ---------- Utilities ----------
  const RECIPE_PHOTO_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic' };
  function resolveContentType(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    return RECIPE_PHOTO_MIME[ext] || file.type || 'application/octet-stream';
  }

  window.handleRecipePhotoUpload = async function (event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!supabase) return showToast('Not connected to Supabase.');
    const path = `christmas-dinner/recipes/${dishId}/${Date.now()}-${file.name}`;
    const buffer = await file.arrayBuffer();
    const { error: upErr } = await supabase.storage.from('studio-hub-files').upload(path, buffer, {
      upsert: true,
      contentType: resolveContentType(file)
    });
    if (upErr) return showToast('Upload failed: ' + upErr.message);
    const url = supabase.storage.from('studio-hub-files').getPublicUrl(path).data.publicUrl;
    const { error } = await supabase.from('dishes').update({ recipe_photo_url: url }).eq('id', dishId);
    if (error) return showToast('Could not save photo: ' + error.message);
    await loadDish();
  };

  window.removeRecipePhoto = async function () {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('dishes').update({ recipe_photo_url: null }).eq('id', dishId);
    if (error) return showToast('Could not remove photo: ' + error.message);
    await loadDish();
  };

  window.openRecipeLightbox = function () {
    if (!dish.recipe_photo_url) return;
    document.getElementById('recipe-lightbox-img').src = dish.recipe_photo_url;
    document.getElementById('recipe-lightbox-overlay').classList.add('open');
  };
  window.closeRecipeLightbox = function () {
    document.getElementById('recipe-lightbox-overlay').classList.remove('open');
  };

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function showToast(msg, opts) {
    const el = document.getElementById('toast');
    el.innerHTML = '';
    el.appendChild(document.createTextNode(msg));
    if (opts && opts.actionLabel) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = opts.actionLabel;
      btn.onclick = () => { opts.onAction(); el.classList.remove('show'); };
      el.appendChild(btn);
    }
    el.classList.add('show');
    clearTimeout(showToast._t);
    const duration = (opts && opts.duration) || 2800;
    showToast._t = setTimeout(() => el.classList.remove('show'), duration);
  }

  // ---------- Undo-able row deletes ----------
  function deleteRowWithUndo({ table, row, list, label }) {
    const idx = list.findIndex(r => r.id === row.id);
    if (idx === -1) return;
    list.splice(idx, 1);
    renderAll();
    let undone = false;
    const timer = setTimeout(async () => {
      if (undone) return;
      await supabase.from(table).delete().eq('id', row.id);
    }, 5000);
    showToast(`Removed ${label}.`, {
      actionLabel: 'Undo',
      duration: 5000,
      onAction: () => {
        undone = true;
        clearTimeout(timer);
        list.splice(idx, 0, row);
        renderAll();
      }
    });
  }
})();
