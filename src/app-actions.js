/* ============================================================
   4. Actions: events, sheets, forms, AI flow, import/export, boot
   ============================================================ */

/* ---------- toast ---------- */
function showToast(msg, actionLabel, actionFn) {
  const root = $('#toastRoot');
  if (!root) return;
  root.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  const span = document.createElement('span');
  span.className = 'toast-msg';
  span.textContent = String(msg == null ? '' : msg);
  el.appendChild(span);
  let timer = null;
  const dismiss = () => {
    clearTimeout(timer);
    if (!el.parentNode) return;
    el.classList.add('leaving');
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 230);
  };
  if (actionLabel && typeof actionFn === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => { dismiss(); try { actionFn(); } catch (e) { /* ignore */ } });
    el.appendChild(btn);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast-close';
  close.setAttribute('aria-label', '关闭提示');
  close.innerHTML = icon('x', 13);
  close.addEventListener('click', dismiss);
  el.appendChild(close);
  root.appendChild(el);
  timer = setTimeout(dismiss, actionLabel ? 5200 : 2800);
}

/* ---------- confirm dialog ---------- */
let confirmResolver = null;
let confirmLastFocus = null;

function confirmDialog(opts) {
  return new Promise((resolve) => {
    const root = $('#confirmRoot');
    if (!root) { resolve(false); return; }
    const o = opts || {};
    const title = o.title || '确认操作';
    const message = o.message || '';
    const confirmText = o.confirmText || '确定';
    const cancelText = o.cancelText || '取消';
    const danger = !!o.danger;
    confirmLastFocus = document.activeElement;
    root.innerHTML = `<div class="confirm-backdrop" data-confirm="cancel"></div>
      <div class="confirm-panel" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
        <h2 id="confirmTitle">${esc(title)}</h2>
        <p>${esc(message)}</p>
        <div class="confirm-actions">
          <button type="button" class="btn btn-outline" data-confirm="cancel">${esc(cancelText)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-dark'}" data-confirm="ok">${esc(confirmText)}</button>
        </div>
      </div>`;
    root.classList.add('open');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    confirmResolver = resolve;
    const okBtn = root.querySelector('[data-confirm="ok"]');
    if (okBtn) setTimeout(() => { try { okBtn.focus(); } catch (e) { /* ignore */ } }, 30);
  });
}

function settleConfirm(ok) {
  const root = $('#confirmRoot');
  if (root) {
    root.classList.remove('open');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
  }
  if (!ui.sheetType) document.body.classList.remove('no-scroll');
  const r = confirmResolver;
  confirmResolver = null;
  if (r) r(!!ok);
  const last = confirmLastFocus;
  confirmLastFocus = null;
  if (last && typeof last.focus === 'function' && document.contains(last)) {
    try { last.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
}

/* ---------- sheet infrastructure ---------- */
function openSheet(type, html, opts) {
  const root = $('#sheetRoot');
  if (!root) return;
  if (ui.sheetType && ui.sheetType !== type && ui.customAi) abortCustomAi();
  const o = opts || {};
  const alreadyOpen = root.classList.contains('open');
  if (!ui.sheetType && !alreadyOpen) ui.lastFocus = document.activeElement;
  // A toast with an undo action would cover the sheet's primary button — dismiss it when a sheet opens.
  const toastRoot = $('#toastRoot');
  if (toastRoot) toastRoot.innerHTML = '';
  ui.sheetType = type;
  ui.sheetLocked = !!o.locked;
  root.innerHTML = `<div class="sheet-backdrop" data-sheet-close></div>
    <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${esc(o.label || '')}" tabindex="-1">
      <div class="sheet-handle" aria-hidden="true"></div>
      ${html}
    </div>`;
  root.classList.add('open');
  root.classList.toggle('over-wizard', !!ui.wizard);
  root.setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
  const panel = root.querySelector('.sheet-panel');
  if (panel && !o.noFocus) {
    setTimeout(() => {
      if (ui.sheetType !== type) return;
      try { panel.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }, 40);
  }
}

function dropSheetSilently() {
  abortAiRun();
  abortCustomAi();
  if (ui.craving) { abortCravingRun(); ui.craving = null; }
  stopLoginCountdown();
  ui.ai = null;
  ui.loginForm = null;
  ui.sheetType = null;
  ui.sheetLocked = false;
  ui.portion = null;
  ui.customDraft = null;
}

function closeSheet(force) {
  if (!ui.sheetType) return;
  if (ui.sheetLocked && !force) return;
  if (ui.sheetType === 'ai') {
    abortAiRun();
    ui.ai = null;
  }
  if (ui.sheetType === 'craving') {
    abortCravingRun();
    ui.craving = null;
  }
  abortCustomAi();
  if (ui.sheetType === 'login') {
    stopLoginCountdown();
    ui.loginForm = null;
    // 从引导页打开登录后选择「先跳过」时，清掉临时草稿
    if (ui.loginReason === 'onboard' && !ui.nativeAuthPending) {
      try { sessionStorage.removeItem(WIZARD_DRAFT_KEY); } catch (e) { /* ignore */ }
    }
    ui.loginReason = '';
  }
  ui.sheetType = null;
  ui.sheetLocked = false;
  ui.portion = null;
  ui.customDraft = null;
  const root = $('#sheetRoot');
  if (root) {
    root.classList.remove('open', 'over-wizard');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
  }
  if (!confirmResolver && !ui.wizard) document.body.classList.remove('no-scroll');
  const last = ui.lastFocus;
  ui.lastFocus = null;
  if (last && typeof last.focus === 'function' && document.contains(last)) {
    try { last.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
}

/* ---------- navigation ---------- */
function setView(view, opts) {
  if (!['home', 'add', 'trends', 'me'].includes(view)) return;
  const changed = ui.view !== view;
  if (ui.sheetType) closeSheet(true);
  ui.cal.context = null;
  if (view === 'add' && changed) ui.addMeal = opts && MEALS[opts.meal] ? opts.meal : defaultMealForNow();
  ui.view = view;
  renderAll();
  if (changed) window.scrollTo(0, 0);
  try {
    const target = view === 'home' ? `${location.pathname}${location.search}` : `#${view}`;
    if (location.hash !== (view === 'home' ? '' : `#${view}`)) history.replaceState(null, '', target);
  } catch (e) { /* ignore */ }
}

/* Re-render the current view but keep the scroll position (one-tap adding must not jump the page). */
function renderKeepingScroll() {
  const y = window.scrollY;
  renderAll();
  window.scrollTo(0, y);
}

function shiftSelectedDate(delta) {
  const today = todayStr();
  let next = addDays(ui.selectedDate, delta);
  if (next > today) next = today;
  ui.selectedDate = next;
  ui.cal.context = null;
  renderAll();
}

/* ============================================================
   Calendar behaviour (home / add / weight sheet / exercise sheet)
   ============================================================ */
function calendarHostId(context) {
  if (context === 'weight') return 'weightCalendar';
  if (context === 'exercise') return 'exerciseCalendar';
  return null;
}

function selectedDateForContext(context) {
  if (context === 'home' || context === 'add') return ui.selectedDate;
  if (context === 'weight') { const el = $('#weightDate'); return el && isValidDateStr(el.value) ? el.value : todayStr(); }
  if (context === 'exercise') { const el = $('#exDate'); return el && isValidDateStr(el.value) ? el.value : todayStr(); }
  return todayStr();
}

function renderCalendarInPlace() {
  const ctx = ui.cal.context;
  if (!ctx) return;
  if (ctx === 'home' || ctx === 'add') { renderKeepingScroll(); return; }
  const host = document.getElementById(calendarHostId(ctx));
  if (!host) return;
  host.innerHTML = calendarHTML({
    month: ui.cal.month,
    selected: selectedDateForContext(ctx),
    context: ctx,
    marked: markedDatesFor(ctx),
  });
  host.classList.remove('hidden');
}

function hideCalendarHost(context) {
  const id = calendarHostId(context);
  if (!id) return;
  const host = document.getElementById(id);
  if (host) { host.classList.add('hidden'); host.innerHTML = ''; }
}

function closeCalendarDom() {
  const ctx = ui.cal.context;
  ui.cal.context = null;
  if (!ctx) return;
  hideCalendarHost(ctx);
  const pop = document.getElementById('homeCalendar') || document.getElementById('addCalendar');
  if (pop) pop.remove();
  $$('[data-action="toggle-calendar"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}

function toggleCalendar(context) {
  const ctx = context || 'home';
  if (ui.cal.context === ctx) { closeCalendarDom(); return; }
  closeCalendarDom();
  ui.cal.context = ctx;
  const sel = selectedDateForContext(ctx) || todayStr();
  ui.cal.month = `${sel.slice(0, 8)}01`;
  if (ctx === 'home' || ctx === 'add') renderKeepingScroll();
  else renderCalendarInPlace();
}

function shiftCalendarMonth(delta) {
  const ctx = ui.cal.context;
  if (!ctx) return;
  const today = todayStr();
  const curMonth = `${today.slice(0, 8)}01`;
  let next = monthAdd(ui.cal.month || curMonth, delta);
  if (next > curMonth) next = curMonth;
  ui.cal.month = next;
  renderCalendarInPlace();
}

function pickCalendarDate(date) {
  if (!isValidDateStr(date) || date > todayStr()) return;
  const ctx = ui.cal.context || 'home';
  ui.cal.context = null;
  if (ctx === 'home') { ui.selectedDate = date; renderAll(); }
  else if (ctx === 'add') { ui.selectedDate = date; renderKeepingScroll(); }
  else if (ctx === 'weight') { applyWeightDate(date); hideCalendarHost('weight'); }
  else if (ctx === 'exercise') { applyExerciseDate(date); hideCalendarHost('exercise'); }
}

/* ---------- form helpers ---------- */
function showFormError(sel, msg) {
  const el = $(sel);
  if (!el) { showToast(msg); return; }
  el.textContent = msg;
  el.classList.remove('hidden');
}
function hideFormError(sel) {
  const el = $(sel);
  if (el) { el.classList.add('hidden'); el.textContent = ''; }
}
function formVal(fd, key) {
  const v = fd.get(key);
  return v == null ? '' : String(v).trim();
}

/* ---------- portion sheet ---------- */
function portionQuickAmounts(p) {
  const s = p.servingGrams > 0 ? p.servingGrams : 100;
  const base = [s * 0.5, s, s * 1.5, s * 2];
  const out = [];
  for (const v of base) {
    const r = Math.max(p.unit === 'ml' ? 25 : 5, Math.round(v / 5) * 5);
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

function portionMinAmount(p) {
  if (p.unitMode === 'serving') return Math.max(1, p.servingGrams * 0.25);
  return p.unit === 'ml' ? 25 : 5;
}

function portionSliderCfg(p) {
  if (p.unitMode === 'serving') {
    const val = p.servingGrams > 0 ? p.amount / p.servingGrams : 1;
    return { min: 0.25, max: Math.max(6, Math.ceil(val * 2) / 2), step: 0.25, value: val };
  }
  const step = p.step;
  const baseMax = p.unit === 'ml'
    ? Math.max(1000, Math.ceil((p.servingGrams * 4) / 50) * 50)
    : Math.max(800, Math.ceil((p.servingGrams * 4) / 50) * 50);
  const max = Math.max(baseMax, Math.ceil(p.amount / step) * step);
  const min = p.unit === 'ml' ? 25 : 5;
  return { min, max, step, value: p.amount };
}

function openPortionForFood(foodId) {
  const food = foodById(foodId);
  if (!food) { showToast('这个食物已不存在，可能已被删除'); return; }
  const unit = food.baseUnit === 'ml' ? 'ml' : 'g';
  const servingGrams = Number(food.servingGrams) || 100;
  ui.portion = {
    mode: 'new', entryId: null,
    date: ui.selectedDate, meal: ui.addMeal,
    name: food.name, foodId: food.id, unit,
    servingName: food.servingName || '份', servingGrams,
    per100: { ...food.per100 },
    amount: Number(food.defaultAmount) || servingGrams,
    unitMode: 'base',
    step: unit === 'ml' ? 25 : 10,
    source: food.custom ? 'custom' : 'food',
    confidence: null, note: '',
    customFoodId: food.custom ? food.id : null,
    isCustomFood: !!food.custom,
    foodEditId: food.id || null,
  };
  renderPortionSheet();
}

function openPortionForEntry(entryId) {
  const e = state.entries.find((x) => x.id === entryId && !x.deletedAt);
  if (!e) return;
  const isCustom = !!(e.foodId && state.customFoods.some((f) => f.id === e.foodId && !f.deletedAt));
  const isBuiltIn = !!(e.foodId && FOODS.some((f) => f.id === e.foodId));
  ui.portion = {
    mode: 'edit', entryId: e.id,
    date: e.date, meal: e.meal,
    name: e.name, foodId: e.foodId || null, unit: e.unit === 'ml' ? 'ml' : 'g',
    servingName: e.servingName || '份', servingGrams: Number(e.servingGrams) || 100,
    per100: { ...e.per100 },
    amount: e.amount,
    unitMode: 'base',
    step: e.unit === 'ml' ? 25 : 10,
    source: e.source, confidence: e.confidence, note: e.note || '',
    customFoodId: isCustom ? e.foodId : null,
    isCustomFood: isCustom,
    foodEditId: (isCustom || isBuiltIn) ? e.foodId : null,
  };
  renderPortionSheet();
}

function portionSheetHTML() {
  const p = ui.portion;
  const meal = MEALS[p.meal] ? p.meal : 'lunch';
  const baseLabel = p.unit === 'ml' ? 'ml' : 'g';
  const servingLabel = p.servingName || '份';
  const inServing = p.unitMode === 'serving';
  const n = nutritionFor(p.per100, p.amount);
  const cfg = portionSliderCfg(p);
  const isEdit = p.mode === 'edit';
  const dateText = p.date === todayStr() ? '今天' : formatShortDate(p.date);
  const quick = inServing
    ? [0.5, 1, 1.5, 2].map((s) => ({ amount: roundAmount(s * p.servingGrams), label: `${fmtServings(s)}${servingLabel}` }))
    : portionQuickAmounts(p).map((v) => ({ amount: v, label: `${fmtAmount(v)}${baseLabel}` }));
  const quickHtml = quick.map((q) => `<button type="button" class="quick-amount ${Math.abs(q.amount - p.amount) < 0.05 ? 'active' : ''}" data-action="portion-quick" data-amount="${q.amount}">${esc(q.label)}</button>`).join('');
  const inputVal = inServing ? fmtServings(p.amount / p.servingGrams) : fmtAmount(p.amount);
  const equiv = inServing
    ? `= ${fmtAmount(p.amount)}${baseLabel}（1${servingLabel} ≈ ${fmtAmount(p.servingGrams)}${baseLabel}）`
    : `约 ${fmtServings(p.amount / p.servingGrams)}${servingLabel}（1${servingLabel} ≈ ${fmtAmount(p.servingGrams)}${baseLabel}）`;
  return `<div class="sheet-head">
      <div>
        <p class="eyebrow">${isEdit ? `修改记录 · ${formatShortDate(p.date)}` : `添加到 ${MEALS[meal].label} · ${dateText}`}</p>
        <h2>${esc(p.name)}</h2>
        <p>每100${baseLabel} · ${fmtInt(p.per100.kcal)} kcal · 蛋白 ${fmtG(p.per100.protein)}g · 脂肪 ${fmtG(p.per100.fat)}g · 碳水 ${fmtG(p.per100.carbs)}g</p>
      </div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <form data-form="portion" novalidate>
      <div class="portion-preview">
        <div class="portion-kcal"><span id="portionKcal">${fmtInt(n.kcal)}</span><small>kcal</small></div>
        <div class="portion-macros">
          <div class="featured"><span>蛋白质</span><strong id="portionProtein">${fmtG(n.protein)}g</strong><em>优先补足</em></div>
          <div><span>脂肪</span><strong id="portionFat">${fmtG(n.fat)}g</strong><em>${fmtG(p.per100.fat)}/100${baseLabel}</em></div>
          <div><span>碳水</span><strong id="portionCarbs">${fmtG(n.carbs)}g</strong><em>${fmtG(p.per100.carbs)}/100${baseLabel}</em></div>
          <div><span>添加糖</span><strong id="portionSugar">${fmtG(n.addedSugar)}g</strong><em>${fmtG(p.per100.addedSugar)}/100${baseLabel}</em></div>
        </div>
      </div>
      <div class="portion-controls">
        <div class="portion-control-row">
          <button type="button" class="step-btn" data-action="portion-step" data-dir="-1" aria-label="减少">${icon('minus', 18)}</button>
          <label class="portion-input-wrap">
            <input id="portionInput" type="number" inputmode="decimal" value="${inputVal}" min="0" step="${inServing ? '0.25' : p.step}" aria-label="份量（${inServing ? servingLabel : baseLabel}）">
            <span>${inServing ? esc(servingLabel) : baseLabel}</span>
          </label>
          <button type="button" class="step-btn" data-action="portion-step" data-dir="1" aria-label="增加">${icon('plus', 18)}</button>
        </div>
        <input id="portionSlider" class="portion-slider" type="range" min="${cfg.min}" max="${cfg.max}" step="${cfg.step}" value="${cfg.value}" aria-label="调整份量">
        <div class="portion-equiv" id="portionEquiv">${equiv}</div>
        <div class="quick-amounts">${quickHtml}</div>
      </div>
      <div class="portion-unit-row">
        <span>计量单位</span>
        <div class="unit-switch" role="group" aria-label="计量单位">
          <button type="button" data-action="portion-unit" data-mode="base" class="${inServing ? '' : 'active'}">${baseLabel === 'ml' ? '毫升 (ml)' : '克 (g)'}</button>
          <button type="button" data-action="portion-unit" data-mode="serving" class="${inServing ? 'active' : ''}">份（1${esc(servingLabel)}）</button>
        </div>
      </div>
      <span class="field-label">记录到</span>
      <div class="meal-seg" role="tablist" aria-label="选择餐次">
        ${MEAL_ORDER.map((k) => `<button type="button" class="${k === meal ? 'active' : ''}" data-action="portion-meal" data-meal="${k}" role="tab" aria-selected="${k === meal}">${MEALS[k].label}</button>`).join('')}
      </div>
      ${p.note ? `<p class="portion-base-note">备注：${esc(p.note)}</p>` : ''}
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block" id="portionSaveBtn">${isEdit ? '保存修改' : `加入${MEALS[meal].label}`}</button>
        ${p.foodEditId ? `<button type="button" class="btn btn-outline btn-block" data-action="edit-custom-food" data-id="${esc(p.foodEditId)}">${p.isCustomFood ? '编辑自定义食物' : '编辑默认食物'}</button>` : ''}
        ${isEdit ? `<button type="button" class="btn btn-danger-ghost btn-block" data-action="portion-delete">${icon('trash', 15)} 删除这条记录</button>` : ''}
      </div>
    </form>`;
}

function renderPortionSheet() {
  if (!ui.portion) return;
  openSheet('portion', portionSheetHTML(), { label: '调整份量' });
}

function updatePortionDom(source) {
  const p = ui.portion;
  if (!p) return;
  const root = $('#sheetRoot');
  if (!root) return;
  const n = nutritionFor(p.per100, p.amount);
  const set = (id, v) => { const el = root.querySelector('#' + id); if (el) el.textContent = v; };
  set('portionKcal', fmtInt(n.kcal));
  set('portionProtein', fmtG(n.protein) + 'g');
  set('portionFat', fmtG(n.fat) + 'g');
  set('portionCarbs', fmtG(n.carbs) + 'g');
  set('portionSugar', fmtG(n.addedSugar) + 'g');
  const baseLabel = p.unit === 'ml' ? 'ml' : 'g';
  const servingLabel = p.servingName || '份';
  const inServing = p.unitMode === 'serving';
  const input = root.querySelector('#portionInput');
  if (input && source !== 'input') {
    input.value = inServing ? fmtServings(p.amount / p.servingGrams) : fmtAmount(p.amount);
  }
  const slider = root.querySelector('#portionSlider');
  const cfg = portionSliderCfg(p);
  if (slider) {
    if (Number(slider.max) !== cfg.max) {
      slider.min = String(cfg.min);
      slider.max = String(cfg.max);
      slider.step = String(cfg.step);
    }
    if (source !== 'slider') slider.value = String(clamp(cfg.value, cfg.min, cfg.max));
  }
  const eq = root.querySelector('#portionEquiv');
  if (eq) {
    eq.textContent = inServing
      ? `= ${fmtAmount(p.amount)}${baseLabel}（1${servingLabel} ≈ ${fmtAmount(p.servingGrams)}${baseLabel}）`
      : `约 ${fmtServings(p.amount / p.servingGrams)}${servingLabel}（1${servingLabel} ≈ ${fmtAmount(p.servingGrams)}${baseLabel}）`;
  }
  $$('[data-action="portion-quick"]', root).forEach((el) => {
    const v = Number(el.getAttribute('data-amount'));
    el.classList.toggle('active', Math.abs(v - p.amount) < 0.05);
  });
}

function setPortionAmount(amount, opts) {
  const p = ui.portion;
  if (!p) return;
  const o = opts || {};
  const min = portionMinAmount(p);
  p.amount = roundAmount(clamp(num(amount, p.amount, min, 5000), min, 5000));
  updatePortionDom(o.source || 'set');
}

function submitPortion() {
  const p = ui.portion;
  if (!p) return;
  const input = $('#portionInput');
  const raw = input ? Number(input.value) : NaN;
  if (!Number.isFinite(raw) || raw <= 0) { showToast('请输入大于 0 的份量'); return; }
  const amount = roundAmount(p.unitMode === 'serving' ? raw * p.servingGrams : raw);
  if (!(amount > 0) || amount > 5000) { showToast('份量超出范围（最多 5000）'); return; }
  const n = nutritionFor(p.per100, amount);
  const nowIso = new Date().toISOString();
  if (p.mode === 'edit') {
    const e = state.entries.find((x) => x.id === p.entryId && !x.deletedAt);
    if (!e) { closeSheet(true); showToast('这条记录已不存在'); return; }
    e.meal = MEALS[p.meal] ? p.meal : e.meal;
    e.amount = amount;
    e.kcal = n.kcal; e.protein = n.protein; e.fat = n.fat; e.carbs = n.carbs; e.addedSugar = n.addedSugar;
    e.updatedAt = nowIso;
    saveStateLocal();
    scheduleSync();
    closeSheet(true);
    renderAll();
    showToast(`已更新 · ${e.name} ${fmtAmount(amount)}${e.unit}`);
  } else {
    const entry = {
      id: newId('e'),
      date: p.date, meal: MEALS[p.meal] ? p.meal : 'lunch',
      name: p.name, foodId: p.foodId || null,
      amount, unit: p.unit,
      servingName: p.servingName, servingGrams: p.servingGrams,
      per100: {
        kcal: round2(p.per100.kcal), protein: round2(p.per100.protein), fat: round2(p.per100.fat),
        carbs: round2(p.per100.carbs), addedSugar: round2(p.per100.addedSugar),
      },
      kcal: n.kcal, protein: n.protein, fat: n.fat, carbs: n.carbs, addedSugar: n.addedSugar,
      source: p.source || 'food',
      confidence: p.confidence == null ? null : p.confidence,
      note: p.note || '',
      createdAt: nowIso, updatedAt: nowIso, deletedAt: null,
    };
    const ids = pushEntries([entry]);
    closeSheet(true);
    renderAll();
    showToast(`已加入${MEALS[entry.meal].label} · ${entry.name} ${portionLabel(entry)}`, '撤销', () => undoNewEntries(ids));
  }
}

/* ---------- custom food: AI lookup by name ---------- */
const KJ_PER_KCAL = 4.184;
function formatEnergyValue(kcal, unit) {
  const v = Math.max(0, Number(kcal) || 0);
  if (unit === 'kj') return String(Math.round(v * KJ_PER_KCAL));
  return fmtG(v);
}

function setCfAiBusy(busy) {
  const btn = $('#cfAiBtn');
  const nameInput = $('#cfName');
  if (btn) {
    btn.disabled = !!busy;
    btn.classList.toggle('busy', !!busy);
    btn.innerHTML = busy ? '<span class="spinner" aria-hidden="true"></span> 识别中…' : `${icon('sparkles', 15)} AI 识别`;
  }
  if (nameInput) nameInput.readOnly = !!busy;
}

function showCfAiMessage(kind, html) {
  const el = $('#cfAiNote');
  if (!el) return;
  if (!html) {
    el.className = 'cf-ai-note hidden';
    el.innerHTML = '';
    return;
  }
  el.className = `cf-ai-note ${kind || ''}`.trim();
  el.innerHTML = html;
}

function setCfSugarAiBusy(busy) {
  const btn = $('#cfSugarAiBtn');
  if (!btn) return;
  btn.disabled = !!busy;
  btn.classList.toggle('busy', !!busy);
  btn.innerHTML = busy ? '<span class="spinner" aria-hidden="true"></span> 估算中…' : `${icon('sparkles', 14)} AI 估算`;
}

function showCfSugarNote(kind, html) {
  const el = $('#cfSugarNote');
  if (!el) return;
  if (!html) {
    el.className = 'cf-ai-note cf-sugar-note span-2 hidden';
    el.innerHTML = '';
    return;
  }
  el.className = `cf-ai-note cf-sugar-note span-2 ${kind || ''}`.trim();
  el.innerHTML = html;
  el.classList.remove('hidden');
}

function abortCustomAi() {
  if (ui.customAi) {
    try { if (ui.customAi.controller) ui.customAi.controller.abort(); } catch (e) { /* ignore */ }
    ui.customAi = null;
  }
  if (ui.customSugarAi) {
    try { if (ui.customSugarAi.controller) ui.customSugarAi.controller.abort(); } catch (e) { /* ignore */ }
    ui.customSugarAi = null;
  }
  setCfAiBusy(false);
  setCfSugarAiBusy(false);
}

function renderCfAiSuccessNote(res, unit) {
  const c = Number(res.confidence) || 0;
  const pct = Math.round(c * 100);
  const cls = confidenceClass(c);
  const label = confidenceLabel(c);
  let warn = '';
  if (c < 0.5) {
    warn = `<p class="cf-ai-warn">${icon('alert', 13)}<span>AI 把握较低，已填入估算值但可能偏差较大，请务必对照包装营养成分表或实际做法核对后再保存（下面可直接手动修改）。</span></p>`;
  } else if (c < 0.75) {
    warn = `<p class="cf-ai-warn soft">${icon('info', 13)}<span>${label}，建议按包装营养成分表或实际份量核对一下再保存。</span></p>`;
  }
  const el = document.getElementById('cfAiNote');
  if (!el) return;
  el.className = `cf-ai-note ${cls}`;
  el.innerHTML = `<div class="cf-ai-head"><span class="conf-badge ${cls}">${icon('sparkles', 12)} ${label} ${pct}%</span><span class="cf-ai-title">已按名称填入每 100${unit === 'ml' ? 'ml' : 'g'} 估算值，可直接手动修改</span></div>
    ${res.note ? `<p class="cf-ai-msg">${esc(res.note)}</p>` : ''}
    ${warn}`;
  el.classList.remove('hidden');
}

function applyCustomFoodAiResult(res) {
  const form = document.querySelector('form[data-form="customFood"]');
  if (!form) return;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const energyUnit = (document.getElementById('cfEnergyUnit') || {}).value === 'kj' ? 'kj' : 'kcal';
  setVal('cfKcal', formatEnergyValue(res.kcal, energyUnit));
  setVal('cfProtein', fmtG(res.protein));
  setVal('cfFat', fmtG(res.fat));
  setVal('cfCarbs', fmtG(res.carbs));
  setVal('cfSugar', fmtG(res.addedSugar));
  const calcHint = document.getElementById('cfCalcHint');
  if (calcHint) calcHint.classList.add('hidden');
  // 只替换用户还没动过的默认单位 / 份量，避免覆盖手动填写的内容
  const unitInput = document.getElementById('cfBaseUnit');
  if (unitInput && !form.dataset.unitTouched && res.baseUnit === 'ml' && unitInput.value !== 'ml') {
    unitInput.value = 'ml';
    const root = $('#sheetRoot');
    if (root) {
      $$('[data-action="cf-unit"]', root).forEach((btn) => btn.classList.toggle('active', btn.getAttribute('data-unit') === 'ml'));
      $$('.cf-unit-label', root).forEach((s) => { s.textContent = 'ml'; });
    }
  }
  const unitNow = (document.getElementById('cfBaseUnit') || {}).value === 'ml' ? 'ml' : 'g';
  if (!form.dataset.servingTouched) {
    const sg = document.getElementById('cfServingGrams');
    const sn = document.getElementById('cfServingName');
    if (sg) {
      const cur = Number(sg.value);
      if (sg.value === '' || !Number.isFinite(cur) || cur === 100) sg.value = fmtG(res.servingGrams);
    }
    if (sn) {
      const curSn = String(sn.value || '').trim();
      if (!curSn || curSn === '份') sn.value = res.servingName || (unitNow === 'ml' ? '杯' : '份');
    }
  }
  const errEl = $('#cfAiError');
  if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
  showCfSugarNote('', '');
  renderCfAiSuccessNote(res, unitNow);
}

async function runCustomFoodAi() {
  if (ui.customAi) return;
  if (ui.customSugarAi) { showToast('糖分估算进行中，请稍候'); return; }
  const nameEl = $('#cfName');
  const errEl = $('#cfAiError');
  const showErr = (msg) => {
    if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
  };
  if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
  const name = String(nameEl ? nameEl.value : '').trim();
  if (!name) {
    showCfAiMessage('', '');
    showErr('请先填写食物名称，再点「AI 识别」（例如：低糖豆浆、即食鸡胸肉黑椒味）');
    if (nameEl) { try { nameEl.focus(); } catch (e) { /* ignore */ } }
    return;
  }
  if (!cloud) { showErr('云端组件还没有加载（可能处于离线状态），联网后刷新页面再试；也可以直接手动填写。'); return; }
  if (!currentSession) { showErr('AI 识别需要先登录 WorkBuddy 账号；登录后重新打开这个表单再点一次，或直接手动填写。'); return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { showErr('当前离线，联网后再用 AI 识别；也可以直接手动填写。'); return; }
  if (aiRemaining() <= 0) { showErr('今日 AI 次数已用完，可明天再来、在「我的 → 调整每日上限」调高次数，或直接手动填写。'); return; }
  const runId = ++ui.customAiRunId;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const run = { runId, controller, timedOut: false, name };
  ui.customAi = run;
  let timer = null;
  setCfAiBusy(true);
  showCfAiMessage('loading', `<div class="cf-ai-loading"><span class="spinner" aria-hidden="true"></span><span>正在按名称估算「${esc(name)}」每 100 单位的营养…</span></div>`);
  const finish = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (ui.customAi === run) ui.customAi = null;
    setCfAiBusy(false);
  };
  try {
    timer = setTimeout(() => {
      if (ui.customAi === run) {
        run.timedOut = true;
        try { if (controller) controller.abort(); } catch (e) { /* ignore */ }
      }
    }, 25000);
    let res = null, err = null;
    try {
      res = await callFoodByName(name, controller ? controller.signal : undefined);
    } catch (e) { err = e; }
    if (ui.customAi !== run) { if (timer) clearTimeout(timer); return; }
    if (err) {
      finish();
      const code = String(err && (err.error && err.error.code || err.code) || '');
      const nameErr = String(err && err.name || '');
      const msg = String(err && err.message || '');
      const notCounted = code === 'login_required' || code === 'capability_disabled' || code === 'model_not_granted' || code === 'no_model'
        || code.startsWith('quota_') || code.startsWith('request_') || code.startsWith('auth_');
      if (!notCounted) { incrementAiUsage(); if (ui.ready) renderAll(); }
      let mapped;
      if (run.timedOut || nameErr === 'AbortError') mapped = mapFoodNameAiError({ code: 'timeout' });
      else if (!code && /network|fetch|load failed|networkerror/i.test(msg)) mapped = mapFoodNameAiError({ code: 'network' });
      else mapped = mapFoodNameAiError(err);
      showCfAiMessage('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 识别失败</span></div><p><strong>${esc(mapped.message)}</strong></p>${mapped.hint ? `<p>${esc(mapped.hint)}</p>` : ''}`);
      return;
    }
    finish();
    incrementAiUsage();
    if (ui.ready) renderAll();
    let parsed = null;
    try {
      parsed = parseFoodNameResult(res && res.text);
    } catch (pe) {
      const mapped = mapFoodNameAiError(pe);
      showCfAiMessage('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 识别失败</span></div><p><strong>${esc(mapped.message)}</strong></p>${mapped.hint ? `<p>${esc(mapped.hint)}</p>` : ''}`);
      return;
    }
    if (!document.getElementById('cfAiNote')) return; // 弹层已关闭
    applyCustomFoodAiResult(parsed);
  } catch (e) {
    if (ui.customAi !== run) { if (timer) clearTimeout(timer); return; }
    finish();
    showCfAiMessage('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 识别失败</span></div><p>${esc((e && e.message) || '识别失败，请稍后重试，或直接手动填写。')}</p>`);
  }
}

/* ---------- custom food: AI sugar estimate from name + total carbs ---------- */
async function runCustomSugarAi() {
  if (ui.customSugarAi) return;
  if (ui.customAi) { showToast('AI 识别进行中，请稍候'); return; }
  const nameEl = $('#cfName');
  const carbsEl = $('#cfCarbs');
  const sugarEl = $('#cfSugar');
  const name = String(nameEl ? nameEl.value : '').trim();
  const carbsRaw = String(carbsEl ? carbsEl.value : '').trim();
  const carbs = Number(carbsRaw);
  if (!name) {
    showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 无法估算</span></div><p>请先填写食物名称，再点「AI 估算」糖分。</p>`);
    if (nameEl) { try { nameEl.focus(); } catch (e) { /* ignore */ } }
    return;
  }
  if (carbsRaw === '' || !Number.isFinite(carbs) || carbs < 0 || carbs > 100) {
    showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 缺少碳水</span></div><p>请先填写碳水（总碳水，0–100g / 100 单位），再点「AI 估算」糖分；AI 会根据总碳水上限和食物名称来估算。</p>`);
    if (carbsEl) { try { carbsEl.focus(); } catch (e) { /* ignore */ } }
    return;
  }
  if (carbs <= 0) {
    if (sugarEl) sugarEl.value = '0';
    showCfSugarNote('conf-high', `<div class="cf-ai-head"><span class="conf-badge conf-high">${icon('check', 12)} 无需估算</span><span class="cf-ai-title">碳水为 0，添加糖只能是 0，已填入 0（未消耗 AI 次数）</span></div>`);
    return;
  }
  if (!cloud) { showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 无法估算</span></div><p>云端组件还没有加载（可能处于离线状态），联网后刷新页面再试；也可以直接手动填写。</p>`); return; }
  if (!currentSession) { showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 无法估算</span></div><p>AI 估算糖分需要先登录 WorkBuddy 账号；登录后重新打开这个表单再点一次，或直接手动填写。</p>`); return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 无法估算</span></div><p>当前离线，联网后再用 AI 估算糖分；也可以直接手动填写。</p>`); return; }
  if (aiRemaining() <= 0) { showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 无法估算</span></div><p>今日 AI 次数已用完，可明天再来、在「我的 → 调整每日上限」调高次数，或直接手动填写。</p>`); return; }
  const unit = (document.getElementById('cfBaseUnit') || {}).value === 'ml' ? 'ml' : 'g';
  const run = { controller: typeof AbortController === 'function' ? new AbortController() : null, timedOut: false, name, carbs, unit };
  ui.customSugarAi = run;
  let timer = null;
  setCfSugarAiBusy(true);
  showCfSugarNote('loading', `<div class="cf-ai-loading"><span class="spinner" aria-hidden="true"></span><span>正在根据「${esc(name)}」和总碳水 ${fmtG(carbs)}g 估算添加糖…</span></div>`);
  const finish = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (ui.customSugarAi === run) ui.customSugarAi = null;
    setCfSugarAiBusy(false);
  };
  try {
    timer = setTimeout(() => {
      if (ui.customSugarAi === run) {
        run.timedOut = true;
        try { if (run.controller) run.controller.abort(); } catch (e) { /* ignore */ }
      }
    }, 25000);
    let res = null, err = null;
    try {
      res = await callSugarEstimate({ name, carbs, unit }, run.controller ? run.controller.signal : undefined);
    } catch (e) { err = e; }
    if (ui.customSugarAi !== run) { if (timer) clearTimeout(timer); return; }
    if (err) {
      finish();
      const code = String(err && (err.error && err.error.code || err.code) || '');
      const nameErr = String(err && err.name || '');
      const msg = String(err && err.message || '');
      const notCounted = code === 'login_required' || code === 'capability_disabled' || code === 'model_not_granted' || code === 'no_model'
        || code.startsWith('quota_') || code.startsWith('request_') || code.startsWith('auth_');
      if (!notCounted) { incrementAiUsage(); if (ui.ready) renderAll(); }
      let mapped;
      if (run.timedOut || nameErr === 'AbortError') mapped = mapFoodNameAiError({ code: 'timeout' });
      else if (!code && /network|fetch|load failed|networkerror/i.test(msg)) mapped = mapFoodNameAiError({ code: 'network' });
      else mapped = mapFoodNameAiError(err);
      showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 识别失败</span></div><p><strong>${esc(mapped.message)}</strong></p>${mapped.hint ? `<p>${esc(mapped.hint)}</p>` : ''}`);
      return;
    }
    finish();
    incrementAiUsage();
    if (ui.ready) renderAll();
    let parsed = null;
    try {
      parsed = parseSugarResult(res && res.text, carbs);
    } catch (pe) {
      const mapped = mapFoodNameAiError(pe);
      showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 识别失败</span></div><p><strong>${esc(mapped.message)}</strong></p>${mapped.hint ? `<p>${esc(mapped.hint)}</p>` : ''}`);
      return;
    }
    if (!document.getElementById('cfSugarNote')) return; // 弹层已关闭
    // 等待期间名称 / 碳水 / 计量单位被改动：丢弃旧结果，避免填错
    const nameNow = String((document.getElementById('cfName') || {}).value || '').trim();
    const carbsNow = Number((document.getElementById('cfCarbs') || {}).value);
    const unitNow = (document.getElementById('cfBaseUnit') || {}).value === 'ml' ? 'ml' : 'g';
    if (nameNow !== run.name || !Number.isFinite(carbsNow) || Math.abs(carbsNow - run.carbs) > 0.001 || unitNow !== run.unit) {
      showCfSugarNote('conf-mid', `<div class="cf-ai-head"><span class="conf-badge conf-mid">${icon('info', 12)} 已忽略结果</span><span class="cf-ai-title">等待期间名称或碳水被修改，请重新点「AI 估算」</span></div>`);
      return;
    }
    if (sugarEl) sugarEl.value = fmtG(parsed.addedSugar);
    const c = Number(parsed.confidence) || 0;
    const pct = Math.round(c * 100);
    const cls = confidenceClass(c);
    const label = confidenceLabel(c);
    let warn = '';
    if (c < 0.5) {
      warn = `<p class="cf-ai-warn">${icon('alert', 13)}<span>AI 把握较低，已填入 ${fmtG(parsed.addedSugar)}g，请对照包装配料表或实际配方核对后再保存（下面可直接手动修改）。</span></p>`;
    } else if (c < 0.75) {
      warn = `<p class="cf-ai-warn soft">${icon('info', 13)}<span>${label}，建议按配料表核对一下（「无糖 / 低糖 / 全糖」等字样对结果影响较大）。</span></p>`;
    }
    showCfSugarNote(cls, `<div class="cf-ai-head"><span class="conf-badge ${cls}">${icon('sparkles', 12)} ${label} ${pct}%</span><span class="cf-ai-title">已填入添加糖 ${fmtG(parsed.addedSugar)}g / 100${unit}（不超过总碳水 ${fmtG(carbs)}g），可手动修改</span></div>
      ${parsed.note ? `<p class="cf-ai-msg">${esc(parsed.note)}</p>` : ''}${warn}`);
  } catch (e) {
    if (ui.customSugarAi !== run) { if (timer) clearTimeout(timer); return; }
    finish();
    showCfSugarNote('error', `<div class="cf-ai-head"><span class="conf-badge conf-low">${icon('alert', 12)} 识别失败</span></div><p>${esc((e && e.message) || '估算失败，请稍后重试，或直接手动填写。')}</p>`);
  }
}

/* ---------- custom food sheet ---------- */
function openCustomFoodSheet(foodId, prefillName) {
  let food = null;
  let builtIn = null;
  let override = null;
  if (foodId) {
    food = state.customFoods.find((f) => f.id === foodId && !f.deletedAt) || null;
    if (!food) {
      builtIn = FOODS.find((f) => f.id === foodId) || null;
      if (builtIn) override = state.foodOverrides.find((o) => o.id === foodId && !o.deletedAt) || null;
    }
  }
  const isBuiltIn = !!builtIn;
  const isEdit = !!(food || builtIn);
  const src = food || override || builtIn;
  const baseUnit = src ? (src.baseUnit === 'ml' ? 'ml' : 'g') : 'g';
  const per = src ? src.per100 : { kcal: '', protein: '', fat: '', carbs: '', addedSugar: '' };
  const val = (v) => (v === '' || v == null ? '' : fmtG(v));
  const name = src ? src.name : (prefillName || '');
  const servingName = src ? src.servingName : '份';
  const servingGrams = src ? src.servingGrams : 100;
  const remaining = aiRemaining();
  const eyebrow = isBuiltIn ? '默认食物' : '自定义食物';
  const title = isEdit ? (isBuiltIn ? '编辑默认食物' : '编辑自定义食物') : '新建自定义食物';
  const desc = isBuiltIn
    ? (override ? '修改后会替换默认数值并同步到其他设备；可随时恢复默认，已经记录的饮食不受影响。' : '可以修改名称、份量与每 100g/ml 营养；保存后只影响之后的添加，已经记录的饮食不受影响。')
    : '照着包装营养成分表填每 100g/ml 的数值，之后就能直接搜索添加。';
  let footBtn = '';
  if (isEdit) {
    if (isBuiltIn) {
      if (override) footBtn = `<button type="button" class="btn btn-danger-ghost btn-block" data-action="food-override-reset" data-id="${esc(builtIn.id)}">${icon('refresh', 15)} 恢复默认数值</button>`;
    } else {
      footBtn = `<button type="button" class="btn btn-danger-ghost btn-block" data-action="custom-food-delete" data-id="${esc(food.id)}">${icon('trash', 15)} 删除自定义食物</button>`;
    }
  }
  const hint = isEdit
    ? (isBuiltIn
      ? (override ? '修改保存在本机并同步到云端；点「恢复默认数值」可还原内置数值。已经记录的饮食不受影响。' : '这是内置的默认食物；保存后会在食物库标记「已修改」，需要时可在编辑页恢复默认。')
      : '删除后不再出现在食物库中；已经记录的饮食不受影响。')
    : '营养数值按每 100g/ml 填写；保存后只加入食物库，不会自动写入饮食记录，需要时在食物库点「＋」添加。';
  const html = `<div class="sheet-head">
      <div><p class="eyebrow">${eyebrow}</p><h2>${title}</h2><p>${desc}</p></div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <form data-form="customFood" data-id="${src ? esc(src.id) : ''}" data-kind="${isBuiltIn ? 'builtin' : 'custom'}" novalidate>
      <div class="form-grid">
        <div class="form-field span-2">
          <label for="cfName">名称</label>
          <div class="cf-name-row">
            <input id="cfName" name="name" type="text" maxlength="24" value="${esc(name)}" placeholder="如 低糖豆浆、即食鸡胸肉（黑椒味）" required autocomplete="off">
            <button type="button" class="btn btn-small btn-dark cf-ai-btn" id="cfAiBtn" data-action="cf-ai-lookup" title="根据名称估算每 100g/ml 营养">${icon('sparkles', 15)} AI 识别</button>
          </div>
          <small>输入名称后点「AI 识别」自动填入下方营养字段，可再手动修改；与添加糖旁的「AI 估算」共用每日 AI 次数，${remaining > 0 ? `今日剩余 ${remaining} 次。` : '今日已用完，可直接手动填写或在「我的」调整上限。'}</small>
          <p class="field-error hidden" id="cfAiError"></p>
          <div id="cfAiNote" class="cf-ai-note hidden" aria-live="polite"></div>
        </div>
        <div class="form-field span-2"><label>计量单位</label>
          <div class="unit-switch" role="group" aria-label="计量单位">
            <button type="button" data-action="cf-unit" data-unit="g" class="${baseUnit === 'g' ? 'active' : ''}">按克 (g)</button>
            <button type="button" data-action="cf-unit" data-unit="ml" class="${baseUnit === 'ml' ? 'active' : ''}">按毫升 (ml)</button>
          </div>
          <input type="hidden" name="baseUnit" id="cfBaseUnit" value="${baseUnit}">
        </div>
        <div class="form-field span-2">
          <div class="cf-label-row">
            <label for="cfKcal">热量</label>
            <div class="unit-switch cf-energy-unit" role="group" aria-label="热量单位">
              <button type="button" data-action="cf-energy-unit" data-unit="kcal" class="active" aria-pressed="true">千卡 kcal</button>
              <button type="button" data-action="cf-energy-unit" data-unit="kj" aria-pressed="false">千焦 kJ</button>
            </div>
          </div>
          <div class="cf-energy-row">
            <input id="cfKcal" name="kcal" type="number" inputmode="decimal" min="0" max="900" step="1" value="${val(per.kcal)}" required>
            <button type="button" class="btn btn-small btn-outline cf-calc-btn" data-action="cf-calc-kcal" title="按蛋白质、脂肪、碳水计算热量">${icon('flame', 14)} 按成分计算</button>
          </div>
          <small>每 100<span class="cf-unit-label">${baseUnit}</span>；可切换千卡 / 千焦（1 kcal = 4.184 kJ）</small>
          <p class="field-hint cf-calc-hint hidden" id="cfCalcHint"></p>
          <input type="hidden" id="cfEnergyUnit" name="energyUnit" value="kcal">
        </div>
        <div class="form-field"><label for="cfProtein">蛋白质 (g / 100<span class="cf-unit-label">${baseUnit}</span>)</label><input id="cfProtein" name="protein" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="${val(per.protein)}" required></div>
        <div class="form-field"><label for="cfFat">脂肪 (g / 100<span class="cf-unit-label">${baseUnit}</span>)</label><input id="cfFat" name="fat" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="${val(per.fat)}" required></div>
        <div class="form-field"><label for="cfCarbs">碳水 (g / 100<span class="cf-unit-label">${baseUnit}</span>)</label><input id="cfCarbs" name="carbs" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="${val(per.carbs)}" required></div>
        <div class="form-field">
          <label for="cfSugar">添加糖 (g / 100<span class="cf-unit-label">${baseUnit}</span>，可选)</label>
          <div class="cf-sugar-row">
            <input id="cfSugar" name="addedSugar" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="${val(per.addedSugar)}">
            <button type="button" class="btn btn-small btn-dark cf-sugar-ai" id="cfSugarAiBtn" data-action="cf-sugar-ai" title="根据碳水和食物名称估算添加糖">${icon('sparkles', 14)} AI 估算</button>
          </div>
        </div>
        <p class="field-hint cf-macro-hint span-2">碳水填总碳水（已包含添加糖）；添加糖只填其中的添加糖部分（水果、牛奶的天然糖不计），无需从碳水里扣除。</p>
        <div id="cfSugarNote" class="cf-ai-note cf-sugar-note span-2 hidden" aria-live="polite"></div>
        <div class="form-field"><label for="cfServingName">一份的名称</label><input id="cfServingName" name="servingName" type="text" maxlength="4" value="${esc(servingName)}" placeholder="份 / 碗 / 个"></div>
        <div class="form-field"><label for="cfServingGrams">一份约多少 <span class="cf-unit-label">${baseUnit}</span></label><input id="cfServingGrams" name="servingGrams" type="number" inputmode="decimal" min="1" max="5000" step="1" value="${fmtG(servingGrams)}" required></div>
      </div>
      <p class="field-error hidden" id="customFoodError"></p>
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block">${isEdit ? '保存修改' : '保存自定义食物'}</button>
        ${footBtn}
      </div>
      <p class="field-hint">${hint}</p>
    </form>`;
  openSheet('customFood', html, { label: isBuiltIn ? '编辑默认食物' : '自定义食物' });
}

function submitCustomFood(form) {
  hideFormError('#customFoodError');
  const fd = new FormData(form);
  const name = formVal(fd, 'name').slice(0, 24);
  if (!name) { showFormError('#customFoodError', '请填写食物名称'); return; }
  const baseUnit = formVal(fd, 'baseUnit') === 'ml' ? 'ml' : 'g';
  const readNum = (key, min, max, required) => {
    const raw = formVal(fd, key);
    if (raw === '') return required ? NaN : 0;
    const v = Number(raw);
    if (!Number.isFinite(v) || v < min || v > max) return NaN;
    return v;
  };
  const energyUnit = formVal(fd, 'energyUnit') === 'kj' ? 'kj' : 'kcal';
  const energyRaw = formVal(fd, 'kcal');
  const energyInput = energyRaw === '' ? NaN : Number(energyRaw);
  let kcal = energyInput >= 0 ? (energyUnit === 'kj' ? energyInput / 4.184 : energyInput) : NaN;
  const protein = readNum('protein', 0, 100, true);
  const fat = readNum('fat', 0, 100, true);
  const carbs = readNum('carbs', 0, 100, true);
  const addedSugar = readNum('addedSugar', 0, 100, false);
  const kcalOver = Number.isFinite(kcal) && kcal > (energyUnit === 'kj' ? 900.6 : 900.01);
  if (Number.isNaN(kcal) || kcalOver || Number.isNaN(protein) || Number.isNaN(fat) || Number.isNaN(carbs) || Number.isNaN(addedSugar)) {
    showFormError('#customFoodError', '请填写有效的营养数值：热量 0–900 kcal（千焦模式 0–3766 kJ），蛋白质 / 脂肪 / 碳水 / 添加糖 0–100 g');
    return;
  }
  if (kcal > 900) kcal = 900; // 3766 kJ ≈ 900 kcal 的取整容差
  if (addedSugar > carbs + 0.01) {
    showFormError('#customFoodError', '添加糖不能高于碳水化合物：添加糖是总碳水的一部分，请检查数值');
    return;
  }
  if (kcal <= 0 && protein <= 0 && fat <= 0 && carbs <= 0) {
    showFormError('#customFoodError', '热量和三大营养素不能全部为 0，请检查是否按每 100g/ml 填写');
    return;
  }
  const servingGrams = readNum('servingGrams', 1, 5000, true);
  if (Number.isNaN(servingGrams)) { showFormError('#customFoodError', '请填写一份约多少（1–5000）'); return; }
  const servingName = (formVal(fd, 'servingName') || '').slice(0, 4) || (baseUnit === 'ml' ? '杯' : '份');
  const id = form.getAttribute('data-id') || '';
  const kind = form.getAttribute('data-kind') || 'custom';
  const nowIso = new Date().toISOString();
  if (kind === 'builtin') {
    const base = FOODS.find((f) => f.id === id);
    if (!base) { showFormError('#customFoodError', '这个默认食物不存在，无法保存'); return; }
    const prev = state.foodOverrides.find((o) => o.id === id);
    const prevDefault = prev && prev.defaultAmount ? prev.defaultAmount : (base.defaultAmount || base.servingGrams);
    const data = {
      id: base.id, name, baseUnit,
      servingName, servingGrams: round1(servingGrams),
      defaultAmount: num(prevDefault, base.servingGrams || 100, 1, 5000),
      per100: { kcal: round2(kcal), protein: round2(protein), fat: round2(fat), carbs: round2(carbs), addedSugar: round2(addedSugar) },
      createdAt: (prev && prev.createdAt) || nowIso, updatedAt: nowIso, deletedAt: null,
    };
    if (prev) Object.assign(prev, data); else state.foodOverrides.push(data);
    saveStateLocal();
    scheduleSync();
    closeSheet(true);
    renderAll();
    showToast(`已更新默认食物 · ${name}`);
    return;
  }
  const data = {
    id: id || newId('cf'),
    name, category: '自定义', baseUnit,
    servingName, servingGrams: round1(servingGrams), defaultAmount: round1(servingGrams),
    per100: { kcal: round2(kcal), protein: round2(protein), fat: round2(fat), carbs: round2(carbs), addedSugar: round2(addedSugar) },
    custom: true, createdAt: nowIso, updatedAt: nowIso, deletedAt: null,
  };
  if (id) {
    const idx = state.customFoods.findIndex((f) => f.id === id);
    if (idx >= 0) {
      data.createdAt = state.customFoods[idx].createdAt || nowIso;
      state.customFoods[idx] = data;
    } else {
      state.customFoods.push(data);
    }
    saveStateLocal();
    scheduleSync();
    closeSheet(true);
    renderAll();
    showToast(`已更新自定义食物 · ${name}`);
    return;
  }
  state.customFoods.push(data);
  saveStateLocal();
  scheduleSync();
  closeSheet(true);
  renderAll();
  showToast(`已保存自定义食物 · ${name}`);
}

/* ---------- weight sheet ---------- */
function applyWeightDate(date) {
  const d = isValidDateStr(date) && date <= todayStr() ? date : todayStr();
  const hidden = $('#weightDate');
  if (hidden) hidden.value = d;
  const label = $('#weightDateLabel');
  if (label) label.textContent = d === todayStr() ? `今天 · ${formatShortDate(d)}` : formatDateLabel(d);
  const rec = weightRecordForDate(d);
  const wIn = $('#weightKg'), waistIn = $('#weightWaist'), noteIn = $('#weightNote'), hint = $('#weightExistingHint');
  if (rec) {
    if (wIn) wIn.value = fmtG(rec.weight);
    if (waistIn) waistIn.value = rec.waist != null ? fmtG(rec.waist) : '';
    if (noteIn) noteIn.value = rec.note || '';
  }
  if (hint) hint.textContent = rec ? '这一天已有记录，保存会更新它。' : '这一天还没有记录。';
  const btn = $('#weightSaveBtn');
  if (btn) btn.textContent = rec ? '更新打卡' : '保存打卡';
  const del = $('#weightDeleteBtn');
  if (del) {
    if (rec) { del.classList.remove('hidden'); del.setAttribute('data-id', rec.id); }
    else del.classList.add('hidden');
  }
}

function openWeightSheet() {
  const today = todayStr();
  const date = today;
  const rec = weightRecordForDate(date);
  const w = rec ? rec.weight : currentWeight();
  const waist = rec ? rec.waist : currentWaist();
  const note = rec ? rec.note : '';
  const calOpen = ui.cal && ui.cal.context === 'weight';
  const html = `<div class="sheet-head">
      <div><p class="eyebrow">身体数据打卡</p><h2>记录体重 / 腰围</h2><p>建议每周固定时间称重（如晨起空腹），腰围每 2 周量一次。</p></div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <form data-form="weight" novalidate>
      <div class="form-grid">
        <div class="form-field span-2"><label>日期</label>
          <input type="hidden" id="weightDate" name="date" value="${date}">
          <button type="button" class="input date-btn" id="weightDateBtn" data-action="toggle-calendar" data-context="weight" aria-expanded="${calOpen ? 'true' : 'false'}">${icon('calendar', 15)}<span id="weightDateLabel">今天 · ${formatShortDate(date)}</span>${icon('chevronRight', 12)}</button>
          <div id="weightCalendar" class="cal-inline ${calOpen ? '' : 'hidden'}">${calOpen ? calendarHTML({ month: ui.cal.month, selected: date, context: 'weight', marked: markedDatesFor('weight') }) : ''}</div>
          <small id="weightExistingHint">${rec ? '这一天已有记录，保存会更新它。' : '这一天还没有记录。'}</small>
        </div>
        <div class="form-field"><label for="weightKg">体重 (kg)</label><input id="weightKg" name="weight" type="number" inputmode="decimal" min="30" max="300" step="0.1" value="${w ? fmtG(w) : ''}" placeholder="如 78.5" required></div>
        <div class="form-field"><label for="weightWaist">腰围 (cm，可选)</label><input id="weightWaist" name="waist" type="number" inputmode="decimal" min="40" max="200" step="0.1" value="${waist != null ? fmtG(waist) : ''}" placeholder="如 92"></div>
        <div class="form-field span-2"><label for="weightNote">备注（可选）</label><input id="weightNote" name="note" type="text" maxlength="40" value="${esc(note)}" placeholder="如 晨起空腹、练后"></div>
      </div>
      <p class="field-error hidden" id="weightError"></p>
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block" id="weightSaveBtn">${rec ? '更新打卡' : '保存打卡'}</button>
        <button type="button" class="btn btn-danger-ghost btn-block ${rec ? '' : 'hidden'}" id="weightDeleteBtn" data-action="weight-delete" data-id="${rec ? esc(rec.id) : ''}">删除这次打卡</button>
      </div>
    </form>`;
  openSheet('weight', html, { label: '记录体重腰围' });
}

function submitWeight(form) {
  hideFormError('#weightError');
  const fd = new FormData(form);
  const today = todayStr();
  const rawDate = formVal(fd, 'date');
  const date = isValidDateStr(rawDate) && rawDate <= today ? rawDate : today;
  const wRaw = formVal(fd, 'weight');
  const weight = Number(wRaw);
  if (wRaw === '' || !Number.isFinite(weight) || weight < 30 || weight > 300) {
    showFormError('#weightError', '请填写 30–300 kg 之间的体重');
    return;
  }
  const waistRaw = formVal(fd, 'waist');
  let waist = null;
  if (waistRaw !== '') {
    const wv = Number(waistRaw);
    if (!Number.isFinite(wv) || wv < 40 || wv > 200) {
      showFormError('#weightError', '腰围请填写 40–200 cm 之间的数字，或留空');
      return;
    }
    waist = round1(wv);
  }
  const note = formVal(fd, 'note').slice(0, 40);
  const nowIso = new Date().toISOString();
  const existing = weightRecordForDate(date);
  if (existing) {
    existing.weight = round1(weight);
    existing.waist = waist;
    existing.note = note;
    existing.updatedAt = nowIso;
    saveStateLocal();
    scheduleSync();
    closeSheet(true);
    renderAll();
    showToast(`已更新 ${formatShortDate(date)} 的打卡 · ${fmtG(weight)} kg`);
  } else {
    state.weights.push({
      id: newId('w'), date, weight: round1(weight), waist, note,
      createdAt: nowIso, updatedAt: nowIso, deletedAt: null,
    });
    saveStateLocal();
    scheduleSync();
    closeSheet(true);
    renderAll();
    showToast(`已记录 ${formatShortDate(date)} · ${fmtG(weight)} kg${waist != null ? ` · 腰围 ${fmtG(waist)} cm` : ''}`);
  }
}

/* ---------- profile & settings sheets ---------- */
function openProfileSheet() {
  const p = state.profile;
  const today = todayStr();
  const act = ACTIVITY_LEVELS[p.activity] ? p.activity : 'moderate';
  const html = `<div class="sheet-head">
      <div><p class="eyebrow">个人资料</p><h2>身体数据</h2><p>用于计算 BMI、基础代谢和蛋白质 g/kg 参考。</p></div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <form data-form="profile" novalidate>
      <div class="form-grid">
        <div class="form-field span-2"><label for="pfName">昵称（可选）</label><input id="pfName" name="name" type="text" maxlength="12" value="${esc(p.name || '')}" placeholder="训练者" autocomplete="nickname"></div>
        <div class="form-field"><label for="pfSex">性别</label><select id="pfSex" name="sex"><option value="male" ${p.sex !== 'female' ? 'selected' : ''}>男</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>女</option></select></div>
        <div class="form-field"><label for="pfAge">年龄</label><input id="pfAge" name="age" type="number" inputmode="numeric" min="14" max="90" step="1" value="${state.profile.age || 28}" required></div>
        <div class="form-field"><label for="pfHeight">身高 (cm)</label><input id="pfHeight" name="height" type="number" inputmode="decimal" min="120" max="230" step="0.5" value="${fmtG(p.height)}" required></div>
        <div class="form-field"><label for="pfActivity">每周训练频率</label><select id="pfActivity" name="activity">${ACTIVITY_ORDER.map((k) => `<option value="${k}" ${act === k ? 'selected' : ''}>${ACTIVITY_LEVELS[k].label}</option>`).join('')}</select></div>
        <div class="form-field"><label for="pfStartWeight">起始体重 (kg)</label><input id="pfStartWeight" name="startWeight" type="number" inputmode="decimal" min="30" max="300" step="0.1" value="${fmtG(p.startWeight)}" required></div>
        <div class="form-field"><label for="pfStartDate">开始记录日期</label><input id="pfStartDate" name="startDate" type="date" max="${today}" value="${esc(p.startDate)}"></div>
      </div>
      <p class="field-hint">身高、年龄、性别、训练频率会影响基础代谢和消耗估算；修改后可在「每日目标」里点「重新设置目标」更新推荐值。</p>
      <p class="field-error hidden" id="profileError"></p>
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block">保存资料</button>
      </div>
    </form>`;
  openSheet('profile', html, { label: '编辑个人资料' });
}

function submitProfile(form) {
  hideFormError('#profileError');
  const fd = new FormData(form);
  const name = sanitizeNickname(formVal(fd, 'name'));
  const sex = formVal(fd, 'sex') === 'female' ? 'female' : 'male';
  const aRaw = formVal(fd, 'age');
  const age = Number(aRaw);
  if (aRaw === '' || !Number.isFinite(age) || age < 14 || age > 90) {
    showFormError('#profileError', '请填写 14–90 岁之间的年龄');
    return;
  }
  const hRaw = formVal(fd, 'height');
  const height = Number(hRaw);
  if (hRaw === '' || !Number.isFinite(height) || height < 120 || height > 230) {
    showFormError('#profileError', '请填写 120–230 cm 之间的身高');
    return;
  }
  const activity = ACTIVITY_LEVELS[formVal(fd, 'activity')] ? formVal(fd, 'activity') : 'moderate';
  const swRaw = formVal(fd, 'startWeight');
  const startWeight = Number(swRaw);
  if (swRaw === '' || !Number.isFinite(startWeight) || startWeight < 30 || startWeight > 300) {
    showFormError('#profileError', '请填写 30–300 kg 之间的起始体重');
    return;
  }
  const today = todayStr();
  let startDate = formVal(fd, 'startDate');
  if (!isValidDateStr(startDate)) startDate = state.profile.startDate || today;
  if (startDate > today) startDate = today;
  state.profile = { name, sex, age: Math.round(age), height: round1(height), startWeight: round1(startWeight), startDate, activity };
  state.profileUpdatedAt = Date.now();
  saveStateLocal();
  scheduleSync();
  closeSheet(true);
  renderAll();
  showToast('资料已更新');
}

/* ---------- nickname sheet ---------- */
function openNicknameSheet(opts) {
  const skippable = !!(opts && opts.skippable);
  const current = sanitizeNickname(state.profile.name);
  const html = `<div class="sheet-head">
      <div><p class="eyebrow">个人资料</p><h2>设置昵称</h2><p>昵称会显示在个人卡片、侧边栏和记录里，之后随时可以在「我的」里修改。</p></div>
      <button type="button" class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <form data-form="nickname" novalidate>
      <div class="nickname-preview">
        <div class="profile-avatar" id="nickPreviewAvatar">${esc(current ? current.slice(0, 1).toUpperCase() : '训')}</div>
        <div class="nickname-preview-copy"><strong id="nickPreviewName">${esc(current || DEFAULT_NICKNAME)}</strong><span>${current ? '当前昵称' : '还没有设置昵称，默认显示「训练者」'}</span></div>
      </div>
      <div class="form-field">
        <label for="nickInput">昵称</label>
        <input id="nickInput" name="name" type="text" maxlength="12" autocomplete="nickname" placeholder="怎么称呼你？" value="${esc(current)}">
        <small>最多 12 个字；留空保存则恢复显示「训练者」。</small>
      </div>
      <p class="field-error hidden" id="nickError"></p>
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block">保存昵称</button>
        <button type="button" class="btn btn-outline btn-block" data-action="close-sheet">${skippable ? '跳过，稍后在「我的」里设置' : '取消'}</button>
      </div>
    </form>`;
  openSheet('nickname', html, { label: '设置昵称' });
  setTimeout(() => {
    const el = $('#nickInput');
    if (el && ui.sheetType === 'nickname') { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }, 80);
}

function submitNickname(form) {
  const fd = new FormData(form);
  const name = sanitizeNickname(formVal(fd, 'name'));
  state.profile = { ...state.profile, name };
  state.profileUpdatedAt = Date.now();
  saveStateLocal();
  scheduleSync();
  closeSheet(true);
  if (ui.wizard) renderWizard();
  renderAll();
  showToast(name ? `昵称已保存：${name}` : '已恢复默认昵称「训练者」');
}

function maybePromptNickname() {
  if (!currentSession) return;
  if (sanitizeNickname(state.profile.name)) return;
  if (ui.nicknamePrompted) return;
  ui.nicknamePrompted = true;
  let tries = 0;
  const tryPrompt = () => {
    setTimeout(() => {
      if (!currentSession || sanitizeNickname(state.profile.name)) return;
      if (ui.sheetType) return;
      // 等首次同步把账号资料拉回来再判断，避免已有昵称的账号被重复提示
      if (cloudSync.status === 'syncing' && tries < 12) { tries += 1; tryPrompt(); return; }
      openNicknameSheet({ skippable: true });
    }, 520);
  };
  tryPrompt();
}

function updateMacroHint() {
  const form = document.querySelector('form[data-form="settings"]');
  const hint = $('#macroKcalHint');
  if (!form || !hint) return;
  const get = (n) => {
    const el = form.querySelector(`[name="${n}"]`);
    return el ? Number(el.value) || 0 : 0;
  };
  const calc = Math.round(get('protein') * 4 + get('carbs') * 4 + get('fat') * 9);
  const target = Math.round(get('kcal'));
  let text = `按三大营养素计算：约 ${calc} kcal（蛋白×4 + 碳水×4 + 脂肪×9）`;
  if (target > 0) {
    const diff = calc - target;
    if (Math.abs(diff) <= Math.max(80, target * 0.06)) text += ' · 与热量目标基本一致';
    else if (diff > 0) text += ` · 比热量目标高约 ${diff} kcal，可核对一下`;
    else text += ` · 比热量目标低约 ${-diff} kcal，可核对一下`;
  }
  hint.textContent = text;
}

function openSettingsSheet() {
  const t = state.targets;
  const plan = currentPlan();
  const limit = Number(state.settings.aiDailyLimit) || AI_DEFAULT_LIMIT;
  const html = `<div class="sheet-head">
      <div><p class="eyebrow">每日目标</p><h2>手动微调目标与 AI 上限</h2><p>这里只改数字，不会改目标类型；想按目标重算请用「重新设置目标」。</p></div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <form data-form="settings" novalidate>
      <div class="form-grid">
        <div class="form-field"><label for="tgKcal">热量 (kcal)</label><input id="tgKcal" name="kcal" type="number" inputmode="numeric" min="1200" max="5000" step="10" value="${fmtG(t.kcal)}"><small>当前方案推荐 ${fmtInt(plan.kcal)} kcal</small></div>
        <div class="form-field"><label for="tgProtein">蛋白质 (g)</label><input id="tgProtein" name="protein" type="number" inputmode="numeric" min="60" max="300" step="5" value="${fmtG(t.protein)}"><small>当前方案推荐 ${fmtG(plan.protein)} g（约 ${(plan.protein / plan.weight).toFixed(1)} g/kg）</small></div>
        <div class="form-field"><label for="tgFat">脂肪 (g)</label><input id="tgFat" name="fat" type="number" inputmode="numeric" min="30" max="200" step="1" value="${fmtG(t.fat)}"><small>当前方案推荐 ${fmtG(plan.fat)} g（约 25% 热量）</small></div>
        <div class="form-field"><label for="tgCarbs">碳水 (g)</label><input id="tgCarbs" name="carbs" type="number" inputmode="numeric" min="50" max="600" step="5" value="${fmtG(t.carbs)}"><small>当前方案推荐 ${fmtG(plan.carbs)} g（补足剩余热量）</small></div>
        <div class="form-field"><label for="tgSugar">添加糖上限 (g)</label><input id="tgSugar" name="addedSugar" type="number" inputmode="numeric" min="0" max="100" step="1" value="${fmtG(t.addedSugar)}"><small>${rangeTextFor('addedSugar')}</small></div>
        <div class="form-field"><label for="tgAiLimit">AI 每日上限 (次)</label><input id="tgAiLimit" name="aiDailyLimit" type="number" inputmode="numeric" min="1" max="20" step="1" value="${limit}"><small>文字与拍照共用，1–20 次</small></div>
      </div>
      <p class="field-hint" id="macroKcalHint"></p>
      <p class="field-error hidden" id="settingsError"></p>
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block">保存目标</button>
        <button type="button" class="btn btn-outline btn-block" data-action="settings-reset">恢复当前目标的推荐值</button>
      </div>
    </form>`;
  openSheet('settings', html, { label: '调整每日目标' });
  updateMacroHint();
}

function submitSettings(form) {
  hideFormError('#settingsError');
  const fd = new FormData(form);
  const specs = [
    ['kcal', 1200, 5000, '热量（1200–5000 kcal）'],
    ['protein', 60, 300, '蛋白质（60–300 g）'],
    ['fat', 30, 200, '脂肪（30–200 g）'],
    ['carbs', 50, 600, '碳水（50–600 g）'],
    ['addedSugar', 0, 100, '添加糖（0–100 g）'],
    ['aiDailyLimit', 1, 20, 'AI 每日上限（1–20 次）'],
  ];
  const parsed = {};
  for (const [key, min, max, label] of specs) {
    const raw = formVal(fd, key);
    if (raw === '') { showFormError('#settingsError', `请填写${label}`); return; }
    const v = Number(raw);
    if (!Number.isFinite(v)) { showFormError('#settingsError', `请把${label}填写为数字`); return; }
    parsed[key] = clamp(v, min, max);
  }
  const nextTargets = {
    kcal: Math.round(parsed.kcal), protein: Math.round(parsed.protein), fat: Math.round(parsed.fat),
    carbs: Math.round(parsed.carbs), addedSugar: round1(parsed.addedSugar),
  };
  const nextLimit = clampInt(parsed.aiDailyLimit, 1, 20);
  const prevTargets = state.targets;
  const prevLimit = Number(state.settings.aiDailyLimit) || AI_DEFAULT_LIMIT;
  const changedTargets = ['kcal', 'protein', 'fat', 'carbs', 'addedSugar'].some((k) => nextTargets[k] !== prevTargets[k]);
  const changedLimit = nextLimit !== prevLimit;
  if (!changedTargets && !changedLimit) { closeSheet(true); showToast('目标没有变化'); return; }
  const now = Date.now();
  if (changedTargets) { state.targets = nextTargets; state.targetsUpdatedAt = now; }
  if (changedLimit) { state.settings.aiDailyLimit = nextLimit; state.settingsUpdatedAt = now; }
  saveStateLocal();
  scheduleSync();
  closeSheet(true);
  renderAll();
  showToast(changedTargets ? '每日目标已更新' : 'AI 每日上限已更新');
}

/* ---------- login sheet ---------- */
let loginCountdownTimer = null;

function stopLoginCountdown() {
  if (loginCountdownTimer) { clearInterval(loginCountdownTimer); loginCountdownTimer = null; }
}

function nativeLoginFormDefault() {
  return {
    channel: 'phone', identifier: '', code: '', password: '', inviteCode: '',
    sent: false, verificationId: '', isExistingUser: null,
    cooldownUntil: 0, busy: '', error: '', info: '',
    showCredential: false, credential: '',
  };
}

function openLoginSheet(reason) {
  if (currentSession) {
    if (reason === 'sync' || reason === 'ai') handleSyncNow(true);
    return;
  }
  ui.authError = '';
  ui.loginBusy = false;
  ui.loginReason = reason || '';
  stopLoginCountdown();
  ui.loginForm = nativeLoginFormDefault();
  renderLoginSheet();
}

function loginReasonHtml(reason) {
  if (reason === 'ai') return '<p class="login-reason">AI 估算（文字 / 拍照）需要登录后使用。本机记录不会丢失，登录后会自动合并到账号。</p>';
  if (reason === 'sync') return '<p class="login-reason">登录后，手机和电脑的记录会自动同步到同一个账号。</p>';
  if (reason === 'onboard') return '<p class="login-reason">登录后手机和电脑共用一份记录，并开启 AI 估算；登录后会回到刚才的设置步骤，已填内容会保留。</p>';
  return '';
}

function loginSheetHTML(reason) {
  return otpLoginSheetHTML(reason);
}

/* ---------- native app login (in-app OTP, no redirects) ---------- */
function maskIdentifier(channel, value) {
  const s = String(value || '');
  if (channel === 'email') {
    const at = s.indexOf('@');
    if (at <= 1) return s;
    return s.slice(0, Math.min(2, at)) + '***' + s.slice(at);
  }
  if (s.length >= 7) return s.slice(0, 3) + '****' + s.slice(-4);
  return s;
}

function nativeLoginErrorText(err, phase) {
  const msg = String((err && (err.message || err.error_description || err.code)) || '');
  const status = Number(err && err.status) || 0;
  const kind = String((err && err.kind) || '');
  if (kind === 'network' || /network|failed to fetch|timeout|timeout|timed out/i.test(msg) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return '网络不可用或连接超时，请检查网络后重试';
  }
  if (status === 429 || /rate|too many|频繁/i.test(msg)) {
    return phase === 'send' ? '发送太频繁，请稍等一会儿再获取验证码' : '操作太频繁，请稍后再试';
  }
  if (/验证码|verification.*(code|token)|otp|invalid.*code|code.*(invalid|expired)|expired/i.test(msg)) {
    return '验证码不正确或已过期，请检查后重试，或重新获取验证码';
  }
  if ((/密码|password/i.test(msg)) && (/8|weak|short|强度|至少|length/i.test(msg))) {
    return '密码至少 8 位，请重新设置';
  }
  if (/invalid.*(phone|mobile|email)|手机号|邮箱格式|请输入手机号或邮箱/i.test(msg)) {
    return phase === 'send' ? '请填写正确的手机号或邮箱' : '手机号或邮箱不正确，请检查后重试';
  }
  if (kind === 'invalid-request' || status === 400 || status === 422) {
    return phase === 'send' ? '验证码发送失败，请检查手机号或邮箱后重试' : '验证码不正确或已过期，请重新获取';
  }
  if (msg && /[\u4e00-\u9fa5]/.test(msg) && msg.length <= 60) return msg;
  return phase === 'send' ? '验证码发送失败，请稍后重试' : '登录失败，请稍后重试';
}

function otpLoginSheetHTML(reason) {
  if (!ui.loginForm) ui.loginForm = nativeLoginFormDefault();
  const f = ui.loginForm;
  const noCloud = !cloud;
  const isPhone = f.channel !== 'email';
  const reasonHtml = loginReasonHtml(reason);
  const merged = ui.guestMergedCount > 0 ? `<p class="login-local-hint">已把本机 ${ui.guestMergedCount} 条记录合并到账号，之后手机和电脑看到的是同一份数据。</p>` : '';
  const cooling = f.cooldownUntil > Date.now();
  const coolSec = cooling ? Math.ceil((f.cooldownUntil - Date.now()) / 1000) : 0;
  const sendLabel = f.busy === 'send' ? '发送中…' : (cooling ? `${coolSec}s 后重发` : (f.sent ? '重新获取' : '获取验证码'));
  const newUser = f.sent && f.isExistingUser === false;
  const needsInvite = isPhone && newUser && !isPhoneAuthorized(f.identifier);
  const loginLabel = f.busy === 'invite'
    ? '<span class="spinner" aria-hidden="true"></span> 正在校验邀请码…'
    : f.busy === 'verify'
      ? '<span class="spinner" aria-hidden="true"></span> 正在登录…'
      : (newUser ? '注册并登录' : '登录');
  return `<div class="login-hero compact">
      <div class="login-mark bean">${beanSvg()}</div>
      <h2>登录食刻账号</h2>
      <p>用手机号或邮箱验证码直接登录，不用跳转授权；登录后自动同步记录并开启 AI 估算。</p>
    </div>
    ${reasonHtml}
    ${merged}
    ${noCloud ? '<p class="login-local-hint">云端服务还没有加载（可能处于离线状态）。联网后重试；本机记录不受影响。</p>' : ''}
    <div class="native-login-tabs" role="tablist" aria-label="登录方式">
      <button type="button" role="tab" aria-selected="${isPhone}" class="${isPhone ? 'active' : ''}" data-action="login-channel" data-channel="phone">手机号登录</button>
      <button type="button" role="tab" aria-selected="${!isPhone}" class="${!isPhone ? 'active' : ''}" data-action="login-channel" data-channel="email">邮箱登录</button>
    </div>
    <label class="field-label" for="loginIdentifier">${isPhone ? '手机号' : '邮箱'}</label>
    <input id="loginIdentifier" class="login-input" type="${isPhone ? 'tel' : 'email'}" inputmode="${isPhone ? 'numeric' : 'email'}" autocomplete="${isPhone ? 'tel' : 'email'}" maxlength="${isPhone ? 11 : 64}" placeholder="${isPhone ? '请输入 11 位手机号' : '请输入邮箱地址'}" value="${esc(f.identifier)}" data-login-field="identifier" ${f.sent ? 'disabled' : ''}>
    <label class="field-label" for="loginCode">验证码</label>
    <div class="login-code-row">
      <input id="loginCode" class="login-input" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="请输入验证码" value="${esc(f.code)}" data-login-field="code">
      <button type="button" class="btn btn-outline login-code-btn" data-action="login-send-code" ${cooling || f.busy === 'send' || noCloud ? 'disabled' : ''}>${sendLabel}</button>
    </div>
    ${f.sent ? `<div class="login-sent-row"><span>${icon('check', 12)} ${esc(f.info || '验证码已发送')}</span><button type="button" class="link-btn" data-action="login-reset">${isPhone ? '更换手机号' : '更换邮箱'}</button></div>` : ''}
    ${needsInvite ? `<label class="field-label" for="loginInvite">邀请码</label>
      <input id="loginInvite" class="login-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="32" placeholder="请输入邀请码" value="${esc(f.inviteCode || '')}" data-login-field="inviteCode">
      <small class="login-field-hint">新手机号首次注册需要有效邀请码；已注册手机号直接登录，无需填写。</small>` : ''}
    ${newUser ? `<label class="field-label" for="loginPassword">设置密码（可选）</label>
      <input id="loginPassword" class="login-input" type="password" autocomplete="new-password" maxlength="64" placeholder="至少 8 位；留空则以后也用验证码登录" value="${esc(f.password)}" data-login-field="password">
      <small class="login-field-hint">首次登录会自动创建账号，本机记录会一并合并进来。</small>` : ''}
    ${f.error ? `<p class="field-error login-form-error">${esc(f.error)}</p>` : ''}
    <div class="sheet-actions">
      <button type="button" class="btn btn-lime btn-block" data-action="native-login-submit" ${f.busy || noCloud ? 'disabled' : ''}>${loginLabel}</button>
    </div>
    <button type="button" class="link-btn login-skip" data-action="close-sheet">${reason === 'onboard' ? '先跳过，继续设置' : '先在本机继续记录'}</button>
    <p class="login-note">验证码由 WorkBuddy 云服务发送与校验；登录只用于同步数据与 AI 能力，应用不保存任何长期密钥。退出登录后，本机数据仍会保留。</p>`;
}

function renderLoginSheet() {
  openSheet('login', loginSheetHTML(ui.loginReason || ''), { label: '登录食刻账号' });
  if (!ui.loginForm) return;
  if (ui.loginForm.cooldownUntil > Date.now()) startLoginCountdown();
  if (ui.loginForm.sent && !ui.loginForm.busy) {
    setTimeout(() => {
      if (ui.sheetType !== 'login' || !ui.loginForm || ui.loginForm.busy) return;
      const codeEl = $('#loginCode');
      if (codeEl) { try { codeEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }, 70);
  }
}

function startLoginCountdown() {
  stopLoginCountdown();
  const tick = () => {
    const f = ui.loginForm;
    if (!f || ui.sheetType !== 'login') { stopLoginCountdown(); return; }
    const left = Math.ceil((f.cooldownUntil - Date.now()) / 1000);
    const btn = document.querySelector('#sheetRoot [data-action="login-send-code"]');
    if (!btn) { stopLoginCountdown(); return; }
    if (left > 0) {
      btn.disabled = true;
      btn.textContent = `${left}s 后重发`;
    } else {
      btn.disabled = !!f.busy || !cloud;
      btn.textContent = '重新获取';
      stopLoginCountdown();
    }
  };
  loginCountdownTimer = setInterval(tick, 500);
}

async function nativeLoginSendCode() {
  const f = ui.loginForm;
  if (!f || f.busy) return;
  if (!cloud) { f.error = '云端服务未加载，请检查网络后重试'; renderLoginSheet(); return; }
  if (Date.now() < f.cooldownUntil) return;
  const rawId = String(f.identifier || '').trim();
  let payload;
  if (f.channel === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(rawId)) {
      f.error = '请输入正确的邮箱地址，例如 name@example.com';
      renderLoginSheet();
      return;
    }
    f.identifier = rawId;
    payload = { email: rawId };
  } else {
    const digits = normalizePhoneDigits(rawId);
    if (!/^1\d{10}$/.test(digits)) {
      f.error = '请输入正确的 11 位手机号';
      renderLoginSheet();
      return;
    }
    f.identifier = digits;
    payload = { phone: digits };
  }
  f.busy = 'send';
  f.error = '';
  renderLoginSheet();
  try {
    const { data, error } = await cloud.auth.signInWithOtp(payload);
    const cur = ui.loginForm;
    if (!cur) return;
    cur.busy = '';
    if (error) {
      cur.error = nativeLoginErrorText(error, 'send');
      renderLoginSheet();
      return;
    }
    cur.verificationId = data && data.verificationId ? String(data.verificationId) : '';
    cur.isExistingUser = !!(data && data.isExistingUser);
    if (!cur.verificationId) {
      cur.error = '验证码发送失败，请稍后重试';
      renderLoginSheet();
      return;
    }
    cur.sent = true;
    cur.code = '';
    cur.password = '';
    cur.cooldownUntil = Date.now() + 60000;
    const masked = maskIdentifier(cur.channel, cur.identifier);
    if (cur.isExistingUser) {
      cur.info = `验证码已发送至 ${masked}，请输入收到的验证码`;
    } else if (cur.channel === 'phone' && isPhoneAuthorized(cur.identifier)) {
      cur.info = `验证码已发送至 ${masked}，该手机号已授权，可直接注册登录`;
    } else if (cur.channel === 'phone') {
      cur.info = `验证码已发送至 ${masked}，新手机号首次注册需要邀请码`;
    } else {
      cur.info = `验证码已发送至 ${masked}，首次登录将自动创建账号`;
    }
    renderLoginSheet();
    // 私有版本：新手机号登录前向云端确认是否已授权，跨设备复用授权状态
    if (cur.channel === 'phone' && !cur.isExistingUser && !isPhoneAuthorized(cur.identifier) && CLOUD_INVITE_RPC_ENABLED) {
      const check = await checkPhoneAuthorizedCloud(cur.identifier);
      const latest = ui.loginForm;
      if (!latest || latest !== cur || ui.sheetType !== 'login') return;
      if (check.ok && check.authorized) {
        markPhoneAuthorized(cur.identifier);
        cur.info = `验证码已发送至 ${masked}，该手机号已授权，可直接注册登录`;
        renderLoginSheet();
      }
    }
  } catch (e) {
    const cur = ui.loginForm;
    if (!cur) return;
    cur.busy = '';
    cur.error = nativeLoginErrorText(e, 'send');
    renderLoginSheet();
  }
}

async function nativeLoginSubmit() {
  const f = ui.loginForm;
  if (!f || f.busy) return;
  if (!cloud) { f.error = '云端服务未加载，请检查网络后重试'; renderLoginSheet(); return; }
  if (!f.sent || !f.verificationId) { f.error = '请先获取验证码'; renderLoginSheet(); return; }
  const code = String(f.code || '').replace(/\D/g, '');
  if (code.length < 4) { f.error = '请输入收到的验证码'; renderLoginSheet(); return; }
  const newUser = f.isExistingUser === false;
  const isPhone = f.channel !== 'email';
  const needsInvite = isPhone && newUser && !isPhoneAuthorized(f.identifier);
  const invite = normalizeInviteCode(f.inviteCode);
  f.inviteCode = invite;
  if (needsInvite && !CLOUD_INVITE_RPC_ENABLED) {
    if (!invite) { f.error = '请输入邀请码后再注册'; renderLoginSheet(); return; }
    if (!isValidInviteCode(invite)) { f.error = '邀请码无效，请检查后重试'; renderLoginSheet(); return; }
  }
  const pwd = String(f.password || '');
  if (newUser && pwd && pwd.length < 8) { f.error = '密码至少 8 位；不设置密码可以留空'; renderLoginSheet(); return; }
  if (needsInvite && CLOUD_INVITE_RPC_ENABLED) {
    f.busy = 'invite';
    f.error = '';
    renderLoginSheet();
    const verify = await validateInviteCodeCloud(f.identifier, invite);
    const cur = ui.loginForm;
    if (!cur) return;
    if (!verify.ok) {
      cur.busy = '';
      cur.error = inviteResultMessage(verify, '邀请码校验失败，请稍后重试');
      renderLoginSheet();
      return;
    }
  }
  f.busy = 'verify';
  f.error = '';
  renderLoginSheet();
  try {
    const params = { verificationId: f.verificationId, token: code, isExistingUser: !!f.isExistingUser };
    if (f.channel === 'email') params.email = f.identifier; else params.phone = f.identifier;
    if (pwd) params.password = pwd;
    const { data: session, error } = await cloud.auth.verifyOtp(params);
    const cur = ui.loginForm;
    if (!cur) return;
    cur.busy = '';
    if (error) {
      cur.error = nativeLoginErrorText(error, 'verify');
      renderLoginSheet();
      return;
    }
    if (session && session.user && isPhone) {
      markPhoneAuthorized(f.identifier);
      if (newUser && CLOUD_INVITE_RPC_ENABLED && invite) {
        // 注册成功后再把手机号写入云端授权表；失败重试一次，不阻断已完成的登录
        let authRes = await authorizePhoneCloud(f.identifier, invite);
        if (!authRes.ok && authRes.reason !== 'already_authorized') {
          authRes = await authorizePhoneCloud(f.identifier, invite);
        }
        if (!authRes.ok && authRes.reason !== 'already_authorized') {
          console.warn('[invite] 云端手机号授权标记失败：', authRes);
        }
      }
    }
    await completeNativeLogin(session, { registered: newUser });
  } catch (e) {
    const cur = ui.loginForm;
    if (!cur) return;
    cur.busy = '';
    cur.error = nativeLoginErrorText(e, 'verify');
    renderLoginSheet();
  }
}

async function nativeLoginUseCredential() {
  const f = ui.loginForm;
  if (!f || f.busy) return;
  const rawInput = String(f.credential || '').trim();
  if (!rawInput) { f.error = '请先粘贴在浏览器登录成功页复制的登录凭据'; renderLoginSheet(); return; }
  let obj;
  try {
    let raw = rawInput;
    if (!raw.startsWith('{')) {
      const bin = atob(raw.replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      raw = new TextDecoder().decode(bytes);
    }
    obj = JSON.parse(raw);
    if (!obj || typeof obj.accessToken !== 'string' || !obj.accessToken || typeof obj.refreshToken !== 'string' || !obj.refreshToken || typeof obj.expiresAt !== 'number' || !obj.user || typeof obj.user !== 'object') {
      throw new Error('bad credential');
    }
  } catch (e) {
    f.error = '登录凭据格式不正确或已损坏，请回浏览器重新复制完整的凭据';
    renderLoginSheet();
    return;
  }
  if (!cloud) { f.error = '云端服务未加载，请检查网络后重试'; renderLoginSheet(); return; }
  f.busy = 'credential';
  f.error = '';
  renderLoginSheet();
  try {
    localStorage.setItem(cloudSessionStorageKey(), JSON.stringify(obj));
    // 先直接校验 access token 是否可用；不可用再用 refresh token 续期一次
    let check = null;
    try { check = await cloud.auth.getUser(); } catch (e) { check = { data: null, error: e }; }
    const cur = ui.loginForm;
    if (!cur) return;
    if (check && check.data && (check.data.id || check.data.user)) {
      cur.busy = '';
      showToast('登录凭据已验证，正在恢复登录…');
      setTimeout(() => { location.reload(); }, 380);
      return;
    }
    const info = syncErrorInfo(check && check.error ? check.error : {});
    const authRejected = info.status === 401 || info.code === 'invalid_grant'
      || /invalid_grant|unauthenticated|session is invalid|登录已过期|unauthorized/i.test(`${info.code} ${info.message} ${info.kind}`);
    if (authRejected) {
      // getUser 在 401 时会清掉本地会话，这里重新写回后用 refresh token 换新会话
      try { localStorage.setItem(cloudSessionStorageKey(), JSON.stringify(obj)); } catch (e) { /* ignore */ }
      let refreshed = null;
      try {
        const res = await cloud.auth.refreshSession();
        refreshed = res && res.data ? res.data : null;
      } catch (e) { refreshed = null; }
      let stillStored = false;
      try { stillStored = !!localStorage.getItem(cloudSessionStorageKey()); } catch (e) { stillStored = false; }
      const cur2 = ui.loginForm;
      if (!cur2) return;
      cur2.busy = '';
      if (refreshed && refreshed.user) {
        showToast('登录凭据已验证，正在恢复登录…');
        setTimeout(() => { location.reload(); }, 380);
        return;
      }
      cur2.error = stillStored
        ? '网络异常，暂时无法验证登录凭据，请检查网络后重试'
        : '登录凭据已失效（可能已过期或在浏览器中已更新），请在浏览器重新登录并复制新的凭据，或直接用上面的验证码登录';
      renderLoginSheet();
      return;
    }
    cur.busy = '';
    const netErr = info.kind === 'network' || /network|failed to fetch|timeout|timed out/i.test(`${info.message} ${info.code}`);
    cur.error = netErr ? '网络异常，暂时无法验证登录凭据，请检查网络后重试' : '登录凭据验证失败，请在浏览器重新登录后再试';
    try { localStorage.removeItem(cloudSessionStorageKey()); } catch (e) { /* ignore */ }
    renderLoginSheet();
  } catch (e) {
    const cur = ui.loginForm;
    if (!cur) return;
    cur.busy = '';
    cur.error = '登录凭据验证失败，请在浏览器重新登录后再试';
    renderLoginSheet();
  }
}

async function completeNativeLogin(session, opts) {
  if (!session || !session.user) {
    if (ui.loginForm) {
      ui.loginForm.busy = '';
      ui.loginForm.error = '登录失败，请重新获取验证码再试';
      renderLoginSheet();
    }
    return;
  }
  const registered = !!(opts && opts.registered);
  stopLoginCountdown();
  ui.loginForm = null;
  ui.loginBusy = false;
  ui.authError = '';
  await applySession(session);
  closeSheet(true);
  // 账号本机数据已完成首次设置时直接进入主界面；否则保留问卷继续填写
  if (!dismissOnboardingIfComplete({ rerender: false }) && ui.wizard) renderWizard();
  renderAll();
  cloudSync.status = 'syncing';
  startPolling();
  syncNow();
  const nick = sanitizeNickname(state.profile.name);
  showToast(`${registered ? '注册成功' : '登录成功'}${nick ? ` · ${nick}` : ''}，正在同步数据`);
  ui.nicknamePrompted = false;
  maybePromptNickname();
}

function updateLoginButton() {
  if (ui.sheetType !== 'login') return;
  const root = $('#sheetRoot');
  const btn = root ? root.querySelector('[data-action="do-login"]') : null;
  if (!btn) return;
  btn.disabled = !!ui.loginBusy;
  if (isNativeApp()) {
    btn.innerHTML = ui.loginBusy ? '<span class="spinner" aria-hidden="true"></span> 正在打开浏览器…' : `${icon('login', 16)} WorkBuddy 账号授权登录`;
  } else {
    btn.innerHTML = ui.loginBusy ? '<span class="spinner" aria-hidden="true"></span> 正在跳转授权…' : `${icon('login', 18)} 使用 WorkBuddy 账号登录`;
  }
}

function showLoginError(msg) {
  ui.authError = msg || '';
  ui.loginBusy = false;
  if (ui.sheetType === 'login') renderLoginSheet();
  else if ($('#nativeAuthRoot')) renderNativeAuthLanding();
  else showToast(ui.authError || '登录失败，请重试');
}

/* ---------- native app login bridge (published page side) ---------- */
function isNativeAuthLanding() {
  try { return new URLSearchParams(location.search).get('native_auth') === '1' && !isNativeApp(); } catch (e) { return false; }
}

function isRestrictedWebview() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  return /micromessenger|miniprogram/i.test(ua);
}

function nativeAuthPayload() {
  try { return localStorage.getItem(cloudSessionStorageKey()) || ''; } catch (e) { return ''; }
}

function nativeAuthReturnHref(raw) {
  return raw ? 'shike://auth?session=' + encodeURIComponent(raw) : '';
}

function nativeAuthLandingHTML(session) {
  const err = ui.authError ? `<p class="field-error native-auth-error">${esc(ui.authError)}</p>` : '';
  const restricted = isRestrictedWebview();
  if (session) {
    const raw = nativeAuthPayload();
    const href = nativeAuthReturnHref(raw);
    const wxTip = restricted
      ? `<div class="native-auth-warn">${icon('alert', 14)}<span>当前在微信 / 小程序内置浏览器中，系统可能会拦截跳回 App。请点右上角「···」选择「在浏览器打开」后再点返回；或复制登录凭据，到食刻 App 登录页粘贴完成登录。</span></div>`
      : '';
    return `<div class="native-auth-card">
      <div class="login-mark bean">${beanSvg()}</div>
      <h2>登录成功</h2>
      <p>请点下方按钮返回「食刻」App 完成登录；返回后会自动恢复账号并开始同步。</p>
      ${err}
      ${wxTip}
      ${href
        ? `<a class="btn btn-lime btn-block native-auth-return" href="${esc(href)}">${icon('login', 18)} 返回食刻 App 并完成登录</a>`
        : '<p class="field-error native-auth-error">没有找到登录状态，请重新登录。</p>'}
      ${href ? '<button type="button" class="btn btn-outline btn-block" data-action="native-auth-copy">复制登录凭据（备用）</button>' : ''}
      <p class="native-auth-note">如果按钮没有反应：可点右上角「在浏览器打开」再试，或在食刻 App 登录页选择「粘贴登录凭据」。</p>
    </div>`;
  }
  return `<div class="native-auth-card">
    <div class="login-mark bean">${beanSvg()}</div>
    <h2>WorkBuddy 授权登录</h2>
    <p>在当前浏览器用 WorkBuddy 账号登录，完成后会回到这里并把登录状态传回「食刻」App。</p>
    ${restricted ? `<div class="native-auth-warn">${icon('alert', 14)}<span>当前在微信 / 小程序内置浏览器中，可能无法完成回跳。建议直接回到「食刻」App，用手机号或邮箱验证码登录，无需任何跳转。</span></div>` : ''}
    ${err}
    <button type="button" class="btn btn-lime btn-block" data-action="do-login">${icon('login', 18)} 使用 WorkBuddy 账号登录</button>
    <p class="native-auth-note">登录完成后如果页面没有跳转，请点浏览器的返回键回到食刻 App。更推荐在 App 内直接用验证码登录。</p>
  </div>`;
}

function renderNativeAuthLanding() {
  const root = $('#nativeAuthRoot');
  if (!root) return;
  root.innerHTML = nativeAuthLandingHTML(currentSession && currentSession.user ? currentSession : null);
}

function enterNativeAuthLanding() {
  if ($('#nativeAuthRoot')) return;
  const root = document.createElement('div');
  root.id = 'nativeAuthRoot';
  root.className = 'native-auth-root';
  document.body.appendChild(root);
  document.body.classList.remove('no-scroll');
  renderNativeAuthLanding();
}

async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch (e) { return false; }
}

async function handleSyncNow(showFeedback) {
  if (!currentSession) { openLoginSheet('sync'); return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSyncStatus('offline', '网络不可用，修改已保存在本机，联网后会自动同步。');
    if (showFeedback) showToast('当前离线，联网后会自动同步');
    return;
  }
  await syncNow();
  if (showFeedback) {
    if (cloudSync.status === 'synced') showToast('已同步到云端');
    else if (cloudSync.status === 'error') showToast(cloudSync.message || '同步失败，请稍后重试');
  }
}

async function handleSignOut() {
  const ok = await confirmDialog({
    title: '退出登录？',
    message: '退出后会回到本机模式，这台设备上的记录仍会保留；重新登录同一账号即可继续同步。',
    confirmText: '退出登录',
    cancelText: '取消',
    danger: true,
  });
  if (ok) await signOut();
}

async function beginReauth() {
  if (currentSession && cloud) {
    try { await cloud.auth.signOut(); } catch (e) { /* ignore */ }
  }
  currentSession = null;
  try { localStorage.removeItem(LAST_SESSION_KEY); } catch (e) { /* ignore */ }
  offlineCache = false;
  ui.sessionExpired = false;
  cloudSync.status = 'guest';
  cloudSync.lastSyncedAt = 0;
  cloudSync.message = '';
  // 保留 currentUid 与本机 state，重新登录同一账号后数据仍在
  renderAll();
  openLoginSheet('sync');
}

/* ---------- export / import ---------- */
function exportData() {
  const payload = {
    app: APP_ID, appName: '食刻', version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    state: normalizeState(state),
  };
  const text = JSON.stringify(payload, null, 2);
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shike-backup-${todayStr()}.json`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
  const count = state.entries.filter((e) => !e.deletedAt).length;
  showToast(`已导出备份（${count} 条饮食记录）`);
}

async function handleImportFile(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) { showToast('备份文件过大（超过 8MB），未导入'); return; }
  let text = '';
  try { text = await file.text(); } catch (e) { showToast('读取文件失败，请重试'); return; }
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (e) { showToast('备份文件不是有效的 JSON，未导入'); return; }
  const rawState = parsed && typeof parsed === 'object' && parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed;
  if (!rawState || typeof rawState !== 'object' || !Array.isArray(rawState.entries)) {
    showToast('备份文件格式不正确，未导入任何数据');
    return;
  }
  const incoming = normalizeState(rawState);
  const entryCount = incoming.entries.filter((e) => !e.deletedAt).length;
  const weightCount = incoming.weights.filter((w) => !w.deletedAt).length;
  const customCount = incoming.customFoods.filter((f) => !f.deletedAt).length;
  const editedCount = incoming.foodOverrides.filter((o) => !o.deletedAt).length;
  const ok = await confirmDialog({
    title: '导入备份并合并？',
    message: `备份包含 ${entryCount} 条饮食记录、${weightCount} 条体重/腰围、${customCount} 个自定义食物${editedCount ? `、${editedCount} 项默认食物修改` : ''}。\n导入会与当前数据合并，同一条记录以更新时间较新的为准。`,
    confirmText: '合并导入',
    cancelText: '取消',
  });
  if (!ok) return;
  state = mergeStates(state, incoming);
  saveStateLocal();
  scheduleSync(400);
  renderAll();
  showToast(`已导入并合并 ${entryCount} 条饮食记录`);
}

/* ---------- install ---------- */
function installSheetHTML() {
  const standalone = isStandalone();
  const html = `<div class="sheet-head">
      <div><p class="eyebrow">安装应用</p><h2>把食刻装到主屏幕 / 桌面</h2><p>安装后像原生应用一样打开，支持离线记录；联网后自动同步到你的账号。</p></div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <div class="login-features">
      <div class="login-feature"><span class="empty-icon">${icon('smartphone', 18)}</span><div><strong>安卓手机（Chrome / Edge）</strong><span>浏览器菜单 ⋮ → 「安装应用」或「添加到主屏幕」</span></div></div>
      <div class="login-feature"><span class="empty-icon">${icon('smartphone', 18)}</span><div><strong>iPhone（Safari）</strong><span>底部「分享」按钮 → 「添加到主屏幕」</span></div></div>
      <div class="login-feature"><span class="empty-icon">${icon('install', 18)}</span><div><strong>电脑（Chrome / Edge）</strong><span>点击地址栏右侧的安装图标，或菜单 → 「安装食刻」</span></div></div>
    </div>
    ${standalone ? '<p class="login-reason">你当前已经在应用模式下运行，无需重复安装。</p>' : ''}
    <p class="login-note">如果浏览器没有出现安装入口，请确认是通过 HTTPS 地址打开，并先用浏览器正常访问一次页面。</p>`;
  openSheet('install', html, { label: '安装应用' });
}

async function handleInstall() {
  if (isStandalone()) { installSheetHTML(); return; }
  const prompt = ui.installPrompt;
  if (prompt) {
    ui.installPrompt = null;
    try {
      prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice && choice.outcome === 'accepted') showToast('已安装，可从主屏幕或桌面打开');
      else showToast('已取消安装，可随时在「我的」里重新安装');
    } catch (e) {
      installSheetHTML();
    }
    return;
  }
  installSheetHTML();
}

/* ---------- first-run wizard / goal re-setup ---------- */
const WIZARD_DRAFT_KEY = 'shike-onboarding-draft';

function saveWizardDraft() {
  const w = ui.wizard;
  if (!w || w.mode !== 'onboarding') return;
  try {
    sessionStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify({ step: w.step, data: w.data }));
  } catch (e) { /* ignore */ }
}

function takeWizardDraft() {
  try {
    const raw = sessionStorage.getItem(WIZARD_DRAFT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(WIZARD_DRAFT_KEY);
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' && obj.data && typeof obj.data === 'object' ? obj.data : null;
  } catch (e) { return null; }
}

function openWizard(mode) {
  const isEdit = mode === 'edit';
  ui.cal.context = null;
  const data = {
    sex: state.profile.sex === 'female' ? 'female' : 'male',
    age: Math.round(num(state.profile.age, 28, 14, 90)),
    height: round1(num(state.profile.height, 178, 120, 230)),
    weight: round1(Math.max(1, currentWeight() || state.profile.startWeight || 79)),
    activity: ACTIVITY_LEVELS[state.profile.activity] ? state.profile.activity : 'moderate',
    goal: goalType(),
    pace: goalPace(),
  };
  // 引导页点「登录」会跳转授权，回来后恢复刚才填写的内容
  if (!isEdit) {
    const draft = takeWizardDraft();
    if (draft) {
      if (draft.sex === 'male' || draft.sex === 'female') data.sex = draft.sex;
      if (typeof draft.age === 'number' && Number.isFinite(draft.age)) data.age = Math.round(clamp(draft.age, 14, 90));
      if (typeof draft.height === 'number' && Number.isFinite(draft.height)) data.height = round1(clamp(draft.height, 120, 230));
      if (typeof draft.weight === 'number' && Number.isFinite(draft.weight)) data.weight = round1(clamp(draft.weight, 30, 300));
      if (ACTIVITY_LEVELS[draft.activity]) data.activity = draft.activity;
      if (GOALS[draft.goal]) data.goal = draft.goal;
      if (PACES[draft.pace]) data.pace = draft.pace;
    }
  }
  ui.wizard = { mode: isEdit ? 'edit' : 'onboarding', step: 1, data };
  renderWizard();
  const root = $('#wizardRoot');
  if (root) root.scrollTop = 0;
}

function clearWizardDom() {
  ui.wizard = null;
  try { sessionStorage.removeItem(WIZARD_DRAFT_KEY); } catch (e) { /* ignore */ }
  const root = $('#wizardRoot');
  if (root) { root.classList.remove('open'); root.setAttribute('aria-hidden', 'true'); root.innerHTML = ''; }
  if (!ui.sheetType && !confirmResolver) document.body.classList.remove('no-scroll');
}

function closeWizard() {
  const w = ui.wizard;
  if (!w) return;
  if (w.mode === 'onboarding' && !state.onboardingDone) return; // first-run setup must be completed
  clearWizardDom();
}

/* 登录成功或同步合并到「已完成首次设置」的账号数据后，收起首次设置问卷并回到主界面。
   新账号（onboardingDone 仍为 false）保留问卷，让用户继续完成设置。 */
function dismissOnboardingIfComplete(opts) {
  const w = ui.wizard;
  if (!w || w.mode !== 'onboarding') return false;
  if (!state || !state.onboardingDone) return false;
  clearWizardDom();
  if (!opts || opts.rerender !== false) renderAll();
  return true;
}

function collectWizardStep() {
  const w = ui.wizard;
  if (!w) return;
  if (w.step === 1) {
    const ageEl = $('#wzAge'), hEl = $('#wzHeight'), wtEl = $('#wzWeight');
    if (ageEl) w.data.age = ageEl.value === '' ? NaN : Number(ageEl.value);
    if (hEl) w.data.height = hEl.value === '' ? NaN : Number(hEl.value);
    if (wtEl) w.data.weight = wtEl.value === '' ? NaN : Number(wtEl.value);
  }
}

function validateWizardStep() {
  const w = ui.wizard;
  if (!w) return false;
  if (w.step === 1) {
    const d = w.data;
    if (!Number.isFinite(d.age) || d.age < 14 || d.age > 90) { showFormError('#wizardError', '年龄请填写 14–90 岁之间的数字'); return false; }
    if (!Number.isFinite(d.height) || d.height < 120 || d.height > 230) { showFormError('#wizardError', '身高请填写 120–230 cm 之间的数字'); return false; }
    if (!Number.isFinite(d.weight) || d.weight < 30 || d.weight > 300) { showFormError('#wizardError', '体重请填写 30–300 kg 之间的数字'); return false; }
    d.age = Math.round(d.age);
    d.height = round1(d.height);
    d.weight = round1(d.weight);
  }
  return true;
}

function wizardNext() {
  const w = ui.wizard;
  if (!w) return;
  collectWizardStep();
  hideFormError('#wizardError');
  if (!validateWizardStep()) return;
  if (w.step < 3) {
    w.step += 1;
    renderWizard();
    const root = $('#wizardRoot');
    if (root) root.scrollTop = 0;
    return;
  }
  applyWizard();
}

function wizardPrev() {
  const w = ui.wizard;
  if (!w || w.step <= 1) return;
  collectWizardStep();
  hideFormError('#wizardError');
  w.step -= 1;
  renderWizard();
  const root = $('#wizardRoot');
  if (root) root.scrollTop = 0;
}

function wizardSet(field, value) {
  const w = ui.wizard;
  if (!w) return;
  collectWizardStep();
  if (field === 'sex') w.data.sex = value === 'female' ? 'female' : 'male';
  else if (field === 'activity' && ACTIVITY_LEVELS[value]) w.data.activity = value;
  else if (field === 'goal' && GOALS[value]) w.data.goal = value;
  else if (field === 'pace' && PACES[value]) w.data.pace = value;
  hideFormError('#wizardError');
  renderWizard();
}

function applyWizard() {
  const w = ui.wizard;
  if (!w) return;
  const d = w.data;
  const plan = planFor({ ...state.profile, sex: d.sex, age: d.age, height: d.height, activity: d.activity }, d.goal, d.pace, d.weight);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const today = todayStr();
  const hadHistory = state.weights.some((x) => !x.deletedAt) || state.entries.some((e) => !e.deletedAt) || state.exercises.some((x) => !x.deletedAt);
  state.profile.sex = d.sex;
  state.profile.age = Math.round(d.age);
  state.profile.height = round1(d.height);
  state.profile.activity = d.activity;
  const wVal = round1(d.weight);
  if (w.mode === 'onboarding' && !hadHistory) {
    state.profile.startWeight = wVal;
    state.profile.startDate = today;
    if (!state.weights.some((x) => !x.deletedAt && x.date === today)) {
      state.weights.push({ id: newId('w'), date: today, weight: wVal, waist: null, note: '', createdAt: nowIso, updatedAt: nowIso, deletedAt: null });
    }
  } else {
    const rec = weightRecordForDate(today);
    if (rec) {
      if (rec.weight !== wVal) { rec.weight = wVal; rec.updatedAt = nowIso; }
    } else if (Math.abs(wVal - currentWeight()) > 0.05) {
      state.weights.push({ id: newId('w'), date: today, weight: wVal, waist: null, note: '', createdAt: nowIso, updatedAt: nowIso, deletedAt: null });
    }
  }
  state.goal = { type: d.goal, pace: d.pace };
  state.targets = { kcal: plan.kcal, protein: plan.protein, fat: plan.fat, carbs: plan.carbs, addedSugar: plan.addedSugar };
  state.profileUpdatedAt = now;
  state.goalUpdatedAt = now;
  state.targetsUpdatedAt = now;
  if (!state.onboardingDone) { state.onboardingDone = true; state.onboardingAt = now; }
  saveStateLocal();
  scheduleSync(500);
  const mode = w.mode;
  ui.wizard = null;
  const root = $('#wizardRoot');
  if (root) { root.classList.remove('open'); root.setAttribute('aria-hidden', 'true'); root.innerHTML = ''; }
  if (!ui.sheetType && !confirmResolver) document.body.classList.remove('no-scroll');
  renderAll();
  if (mode === 'onboarding') showToast(`已生成「${GOALS[d.goal].label}」方案：${fmtInt(plan.kcal)} kcal / 蛋白 ${plan.protein}g`);
  else showToast(`目标已更新：${GOALS[d.goal].label} · ${PACES[d.pace].label}（${fmtInt(plan.kcal)} kcal）`);
}

/* ---------- exercise sheet ---------- */
function openExerciseSheet() {
  const type = EXERCISE_TYPES[0];
  ui.exerciseDraft = { date: todayStr(), type: type.id, minutes: 45, intensity: 'moderate', note: '' };
  ui.cal.context = null;
  openSheet('exercise', exerciseSheetHTML(), { label: '记录运动' });
}

function updateExercisePreview() {
  const d = ui.exerciseDraft;
  if (!d) return;
  const kcal = exerciseKcalFor(d.type, d.intensity, d.minutes, currentWeight());
  const t = EXERCISE_TYPES.find((x) => x.id === d.type) || EXERCISE_TYPES[0];
  const kEl = $('#exKcal');
  if (kEl) kEl.textContent = fmtInt(kcal);
  const txt = $('#exPreviewText');
  if (txt) txt.textContent = `${t.name} · ${d.minutes} 分钟 · ${INTENSITIES[d.intensity]} · 按当前体重 ${fmtG(currentWeight())} kg 估算`;
  $$('#sheetRoot [data-action="ex-minutes"]').forEach((b) => b.classList.toggle('active', Number(b.getAttribute('data-minutes')) === d.minutes));
}

function applyExerciseDate(date) {
  const d = ui.exerciseDraft;
  if (!d) return;
  const v = isValidDateStr(date) && date <= todayStr() ? date : todayStr();
  d.date = v;
  const hidden = $('#exDate');
  if (hidden) hidden.value = v;
  const label = $('#exDateLabel');
  if (label) label.textContent = v === todayStr() ? '今天' : formatDateLabel(v);
}

function submitExercise(form) {
  hideFormError('#exError');
  const d = ui.exerciseDraft;
  if (!d) return;
  const fd = new FormData(form);
  const minutes = Math.round(Number(formVal(fd, 'minutes')));
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) { showFormError('#exError', '时长请填写 1–600 分钟'); return; }
  const date = isValidDateStr(d.date) && d.date <= todayStr() ? d.date : todayStr();
  const type = EXERCISE_TYPES.find((x) => x.id === d.type) || EXERCISE_TYPES[0];
  const intensity = INTENSITIES[d.intensity] ? d.intensity : 'moderate';
  const met = type.mets[intensity];
  const kcal = exerciseKcalFor(type.id, intensity, minutes, currentWeight());
  const nowIso = new Date().toISOString();
  const rec = {
    id: newId('x'), date, type: type.id, name: type.name, minutes, intensity, met, kcal,
    note: formVal(fd, 'note').slice(0, 40),
    createdAt: nowIso, updatedAt: nowIso, deletedAt: null,
  };
  state.exercises.push(rec);
  saveStateLocal();
  scheduleSync();
  closeSheet(true);
  renderAll();
  showToast(`已记录 ${type.name} ${minutes} 分钟 · 约 ${fmtInt(kcal)} kcal`, '撤销', () => {
    const r = state.exercises.find((x) => x.id === rec.id);
    if (!r) return;
    const t = new Date().toISOString();
    r.deletedAt = t;
    r.updatedAt = t;
    saveStateLocal();
    scheduleSync();
    renderAll();
    showToast('已撤销');
  });
}

/* ---------- AI: sheet rendering ---------- */
function confidenceClass(c) {
  const v = Number(c) || 0;
  return v >= 0.75 ? 'conf-high' : v >= 0.5 ? 'conf-mid' : 'conf-low';
}
function confidenceLabel(c) {
  const v = Number(c) || 0;
  return v >= 0.75 ? '把握较高' : v >= 0.5 ? '把握一般' : '把握较低';
}

function aiTotals() {
  const t = { kcal: 0, protein: 0, fat: 0, carbs: 0, addedSugar: 0 };
  const items = ui.ai && ui.ai.items ? ui.ai.items : [];
  for (const it of items) {
    t.kcal += Number(it.kcal) || 0;
    t.protein += Number(it.protein) || 0;
    t.fat += Number(it.fat) || 0;
    t.carbs += Number(it.carbs) || 0;
    t.addedSugar += Number(it.addedSugar) || 0;
  }
  return { kcal: Math.round(t.kcal), protein: round1(t.protein), fat: round1(t.fat), carbs: round1(t.carbs), addedSugar: round1(t.addedSugar) };
}

function aiSaveLabel() {
  const ai = ui.ai;
  if (!ai) return '保存';
  const meal = MEALS[ai.meal] || MEALS.lunch;
  const n = (ai.items || []).length;
  return n ? `保存到${meal.label} · ${n} 项` : '没有可保存的项目';
}

/* ---------- AI: custom food matching & source switching ---------- */
function aiPer100FromTotals(totals, grams) {
  const g = Math.max(1, Number(grams) || 100);
  const f = 100 / g;
  const t = totals || {};
  return {
    kcal: round2((Number(t.kcal) || 0) * f),
    protein: round2((Number(t.protein) || 0) * f),
    fat: round2((Number(t.fat) || 0) * f),
    carbs: round2((Number(t.carbs) || 0) * f),
    addedSugar: round2((Number(t.addedSugar) || 0) * f),
  };
}

function aiCustomById(id) {
  if (!id) return null;
  return state.customFoods.find((f) => f.id === id && !f.deletedAt) || null;
}

/* Recompute one AI item's effective macros from its current source (custom food or AI per-100 values). */
function recalcAiItem(it) {
  if (!it) return;
  const custom = it.useCustom ? aiCustomById(it.customId) : null;
  if (it.useCustom && !custom) it.useCustom = false;
  const per = custom ? custom.per100 : (it.aiPer100 || {});
  const n = nutritionFor(per, it.grams);
  it.kcal = n.kcal; it.protein = n.protein; it.fat = n.fat; it.carbs = n.carbs; it.addedSugar = n.addedSugar;
}

/* Turn parsed AI items into editable items; matched custom foods are selected by default. */
function buildAiItems(items) {
  return (items || []).map((raw) => {
    const grams = clamp(Math.round(num(raw.grams, 100, 1, 3000)), 1, 3000);
    const aiPer100 = aiPer100FromTotals(raw, grams);
    const match = findCustomFoodByName(raw.name);
    const it = {
      ...raw, grams, _id: newId('ai'),
      aiPer100,
      customId: match ? match.id : null,
      useCustom: !!match,
      saveCustom: false,
    };
    recalcAiItem(it);
    return it;
  });
}

function aiCustomAreaHtml(it, idx) {
  const custom = aiCustomById(it.customId);
  if (!custom) {
    return `<div class="ai-custom-area">
      <label class="check-row ai-save-custom"><input type="checkbox" data-ai-field="saveCustom" ${it.saveCustom ? 'checked' : ''}><span>保存为自定义食物（下次 AI 估算优先采用）</span></label>
    </div>`;
  }
  const unit = custom.baseUnit === 'ml' ? 'ml' : 'g';
  const p = custom.per100;
  const locked = !!it.useCustom;
  const perText = `<span>每 100${unit} ${fmtInt(p.kcal)} kcal</span><span>蛋白 ${fmtG(p.protein)}g</span><span>脂肪 ${fmtG(p.fat)}g</span><span>碳水 ${fmtG(p.carbs)}g</span>`;
  const saveRow = locked ? '' : `<label class="check-row ai-save-custom"><input type="checkbox" data-ai-field="saveCustom" ${it.saveCustom ? 'checked' : ''}><span>用 AI 值更新自定义「${esc(custom.name)}」</span></label>`;
  return `<div class="ai-custom-area">
    <div class="ai-source-toggle" role="group" aria-label="${esc(it.name)} 营养来源">
      <button type="button" class="${locked ? 'active' : ''}" data-action="ai-source-custom" data-index="${idx}" aria-pressed="${locked}">采用自定义「${esc(custom.name)}」</button>
      <button type="button" class="${locked ? '' : 'active'}" data-action="ai-source-ai" data-index="${idx}" aria-pressed="${!locked}">用 AI 估算值</button>
    </div>
    <p class="ai-custom-hint">${locked
      ? `已按你的自定义食物计算：${perText}`
      : `当前使用 AI 估算值；自定义「${esc(custom.name)}」为 <span>每 100${unit} ${fmtInt(p.kcal)} kcal</span>`}</p>
    ${saveRow}
  </div>`;
}

/* Summary line under the result header: how many items matched / use custom foods. */
function aiCustomSummaryHtml() {
  const items = (ui.ai && ui.ai.items) || [];
  if (!items.length) return '';
  const using = items.filter((it) => it.useCustom && aiCustomById(it.customId)).length;
  const matched = items.filter((it) => !!aiCustomById(it.customId)).length;
  if (using) return `${icon('check', 11)} 已优先采用 ${using} 项自定义食物，可按需切换为 AI 估算值`;
  if (matched) return `${icon('info', 11)} 有 ${matched} 项匹配到自定义食物，当前使用 AI 估算值`;
  return `${icon('info', 11)} 没有匹配到自定义食物，可勾选「保存为自定义食物」下次优先采用`;
}

/* Update one item row in place after its source or matched custom food changes. */
function aiUpdateItemRowDom(idx) {
  const ai = ui.ai;
  if (!ai || !ai.items) return;
  const item = ai.items[idx];
  if (!item) { updateAiTotals(); return; }
  const row = $(`#sheetRoot .ai-item[data-ai-index="${idx}"]`);
  if (!row) { updateAiTotals(); return; }
  const custom = aiCustomById(item.customId);
  const locked = !!(item.useCustom && custom);
  const host = row.querySelector('[data-ai-custom-wrap]');
  if (host) host.innerHTML = aiCustomAreaHtml(item, idx);
  const grid = row.querySelector('.ai-macro-grid');
  if (grid) {
    grid.classList.toggle('locked', locked);
    for (const key of ['kcal', 'protein', 'fat', 'carbs', 'addedSugar']) {
      const inp = grid.querySelector(`[data-ai-field="${key}"]`);
      if (!inp) continue;
      inp.readOnly = locked;
      inp.value = key === 'kcal' ? String(item.kcal) : fmtG(item[key]);
    }
  }
  const gi = row.querySelector('[data-ai-field="grams"]');
  if (gi) gi.value = String(item.grams);
  const sum = document.getElementById('aiCustomSummary');
  if (sum) sum.innerHTML = aiCustomSummaryHtml();
  updateAiTotals();
}

function renderAiScanningHtml(ai) {
  const scanning = ai.phase === 'scanning';
  if (ai.mode === 'text') {
    return `<div class="sheet-head">
        <div><p class="eyebrow">AI 估算 · 文字记录</p><h2>正在估算这餐…</h2></div>
        <button class="sheet-close" data-action="ai-cancel" aria-label="取消识别">${icon('x', 18)}</button>
      </div>
      <div class="ai-text-quote"><span class="ai-pill">${icon('edit', 13)} 你输入的内容</span><p>“${esc(ai.text || '')}”</p></div>
      <div class="ai-scan ai-scan-text"><div class="ai-scan-placeholder"><div class="empty-icon">${icon('sparkles', 20)}</div><span>正在识别菜品与份量…</span></div><div class="scan-line"></div></div>
      <div class="ai-progress">
        <span class="done">${icon('check', 13)} 理解描述</span>
        <span class="active">${icon('sparkles', 13)} 估算菜品与份量</span>
        <span>${icon('shield', 13)} 确认后保存</span>
      </div>
      <p class="ai-tip">文字与拍照共用每日 AI 次数。通常需要 3–15 秒，请保持页面打开。</p>`;
  }
  const img = ai.dataUrl ? `<img src="${ai.dataUrl}" alt="待识别的餐食照片">` : '';
  return `<div class="sheet-head">
      <div><p class="eyebrow">AI 拍照估营养</p><h2>${scanning ? '正在识别这餐…' : '正在准备照片…'}</h2></div>
      <button class="sheet-close" data-action="ai-cancel" aria-label="取消识别">${icon('x', 18)}</button>
    </div>
    <div class="ai-scan">${img}${img ? '<div class="scan-line"></div>' : `<div class="ai-scan-placeholder"><div class="empty-icon">${icon('image', 20)}</div><span>正在本机压缩照片…</span></div>`}</div>
    <div class="ai-progress">
      <span class="${img ? 'done' : 'active'}">${icon('check', 13)} 压缩照片</span>
      <span class="${scanning ? 'active' : ''}">${icon('sparkles', 13)} 识别菜品与份量</span>
      <span>${icon('shield', 13)} 确认后保存</span>
    </div>
    <p class="ai-tip">照片只用于本次识别，不会写入饮食记录。通常需要 5–20 秒，请保持页面打开。</p>`;
}

function renderAiResultHtml(ai) {
  const isText = ai.mode === 'text';
  const items = ai.items || [];
  const meal = MEALS[ai.meal] ? ai.meal : 'lunch';
  const total = aiTotals();
  const overall = ai.result && typeof ai.result.confidence === 'number' ? ai.result.confidence : 0.6;
  const lowCount = items.filter((it) => (Number(it.confidence) || 0) < 0.5).length;
  const itemRows = items.map((it, i) => {
    const cc = confidenceClass(it.confidence);
    const pct = Math.round((Number(it.confidence) || 0) * 100);
    const custom = aiCustomById(it.customId);
    const locked = !!(it.useCustom && custom);
    const ro = locked ? ' readonly' : '';
    return `<div class="ai-item" data-ai-index="${i}">
      <div class="ai-item-head">
        <input class="ai-name-input" type="text" data-ai-field="name" value="${esc(it.name)}" maxlength="30" aria-label="菜名 ${i + 1}">
        <button type="button" class="icon-btn subtle" data-action="ai-remove-item" data-index="${i}" aria-label="删除 ${esc(it.name)}">${icon('trash', 15)}</button>
      </div>
      <div class="ai-grams-row">
        <span class="field-mini">份量</span>
        <button type="button" class="step-btn small" data-action="ai-grams-step" data-index="${i}" data-delta="-10" aria-label="减少 10 克">${icon('minus', 14)}</button>
        <input class="ai-grams-input" type="number" inputmode="decimal" data-ai-field="grams" value="${fmtAmount(it.grams)}" min="1" max="3000" step="5" aria-label="${esc(it.name)} 克数">
        <span class="unit-suffix">g</span>
        <button type="button" class="step-btn small" data-action="ai-grams-step" data-index="${i}" data-delta="10" aria-label="增加 10 克">${icon('plus', 14)}</button>
        <span class="conf-chip ${cc}" title="${confidenceLabel(it.confidence)}">${pct}%</span>
      </div>
      <div data-ai-custom-wrap>${aiCustomAreaHtml(it, i)}</div>
      <div class="ai-macro-grid ${locked ? 'locked' : ''}">
        <label><span>热量</span><input type="number" inputmode="decimal" data-ai-field="kcal" value="${Math.round(Number(it.kcal) || 0)}" min="0" max="8000" step="5"${ro}><em>kcal</em></label>
        <label><span>蛋白</span><input type="number" inputmode="decimal" data-ai-field="protein" value="${fmtG(it.protein)}" min="0" max="500" step="0.5"${ro}><em>g</em></label>
        <label><span>脂肪</span><input type="number" inputmode="decimal" data-ai-field="fat" value="${fmtG(it.fat)}" min="0" max="500" step="0.5"${ro}><em>g</em></label>
        <label><span>碳水</span><input type="number" inputmode="decimal" data-ai-field="carbs" value="${fmtG(it.carbs)}" min="0" max="1000" step="0.5"${ro}><em>g</em></label>
        <label><span>添加糖</span><input type="number" inputmode="decimal" data-ai-field="addedSugar" value="${fmtG(it.addedSugar)}" min="0" max="500" step="0.5"${ro}><em>g</em></label>
      </div>
      ${it.note ? `<p class="ai-item-note">${icon('info', 12)}<span>${esc(it.note)}</span></p>` : ''}
    </div>`;
  }).join('');
  const overallPct = Math.round(overall * 100);
  const customSummary = items.length ? `<p class="ai-custom-summary" id="aiCustomSummary">${aiCustomSummaryHtml()}</p>` : '';
  const summaryHtml = `<span class="conf-badge ${confidenceClass(overall)}">${icon('sparkles', 12)} ${confidenceLabel(overall)} ${overallPct}%</span>
        <p id="aiResultSummary">识别出 ${items.length} 项 · 估算合计约 ${fmtInt(total.kcal)} kcal</p>
        ${customSummary}
        ${ai.note ? `<p>${esc(ai.note)}</p>` : ''}`;
  const topHtml = isText
    ? `<div class="ai-text-quote"><span class="ai-pill">${icon('edit', 13)} 你输入的内容</span><p>“${esc(ai.text || '')}”</p></div>
       <div class="ai-summary ai-summary-row">${summaryHtml}</div>`
    : `<div class="ai-result-top">
         <div class="ai-thumb"><img src="${ai.dataUrl}" alt="餐食照片"></div>
         <div class="ai-summary">${summaryHtml}</div>
       </div>`;
  return `<div class="sheet-head">
      <div><p class="eyebrow">AI 估算值 · 保存前请核对</p><h2>确认这一餐</h2></div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    ${topHtml}
    ${items.length
      ? `<div class="ai-items">${itemRows}</div>`
      : `<div class="empty-state"><div class="empty-icon">${icon('search', 20)}</div><strong>已删除全部识别项</strong><span>${isText ? '可以修改描述重新估算，或改用食物库手动记录。' : '可以重新拍一张，或改用食物库手动记录。'}</span></div>`}
    ${lowCount ? `<p class="ai-warn">${icon('alert', 13)}<span>有 ${lowCount} 项把握较低，请按实际份量核对后再保存。</span></p>` : ''}
    <div class="ai-total" aria-live="polite">
      <div class="ai-total-main"><span id="aiTotalKcal">${fmtInt(total.kcal)}</span><small>kcal · 估算合计</small></div>
      <div class="ai-total-macros"><span>蛋白 <strong id="aiTotalProtein">${fmtG(total.protein)}g</strong></span><span>脂肪 <strong id="aiTotalFat">${fmtG(total.fat)}g</strong></span><span>碳水 <strong id="aiTotalCarbs">${fmtG(total.carbs)}g</strong></span></div>
    </div>
    <span class="field-label">保存到哪一餐</span>
    <div class="meal-seg" role="tablist" aria-label="选择餐次">
      ${MEAL_ORDER.map((k) => `<button type="button" class="${k === meal ? 'active' : ''}" data-action="ai-set-meal" data-meal="${k}" role="tab" aria-selected="${k === meal}">${MEALS[k].label}</button>`).join('')}
    </div>
    <div class="sheet-actions">
      <button type="button" class="btn btn-lime btn-block" data-action="ai-save" ${items.length ? '' : 'disabled'}><span id="aiSaveLabel">${aiSaveLabel()}</span></button>
      <div class="sheet-actions-row">
        ${isText
          ? `<button type="button" class="btn btn-outline" data-action="ai-reedit">${icon('edit', 16)} 修改描述</button>`
          : `<button type="button" class="btn btn-outline" data-action="ai-repick">${icon('camera', 16)} 重新拍一张</button>`}
        <button type="button" class="btn btn-outline" data-action="ai-manual">${icon('search', 16)} 改用搜索</button>
      </div>
    </div>
    <p class="ai-login-note">AI 结果只是估算值，可能和实际菜品有偏差；采用自定义食物的项按你的数值保存，AI 估算项保存后会标注「AI 估算」，随时可以点开修改份量。</p>`;
}

function renderAiErrorHtml(ai) {
  const isText = ai.mode === 'text';
  const err = ai.error || { code: 'unknown', message: '识别失败，请稍后重试。', hint: '', retry: true };
  const isLogin = err.code === 'login';
  const canRetry = err.retry && (ai.sourceFile || (isText && ai.text));
  const topHtml = isText
    ? `<div class="ai-text-quote"><span class="ai-pill">${icon('edit', 13)} 你输入的内容</span><p>“${esc(ai.text || '')}”</p></div>`
    : `<div class="ai-result-top">
         ${ai.dataUrl ? `<div class="ai-thumb"><img src="${ai.dataUrl}" alt="餐食照片"></div>` : ''}
         <div class="ai-summary"><p>照片只在本机处理，没有写入任何饮食记录。</p></div>
       </div>`;
  return `<div class="sheet-head">
      <div><p class="eyebrow">AI 估算</p><h2>没能估算出来</h2></div>
      <button class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    ${topHtml}
    <div class="ai-error-card">
      <span class="empty-icon">${icon('alert', 18)}</span>
      <div><strong>${esc(err.message)}</strong><p>${esc(err.hint || '')}</p></div>
    </div>
    <div class="sheet-actions">
      ${isLogin ? `<button type="button" class="btn btn-lime btn-block" data-action="open-login">${icon('login', 18)} 重新登录</button>` : ''}
      ${canRetry ? `<button type="button" class="btn ${isLogin ? 'btn-outline' : 'btn-lime'} btn-block" data-action="ai-retry-same">${icon('refresh', 18)} 再试一次</button>` : ''}
      ${isText ? `<button type="button" class="btn btn-outline btn-block" data-action="ai-reedit">${icon('edit', 18)} 修改描述</button>` : ''}
      <button type="button" class="btn btn-outline btn-block" data-action="ai-manual">${icon('search', 18)} 改用食物库手动记录</button>
    </div>
    <p class="ai-login-note">常吃的食物可以在「记录」页保存为自定义食物：之后 AI 估算遇到同名的菜会默认优先采用你的数值，也可以在确认卡里一键把 AI 结果保存为自定义食物。</p>`;
}

function refreshAiSheet(opts = {}) {
  const ai = ui.ai;
  if (!ai) return;
  const prevPanel = $('#sheetRoot .sheet-panel');
  const prevScroll = prevPanel ? prevPanel.scrollTop : 0;
  let html;
  if (ai.phase === 'compressing' || ai.phase === 'scanning') html = renderAiScanningHtml(ai);
  else if (ai.phase === 'result') html = renderAiResultHtml(ai);
  else html = renderAiErrorHtml(ai);
  const locked = ai.phase === 'compressing' || ai.phase === 'scanning';
  openSheet('ai', html, { locked, label: 'AI 拍照估营养', noFocus: locked });
  if (opts.keepScroll) {
    const panel = $('#sheetRoot .sheet-panel');
    if (panel) panel.scrollTop = prevScroll;
  }
}

/* ---------- AI: flow control ---------- */
function abortAiRun() {
  if (ui.ai && ui.ai.controller) {
    try { ui.ai.controller.abort(); } catch (e) { /* ignore */ }
  }
  ui.aiRunId++;
}

function pickAiImage(kind) {
  if (!cloud) { showToast('云端组件还没有加载，请联网后刷新页面再试'); return; }
  if (!currentSession) { openLoginSheet('ai'); return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { showToast('当前离线，联网后再用 AI 拍照估算'); return; }
  if (aiRemaining() <= 0) { showToast('今日 AI 次数已用完，明天再来；先用食物库记录'); return; }
  const input = kind === 'camera' ? $('#aiCameraInput') : $('#aiAlbumInput');
  if (!input) return;
  input.value = '';
  input.click();
}

async function runAiScan(file) {
  if (!file) return;
  if (!cloud) { showToast('云端组件还没有加载，请联网后刷新页面再试'); return; }
  if (!currentSession) { openLoginSheet('ai'); return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { showToast('当前离线，联网后再用 AI 拍照估算'); return; }
  if (aiRemaining() <= 0) { showToast('今日 AI 次数已用完，明天再来；先用食物库记录'); return; }
  abortAiRun();
  const runId = ++ui.aiRunId;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  ui.ai = {
    runId, phase: 'compressing', mode: 'photo', text: '', dataUrl: null, imageInfo: null, sourceFile: file,
    items: [], result: null, note: '',
    meal: MEALS[ui.addMeal] ? ui.addMeal : 'lunch', date: ui.selectedDate,
    error: null, modelName: '', timedOut: false, controller,
  };
  refreshAiSheet();
  const isStale = () => !ui.ai || ui.ai.runId !== runId || ui.aiRunId !== runId;
  let timer = null;
  try {
    const img = await compressImage(file);
    if (isStale()) return;
    ui.ai.dataUrl = img.dataUrl;
    ui.ai.imageInfo = img;
    ui.ai.phase = 'scanning';
    refreshAiSheet();
    timer = setTimeout(() => {
      if (ui.ai && ui.ai.runId === runId) {
        ui.ai.timedOut = true;
        try { if (controller) controller.abort(); } catch (e) { /* ignore */ }
      }
    }, 75000);
    let res = null, err = null;
    try {
      res = await callFoodVision(img.dataUrl, controller ? controller.signal : undefined);
    } catch (e) { err = e; }
    if (timer) { clearTimeout(timer); timer = null; }
    if (isStale()) return;
    if (err) {
      const name = String(err && err.name || '');
      const code = String(err && (err.error && err.error.code || err.code) || '');
      const msg = String(err && err.message || '');
      const notCounted = code === 'login_required' || code === 'capability_disabled' || code === 'model_not_granted' || code === 'no_vision_model'
        || code.startsWith('quota_') || code.startsWith('request_') || code.startsWith('auth_');
      if (!notCounted) { incrementAiUsage(); if (ui.ready) renderAll(); }
      let mapped;
      if (ui.ai.timedOut || name === 'AbortError') mapped = mapAiError({ code: 'timeout' });
      else if (!code && /network|fetch|load failed|networkerror/i.test(msg)) {
        mapped = { code: 'network', message: '网络连接中断了。', hint: '检查网络后再试一次，或先用食物库手动记录。', retry: true };
      } else mapped = mapAiError(err);
      ui.ai.phase = 'error';
      ui.ai.error = mapped;
      refreshAiSheet();
      return;
    }
    incrementAiUsage();
    if (ui.ready) renderAll();
    let parsed = null;
    try {
      parsed = parseAiResult(res && res.text);
    } catch (pe) {
      ui.ai.phase = 'error';
      ui.ai.error = mapAiError(pe);
      refreshAiSheet();
      return;
    }
    ui.ai.modelName = (res && (res.modelName || res.modelId)) || '';
    ui.ai.result = parsed;
    ui.ai.note = parsed.note || '';
    ui.ai.items = buildAiItems(parsed.items);
    ui.ai.phase = 'result';
    refreshAiSheet();
  } catch (e) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (isStale()) return;
    ui.ai.phase = 'error';
    ui.ai.error = {
      code: 'local',
      message: '照片处理失败。',
      hint: (e && e.message) || '请换一张 JPG 或 PNG 照片，或手动搜索记录。',
      retry: false,
    };
    refreshAiSheet();
  }
}

async function runAiTextScan(rawText) {
  const text = String(rawText || '').trim().slice(0, 200);
  if (!text) { showToast('先输入你吃了什么，例如：两个鸡蛋、一杯豆浆'); const inp = $('#composerInput'); if (inp) { try { inp.focus(); } catch (e) { /* ignore */ } } return; }
  if (!cloud) { showToast('云端组件还没有加载，请联网后刷新页面再试'); return; }
  if (!currentSession) { ui.composerText = text; openLoginSheet('ai'); return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { showToast('当前离线，联网后再用 AI 估算'); return; }
  if (aiRemaining() <= 0) { showToast('今日 AI 次数已用完，明天再来；先用食物库记录'); return; }
  ui.composerText = text;
  abortAiRun();
  const runId = ++ui.aiRunId;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  ui.ai = {
    runId, phase: 'scanning', mode: 'text', text, dataUrl: null, imageInfo: null, sourceFile: null,
    items: [], result: null, note: '',
    meal: MEALS[ui.addMeal] ? ui.addMeal : 'lunch', date: ui.selectedDate,
    error: null, modelName: '', timedOut: false, controller,
  };
  refreshAiSheet();
  const isStale = () => !ui.ai || ui.ai.runId !== runId || ui.aiRunId !== runId;
  let timer = null;
  try {
    timer = setTimeout(() => {
      if (ui.ai && ui.ai.runId === runId) {
        ui.ai.timedOut = true;
        try { if (controller) controller.abort(); } catch (e) { /* ignore */ }
      }
    }, 60000);
    let res = null, err = null;
    try {
      res = await callFoodText(text, controller ? controller.signal : undefined);
    } catch (e) { err = e; }
    if (timer) { clearTimeout(timer); timer = null; }
    if (isStale()) return;
    if (err) {
      const name = String(err && err.name || '');
      const code = String(err && (err.error && err.error.code || err.code) || '');
      const msg = String(err && err.message || '');
      const notCounted = code === 'login_required' || code === 'capability_disabled' || code === 'model_not_granted' || code === 'no_vision_model' || code === 'no_model'
        || code.startsWith('quota_') || code.startsWith('request_') || code.startsWith('auth_');
      if (!notCounted) { incrementAiUsage(); if (ui.ready) renderAll(); }
      let mapped;
      if (ui.ai.timedOut || name === 'AbortError') mapped = mapAiError({ code: 'timeout' });
      else if (!code && /network|fetch|load failed|networkerror/i.test(msg)) {
        mapped = { code: 'network', message: '网络连接中断了。', hint: '检查网络后再试一次，或先手动搜索记录。', retry: true };
      } else mapped = mapAiError(err);
      ui.ai.phase = 'error';
      ui.ai.error = mapped;
      refreshAiSheet();
      return;
    }
    incrementAiUsage();
    if (ui.ready) renderAll();
    let parsed = null;
    try {
      parsed = parseAiResult(res && res.text);
    } catch (pe) {
      ui.ai.phase = 'error';
      ui.ai.error = mapAiError(pe);
      refreshAiSheet();
      return;
    }
    ui.ai.modelName = (res && (res.modelName || res.modelId)) || '';
    ui.ai.result = parsed;
    ui.ai.note = parsed.note || '';
    ui.ai.items = buildAiItems(parsed.items);
    ui.ai.phase = 'result';
    refreshAiSheet();
  } catch (e) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (isStale()) return;
    ui.ai.phase = 'error';
    ui.ai.error = { code: 'local', message: '估算失败。', hint: '请稍后再试，或先用食物库记录。', retry: false };
    refreshAiSheet();
  }
}

function submitComposer(form) {
  const input = form ? form.querySelector('#composerInput') : $('#composerInput');
  const text = String(input ? input.value : (ui.composerText || '')).trim();
  ui.composerText = text;
  if (!text) {
    showToast('先输入你吃了什么，例如：两个鸡蛋、一杯豆浆');
    if (input) { try { input.focus(); } catch (e) { /* ignore */ } }
    return;
  }
  runAiTextScan(text);
}

/* ---------- 「我想吃」 AI craving flow ---------- */
const CRAVING_EXAMPLES = ['一杯全糖奶茶', '两块炸鸡', '一勺蛋白粉', '150g 鸡胸肉'];

function abortCravingRun() {
  if (ui.craving && ui.craving.controller) {
    try { ui.craving.controller.abort(); } catch (e) { /* ignore */ }
  }
  ui.cravingRunId++;
}

function cravingChosenGrams(c) {
  const baseG = Math.max(1, Number(c && c.result && c.result.grams) || 100);
  if (c && c.customGrams != null) return clamp(Math.round(Number(c.customGrams) || baseG), 1, 3000);
  const mult = Number(c && c.multiplier) || 1;
  return clamp(Math.round(baseG * mult), 1, 3000);
}

function mapCravingError(err, timedOut) {
  if (timedOut) return { code: 'timeout', message: '分析超时了。', hint: '请稍后再试，或换个更常见的食物说法。', retry: true };
  const name = String(err && err.name || '');
  const code = String(err && (err.error && err.error.code || err.code) || '');
  const msg = String(err && err.message || '');
  if (name === 'AbortError') return { code: 'timeout', message: '分析已取消。', hint: '可以再试一次。', retry: true };
  if (!code && /network|fetch|load failed|networkerror/i.test(msg)) return { code: 'network', message: '网络连接中断了。', hint: '检查网络后再试一次。', retry: true };
  const mapped = mapAiError(err);
  if (mapped.code === 'no_food') return { code: 'no_food', message: '没太认出这种食物。', hint: '换个更具体的说法试试，例如「一杯全糖奶茶」「两块炸鸡」「150g 鸡胸肉」。', retry: true };
  if (mapped.code === 'parse') return { code: 'parse', message: '没有分析出结果。', hint: '换个更常见的说法再试一次，例如「一杯全糖奶茶」「150g 鸡胸肉」。', retry: true };
  if (mapped.code === 'model' || mapped.code === 'no_model') return { ...mapped, message: '当前没有可用的 AI 模型。', hint: '可以先手动搜索或用食物库记录。' };
  if (mapped.code === 'disabled') return { ...mapped, hint: '可以先手动搜索或用食物库记录。' };
  return mapped;
}

function openCravingSheet() {
  abortCravingRun();
  ui.craving = { input: '', phase: 'idle', result: null, error: null, multiplier: 1, customGrams: null, controller: null, runId: 0 };
  renderCravingSheet();
  setTimeout(() => {
    const el = $('#cravingInput');
    if (el && ui.sheetType === 'craving' && ui.craving && ui.craving.phase === 'idle') { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }, 80);
}

function renderCravingSheet(opts) {
  if (!ui.craving) return;
  const prevPanel = $('#sheetRoot .sheet-panel');
  const prevScroll = prevPanel ? prevPanel.scrollTop : 0;
  openSheet('craving', cravingSheetHTML(), { label: '我想吃' });
  if (opts && opts.keepScroll) {
    const panel = $('#sheetRoot .sheet-panel');
    if (panel) panel.scrollTop = prevScroll;
  }
}

function submitCraving(form) {
  if (!ui.craving) return;
  const inputEl = form ? form.querySelector('#cravingInput') : $('#cravingInput');
  if (inputEl) ui.craving.input = String(inputEl.value || '');
  runCravingAnalysis();
}

async function runCravingAnalysis() {
  const c = ui.craving;
  if (!c) return;
  const text = String(c.input || '').trim().slice(0, 50);
  if (!text) {
    showToast('先输入你想吃的食物，例如：一杯奶茶、两块炸鸡');
    const el = $('#cravingInput');
    if (el) { try { el.focus(); } catch (e) { /* ignore */ } }
    return;
  }
  if (!cloud) { showToast('云端组件还没有加载，请联网后刷新页面再试'); return; }
  if (!currentSession) { openLoginSheet('ai'); return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { showToast('当前离线，联网后再用 AI 分析'); return; }
  if (aiRemaining() <= 0) { showToast('今日 AI 次数已用完，明天再来；可以先手动记录'); return; }
  if (c.phase === 'loading') return;
  abortCravingRun();
  const runId = ++ui.cravingRunId;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  ui.craving.input = text;
  ui.craving.phase = 'loading';
  ui.craving.result = null;
  ui.craving.error = null;
  ui.craving.multiplier = 1;
  ui.craving.customGrams = null;
  ui.craving.controller = controller;
  ui.craving.runId = runId;
  renderCravingSheet();
  const isStale = () => !ui.craving || ui.craving.runId !== runId || ui.cravingRunId !== runId;
  let timer = null;
  let timedOut = false;
  try {
    timer = setTimeout(() => {
      timedOut = true;
      try { if (controller) controller.abort(); } catch (e) { /* ignore */ }
    }, 45000);
    let res = null;
    let err = null;
    try {
      res = await callCravingEstimate(text, controller ? controller.signal : undefined);
    } catch (e) { err = e; }
    if (timer) { clearTimeout(timer); timer = null; }
    if (isStale()) return;
    if (err) {
      ui.craving.phase = 'error';
      ui.craving.error = mapCravingError(err, timedOut);
      renderCravingSheet({ keepScroll: true });
      return;
    }
    let parsed = null;
    try {
      parsed = parseCravingResult(res && res.text);
    } catch (pe) {
      ui.craving.phase = 'error';
      ui.craving.error = mapCravingError(pe, timedOut);
      renderCravingSheet({ keepScroll: true });
      return;
    }
    incrementAiUsage();
    if (ui.ready) renderAll();
    if (isStale()) return;
    ui.craving.phase = 'result';
    ui.craving.result = parsed;
    ui.craving.error = null;
    ui.craving.multiplier = 1;
    ui.craving.customGrams = null;
    renderCravingSheet({ keepScroll: true });
  } catch (e) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (isStale()) return;
    ui.craving.phase = 'error';
    ui.craving.error = { code: 'local', message: '分析失败。', hint: '请稍后再试，或换个更常见的说法。', retry: true };
    renderCravingSheet({ keepScroll: true });
  }
}

function cravingLog() {
  const c = ui.craving;
  if (!c || c.phase !== 'result' || !c.result) return;
  const base = c.result;
  const grams = cravingChosenGrams(c);
  const n = cravingNutrientsFor(base, grams);
  if (n.kcal <= 0 && n.protein <= 0 && n.fat <= 0 && n.carbs <= 0) { showToast('这份几乎没有营养数据，无法记录'); return; }
  const baseG = Math.max(1, Number(base.grams) || 100);
  const per100 = {
    kcal: round2((Number(base.kcal) || 0) / baseG * 100),
    protein: round2((Number(base.protein) || 0) / baseG * 100),
    fat: round2((Number(base.fat) || 0) / baseG * 100),
    carbs: round2((Number(base.carbs) || 0) / baseG * 100),
    addedSugar: round2((Number(base.addedSugar) || 0) / baseG * 100),
  };
  const meal = defaultMealForNow();
  const date = todayStr();
  const nowIso = new Date().toISOString();
  const entry = {
    id: newId('e'), date, meal,
    name: String(base.name || 'AI 估算食物').trim().slice(0, 40) || 'AI 估算食物',
    foodId: null, amount: grams, unit: 'g',
    servingName: base.portionLabel || '份', servingGrams: baseG,
    per100,
    kcal: n.kcal, protein: n.protein, fat: n.fat, carbs: n.carbs, addedSugar: n.addedSugar,
    source: 'ai', confidence: base.confidence,
    note: `我想吃 · AI 估算${base.note ? ' · ' + base.note : ''}`.slice(0, 200),
    createdAt: nowIso, updatedAt: nowIso, deletedAt: null,
  };
  state.entries.push(entry);
  saveStateLocal();
  scheduleSync();
  closeSheet(true);
  if (ui.ready) renderAll();
  showToast(`已记入${MEALS[meal].label} · ${entry.name}（${fmtInt(entry.kcal)} kcal）`, '撤销', () => { undoNewEntries([entry.id]); if (ui.ready) renderAll(); });
}

function cravingBarHTML(opts) {
  const consumed = Math.max(0, Number(opts.consumed) || 0);
  const add = Math.max(0, Number(opts.add) || 0);
  const target = Math.max(0.0001, Number(opts.target) || 1);
  const base = Math.max(target, consumed + add, 0.0001);
  const cW = clamp((consumed / base) * 100, 0, 100);
  const aW = clamp((add / base) * 100, 0, 100 - cW);
  const tickLeft = clamp((target / base) * 100, 0, 100);
  const showTick = target < base - 0.0001;
  return `<div class="cr-bar${opts.dark ? ' on-dark' : ''}" role="img" aria-label="${esc(opts.aria || '')}">
      ${cW > 0 ? `<div class="cr-seg consumed" style="width:${cW.toFixed(1)}%"></div>` : ''}
      ${aW > 0 ? `<div class="cr-seg add ${opts.addTone || 'good'}" style="width:${aW.toFixed(1)}%"></div>` : ''}
      ${showTick ? `<span class="cr-tick" style="left:${tickLeft.toFixed(1)}%"></span>` : ''}
    </div>`;
}

function cravingMacroStatus(after, target, kind, overLabel) {
  if (after > target + 0.05) {
    const over = after - target;
    const tone = over > Math.max(5, target * 0.1) ? 'bad' : 'warn';
    return { text: `${overLabel}超出 ${fmtG(over)}g`, tone, addTone: tone };
  }
  const gap = Math.max(0, target - after);
  return { text: kind === 'protein' ? `今日还差 ${fmtG(gap)}g` : `今日剩余 ${fmtG(gap)}g`, tone: 'good', addTone: 'good' };
}

function cravingMacroRowHTML(label, add, consumed, target, status) {
  return `<div class="cr-m-row">
      <div class="cr-m-head">
        <div class="cr-m-info">
          <span class="cr-m-name">${esc(label)}</span>
          <span class="cr-m-this"><i class="cr-dot add ${status.addTone}"></i>这份<b>+${fmtG(add)}g</b></span>
          <span class="cr-m-meta"><i class="cr-dot consumed"></i>已摄入<b>${fmtG(consumed)}g</b></span>
          <span class="cr-m-meta">目标<b>${fmtG(target)}g</b></span>
        </div>
        <span class="cr-m-status ${status.tone}">${esc(status.text)}</span>
      </div>
      ${cravingBarHTML({ consumed, add, target, addTone: status.addTone, aria: `${label}今日进度条` })}
    </div>`;
}

function cravingSheetHTML() {
  if (!ui.craving) ui.craving = { input: '', phase: 'idle', result: null, error: null, multiplier: 1, customGrams: null, controller: null, runId: 0 };
  const c = ui.craving;
  const topbar = `<div class="craving-topbar"><button type="button" class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button></div>`;

  if (c.phase === 'loading') {
    return `${topbar}
      <div class="craving-loading">
        <span class="spinner" aria-hidden="true"></span>
        <div><strong>正在分析「${esc(c.input)}」…</strong><span>估算热量、蛋白质、脂肪和添加糖，马上就好</span></div>
      </div>
      <p class="craving-disclaimer">估算值仅供参考，不构成医疗或营养处方建议。</p>`;
  }

  if (c.phase === 'error') {
    const e = c.error || {};
    return `${topbar}
      <div class="craving-error">
        <span class="conf-badge conf-low">${icon('alert', 12)} 分析未完成</span>
        <strong>${esc(e.message || '分析失败，请稍后重试')}</strong>
        ${e.hint ? `<p>${esc(e.hint)}</p>` : ''}
      </div>
      <div class="sheet-actions">
        ${e.retry ? `<button type="button" class="btn btn-lime btn-block" data-action="craving-retry">${icon('refresh', 16)} 再试一次</button>` : ''}
        <button type="button" class="btn btn-outline btn-block" data-action="craving-reset">换个说法</button>
      </div>
      <p class="craving-disclaimer">估算值仅供参考，不构成医疗或营养处方建议。</p>`;
  }

  if (c.phase === 'result' && c.result) {
    const r = c.result;
    const grams = cravingChosenGrams(c);
    const adv = buildCravingAdvice(r, grams);
    const mult = c.customGrams != null ? null : (Number(c.multiplier) || 1);
    const cons = adv.consumed;
    const t = adv.targets;
    const tagChips = [];
    for (const k of adv.positive) { if (CRAVING_TAG_META[k] && !tagChips.some((x) => x.label === CRAVING_TAG_META[k].label)) tagChips.push({ label: CRAVING_TAG_META[k].label, kind: 'good' }); }
    for (const k of adv.negatives) { if (CRAVING_TAG_META[k] && !tagChips.some((x) => x.label === CRAVING_TAG_META[k].label)) tagChips.push({ label: CRAVING_TAG_META[k].label, kind: 'warn' }); }
    const levelIcon = adv.level === 'recommend' ? 'check' : (adv.level === 'avoid' ? 'alert' : 'info');
    const heatTone = adv.level === 'recommend' ? 'good' : (adv.level === 'avoid' ? 'bad' : 'warn');
    const heatStatusTone = adv.remAfter < 0 ? 'bad' : (adv.remAfter < 150 ? 'warn' : 'good');
    const heatStatusText = adv.remAfter < 0 ? `超出 ${fmtInt(-adv.remAfter)} kcal` : `吃完还剩 ${fmtInt(adv.remAfter)} kcal`;
    const pStatus = cravingMacroStatus(adv.proteinAfter, t.protein, 'protein', '蛋白质');
    const cStatus = cravingMacroStatus(adv.carbsAfter, t.carbs, 'carbs', '碳水');
    const fStatus = cravingMacroStatus(adv.fatAfter, t.fat, 'fat', '脂肪');
    return `${topbar}
      <div class="craving-result">
        <div class="cr-food-head">
          <div class="cr-food-top">
            <h2>${esc(r.name)}</h2>
            <div class="cr-portion-group">
              <div class="cr-portion-chips" role="group" aria-label="份量（份）">
                ${[0.5, 1, 1.5, 2].map((m) => `<button type="button" class="cr-chip ${mult === m ? 'active' : ''}" data-action="craving-portion" data-value="${m}">${m}份</button>`).join('')}
              </div>
              <label class="cr-grams-wrap"><input id="cravingGrams" class="cr-grams" type="number" inputmode="numeric" min="1" max="3000" step="1" value="${grams}" aria-label="自定义克数"><span>g</span></label>
            </div>
          </div>
          ${tagChips.length ? `<div class="cr-tags">${tagChips.map((x) => `<span class="cr-tag ${x.kind}">${icon(x.kind === 'good' ? 'check' : 'alert', 11)} ${esc(x.label)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="cr-impact-card">
          <div class="cr-impact-head"><strong>今日影响</strong><span>今日预算 ${fmtInt(adv.budgetKcal)} kcal</span></div>
          <div class="cr-heat-hero">
            <div class="cr-heat-top">
              <div><div class="cr-heat-label">这份热量</div><div class="cr-heat-value">${fmtInt(adv.n.kcal)}<em>kcal</em></div></div>
              <div class="cr-heat-side">
                <span class="cr-heat-status ${heatStatusTone}">${heatStatusText}</span>
                <span class="cr-sugar-pill${adv.sugarOver ? ' over' : ''}">添加糖 <b>${fmtG(adv.n.addedSugar)}g</b></span>
              </div>
            </div>
            ${cravingBarHTML({ consumed: cons.kcal, add: adv.n.kcal, target: adv.budgetKcal, addTone: heatTone, dark: true, aria: '热量今日进度条' })}
            <div class="cr-legend on-dark">
              <span><i class="cr-dot consumed"></i>已摄入 <b>${fmtInt(cons.kcal)}</b></span>
              <span><i class="cr-dot add ${heatTone}"></i>这份 <b>${fmtInt(adv.n.kcal)}</b></span>
              <span>预算 <b>${fmtInt(adv.budgetKcal)}</b></span>
            </div>
          </div>
          <div class="cr-macro-bars">
            ${cravingMacroRowHTML('蛋白质', adv.n.protein, cons.protein, t.protein, pStatus)}
            ${cravingMacroRowHTML('碳水化合物', adv.n.carbs, cons.carbs, t.carbs, cStatus)}
            ${cravingMacroRowHTML('脂肪', adv.n.fat, cons.fat, t.fat, fStatus)}
          </div>
        </div>
        <div class="cr-advice level-${adv.level}">
          <div class="cr-advice-head"><span class="cr-advice-badge">${icon(levelIcon, 14)} ${esc(adv.title)}</span>${adv.strongPositive ? '<span class="cr-advice-pos">营养友好</span>' : ''}</div>
          <p>${esc(adv.suggestion)}</p>
          ${adv.notes && adv.notes.length ? `<div class="cr-advice-notes">${adv.notes.map((x) => `<div class="cr-advice-note ${x.type}">${icon(x.type === 'warn' ? 'alert' : 'info', 12)}<span>${esc(x.text)}</span></div>`).join('')}</div>` : ''}
        </div>
        <p class="cr-disclaimer">AI 估算 · 置信度 ${Math.round((Number(r.confidence) || 0) * 100)}% · 仅供参考，不构成医疗或营养处方建议</p>
        <div class="sheet-actions cr-actions">
          <button type="button" class="btn btn-lime btn-block" data-action="craving-log">${icon('plus', 16)} 记一笔（${fmtInt(adv.n.kcal)} kcal）</button>
          <button type="button" class="btn btn-outline btn-block" data-action="craving-reset">换一个 / 重新分析</button>
        </div>
      </div>`;
  }

  return `${topbar}
    <form class="craving-idle-form" data-form="craving" novalidate>
      <label class="field-label" for="cravingInput">想吃的食物或饮品</label>
      <input id="cravingInput" class="login-input craving-input" type="text" maxlength="50" placeholder="例如：一杯全糖奶茶、两块炸鸡、一勺蛋白粉" autocomplete="off" value="${esc(c.input || '')}">
      <div class="craving-examples" aria-label="示例">
        ${CRAVING_EXAMPLES.map((x) => `<button type="button" class="craving-chip" data-action="craving-example" data-text="${esc(x)}">${esc(x)}</button>`).join('')}
      </div>
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block">${icon('sparkles', 17)} AI 分析</button>
      </div>
    </form>
    <p class="craving-note">${cloud ? `会消耗 1 次 AI 次数（今日剩余 ${aiRemaining()} 次）；只做分析，不会自动记入饮食记录。` : '云端服务还没有加载，请联网后刷新页面再试；本机记录不受影响。'}</p>
    <p class="craving-disclaimer">估算值仅供参考，不构成医疗或营养处方建议。</p>`;
}
function syncAiItemsFromDom() {
  const ai = ui.ai;
  if (!ai) return;
  const root = $('#sheetRoot');
  if (!root) return;
  $$('.ai-item', root).forEach((row) => {
    const idx = Number(row.getAttribute('data-ai-index'));
    const it = ai.items[idx];
    if (!it) return;
    const get = (f) => { const el = row.querySelector(`[data-ai-field="${f}"]`); return el ? el.value : null; };
    const nm = get('name');
    if (nm != null) it.name = String(nm).trim().slice(0, 40) || it.name;
    const gr = get('grams');
    if (gr != null) it.grams = clamp(Math.round(num(gr, it.grams, 1, 3000)), 1, 3000);
    if (!it.useCustom) {
      // capture manual macro edits back into per-100 AI values so grams / source switching stays consistent
      const kc = get('kcal');
      const next = {};
      if (kc != null) next.kcal = Math.round(clamp(num(kc, it.kcal, 0, 8000), 0, 8000));
      for (const k of ['protein', 'fat', 'carbs', 'addedSugar']) {
        const v = get(k);
        if (v != null) next[k] = round1(clamp(num(v, it[k], 0, 1000), 0, 1000));
      }
      if (Object.keys(next).length) it.aiPer100 = aiPer100FromTotals({ ...it, ...next }, it.grams);
    }
    recalcAiItem(it);
  });
}

function applyAiGrams(index, rawValue) {
  const ai = ui.ai;
  if (!ai || !ai.items) return;
  const item = ai.items[index];
  if (!item) return;
  const root = $('#sheetRoot');
  const row = root ? root.querySelector(`.ai-item[data-ai-index="${index}"]`) : null;
  const input = row ? row.querySelector('[data-ai-field="grams"]') : null;
  // keep any manual macro edits typed before changing grams (AI mode only)
  if (row && !item.useCustom) {
    const get = (f) => { const el = row.querySelector(`[data-ai-field="${f}"]`); return el ? el.value : null; };
    const cur = {};
    const kc = get('kcal');
    if (kc != null) cur.kcal = Math.round(clamp(num(kc, item.kcal, 0, 8000), 0, 8000));
    for (const k of ['protein', 'fat', 'carbs', 'addedSugar']) {
      const v = get(k);
      if (v != null) cur[k] = round1(clamp(num(v, item[k], 0, 1000), 0, 1000));
    }
    item.aiPer100 = aiPer100FromTotals({ ...item, ...cur }, item.grams);
  }
  let v = Math.round(Number(rawValue));
  if (!Number.isFinite(v) || v < 1) v = clamp(Math.round(Number(item.grams) || 100), 1, 3000);
  v = clamp(v, 1, 3000);
  item.grams = v;
  recalcAiItem(item);
  if (row) {
    for (const key of ['kcal', 'protein', 'fat', 'carbs', 'addedSugar']) {
      const inp = row.querySelector(`[data-ai-field="${key}"]`);
      if (inp) inp.value = key === 'kcal' ? String(item.kcal) : fmtG(item[key]);
    }
  }
  if (input) input.value = String(v);
  updateAiTotals();
}

function updateAiTotals() {
  const ai = ui.ai;
  if (!ai) return;
  const t = aiTotals();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('aiTotalKcal', fmtInt(t.kcal));
  set('aiTotalProtein', fmtG(t.protein) + 'g');
  set('aiTotalFat', fmtG(t.fat) + 'g');
  set('aiTotalCarbs', fmtG(t.carbs) + 'g');
  const count = (ai.items || []).length;
  const sub = document.getElementById('aiResultSummary');
  if (sub) sub.textContent = `识别出 ${count} 项 · 估算合计约 ${fmtInt(t.kcal)} kcal`;
  const lbl = document.getElementById('aiSaveLabel');
  if (lbl) lbl.textContent = aiSaveLabel();
  const btn = document.querySelector('#sheetRoot [data-action="ai-save"]');
  if (btn) btn.disabled = count === 0;
}

function setAiMeal(meal) {
  const ai = ui.ai;
  if (!ai || !MEALS[meal]) return;
  ai.meal = meal;
  const root = $('#sheetRoot');
  if (root) {
    $$('[data-action="ai-set-meal"]', root).forEach((btn) => {
      const on = btn.getAttribute('data-meal') === meal;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  const lbl = document.getElementById('aiSaveLabel');
  if (lbl) lbl.textContent = aiSaveLabel();
}

function saveAiItems() {
  const ai = ui.ai;
  if (!ai) return;
  syncAiItemsFromDom();
  if (!ai.items || !ai.items.length) { showToast('至少保留一项再保存'); return; }
  const meal = MEALS[ai.meal] ? ai.meal : 'lunch';
  const date = ai.date || ui.selectedDate;
  const nowIso = new Date().toISOString();
  const entries = [];
  const customsToSave = [];
  for (const it of ai.items) {
    const name = String(it.name || '').trim().slice(0, 40) || 'AI 估算食物';
    const grams = clamp(Math.round(num(it.grams, 100, 1, 3000)), 1, 3000);
    const confidence = it.confidence == null ? null : clamp(num(it.confidence, 0.6, 0, 1), 0, 1);
    const custom = it.useCustom ? aiCustomById(it.customId) : null;
    if (custom) {
      // 采用自定义食物：按自定义的每 100 数值换算
      entries.push(entryFromFood(custom, grams, {
        date, meal, source: 'custom', confidence,
        note: `AI 识别，采用自定义食物${it.note ? ' · ' + it.note : ''}`.slice(0, 200),
      }));
      continue;
    }
    // AI 估算值：以 aiPer100 × grams 计算
    const per = it.aiPer100 && typeof it.aiPer100 === 'object' ? it.aiPer100 : aiPer100FromTotals(it, grams);
    const n = nutritionFor(per, grams);
    if (n.kcal <= 0 && n.protein <= 0 && n.fat <= 0 && n.carbs <= 0) continue;
    entries.push({
      id: newId('e'),
      date, meal, name, foodId: null,
      amount: grams, unit: 'g', servingName: '份', servingGrams: grams,
      per100: {
        kcal: round2(num(per.kcal, 0, 0, 20000)), protein: round2(num(per.protein, 0, 0, 1000)),
        fat: round2(num(per.fat, 0, 0, 1000)), carbs: round2(num(per.carbs, 0, 0, 2000)),
        addedSugar: round2(num(per.addedSugar, 0, 0, 1000)),
      },
      kcal: n.kcal, protein: n.protein, fat: n.fat, carbs: n.carbs, addedSugar: n.addedSugar,
      source: 'ai', confidence,
      note: String(it.note || '').slice(0, 200),
      createdAt: nowIso, updatedAt: nowIso, deletedAt: null,
    });
    if (it.saveCustom) {
      const kcal100 = clamp(Math.round(num(per.kcal, 0, 0, 900)), 0, 900);
      const p100 = round2(clamp(num(per.protein, 0, 0, 100), 0, 100));
      const f100 = round2(clamp(num(per.fat, 0, 0, 100), 0, 100));
      const c100 = round2(clamp(num(per.carbs, 0, 0, 100), 0, 100));
      const s100 = round2(clamp(num(per.addedSugar, 0, 0, 100), 0, 100));
      if (kcal100 > 0 || p100 > 0 || f100 > 0 || c100 > 0) {
        customsToSave.push({
          name: name.slice(0, 24),
          customId: it.customId || null,
          grams,
          per100: { kcal: kcal100, protein: p100, fat: f100, carbs: c100, addedSugar: s100 },
        });
      }
    }
  }
  if (!entries.length) { showToast('没有可保存的项目，请检查份量和营养数值'); return; }

  // 保存为自定义食物：同名 / 同一自定义食物则更新，否则新建
  let createdCustoms = 0, updatedCustoms = 0;
  const customUndo = [];
  const handledKeys = new Set();
  for (const c of customsToSave) {
    const key = normalizeFoodName(c.name);
    if (!key || handledKeys.has(key)) continue;
    handledKeys.add(key);
    let existing = c.customId ? aiCustomById(c.customId) : null;
    if (!existing) existing = state.customFoods.find((f) => !f.deletedAt && normalizeFoodName(f.name) === key) || null;
    if (existing) {
      customUndo.push({ kind: 'update', id: existing.id, per100: { ...existing.per100 } });
      existing.per100 = { ...c.per100 };
      existing.updatedAt = nowIso;
      updatedCustoms++;
    } else {
      const drinkRe = /(豆浆|牛奶|奶|咖啡|拿铁|美式|茶|果汁|橙汁|可乐|汽水|饮|酒|水|ml|毫升)/i;
      const baseUnit = drinkRe.test(c.name) ? 'ml' : 'g';
      const newFood = {
        id: newId('cf'), name: c.name, category: '自定义', baseUnit,
        servingName: baseUnit === 'ml' ? '杯' : '份', servingGrams: c.grams, defaultAmount: c.grams,
        per100: { ...c.per100 }, custom: true, createdAt: nowIso, updatedAt: nowIso, deletedAt: null,
      };
      state.customFoods.push(newFood);
      customUndo.push({ kind: 'create', id: newFood.id });
      createdCustoms++;
    }
  }

  const ids = pushEntries(entries);
  const total = sumEntries(entries);
  const wasText = ai.mode === 'text';
  closeSheet(true);
  if (wasText) ui.composerText = '';
  renderAll();
  const extra = [createdCustoms ? `新增自定义食物 ${createdCustoms} 个` : '', updatedCustoms ? `更新自定义食物 ${updatedCustoms} 个` : ''].filter(Boolean).join('，');
  const undoAll = () => {
    if (customUndo.length) {
      const t = new Date().toISOString();
      for (const u of customUndo) {
        const f = state.customFoods.find((x) => x.id === u.id);
        if (!f) continue;
        if (u.kind === 'create') { f.deletedAt = t; f.updatedAt = t; }
        else { f.per100 = u.per100; f.updatedAt = t; }
      }
      saveStateLocal();
      scheduleSync();
    }
    undoNewEntries(ids);
  };
  showToast(`已保存 ${entries.length} 项到${MEALS[meal].label}（约 ${fmtInt(total.kcal)} kcal）${extra ? ' · ' + extra : ''}`, '撤销', undoAll);
}

function aiGoManual() {
  closeSheet(true);
  if (ui.view !== 'add') setView('add');
  setTimeout(() => {
    const input = $('#foodSearchInput');
    if (input) {
      try { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ }
      setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 120);
    }
  }, 80);
}

function aiReedit() {
  closeSheet(true);
  if (ui.view !== 'add') setView('add');
  renderKeepingScroll();
  setTimeout(() => {
    const input = $('#composerInput');
    if (input) {
      try { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ }
      setTimeout(() => {
        try { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* ignore */ }
      }, 120);
    }
  }, 80);
}

/* ---------- sheet input / change handlers ---------- */
function handleSheetInput(t) {
  if (t.type === 'checkbox') return;
  if (t.id === 'cfServingGrams' || t.id === 'cfServingName') {
    const cfForm = t.closest && t.closest('form');
    if (cfForm) cfForm.dataset.servingTouched = '1';
  }
  if (t.id === 'cfKcal' || t.id === 'cfProtein' || t.id === 'cfFat' || t.id === 'cfCarbs' || t.id === 'cfSugar') {
    const note = document.getElementById('cfAiNote');
    if (note && !note.classList.contains('hidden')) note.classList.add('edited');
    if (t.id === 'cfSugar') {
      const sn = document.getElementById('cfSugarNote');
      if (sn && !sn.classList.contains('hidden') && !sn.classList.contains('error') && !sn.classList.contains('loading')) sn.classList.add('edited');
    }
    const ch = document.getElementById('cfCalcHint');
    if (ch && t.id !== 'cfSugar') ch.classList.add('hidden');
  }
  const aiField = t.getAttribute && t.getAttribute('data-ai-field');
  if (aiField && t.closest('.ai-item') && ui.ai && ui.ai.items) {
    const row = t.closest('.ai-item');
    const idx = Number(row.getAttribute('data-ai-index'));
    const item = ui.ai.items[idx];
    if (!item) return;
    if (aiField === 'name') { item.name = t.value; return; }
    if (aiField === 'grams') { item.grams = num(t.value, item.grams, 1, 3000); return; }
    if (item.useCustom) return; // 自定义来源的数值由份量换算，不能直接改
    item[aiField] = num(t.value, 0, 0, aiField === 'kcal' ? 8000 : 1000);
    updateAiTotals();
    return;
  }
  if (t.id === 'portionInput' && ui.portion) {
    const p = ui.portion;
    const raw = Number(t.value);
    if (!Number.isFinite(raw) || raw <= 0) return;
    const amount = p.unitMode === 'serving' ? raw * p.servingGrams : raw;
    p.amount = roundAmount(clamp(amount, 0.1, 5000));
    updatePortionDom('input');
    return;
  }
  if (t.id === 'portionSlider' && ui.portion) {
    const p = ui.portion;
    const v = Number(t.value);
    if (!Number.isFinite(v)) return;
    p.amount = roundAmount(p.unitMode === 'serving' ? v * p.servingGrams : v);
    updatePortionDom('slider');
    return;
  }
  if (t.id === 'exMinutes' && ui.exerciseDraft) {
    const m = Math.round(Number(t.value));
    if (Number.isFinite(m) && m > 0) { ui.exerciseDraft.minutes = clamp(m, 1, 600); updateExercisePreview(); }
    return;
  }
  if (t.form && t.form.getAttribute && t.form.getAttribute('data-form') === 'settings') {
    updateMacroHint();
  }
}

function handleSheetChange(t) {
  const aiField = t.getAttribute && t.getAttribute('data-ai-field');
  if (aiField && t.closest('.ai-item') && ui.ai && ui.ai.items) {
    const row = t.closest('.ai-item');
    const idx = Number(row.getAttribute('data-ai-index'));
    const item = ui.ai.items[idx];
    if (!item) return;
    if (aiField === 'saveCustom') { item.saveCustom = !!t.checked; return; }
    if (aiField === 'grams') { applyAiGrams(idx, t.value); return; }
    if (aiField === 'name') {
      const nextName = String(t.value || '').trim().slice(0, 40) || item.name;
      item.name = nextName;
      t.value = nextName;
      const prevCustomId = item.customId || null;
      const match = findCustomFoodByName(nextName);
      const nextCustomId = match ? match.id : null;
      if (nextCustomId !== prevCustomId) {
        item.customId = nextCustomId;
        if (nextCustomId) {
          if (!prevCustomId) item.useCustom = true; // 新匹配到自定义食物：优先采用
        } else {
          item.useCustom = false;
        }
        item.saveCustom = false;
        recalcAiItem(item);
        aiUpdateItemRowDom(idx);
      }
      return;
    }
    if (item.useCustom) return;
    const maxV = aiField === 'kcal' ? 8000 : 1000;
    item[aiField] = aiField === 'kcal' ? Math.round(num(t.value, item[aiField], 0, maxV)) : round1(num(t.value, item[aiField], 0, maxV));
    item.aiPer100 = aiPer100FromTotals(item, item.grams);
    recalcAiItem(item);
    t.value = aiField === 'kcal' ? String(item[aiField]) : fmtG(item[aiField]);
    updateAiTotals();
    return;
  }
  if (t.id === 'portionInput' && ui.portion) {
    const p = ui.portion;
    const raw = Number(t.value);
    if (!Number.isFinite(raw) || raw <= 0) { updatePortionDom('change'); return; }
    const amount = p.unitMode === 'serving' ? raw * p.servingGrams : raw;
    setPortionAmount(amount, { source: 'change' });
    return;
  }
  if (t.id === 'exMinutes' && ui.exerciseDraft) {
    const m = Math.round(Number(t.value));
    ui.exerciseDraft.minutes = clamp(Number.isFinite(m) && m > 0 ? m : 45, 1, 600);
    t.value = String(ui.exerciseDraft.minutes);
    updateExercisePreview();
    return;
  }
}

/* ---------- main action dispatcher ---------- */
async function handleAction(action, el, ds) {
  switch (action) {
    case 'nav': setView(ds.view); break;
    case 'go-me': setView('me'); break;
    case 'close-sheet': closeSheet(); break;

    /* sync & auth */
    case 'sync-pill':
      if (!currentSession) openLoginSheet('sync');
      else await handleSyncNow(true);
      break;
    case 'sync-now': await handleSyncNow(true); break;
    case 'sign-out': await handleSignOut(); break;
    case 'reauth': await beginReauth(); break;
    case 'open-login': {
      if (ui.sheetType === 'ai') dropSheetSilently();
      openLoginSheet(ds.reason || '');
      break;
    }
    case 'do-login':
      if (ui.loginBusy) break;
      ui.authError = '';
      ui.loginBusy = true;
      updateLoginButton();
      await doLogin();
      break;
    case 'login-channel': {
      if (!ui.loginForm || ui.loginForm.busy) break;
      const ch = ds.channel === 'email' ? 'email' : 'phone';
      if (ui.loginForm.channel !== ch) {
        const showCred = ui.loginForm.showCredential;
        ui.loginForm = { ...nativeLoginFormDefault(), channel: ch, showCredential: showCred };
        renderLoginSheet();
      }
      break;
    }
    case 'login-send-code': await nativeLoginSendCode(); break;
    case 'login-reset': {
      if (!ui.loginForm || ui.loginForm.busy) break;
      const keep = { channel: ui.loginForm.channel, identifier: ui.loginForm.identifier, showCredential: ui.loginForm.showCredential };
      stopLoginCountdown();
      ui.loginForm = { ...nativeLoginFormDefault(), ...keep };
      renderLoginSheet();
      break;
    }
    case 'native-login-submit': await nativeLoginSubmit(); break;
    case 'login-toggle-credential': {
      if (!ui.loginForm) break;
      ui.loginForm.showCredential = !ui.loginForm.showCredential;
      ui.loginForm.error = '';
      renderLoginSheet();
      break;
    }
    case 'native-login-credential': await nativeLoginUseCredential(); break;
    case 'native-auth-copy': {
      const raw = nativeAuthPayload();
      if (raw && await copyTextToClipboard(raw)) showToast('已复制登录凭据，请到食刻 App 登录页粘贴');
      else showToast('复制失败，请点右上角在浏览器打开后再返回');
      break;
    }

    /* nickname & 「我想吃」 */
    case 'open-nickname': openNicknameSheet({ skippable: false }); break;
    case 'open-craving': openCravingSheet(); break;
    case 'craving-example': {
      const c = ui.craving;
      if (!c) break;
      c.input = String(ds.text || '').slice(0, 50);
      const inp = $('#cravingInput');
      if (inp) { inp.value = c.input; try { inp.focus(); } catch (e) { /* ignore */ } }
      break;
    }
    case 'craving-retry': await runCravingAnalysis(); break;
    case 'craving-reset': {
      if (!ui.craving) break;
      abortCravingRun();
      ui.craving = { input: '', phase: 'idle', result: null, error: null, multiplier: 1, customGrams: null, controller: null, runId: 0 };
      renderCravingSheet();
      setTimeout(() => {
        const inp = $('#cravingInput');
        if (inp && ui.sheetType === 'craving') { try { inp.focus(); } catch (e) { /* ignore */ } }
      }, 60);
      break;
    }
    case 'craving-portion': {
      const c = ui.craving;
      if (!c || c.phase !== 'result') break;
      const m = Number(ds.value);
      if (![0.5, 1, 1.5, 2].includes(m)) break;
      c.multiplier = m;
      c.customGrams = null;
      renderCravingSheet({ keepScroll: true });
      break;
    }
    case 'craving-log': cravingLog(); break;

    /* dates & charts */
    case 'date-prev': shiftSelectedDate(-1); break;
    case 'date-next': shiftSelectedDate(1); break;
    case 'date-today': ui.selectedDate = todayStr(); renderAll(); break;
    case 'set-week-metric': ui.weekMetric = ds.metric === 'protein' ? 'protein' : 'kcal'; renderAll(); break;
    case 'chart-day': {
      const d = ds.date;
      if (isValidDateStr(d) && d <= todayStr()) { ui.selectedDate = d; setView('home'); }
      break;
    }
    case 'toggle-calendar': toggleCalendar(ds.context || 'home'); break;
    case 'cal-prev': shiftCalendarMonth(-1); break;
    case 'cal-next': shiftCalendarMonth(1); break;
    case 'cal-pick': pickCalendarDate(ds.date); break;
    case 'cal-today': pickCalendarDate(todayStr()); break;

    /* meals & entries */
    case 'add-for-meal':
      if (ui.selectedDate > todayStr()) ui.selectedDate = todayStr();
      setView('add', { meal: MEALS[ds.meal] ? ds.meal : null });
      break;
    case 'set-add-meal':
      if (MEALS[ds.meal]) {
        ui.addMeal = ds.meal;
        renderKeepingScroll();
      }
      break;
    case 'quick-food': {
      const food = foodById(ds.food);
      if (food) addFoodQuick(food.id, Number(ds.amount) || food.defaultAmount || 100, ds.meal);
      break;
    }
    case 'edit-entry': openPortionForEntry(ds.id); break;

    /* composer: local food match */
    case 'composer-pick': {
      const food = foodById(ds.id);
      if (!food) break;
      const amount = roundAmount(clamp(Number(ds.amount) || Number(food.defaultAmount) || 100, 1, 5000));
      ui.composerText = '';
      addFoodQuick(food.id, amount, MEALS[ui.addMeal] ? ui.addMeal : 'lunch');
      break;
    }

    /* exercise */
    case 'open-exercise': openExerciseSheet(); break;
    case 'ex-type':
      if (ui.exerciseDraft && EXERCISE_TYPES.some((x) => x.id === ds.type)) {
        ui.exerciseDraft.type = ds.type;
        $$('#sheetRoot [data-action="ex-type"]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-type') === ds.type));
        updateExercisePreview();
      }
      break;
    case 'ex-intensity':
      if (ui.exerciseDraft && INTENSITIES[ds.intensity]) {
        ui.exerciseDraft.intensity = ds.intensity;
        $$('#sheetRoot [data-action="ex-intensity"]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-intensity') === ds.intensity));
        updateExercisePreview();
      }
      break;
    case 'ex-minutes':
      if (ui.exerciseDraft) {
        const m = clampInt(ds.minutes, 1, 600);
        ui.exerciseDraft.minutes = m;
        const inp = $('#exMinutes');
        if (inp) inp.value = String(m);
        updateExercisePreview();
      }
      break;
    case 'exercise-delete': {
      const rec = state.exercises.find((x) => x.id === ds.id && !x.deletedAt);
      if (!rec) break;
      const t = new Date().toISOString();
      rec.deletedAt = t;
      rec.updatedAt = t;
      saveStateLocal();
      scheduleSync();
      renderAll();
      showToast(`已删除运动记录 · ${rec.name}`, '撤销', () => {
        rec.deletedAt = null;
        rec.updatedAt = new Date().toISOString();
        saveStateLocal();
        scheduleSync();
        renderAll();
        showToast('已恢复');
      });
      break;
    }

    /* goal wizard */
    case 'open-goal-wizard': openWizard('edit'); break;
    case 'wizard-close': closeWizard(); break;
    case 'wizard-login':
      collectWizardStep();
      saveWizardDraft();
      openLoginSheet('onboard');
      break;
    case 'wizard-prev': wizardPrev(); break;
    case 'wizard-next': wizardNext(); break;
    case 'wizard-sex': wizardSet('sex', ds.value); break;
    case 'wizard-activity': wizardSet('activity', ds.value); break;
    case 'wizard-goal': wizardSet('goal', ds.value); break;
    case 'wizard-pace': wizardSet('pace', ds.value); break;

    /* portion sheet */
    case 'portion-step': {
      const p = ui.portion;
      if (!p) break;
      const dir = Number(ds.dir) || 1;
      const delta = p.unitMode === 'serving' ? p.servingGrams * 0.5 : p.step;
      setPortionAmount(p.amount + dir * delta, { source: 'step' });
      break;
    }
    case 'portion-quick': {
      if (!ui.portion) break;
      setPortionAmount(Number(ds.amount), { source: 'quick' });
      break;
    }
    case 'portion-unit': {
      const p = ui.portion;
      if (!p) break;
      const mode = ds.mode === 'serving' ? 'serving' : 'base';
      if (p.unitMode !== mode) { p.unitMode = mode; renderPortionSheet(); }
      break;
    }
    case 'portion-meal': {
      const p = ui.portion;
      if (!p || !MEALS[ds.meal]) break;
      p.meal = ds.meal;
      const root = $('#sheetRoot');
      if (root) {
        $$('[data-action="portion-meal"]', root).forEach((btn) => {
          const on = btn.getAttribute('data-meal') === ds.meal;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-selected', on ? 'true' : 'false');
        });
      }
      const btn = $('#portionSaveBtn');
      if (btn && p.mode !== 'edit') btn.textContent = `加入${MEALS[ds.meal].label}`;
      break;
    }
    case 'portion-delete': {
      const p = ui.portion;
      if (!p || p.mode !== 'edit') break;
      const id = p.entryId;
      closeSheet(true);
      deleteEntryById(id);
      break;
    }

    /* add view: search, custom food */
    case 'set-category':
      ui.searchCategory = ds.category || '全部';
      renderFoodSection();
      break;
    case 'clear-search':
      ui.searchQuery = '';
      if (ui.view === 'add') renderKeepingScroll();
      else renderFoodSection();
      if (ui.view === 'add') {
        const inp = $('#foodSearchInput');
        if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      }
      break;
    case 'pick-food': {
      const food = foodById(ds.id);
      if (!food) { showToast('这个食物已不存在，可能已被删除'); break; }
      addFoodQuick(food.id, Number(food.defaultAmount) || Number(food.servingGrams) || 100, MEALS[ui.addMeal] ? ui.addMeal : 'lunch');
      break;
    }
    case 'open-custom-food': openCustomFoodSheet(null, ds.name || ''); break;
    case 'cf-ai-lookup': await runCustomFoodAi(); break;
    case 'edit-custom-food': {
      if (!ds.id) break;
      closeSheet(true);
      openCustomFoodSheet(ds.id);
      break;
    }
    case 'cf-unit': {
      const unit = ds.unit === 'ml' ? 'ml' : 'g';
      const hidden = $('#cfBaseUnit');
      if (hidden) hidden.value = unit;
      const cfForm = el.closest('form');
      if (cfForm) cfForm.dataset.unitTouched = '1';
      const cfRoot = $('#sheetRoot');
      if (cfRoot) {
        $$('[data-action="cf-unit"]', cfRoot).forEach((btn) => btn.classList.toggle('active', btn.getAttribute('data-unit') === unit));
        $$('.cf-unit-label', cfRoot).forEach((s) => { s.textContent = unit; });
      }
      break;
    }
    case 'cf-energy-unit': {
      const hidden = document.getElementById('cfEnergyUnit');
      const input = document.getElementById('cfKcal');
      const next = ds.unit === 'kj' ? 'kj' : 'kcal';
      if (!hidden || hidden.value === next) break;
      if (input) {
        const v = Number(input.value);
        if (input.value !== '' && Number.isFinite(v) && v >= 0) {
          input.value = next === 'kj' ? String(Math.round(v * KJ_PER_KCAL)) : String(Math.round(v / KJ_PER_KCAL));
        }
        input.max = next === 'kj' ? '3766' : '900';
      }
      hidden.value = next;
      const cfRoot = $('#sheetRoot');
      if (cfRoot) {
        $$('[data-action="cf-energy-unit"]', cfRoot).forEach((btn) => {
          const on = btn.getAttribute('data-unit') === next;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      const ch = document.getElementById('cfCalcHint');
      if (ch) ch.classList.add('hidden');
      break;
    }
    case 'cf-calc-kcal': {
      const pEl = document.getElementById('cfProtein'), fEl = document.getElementById('cfFat'), cEl = document.getElementById('cfCarbs');
      const hint = document.getElementById('cfCalcHint');
      const showHint = (msg, cls) => { if (hint) { hint.textContent = msg; hint.className = `field-hint cf-calc-hint ${cls || ''}`.trim(); hint.classList.remove('hidden'); } };
      const rawP = pEl ? String(pEl.value).trim() : '', rawF = fEl ? String(fEl.value).trim() : '', rawC = cEl ? String(cEl.value).trim() : '';
      if (rawP === '' && rawF === '' && rawC === '') { showHint('请先填写蛋白质、脂肪、碳水，再点「按成分计算」', 'warn'); break; }
      const p = rawP === '' ? 0 : Number(rawP), f = rawF === '' ? 0 : Number(rawF), c = rawC === '' ? 0 : Number(rawC);
      if ([p, f, c].some((v) => !Number.isFinite(v) || v < 0 || v > 100)) { showHint('请先填写有效的蛋白质、脂肪、碳水（0–100g）', 'warn'); break; }
      const kcal = Math.round(p * 4 + c * 4 + f * 9);
      const unit = (document.getElementById('cfEnergyUnit') || {}).value === 'kj' ? 'kj' : 'kcal';
      const input = document.getElementById('cfKcal');
      if (input) input.value = formatEnergyValue(kcal, unit);
      const shown = formatEnergyValue(kcal, unit);
      const unitLabel = unit === 'kj' ? 'kJ' : 'kcal';
      const formula = `蛋白 ${fmtG(p)}g×4 + 碳水 ${fmtG(c)}g×4 + 脂肪 ${fmtG(f)}g×9 = ${kcal} kcal`;
      if (kcal > 900) {
        showHint(`按 ${formula} 计算，已填入 ${shown} ${unitLabel}；但超过每 100 单位 900 kcal 上限，请检查成分数值（添加糖已含在碳水内，不重复计算）。`, 'warn');
      } else {
        showHint(`已按 ${formula} 计算，填入 ${shown} ${unitLabel}（添加糖已含在碳水内，不重复计算）`, 'ok');
      }
      break;
    }
    case 'cf-sugar-ai': await runCustomSugarAi(); break;
    case 'custom-food-delete': {
      const food = state.customFoods.find((f) => f.id === ds.id && !f.deletedAt);
      if (!food) { closeSheet(true); break; }
      const ok = await confirmDialog({
        title: '删除自定义食物？',
        message: `「${food.name}」将不再出现在食物库中，已经记录的饮食不受影响。`,
        confirmText: '删除',
        cancelText: '取消',
        danger: true,
      });
      if (!ok) break;
      deleteCustomFood(food.id);
      closeSheet(true);
      renderAll();
      showToast(`已删除自定义食物 · ${food.name}`);
      break;
    }
    case 'food-override-reset': {
      const base = FOODS.find((f) => f.id === ds.id);
      const ov = state.foodOverrides.find((o) => o.id === ds.id && !o.deletedAt);
      if (!base || !ov) { closeSheet(true); break; }
      const ok = await confirmDialog({
        title: '恢复默认数值？',
        message: `将丢弃你对「${ov.name || base.name}」的修改，恢复为内置的默认营养与份量。已经记录的饮食不受影响。`,
        confirmText: '恢复默认',
        cancelText: '取消',
        danger: true,
      });
      if (!ok) break;
      const nowIso = new Date().toISOString();
      ov.deletedAt = nowIso;
      ov.updatedAt = nowIso;
      saveStateLocal();
      scheduleSync();
      closeSheet(true);
      renderAll();
      showToast(`已恢复默认食物 · ${base.name}`);
      break;
    }

    /* weight / profile / settings */
    case 'open-weight': openWeightSheet(); break;
    case 'weight-delete': {
      const rec = state.weights.find((w) => w.id === ds.id && !w.deletedAt);
      if (!rec) { closeSheet(true); break; }
      const ok = await confirmDialog({
        title: '删除这次打卡？',
        message: `${formatDateLabel(rec.date)} · ${fmtG(rec.weight)} kg${rec.waist != null ? ` · 腰围 ${fmtG(rec.waist)} cm` : ''}`,
        confirmText: '删除',
        cancelText: '取消',
        danger: true,
      });
      if (!ok) break;
      const nowIso = new Date().toISOString();
      rec.deletedAt = nowIso;
      rec.updatedAt = nowIso;
      saveStateLocal();
      scheduleSync();
      closeSheet(true);
      renderAll();
      showToast('已删除这次打卡');
      break;
    }
    case 'open-profile': openProfileSheet(); break;
    case 'open-settings': openSettingsSheet(); break;
    case 'settings-reset': {
      const form = document.querySelector('form[data-form="settings"]');
      if (!form) break;
      const plan = currentPlan();
      const values = { kcal: plan.kcal, protein: plan.protein, fat: plan.fat, carbs: plan.carbs, addedSugar: plan.addedSugar, aiDailyLimit: AI_DEFAULT_LIMIT };
      for (const key of Object.keys(values)) {
        const input = form.querySelector(`[name="${key}"]`);
        if (input) input.value = String(values[key]);
      }
      hideFormError('#settingsError');
      updateMacroHint();
      break;
    }

    /* data */
    case 'export-data': exportData(); break;
    case 'import-data': {
      const input = $('#importInput');
      if (input) { input.value = ''; input.click(); }
      break;
    }
    case 'install-app': await handleInstall(); break;

    /* AI */
    case 'ai-camera': pickAiImage('camera'); break;
    case 'ai-album': pickAiImage('album'); break;
    case 'ai-cancel': closeSheet(true); break;
    case 'ai-repick': pickAiImage('camera'); break;
    case 'ai-manual': aiGoManual(); break;
    case 'ai-reedit': aiReedit(); break;
    case 'ai-retry-same': {
      const ai = ui.ai;
      if (!ai) break;
      if (ai.mode === 'text' && ai.text) runAiTextScan(ai.text);
      else if (ai.sourceFile) runAiScan(ai.sourceFile);
      break;
    }
    case 'ai-remove-item': {
      if (!ui.ai || !ui.ai.items) break;
      syncAiItemsFromDom();
      const idx = Number(ds.index);
      if (Number.isInteger(idx) && idx >= 0 && idx < ui.ai.items.length) {
        ui.ai.items.splice(idx, 1);
        refreshAiSheet({ keepScroll: true });
      }
      break;
    }
    case 'ai-source-custom': {
      if (!ui.ai || !ui.ai.items) break;
      syncAiItemsFromDom();
      const idx = Number(ds.index);
      const item = ui.ai.items[idx];
      if (item && aiCustomById(item.customId)) {
        item.useCustom = true;
        item.saveCustom = false;
        recalcAiItem(item);
        refreshAiSheet({ keepScroll: true });
      }
      break;
    }
    case 'ai-source-ai': {
      if (!ui.ai || !ui.ai.items) break;
      syncAiItemsFromDom();
      const idx = Number(ds.index);
      const item = ui.ai.items[idx];
      if (item) {
        item.useCustom = false;
        recalcAiItem(item);
        refreshAiSheet({ keepScroll: true });
      }
      break;
    }
    case 'ai-grams-step': {
      if (!ui.ai || !ui.ai.items) break;
      const idx = Number(ds.index);
      const delta = Number(ds.delta) || 10;
      const row = $(`#sheetRoot .ai-item[data-ai-index="${idx}"]`);
      const input = row ? row.querySelector('[data-ai-field="grams"]') : null;
      const cur = input ? Number(input.value) : Number(ui.ai.items[idx] && ui.ai.items[idx].grams);
      applyAiGrams(idx, (Number.isFinite(cur) ? cur : 100) + delta);
      break;
    }
    case 'ai-set-meal': setAiMeal(ds.meal); break;
    case 'ai-save': saveAiItems(); break;

    default: break;
  }
}

/* ---------- event wiring ---------- */
let searchDebounce = null;
let composerDebounce = null;
let scrollTicking = false;

function onDocumentClick(e) {
  const confirmEl = e.target.closest && e.target.closest('[data-confirm]');
  if (confirmEl) {
    settleConfirm(confirmEl.getAttribute('data-confirm') === 'ok');
    return;
  }
  if (ui.cal.context) {
    const inCal = e.target.closest && (e.target.closest('.cal') || e.target.closest('[data-action="toggle-calendar"]'));
    if (!inCal) closeCalendarDom();
  }
  const backdrop = e.target.closest && e.target.closest('[data-sheet-close]');
  if (backdrop) {
    if (!ui.sheetLocked) closeSheet();
    return;
  }
  const actionEl = e.target.closest && e.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.getAttribute('data-action');
  if (!action) return;
  Promise.resolve(handleAction(action, actionEl, actionEl.dataset)).catch(() => {
    showToast('操作没有完成，请重试');
  });
}

function onDocumentInput(e) {
  const t = e.target;
  if (!t || !t.tagName) return;
  if (t.id === 'foodSearchInput') {
    ui.searchQuery = t.value || '';
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      if (ui.view === 'add') renderFoodListOnly();
    }, 90);
    return;
  }
  if (t.id === 'composerInput') {
    ui.composerText = t.value || '';
    clearTimeout(composerDebounce);
    composerDebounce = setTimeout(renderComposerMatch, 80);
    return;
  }
  const loginField = t.getAttribute && t.getAttribute('data-login-field');
  if (loginField && ui.loginForm) {
    if (loginField === 'code') {
      t.value = String(t.value || '').replace(/\D/g, '').slice(0, 8);
      ui.loginForm.code = t.value;
    } else if (loginField === 'identifier') {
      if (ui.loginForm.channel === 'phone') t.value = String(t.value || '').replace(/[^\d\s+-]/g, '');
      ui.loginForm.identifier = t.value;
    } else if (loginField === 'inviteCode') {
      t.value = String(t.value || '').toUpperCase().replace(/\s+/g, '');
      ui.loginForm.inviteCode = t.value;
    } else {
      ui.loginForm[loginField] = t.value;
    }
    if (ui.loginForm.error) {
      ui.loginForm.error = '';
      const errEl = document.querySelector('#sheetRoot .login-form-error');
      if (errEl) errEl.remove();
    }
    return;
  }
  if (t.id === 'nickInput') {
    const clean = sanitizeNickname(t.value);
    const av = $('#nickPreviewAvatar');
    const nm = $('#nickPreviewName');
    if (av) av.textContent = clean ? clean.slice(0, 1).toUpperCase() : '训';
    if (nm) nm.textContent = clean || DEFAULT_NICKNAME;
    return;
  }
  if (t.id === 'cravingInput') {
    if (ui.craving) ui.craving.input = String(t.value || '').slice(0, 50);
    return;
  }
  if (t.id === 'cravingGrams') return;
  if (t.closest && t.closest('#sheetRoot')) handleSheetInput(t);
}

function onDocumentChange(e) {
  const t = e.target;
  if (!t || !t.tagName) return;
  if (t.id === 'aiCameraInput' || t.id === 'aiAlbumInput') {
    const file = t.files && t.files[0];
    t.value = '';
    if (file) runAiScan(file);
    return;
  }
  if (t.id === 'importInput') {
    const file = t.files && t.files[0];
    t.value = '';
    if (file) handleImportFile(file);
    return;
  }
  if (t.getAttribute && t.getAttribute('data-reminder-role')) {
    handleReminderChange(t);
    return;
  }
  if (t.id === 'cravingGrams' && ui.craving && ui.craving.phase === 'result') {
    const baseG = Math.max(1, Number(ui.craving.result && ui.craving.result.grams) || 100);
    let g = Math.round(Number(t.value));
    if (!Number.isFinite(g) || g < 1) g = baseG;
    g = clamp(g, 1, 3000);
    ui.craving.customGrams = g;
    ui.craving.multiplier = null;
    renderCravingSheet({ keepScroll: true });
    return;
  }
  if (t.closest && t.closest('#sheetRoot')) handleSheetChange(t);
}

function onDocumentSubmit(e) {
  const form = e.target && e.target.closest ? e.target.closest('form[data-form]') : null;
  if (!form) return;
  e.preventDefault();
  const kind = form.getAttribute('data-form');
  try {
    if (kind === 'portion') submitPortion();
    else if (kind === 'customFood') submitCustomFood(form);
    else if (kind === 'weight') submitWeight(form);
    else if (kind === 'profile') submitProfile(form);
    else if (kind === 'nickname') submitNickname(form);
    else if (kind === 'settings') submitSettings(form);
    else if (kind === 'composer') submitComposer(form);
    else if (kind === 'exercise') submitExercise(form);
    else if (kind === 'craving') submitCraving(form);
  } catch (err) {
    showToast('操作没有完成，请重试');
  }
}

function onDocumentKeydown(e) {
  if (e.key === 'Escape') {
    if (confirmResolver) { e.preventDefault(); settleConfirm(false); return; }
    if (ui.cal && ui.cal.context) { e.preventDefault(); closeCalendarDom(); return; }
    if (ui.wizard) { e.preventDefault(); closeWizard(); return; }
    if (ui.sheetType && !ui.sheetLocked) { e.preventDefault(); closeSheet(); return; }
  }
  if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.id === 'composerInput' && !e.isComposing) {
    e.preventDefault();
    const form = e.target.closest('form[data-form="composer"]');
    if (form) submitComposer(form);
    return;
  }
  if (e.key === 'Tab' && ui.sheetType) {
    const panel = $('#sheetRoot .sheet-panel');
    if (!panel) return;
    const focusables = $$('button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', panel)
      .filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panel || !panel.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }
}

function initEvents() {
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('input', onDocumentInput);
  document.addEventListener('change', onDocumentChange);
  document.addEventListener('submit', onDocumentSubmit);
  document.addEventListener('keydown', onDocumentKeydown);

  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      scrollTicking = false;
      const tb = $('#topbar');
      if (tb) tb.classList.toggle('scrolled', window.scrollY > 4);
    });
  }, { passive: true });

  window.addEventListener('online', async () => {
    if (currentSession) { syncNow(); return; }
    if (offlineCache) {
      const ok = await tryRecoverSession();
      if (ok) {
        syncNow();
        showToast('已恢复连接，继续同步');
      }
    }
  });

  window.addEventListener('offline', () => {
    if (currentSession) setSyncStatus('offline', '网络不可用，修改已保存在本机，联网后会自动同步。');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!currentSession || !ui.ready) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (Date.now() - lastPullAt > 15000) syncNow();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.installPrompt = e;
  });

  window.addEventListener('appinstalled', () => {
    ui.installPrompt = null;
    showToast('食刻已安装到设备');
    if (ui.ready && ui.view === 'me') renderMe();
  });
}

/* ---------- session restore helpers ---------- */
function saveLastSession(session) {
  try {
    const user = session && session.user ? session.user : {};
    localStorage.setItem(LAST_SESSION_KEY, JSON.stringify({ uid: user.id || currentUid, name: user.name || '', at: Date.now() }));
  } catch (e) { /* ignore */ }
}

async function applySession(session) {
  currentSession = session;
  currentUid = (session && session.user && session.user.id) || currentUid || null;
  offlineCache = false;
  ui.sessionExpired = false;
  saveLastSession(session);
  loadStateForCurrentUser();
  ui.guestMergedCount = 0;
  await mergeGuestOnLogin();
  saveStateLocal();
}

async function tryRecoverSession() {
  if (!cloud || currentSession) return false;
  try {
    const { data: session, error } = await cloud.auth.getSession();
    if (error || !session || !session.user) return false;
    await applySession(session);
    cloudSync.status = 'syncing';
    renderAll();
    startPolling();
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------- native app shell: reminders, deep links, back button ---------- */
function parseReminderTime(str) {
  const parts = String(str || '08:00').split(':');
  const hour = clamp(Math.round(num(parts[0], 8, 0, 23)), 0, 23);
  const minute = clamp(Math.round(num(parts[1], 0, 0, 59)), 0, 59);
  return { hour, minute };
}

async function applyReminderSchedule(list, opts) {
  const LN = nativePlugin('LocalNotifications');
  if (!LN) return { ok: false, message: '当前环境不支持本地通知' };
  const silent = !!(opts && opts.silent);
  const enabled = list.filter((r) => r.enabled);
  try {
    if (enabled.length) {
      let perm = await LN.checkPermissions();
      if (perm && perm.display !== 'granted' && !silent) perm = await LN.requestPermissions();
      if (!perm || perm.display !== 'granted') {
        return { ok: false, message: '通知权限未开启，请在系统设置中允许「食刻」发送通知' };
      }
    }
    try { await LN.cancel({ notifications: REMINDER_DEFS.map((d) => ({ id: d.id })) }); } catch (e) { /* ignore */ }
    if (!enabled.length) return { ok: true };
    const notifications = enabled.map((r) => {
      const { hour, minute } = parseReminderTime(r.time);
      return {
        id: r.id,
        title: r.title,
        body: r.body,
        smallIcon: 'ic_stat_shike',
        iconColor: '#173D2F',
        autoCancel: true,
        schedule: { on: { hour, minute }, allowWhileIdle: true },
      };
    });
    await LN.schedule({ notifications });
    return { ok: true };
  } catch (e) {
    return { ok: false, message: '提醒设置失败，请稍后重试' };
  }
}

async function handleReminderChange(t) {
  const key = t.getAttribute('data-key');
  const role = t.getAttribute('data-reminder-role');
  const list = reminderSettings();
  const row = list.find((r) => r.key === key);
  if (!row) return;
  if (role === 'toggle') {
    row.enabled = !!t.checked;
  } else if (role === 'time') {
    if (!isValidTimeStr(t.value)) { showToast('请选择有效的提醒时间'); renderAll(); return; }
    row.time = t.value;
  } else return;
  saveReminderSettings(list);
  const res = await applyReminderSchedule(list);
  if (!res.ok) {
    if (role === 'toggle' && row.enabled) {
      row.enabled = false;
      saveReminderSettings(list);
      await applyReminderSchedule(list, { silent: true });
    }
    renderAll();
    showToast(res.message || '提醒设置失败');
    return;
  }
  renderAll();
  if (row.enabled) showToast(`已开启${row.label} · 每天 ${row.time}`);
  else showToast(`已关闭${row.label}`);
}

function applyNativeStatusBar() {
  const StatusBar = nativePlugin('StatusBar');
  if (!StatusBar) return;
  try {
    if (typeof StatusBar.setStyle === 'function') Promise.resolve(StatusBar.setStyle({ style: 'LIGHT' })).catch(() => {});
    if (typeof StatusBar.setBackgroundColor === 'function') Promise.resolve(StatusBar.setBackgroundColor({ color: '#f4f0e6' })).catch(() => {});
  } catch (e) { /* ignore */ }
}

function handleAndroidBack() {
  if (ui.wizard) {
    if (ui.wizard.mode === 'edit') closeWizard();
    return;
  }
  if (confirmResolver) return;
  if (ui.sheetType) { closeSheet(); return; }
  if (ui.cal && ui.cal.context) { ui.cal.context = null; renderAll(); return; }
  if (ui.view !== 'home') { setView('home'); return; }
  const App = nativePlugin('App');
  if (App && typeof App.exitApp === 'function') App.exitApp();
}

function handleNativeUrl(url) {
  if (!url) return false;
  let u;
  try { u = new URL(url); } catch (e) { return false; }
  if (u.protocol !== 'shike:') return false;
  const host = String(u.hostname || u.host || '').toLowerCase();
  if (host === 'auth') {
    const raw = u.searchParams.get('session') || '';
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.user) return false;
    } catch (e) { return false; }
    let prev = '';
    try { prev = localStorage.getItem(cloudSessionStorageKey()) || ''; } catch (e) { prev = ''; }
    if (prev === raw) return false; // 同一次启动的重复广播，避免刷新循环
    try { localStorage.setItem(cloudSessionStorageKey(), raw); } catch (e) { return false; }
    ui.nativeAuthPending = false;
    ui.loginBusy = false;
    closeSheet(true);
    showToast('登录成功，正在同步账号数据…');
    setTimeout(() => { location.reload(); }, 380);
    return true;
  }
  if (host === 'add') { setView('add'); return true; }
  if (host === 'trends') { setView('trends'); return true; }
  if (host === 'weight') { setView('trends'); openWeightSheet(); return true; }
  if (host === 'home') { setView('home'); return true; }
  return false;
}

function setupNativeShell() {
  if (!isNativeApp()) return;
  applyNativeStatusBar();
  const App = nativePlugin('App');
  if (App) {
    if (typeof App.getLaunchUrl === 'function') {
      Promise.resolve(App.getLaunchUrl()).then((res) => {
        if (res && res.url) setTimeout(() => handleNativeUrl(res.url), 320);
      }).catch(() => {});
    }
    if (typeof App.addListener === 'function') {
      App.addListener('appUrlOpen', (ev) => { if (ev && ev.url) handleNativeUrl(ev.url); });
      App.addListener('backButton', () => { handleAndroidBack(); });
      App.addListener('appStateChange', (st) => {
        if (!st || !st.isActive) return;
        if (ui.nativeAuthPending) {
          ui.nativeAuthPending = false;
          if (ui.wizard) { try { sessionStorage.removeItem(WIZARD_DRAFT_KEY); } catch (e) { /* ignore */ } }
        }
      });
    }
  }
  const LN = nativePlugin('LocalNotifications');
  if (LN && typeof LN.addListener === 'function') {
    LN.addListener('localNotificationActionPerformed', (ev) => {
      const id = ev && ev.notification ? Number(ev.notification.id) : 0;
      if (id === 4301) setView('add', { meal: 'breakfast' });
      else if (id === 4302) setView('add', { meal: 'lunch' });
      else if (id === 4303) setView('add', { meal: 'dinner' });
      else if (id === 4304) { setView('trends'); openWeightSheet(); }
    });
  }
  // 启动时静默校准已有提醒（不弹权限框）
  const list = reminderSettings();
  if (list.some((r) => r.enabled)) {
    setTimeout(() => { applyReminderSchedule(list, { silent: true }).catch(() => {}); }, 1500);
  }
}

function registerServiceWorker() {
  if (isNativeApp()) return; // App 资源在本地，无需 Service Worker
  if (!('serviceWorker' in navigator)) return;
  const okProto = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!okProto) return;
  try {
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    // 新版本 Service Worker 接管后，如果当前没有打开的弹层，自动刷新到新版本
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      if (ui && ui.sheetType) return; // 正在填写表单或识别中，不打断；下次打开自然是新版本
      reloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      const activateWaiting = (worker) => {
        if (worker) { try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) { /* ignore */ } }
      };
      if (reg.waiting) activateWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) activateWaiting(nw);
        });
      });
      // 每次回到前台或重新联网时检查一次更新
      const checkUpdate = () => {
        if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
        reg.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', checkUpdate);
      window.addEventListener('online', checkUpdate);
    }).catch(() => { /* offline support is optional */ });
  } catch (e) { /* ignore */ }
}

/* ---------- boot ---------- */
async function boot() {
  const bootStatus = $('#bootStatus');
  const setBoot = (t) => { if (bootStatus) bootStatus.textContent = t; };

  cloud = initCloud();
  let session = null;
  if (cloud) {
    setBoot('正在检查登录状态…');
    try { session = await restoreAuth(); } catch (e) { session = null; }
  }

  const cached = readJSON(LAST_SESSION_KEY);
  if (session && session.user) {
    currentSession = session;
    currentUid = session.user.id || null;
    offlineCache = false;
    saveLastSession(session);
    loadStateForCurrentUser();
    ui.guestMergedCount = 0;
    try { await mergeGuestOnLogin(); } catch (e) { /* ignore */ }
    saveStateLocal();
    setBoot('正在准备你的饮食记录…');
  } else if (ui.sessionRestoreFailed && cached && cached.uid) {
    offlineCache = true;
    currentSession = null;
    currentUid = cached.uid;
    loadStateForCurrentUser();
    cloudSync.status = 'offline';
    cloudSync.message = '当前离线，显示本机缓存，联网后恢复同步';
  } else {
    currentSession = null;
    offlineCache = false;
    // 会话被云端清除但本机还留有上次账号的数据：继续显示该账号的本机数据，避免误跳回首次引导
    if (cached && cached.uid) {
      currentUid = cached.uid;
      loadStateForCurrentUser();
      if (!state.onboardingDone) { currentUid = null; loadStateForCurrentUser(); }
    } else {
      currentUid = null;
      loadStateForCurrentUser();
    }
  }

  // 从 App 内点「登录」打开的浏览器落地页：只负责登录并把会话回传给 App
  if (isNativeAuthLanding()) {
    enterNativeAuthLanding();
    const landingBoot = $('#bootScreen');
    if (landingBoot && landingBoot.parentNode) landingBoot.parentNode.removeChild(landingBoot);
    return;
  }

  ui.selectedDate = todayStr();
  ui.addMeal = defaultMealForNow();
  ui.searchQuery = '';
  ui.searchCategory = '全部';
  ui.cal = { context: null, month: `${todayStr().slice(0, 8)}01` };
  ui.composerText = '';
  ui.exerciseDraft = null;
  ui.wizard = null;
  const startView = String(location.hash || '').replace('#', '');
  if (['add', 'trends', 'me'].includes(startView)) ui.view = startView;
  ui.ready = true;
  renderAll();

  const bootEl = $('#bootScreen');
  if (bootEl) {
    bootEl.classList.add('done');
    setTimeout(() => { if (bootEl && bootEl.parentNode) bootEl.parentNode.removeChild(bootEl); }, 480);
  }

  if (currentSession) {
    startPolling();
    if (ui.guestMergedCount > 0) showToast(`已登录，已把本机 ${ui.guestMergedCount} 条记录合并到账号`);
    syncNow();
  } else if (offlineCache) {
    startPolling();
  }

  if (!state.onboardingDone) openWizard('onboarding');
  else if (ui.authError && !isNativeApp()) openLoginSheet('');

  registerServiceWorker();
  setupNativeShell();
}

function startApp() {
  initEvents();
  boot().catch(() => {
    // Last-resort fallback so the app is still usable if something unexpected fails.
    try {
      if (!state) state = defaultState();
      ui.ready = true;
      renderAll();
      const bootEl = $('#bootScreen');
      if (bootEl) bootEl.classList.add('done');
      showToast('启动时遇到问题，已进入离线模式');
    } catch (e) { /* ignore */ }
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startApp);
else startApp();
