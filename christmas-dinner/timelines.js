// Christmas Dinner Planner — Timelines page (Phase 5).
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

  let timelines = [];
  let dishes = [];
  let tasks = [];
  let ingredients = [];
  let places = [];
  let stores = [];
  let people = [];
  let items = []; // timeline_items
  let selectedId = null;
  let newTimelineDraft = { type: 'shopping', style: 'checklist' };
  let addItemsCheckedIds = new Set();
  let appLocked = false;

  document.addEventListener('DOMContentLoaded', () => {
    setupBulbGlows();
    loadAll();
  });

  // Exact glass centers + colors picked by sampling assets/lights-timelines.png
  // (1400x203 native) so each glow sits on its real bulb instead of guessing.
  const BULB_SPECS = [
    { x: 74, y: 101, color: '90,200,255' },
    { x: 216, y: 99, color: '255,225,90' },
    { x: 354, y: 96, color: '100,220,140' },
    { x: 483, y: 98, color: '255,90,90' },
    { x: 626, y: 98, color: '90,200,255' },
    { x: 769, y: 119, color: '255,225,90' },
    { x: 909, y: 107, color: '100,220,140' },
    { x: 1031, y: 91, color: '255,90,90' },
    { x: 1174, y: 90, color: '90,200,255' },
    { x: 1318, y: 83, color: '255,225,90' }
  ];
  const BULB_IMG_NATIVE_W = 1400;
  const BULB_IMG_NATIVE_H = 203;
  const BULB_DIAMETER_NATIVE = 90;

  function setupBulbGlows() {
    const img = document.getElementById('tl-lights-img');
    const wrap = document.getElementById('tl-lights-wrap');
    const glowLayer = document.getElementById('tl-bulb-glows');
    if (!img || !wrap || !glowLayer) return;

    function layout() {
      const scale = wrap.getBoundingClientRect().width / BULB_IMG_NATIVE_W;
      wrap.style.height = (BULB_IMG_NATIVE_H * scale) + 'px';
      glowLayer.innerHTML = BULB_SPECS.map((b, i) => {
        const size = BULB_DIAMETER_NATIVE * scale;
        const dur = (1.6 + (i % 4) * 0.55).toFixed(2);
        const delay = (-(i % 4) * 0.43).toFixed(2);
        return `<span class="bulb-glow" style="left:${b.x * scale}px;top:${b.y * scale}px;width:${size}px;height:${size}px;background:radial-gradient(closest-side, rgba(${b.color},.85), rgba(${b.color},.25) 55%, transparent);animation-duration:${dur}s;animation-delay:${delay}s"></span>`;
      }).join('');
    }

    if (img.complete) layout();
    else img.addEventListener('load', layout);
    window.addEventListener('resize', layout);
  }

  async function loadAll() {
    if (!supabase) {
      document.getElementById('tl-list').innerHTML = `<div class="dyn-empty">Not connected to Supabase.</div>`;
      return;
    }
    const [tl, dh, tk, ing, pl, st, pp, it, settings] = await Promise.all([
      supabase.from('timelines').select('*').order('sort_order'),
      supabase.from('dishes').select('*'),
      supabase.from('tasks').select('*'),
      supabase.from('ingredients').select('*'),
      supabase.from('places').select('*').order('name'),
      supabase.from('stores').select('*').order('name'),
      supabase.from('people').select('*'),
      supabase.from('timeline_items').select('*').order('sort_order'),
      supabase.from('app_settings').select('locked').eq('id', 1).maybeSingle()
    ]);
    const err = tl.error || dh.error || tk.error || ing.error || pl.error || st.error || pp.error || it.error;
    if (err) {
      document.getElementById('tl-list').innerHTML = `<div class="dyn-empty">Could not load timelines: ${escapeHtml(err.message)}</div>`;
      return;
    }
    timelines = tl.data || [];
    dishes = dh.data || [];
    tasks = tk.data || [];
    ingredients = ing.data || [];
    places = pl.data || [];
    stores = st.data || [];
    people = pp.data || [];
    items = it.data || [];
    appLocked = !!(settings.data && settings.data.locked);
    if (!selectedId && timelines.length) selectedId = timelines[0].id;
    renderAll();
  }

  function renderAll() {
    renderTimelineList();
    renderDetail();
    renderLockBanner();
  }

  function renderLockBanner() {
    const el = document.getElementById('lock-banner');
    if (el) el.style.display = appLocked ? 'flex' : 'none';
    document.querySelectorAll('.theme-toggle, .theme-toggle-phone').forEach(btn => {
      btn.classList.toggle('app-locked', appLocked);
    });
    const newBtn = document.getElementById('new-timeline-btn');
    if (newBtn) newBtn.style.display = appLocked ? 'none' : '';
  }

  // ---------- Helpers over the loaded data ----------
  function dishById(id) { return dishes.find(d => d.id === id) || null; }
  function taskById(id) { return tasks.find(t => t.id === id) || null; }
  function ingredientById(id) { return ingredients.find(i => i.id === id) || null; }
  function placeById(id) { return places.find(p => p.id === id) || null; }
  function personById(id) { return people.find(p => p.id === id) || null; }
  function ownerLabelFor(dishId) {
    const d = dishId ? dishById(dishId) : null;
    if (!d || !d.owner_id) return null;
    const p = personById(d.owner_id);
    return p && p.name !== 'Me' ? p.name : null;
  }

  function isRefSatisfied(ref) {
    if (ref.type === 'ingredient') {
      const ing = ingredientById(ref.id);
      return !!(ing && ing.bought);
    }
    const t = taskById(ref.id);
    return !!(t && t.done);
  }

  function isTaskReady(task) {
    const waits = task.waits_for || [];
    return waits.every(isRefSatisfied);
  }

  function itemsFor(timelineId) {
    return items.filter(it => it.timeline_id === timelineId).sort((a, b) => a.sort_order - b.sort_order);
  }

  function resolveRef(it) {
    if (it.ref_type === 'task') return { kind: 'task', obj: taskById(it.ref_id) };
    if (it.ref_type === 'ingredient') return { kind: 'ingredient', obj: ingredientById(it.ref_id) };
    return { kind: 'goal', obj: dishById(it.ref_id) };
  }

  function progressFor(timelineId) {
    const its = itemsFor(timelineId);
    let done = 0;
    its.forEach(it => {
      const r = resolveRef(it);
      if (!r.obj) return;
      if (r.kind === 'ingredient' && r.obj.bought) done++;
      else if (r.kind === 'task' && r.obj.done) done++;
      else if (r.kind === 'goal' && r.obj.goal_done) done++;
    });
    return { done, total: its.length };
  }

  const TYPE_LABEL = { shopping: '🛒 Shopping', prep: '🔪 Prep', cooking: '🔥 Cooking' };
  const STYLE_LABEL = { checklist: 'Checklist', runofshow: 'Run of show' };

  // ---------- Left: timeline list ----------
  function renderTimelineList() {
    const el = document.getElementById('tl-list');
    if (timelines.length === 0) {
      el.innerHTML = `<div class="dyn-empty">No timelines yet.</div>`;
      return;
    }
    const ordered = [...timelines].sort((a, b) => (a.completed === b.completed) ? 0 : (a.completed ? 1 : -1));
    el.innerHTML = ordered.map(tl => {
      const p = progressFor(tl.id);
      const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
      const selected = tl.id === selectedId;
      const locked = !!tl.completed || appLocked;
      return `
        <button class="tl-card ${selected ? 'tl-card-selected' : ''} ${locked ? 'tl-card-completed' : ''}" onclick="selectTimeline('${tl.id}')">
          <span class="tl-card-type">${TYPE_LABEL[tl.type]}${tl.style === 'checklist' ? ' · Checklist' : ' · Run of show'}${locked ? ' · 🔒 Completed' : ''}</span>
          <span class="tl-card-name">${escapeHtml(tl.name)}</span>
          <span class="tl-card-bar"><span style="width:${pct}%"></span></span>
          <span class="tl-card-count">${p.done} of ${p.total}</span>
        </button>
      `;
    }).join('');
  }

  window.selectTimeline = function (id) {
    selectedId = id;
    renderTimelineList();
    renderDetail();
  };

  // ---------- Right: detail ----------
  function renderDetail() {
    const el = document.getElementById('tl-detail');
    const tl = timelines.find(t => t.id === selectedId);
    if (!tl) {
      el.innerHTML = `<div class="dyn-empty">Pick a timeline, or create one.</div>`;
      return;
    }
    const its = itemsFor(tl.id);
    if (its.length === 0) {
      el.innerHTML = renderEmptyTimeline(tl);
      return;
    }
    el.innerHTML = tl.style === 'checklist' ? renderChecklist(tl, its) : renderRunOfShow(tl, its);
    if (tl.style === 'runofshow' && !tl.completed && !appLocked) wireSortable(tl.id);
  }

  function dayLabel(tl) {
    if (!tl.day) return '';
    const d = new Date(tl.day + 'T00:00:00');
    return ' · ' + d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function renderEmptyTimeline(tl) {
    const locked = !!tl.completed || appLocked;
    return `
      <section class="tl-panel ${locked ? 'tl-panel-locked' : ''}">
        <div class="tl-panel-head">
          <div>
            <div class="tl-eyebrow">${TYPE_LABEL[tl.type]} · ${STYLE_LABEL[tl.style]}${dayLabel(tl)}${locked ? ' · <span class="completed-tag">🔒 Completed</span>' : ''}</div>
            ${renderTimelineNameHeading(tl)}
          </div>
          <div class="group-by-row">
            ${renderCompleteToggle(tl)}
            ${appLocked ? '' : `<button class="tl-delete-btn laptop-only" title="Delete timeline" onclick="openDeleteTimelineModal('${tl.id}')">🗑</button>`}
          </div>
        </div>
        <div class="tl-empty">
          <div class="tl-empty-icon">❄️</div>
          <div>Nothing on this timeline yet.</div>
          ${locked ? '' : '<button class="btn-primary" onclick="openAddItemsModal()">+ Add tasks</button>'}
        </div>
      </section>
    `;
  }

  function renderTimelineNameHeading(tl) {
    if (tl.completed || appLocked) {
      return `<h2 id="tl-name-${tl.id}" class="tl-name tl-name-locked">${escapeHtml(tl.name)}</h2>`;
    }
    return `<h2 id="tl-name-${tl.id}" class="tl-name" title="Click to rename" onclick="editTimelineName('${tl.id}')">${escapeHtml(tl.name)}</h2>`;
  }

  function renderCompleteToggle(tl) {
    if (appLocked) return tl.completed ? `<span class="group-btn reopen-btn" style="opacity:0.6;pointer-events:none;">🔒 Completed</span>` : '';
    return tl.completed
      ? `<button class="group-btn reopen-btn" onclick="toggleTimelineCompleted('${tl.id}', false)">↺ Reopen</button>`
      : `<button class="group-btn complete-btn" onclick="toggleTimelineCompleted('${tl.id}', true)">✓ Mark complete</button>`;
  }

  window.toggleTimelineCompleted = async function (id, completed) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('timelines').update({ completed }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    showToast(completed ? 'Timeline marked complete.' : 'Timeline reopened.');
    await loadAll();
  };

  function computeChecklistGroups(tl, its) {
    const groupBy = tl.group_by || 'dish';
    if (groupBy === 'none') {
      return [{ label: null, its }];
    }
    if (groupBy === 'store' && tl.type === 'shopping') {
      const map = new Map();
      its.forEach(it => {
        const ing = resolveRef(it).obj;
        const key = ing && ing.store_id ? ing.store_id : '__none__';
        if (!map.has(key)) map.set(key, { key, its: [] });
        map.get(key).its.push(it);
      });
      return [...map.values()].map(g => {
        const storeId = g.key === '__none__' ? null : g.key;
        const s = storeId ? stores.find(s => s.id === storeId) : null;
        return { label: s ? s.name : 'No store assigned', its: g.its };
      });
    }
    // dish
    const map = new Map();
    its.forEach(it => {
      const r = resolveRef(it);
      const dishId = r.obj ? r.obj.dish_id : null;
      const key = dishId || '__none__';
      if (!map.has(key)) map.set(key, { key, its: [] });
      map.get(key).its.push(it);
    });
    return [...map.values()].map(g => {
      const dishId = g.key === '__none__' ? null : g.key;
      const d = dishId ? dishById(dishId) : null;
      return { label: d ? `${d.emoji} ${d.name}` : '✨ Extras', its: g.its };
    });
  }

  function renderChecklist(tl, its) {
    const groupBy = tl.group_by || 'dish';
    const groupOptions = tl.type === 'shopping' ? ['dish', 'store', 'none'] : ['dish', 'none'];
    const groups = computeChecklistGroups(tl, its);
    const locked = !!tl.completed || appLocked;

    return `
      <section class="tl-panel ${locked ? 'tl-panel-locked' : ''}">
        <div class="tl-panel-head">
          <div>
            <div class="tl-eyebrow">${TYPE_LABEL[tl.type]} · ${STYLE_LABEL[tl.style]}${dayLabel(tl)}${locked ? ' · <span class="completed-tag">🔒 Completed</span>' : ''}</div>
            ${renderTimelineNameHeading(tl)}
          </div>
          <div class="group-by-row">
            ${locked ? '' : `Group by ${groupOptions.map(g => `<button class="group-btn ${groupBy === g ? 'active' : ''}" onclick="setTimelineGroupBy('${tl.id}','${g}')">${g === 'dish' ? 'Dish' : g === 'store' ? 'Store' : 'None'}</button>`).join('')}`}
            <button class="print-btn laptop-only" onclick="printTimelineChecklist('${tl.id}')">Print</button>
            ${renderCompleteToggle(tl)}
            ${appLocked ? '' : `<button class="tl-delete-btn laptop-only" title="Delete timeline" onclick="openDeleteTimelineModal('${tl.id}')">🗑</button>`}
          </div>
        </div>
        ${groups.map(g => `
          <div class="tl-group">
            ${g.label ? `<div class="tl-group-label">${escapeHtml(g.label)}</div>` : ''}
            ${g.its.map(it => renderChecklistRow(it, locked)).join('')}
          </div>
        `).join('')}
        ${locked ? '' : `<button class="add-dashed-btn" onclick="openAddItemsModal()">+ Add tasks to this timeline</button>`}
      </section>
    `;
  }

  function renderChecklistRow(it, locked) {
    const r = resolveRef(it);
    if (!r.obj) return '';
    const removeBtn = locked ? '' : `<button type="button" class="row-remove" title="Remove from timeline" onclick="removeFromTimeline('${it.id}')">×</button>`;
    const disabledAttr = locked ? 'disabled' : '';
    const onchangeAttr = (fn) => locked ? '' : `onchange="${fn}"`;
    if (r.kind === 'ingredient') {
      const ing = r.obj;
      return `
        <label class="dyn-row ${ing.bought ? 'is-done' : ''} ${locked ? 'dyn-row-frozen' : ''}">
          <input type="checkbox" ${ing.bought ? 'checked' : ''} ${disabledAttr} ${onchangeAttr(`toggleIngredientBought('${ing.id}', this.checked)`)}>
          <span class="dyn-row-name">${escapeHtml(ing.name)}${ing.amount ? ` <span class="dyn-row-amount">(${escapeHtml(ing.amount)})</span>` : ''}</span>
          ${removeBtn}
        </label>
      `;
    }
    if (r.kind === 'task') {
      const t = r.obj;
      const ready = isTaskReady(t);
      if (!t.done && !ready) {
        const waitingNames = (t.waits_for || []).filter(ref => !isRefSatisfied(ref)).map(ref => {
          const obj = ref.type === 'ingredient' ? ingredientById(ref.id) : taskById(ref.id);
          return obj ? obj.name : '…';
        });
        return `
          <div class="dyn-row dyn-row-locked">
            <span class="lock-icon">🔒</span>
            <span class="dyn-row-name">${escapeHtml(t.name)}</span>
            <span class="waiting-text">Waiting on: ${waitingNames.map(escapeHtml).join(', ')}</span>
            ${removeBtn}
          </div>
        `;
      }
      return `
        <label class="dyn-row ${t.done ? 'is-done' : ''} ${locked ? 'dyn-row-frozen' : ''}">
          <input type="checkbox" ${t.done ? 'checked' : ''} ${disabledAttr} ${onchangeAttr(`toggleTaskDone('${t.id}', this.checked)`)}>
          <span class="dyn-row-name">${escapeHtml(t.name)}</span>
          ${t.flagged ? `<span class="flag-badge">✅⚠️</span>` : ''}
          ${removeBtn}
        </label>
      `;
    }
    // goal
    const d = r.obj;
    return `
      <label class="dyn-row ${d.goal_done ? 'is-done' : ''} ${locked ? 'dyn-row-frozen' : ''}">
        <input type="checkbox" ${d.goal_done ? 'checked' : ''} ${disabledAttr} ${onchangeAttr(`toggleGoalDone('${d.id}', this.checked)`)}>
        <span class="dyn-row-name">${escapeHtml(d.goal_name)}</span>
        ${removeBtn}
      </label>
    `;
  }

  window.setTimelineGroupBy = async function (id, groupBy) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('timelines').update({ group_by: groupBy }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadAll();
  };

  window.toggleIngredientBought = async function (id, bought) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('ingredients').update({ bought }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadAll();
  };

  window.toggleTaskDone = async function (id, done) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('tasks').update({ done }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadAll();
  };

  window.toggleGoalDone = async function (dishId, done) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('dishes').update({ goal_done: done }).eq('id', dishId);
    if (error) return showToast('Could not update: ' + error.message);
    await loadAll();
  };

  // ---------- Run of show ----------
  function renderRunOfShow(tl, its) {
    const locked = !!tl.completed || appLocked;
    return `
      <section class="tl-panel ${locked ? 'tl-panel-locked' : ''}">
        <div class="tl-panel-head">
          <div>
            <div class="tl-eyebrow">${TYPE_LABEL[tl.type]} · ${STYLE_LABEL[tl.style]}${dayLabel(tl)}${locked ? ' · <span class="completed-tag">🔒 Completed</span>' : ''}</div>
            ${renderTimelineNameHeading(tl)}
          </div>
          <div class="group-by-row">
            ${locked ? '' : `<button class="group-btn laptop-only" onclick="sortRunOfShowByTime('${tl.id}')">Sort by time</button>`}
            <button class="print-btn laptop-only" onclick="printTimelineRunOfShow('${tl.id}')">Print</button>
            ${renderCompleteToggle(tl)}
            ${appLocked ? '' : `<button class="tl-delete-btn laptop-only" title="Delete timeline" onclick="openDeleteTimelineModal('${tl.id}')">🗑</button>`}
            <span class="phone-note">Edit this on your laptop.</span>
          </div>
        </div>
        <div id="ros-rows" class="ros-rows" data-timeline="${tl.id}">
          ${its.map(it => renderRosRow(it, locked)).join('')}
        </div>
        ${locked ? '' : `<button class="add-dashed-btn" onclick="openAddItemsModal()">+ Add tasks</button>`}
        <div class="ros-footer">
          <label class="ros-footer-toggle">
            <input type="checkbox" ${tl.end_with_dinner ? 'checked' : ''} ${locked ? 'disabled' : `onchange="toggleEndWithDinner('${tl.id}', this.checked)"`}>
            End with <span class="script-text">Dinner is served</span> at
          </label>
          <span class="${locked ? 'ros-locked-field' : ''}">${renderTimePicker('dinner-time-group', `data-tl="${tl.id}"`, tl.dinner_time, 'handleDinnerTimeChange(this)')}</span>
        </div>
      </section>
    `;
  }

  function renderRosRow(it, locked) {
    const r = resolveRef(it);
    if (!r.obj) return '';
    const name = r.kind === 'ingredient' ? r.obj.name : r.kind === 'task' ? r.obj.name : r.obj.goal_name;
    const emoji = r.kind === 'goal' ? r.obj.emoji : (r.kind === 'task' && r.obj.dish_id ? (dishById(r.obj.dish_id) || {}).emoji : null);
    const removeBtn = locked ? '' : `<button type="button" class="row-remove ros-remove" title="Remove from timeline" onclick="removeFromTimeline('${it.id}')">×</button>`;
    return `
      <div class="ros-row ${locked ? 'ros-row-locked' : ''}" data-id="${it.id}">
        ${locked ? '' : '<span class="ros-drag laptop-only">⠿</span>'}
        <span class="ros-emoji">${emoji || '✨'}</span>
        <span class="ros-step">${escapeHtml(name)}</span>
        ${renderTimePicker('ros-time-group', `data-item="${it.id}"`, it.time, 'handleRosTimeChange(this)')}
        <span class="ros-duration-group">
          <select class="ros-duration" onchange="handleRosDurationSelect(this, '${it.id}')">
            <option value="">How long?</option>
            ${DURATION_PRESETS.map(d => `<option value="${d}" ${it.duration === d ? 'selected' : ''}>${d}</option>`).join('')}
            <option value="__custom__" ${it.duration && !DURATION_PRESETS.includes(it.duration) ? 'selected' : ''}>Custom…</option>
          </select>
          <input type="text" class="ros-duration-custom" placeholder="e.g. 20 min" value="${escapeHtml(it.duration && !DURATION_PRESETS.includes(it.duration) ? it.duration : '')}" style="display:${it.duration && !DURATION_PRESETS.includes(it.duration) ? 'inline-block' : 'none'}" onchange="setItemField('${it.id}','duration', this.value)">
        </span>
        <select class="ros-place" onchange="handlePlaceSelect('${it.id}', this)">
          <option value="">Where?</option>
          ${places.map(p => `<option value="${p.id}" ${it.place_id === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
          <option value="__new__">+ Add new place…</option>
        </select>
        ${removeBtn}
      </div>
    `;
  }

  window.setItemField = async function (itemId, field, value) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('timeline_items').update({ [field]: value }).eq('id', itemId);
    if (error) return showToast('Could not update: ' + error.message);
    await loadAll();
  };

  window.removeFromTimeline = async function (itemId) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('timeline_items').delete().eq('id', itemId);
    if (error) return showToast('Could not remove: ' + error.message);
    showToast('Removed from timeline.');
    await loadAll();
  };

  let newPlaceForItemId = null;
  window.handlePlaceSelect = function (itemId, selectEl) {
    if (selectEl.value === '__new__') {
      selectEl.value = ''; // don't leave "+ Add new place…" showing while the modal is open
      openNewPlaceModal(itemId);
      return;
    }
    window.setItemField(itemId, 'place_id', selectEl.value || null);
  };

  window.openNewPlaceModal = function (itemId) {
    newPlaceForItemId = itemId;
    document.getElementById('np-name').value = '';
    document.getElementById('new-place-overlay').classList.add('open');
  };
  window.closeNewPlaceModal = function () {
    document.getElementById('new-place-overlay').classList.remove('open');
  };
  window.submitNewPlace = async function () {
    if (!supabase) return showToast('Not connected to Supabase.');
    const name = document.getElementById('np-name').value.trim();
    if (!name) return showToast('Give this place a name.');
    const { data, error } = await supabase.from('places').insert({ name }).select().single();
    if (error) return showToast('Could not add place: ' + error.message);
    if (newPlaceForItemId) {
      await supabase.from('timeline_items').update({ place_id: data.id }).eq('id', newPlaceForItemId);
    }
    closeNewPlaceModal();
    await loadAll();
  };

  window.sortRunOfShowByTime = async function (timelineId) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const its = [...itemsFor(timelineId)].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    await Promise.all(its.map((it, idx) => supabase.from('timeline_items').update({ sort_order: idx }).eq('id', it.id)));
    await loadAll();
  };

  function checklistRowData(it) {
    const r = resolveRef(it);
    if (!r.obj) return null;
    if (r.kind === 'ingredient') {
      return { name: r.obj.name + (r.obj.amount ? ` (${r.obj.amount})` : ''), done: r.obj.bought };
    }
    if (r.kind === 'task') {
      return { name: r.obj.name, done: r.obj.done };
    }
    return { name: r.obj.goal_name, done: r.obj.goal_done };
  }

  window.printTimelineChecklist = function (timelineId) {
    const tl = timelines.find(t => t.id === timelineId);
    const its = itemsFor(timelineId);
    if (!tl || its.length === 0) return showToast('Nothing on this timeline yet.');
    const groups = computeChecklistGroups(tl, its).map(g => ({
      label: g.label || 'All',
      rows: g.its.map(checklistRowData).filter(Boolean)
    }));
    window.XmasPrint.printChecklist({ typeLabel: TYPE_LABEL[tl.type].replace(/^\S+\s/, ''), title: tl.name, groups });
  };

  window.printTimelineRunOfShow = function (timelineId) {
    const tl = timelines.find(t => t.id === timelineId);
    const its = itemsFor(timelineId);
    if (!tl || its.length === 0) return showToast('Nothing on this timeline yet.');
    const rows = its.map(it => {
      const r = resolveRef(it);
      if (!r.obj) return null;
      const name = r.kind === 'ingredient' ? r.obj.name : r.kind === 'task' ? r.obj.name : r.obj.goal_name;
      const dishId = r.kind === 'goal' ? r.obj.id : r.obj.dish_id;
      const emoji = r.kind === 'goal' ? r.obj.emoji : (dishId ? (dishById(dishId) || {}).emoji : null);
      const place = it.place_id ? (placeById(it.place_id) || {}).name : '';
      return { time: it.time, emoji, step: name, duration: it.duration, place, owner: ownerLabelFor(dishId) };
    }).filter(Boolean);
    window.XmasPrint.printRunOfShow({
      typeLabel: TYPE_LABEL[tl.type].replace(/^\S+\s/, ''),
      title: tl.name,
      rows,
      endWithDinner: tl.end_with_dinner,
      dinnerTime: tl.dinner_time
    });
  };

  window.toggleEndWithDinner = async function (id, val) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('timelines').update({ end_with_dinner: val }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadAll();
  };

  window.setDinnerTime = async function (id, val) {
    if (!supabase) return showToast('Not connected to Supabase.');
    const { error } = await supabase.from('timelines').update({ dinner_time: val }).eq('id', id);
    if (error) return showToast('Could not update: ' + error.message);
    await loadAll();
  };

  function wireSortable(timelineId) {
    const el = document.getElementById('ros-rows');
    if (!el || !window.Sortable) return;
    window.Sortable.create(el, {
      handle: '.ros-drag',
      animation: 150,
      onEnd: async () => {
        if (!supabase) return;
        const rows = [...el.querySelectorAll('.ros-row')];
        await Promise.all(rows.map((row, idx) => supabase.from('timeline_items').update({ sort_order: idx }).eq('id', row.dataset.id)));
        await loadAll();
      }
    });
  }

  // ---------- New timeline modal ----------
  window.openNewTimelineModal = function () {
    newTimelineDraft = { type: 'shopping', style: 'checklist' };
    document.getElementById('nt-name').value = '';
    document.getElementById('nt-day').value = '';
    setNewTimelineType('shopping');
    setNewTimelineStyle('checklist');
    document.getElementById('new-timeline-overlay').classList.add('open');
  };
  window.closeNewTimelineModal = function () {
    document.getElementById('new-timeline-overlay').classList.remove('open');
  };
  window.setNewTimelineType = function (type) {
    newTimelineDraft.type = type;
    ['shopping', 'prep', 'cooking'].forEach(t => document.getElementById('nt-type-' + t).classList.toggle('active', t === type));
  };
  window.setNewTimelineStyle = function (style) {
    newTimelineDraft.style = style;
    ['checklist', 'runofshow'].forEach(s => document.getElementById('nt-style-' + s).classList.toggle('active', s === style));
  };
  window.submitNewTimeline = async function () {
    if (!supabase) return showToast('Not connected to Supabase.');
    const name = document.getElementById('nt-name').value.trim();
    if (!name) return showToast('Give this timeline a name.');
    const day = document.getElementById('nt-day').value || null;
    const { data, error } = await supabase
      .from('timelines')
      .insert({ name, type: newTimelineDraft.type, style: newTimelineDraft.style, day, sort_order: timelines.length })
      .select()
      .single();
    if (error) return showToast('Could not create timeline: ' + error.message);
    closeNewTimelineModal();
    selectedId = data.id;
    await loadAll();
  };

  // ---------- Delete timeline modal ----------
  let deleteTimelineTargetId = null;
  window.openDeleteTimelineModal = function (id) {
    deleteTimelineTargetId = id;
    document.getElementById('delete-timeline-overlay').classList.add('open');
  };
  window.closeDeleteTimelineModal = function () {
    deleteTimelineTargetId = null;
    document.getElementById('delete-timeline-overlay').classList.remove('open');
  };
  window.confirmDeleteTimeline = async function () {
    if (!deleteTimelineTargetId) return;
    if (!supabase) return showToast('Not connected to Supabase.');
    const id = deleteTimelineTargetId;
    const { error } = await supabase.from('timelines').delete().eq('id', id);
    if (error) return showToast('Could not delete timeline: ' + error.message);
    closeDeleteTimelineModal();
    if (selectedId === id) selectedId = null;
    showToast('Timeline deleted.');
    await loadAll();
  };

  window.editTimelineName = function (id) {
    const tl = timelines.find(t => t.id === id);
    if (!tl) return;
    const el = document.getElementById('tl-name-' + id);
    if (!el) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = tl.name;
    input.className = 'tl-name-input';
    el.replaceWith(input);
    input.focus();
    input.select();
    const save = async () => {
      const newName = input.value.trim();
      if (newName && newName !== tl.name) {
        tl.name = newName;
        if (!supabase) { showToast('Not connected to Supabase.'); renderDetail(); return; }
        await supabase.from('timelines').update({ name: newName }).eq('id', id);
      }
      await loadAll();
    };
    input.addEventListener('blur', save);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  };

  // ---------- Add items modal ----------
  window.openAddItemsModal = function () {
    addItemsCheckedIds = new Set();
    document.getElementById('add-items-search').value = '';
    renderAddItemsList();
    document.getElementById('add-items-overlay').classList.add('open');
  };
  window.closeAddItemsModal = function () {
    document.getElementById('add-items-overlay').classList.remove('open');
  };

  function candidatesForTimeline(tl) {
    const alreadyOnThis = new Set(itemsFor(tl.id).map(it => it.ref_type + ':' + it.ref_id));
    if (tl.type === 'shopping') {
      return ingredients.filter(i => !alreadyOnThis.has('ingredient:' + i.id)).map(i => ({
        refType: 'ingredient', id: i.id, name: i.name, dishId: i.dish_id
      }));
    }
    const taskCands = tasks.filter(t => !alreadyOnThis.has('task:' + t.id)).map(t => ({
      refType: 'task', id: t.id, name: t.name, dishId: t.dish_id, locked: !isTaskReady(t) && !t.done
    }));
    const goalCands = dishes.filter(d => !alreadyOnThis.has('goal:' + d.id)).map(d => ({
      refType: 'goal', id: d.id, name: d.goal_name, dishId: d.id
    }));
    return [...taskCands, ...goalCands];
  }

  function renderAddItemsList() {
    const tl = timelines.find(t => t.id === selectedId);
    const el = document.getElementById('add-items-list');
    if (!tl) { el.innerHTML = ''; return; }
    const search = document.getElementById('add-items-search').value.trim().toLowerCase();
    let cands = candidatesForTimeline(tl);
    if (search) cands = cands.filter(c => c.name.toLowerCase().includes(search));

    const byDish = new Map();
    cands.forEach(c => {
      const key = c.dishId || '__none__';
      if (!byDish.has(key)) byDish.set(key, []);
      byDish.get(key).push(c);
    });

    if (cands.length === 0) {
      el.innerHTML = `<div class="dyn-empty">Nothing left to add.</div>`;
      return;
    }

    el.innerHTML = [...byDish.entries()].map(([dishId, list]) => {
      const d = dishId !== '__none__' ? dishById(dishId) : null;
      const label = d ? `${d.emoji} ${d.name}` : '✨ Extras';
      return `
        <div class="tl-group">
          <div class="tl-group-label">${escapeHtml(label)}</div>
          ${list.map(c => `
            <label class="dyn-row">
              <input type="checkbox" ${addItemsCheckedIds.has(c.refType + ':' + c.id) ? 'checked' : ''}
                onchange="toggleAddItemChecked('${c.refType}','${c.id}', this.checked)">
              <span class="dyn-row-name">${c.locked ? '🔒 ' : ''}${escapeHtml(c.name)}</span>
            </label>
          `).join('')}
        </div>
      `;
    }).join('');
  }

  window.toggleAddItemChecked = function (refType, id, checked) {
    const key = refType + ':' + id;
    if (checked) addItemsCheckedIds.add(key);
    else addItemsCheckedIds.delete(key);
  };

  window.submitAddItems = async function () {
    if (!supabase) return showToast('Not connected to Supabase.');
    const tl = timelines.find(t => t.id === selectedId);
    if (!tl || addItemsCheckedIds.size === 0) return closeAddItemsModal();
    const existingCount = itemsFor(tl.id).length;
    const keys = [...addItemsCheckedIds];
    const rows = keys.map((key, idx) => {
      const [refType, id] = key.split(':');
      return { timeline_id: tl.id, ref_type: refType, ref_id: id, sort_order: existingCount + idx };
    });
    const { error } = await supabase.from('timeline_items').insert(rows);
    if (error) return showToast('Could not add items: ' + error.message);
    // Keep tasks/ingredients own timeline_id in sync for future "on timeline X" tags.
    const taskIds = keys.filter(k => k.startsWith('task:')).map(k => k.split(':')[1]);
    const ingIds = keys.filter(k => k.startsWith('ingredient:')).map(k => k.split(':')[1]);
    if (taskIds.length) await supabase.from('tasks').update({ timeline_id: tl.id }).in('id', taskIds);
    if (ingIds.length) await supabase.from('ingredients').update({ timeline_id: tl.id }).in('id', ingIds);
    closeAddItemsModal();
    await loadAll();
  };


  // ---------- Utilities ----------
  const DURATION_PRESETS = ['15 min', '30 min', '45 min', '1 hr', '1.5 hr', '2 hr', '3 hr'];

  function to12h(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
    if (!m) return { hour: '', minute: '00', ampm: 'PM' };
    let h = parseInt(m[1], 10);
    const minute = m[2];
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    return { hour: String(h), minute, ampm };
  }

  function to24h(hour, minute, ampm) {
    if (!hour) return '';
    let h = parseInt(hour, 10) % 12;
    if (ampm === 'PM') h += 12;
    return String(h).padStart(2, '0') + ':' + minute;
  }

  function renderTimePicker(cls, dataAttr, value, onChangeFn) {
    const { hour, minute, ampm } = to12h(value);
    const hours = Array.from({ length: 12 }, (_, i) => i + 1);
    const minutes = ['00', '15', '30', '45'];
    return `
      <span class="${cls}" ${dataAttr}>
        <select class="time-hour" onchange="${onChangeFn}">
          <option value="">--</option>
          ${hours.map(h => `<option value="${h}" ${String(h) === hour ? 'selected' : ''}>${h}</option>`).join('')}
        </select>
        :<select class="time-minute" onchange="${onChangeFn}">
          ${minutes.map(m => `<option value="${m}" ${m === minute ? 'selected' : ''}>${m}</option>`).join('')}
        </select>
        <select class="time-ampm" onchange="${onChangeFn}">
          <option value="AM" ${ampm === 'AM' ? 'selected' : ''}>AM</option>
          <option value="PM" ${ampm === 'PM' ? 'selected' : ''}>PM</option>
        </select>
      </span>
    `;
  }

  window.handleRosTimeChange = function (selectEl) {
    const wrap = selectEl.closest('.ros-time-group');
    const itemId = wrap.dataset.item;
    const hour = wrap.querySelector('.time-hour').value;
    const minute = wrap.querySelector('.time-minute').value;
    const ampm = wrap.querySelector('.time-ampm').value;
    setItemField(itemId, 'time', to24h(hour, minute, ampm));
  };

  window.handleDinnerTimeChange = function (selectEl) {
    const wrap = selectEl.closest('.dinner-time-group');
    const tlId = wrap.dataset.tl;
    const hour = wrap.querySelector('.time-hour').value;
    const minute = wrap.querySelector('.time-minute').value;
    const ampm = wrap.querySelector('.time-ampm').value;
    setDinnerTime(tlId, to24h(hour, minute, ampm));
  };

  window.handleRosDurationSelect = function (selectEl, itemId) {
    if (selectEl.value === '__custom__') {
      const wrap = selectEl.closest('.ros-duration-group');
      wrap.querySelector('.ros-duration-custom').style.display = 'inline-block';
      wrap.querySelector('.ros-duration-custom').focus();
      return;
    }
    setItemField(itemId, 'duration', selectEl.value);
  };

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
