/* ============================================================
   3. Main views (chrome, home, add, trends, me) + calendar, wizard, sheets
   ============================================================ */

const NAV_ITEMS = [
  { view: 'home', label: '今日', icon: 'home' },
  { view: 'add', label: '记录', icon: 'plus' },
  { view: 'trends', label: '趋势', icon: 'chart' },
  { view: 'me', label: '我的', icon: 'user' },
];

function greetingForNow() {
  const h = new Date().getHours();
  if (h < 5) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function brandMarkHtml() {
  return `<span class="brand-mark bean">${beanSvg()}</span>`;
}

function renderChrome() {
  if (!state) return;
  const info = syncInfo();
  const meta = goalMeta();
  const sidebar = $('#sidebar');
  if (sidebar) {
    const sideAccount = currentSession
      ? `<div class="side-account-name ${info.key}"><span class="sync-dot"></span>${esc(displayName())}</div>
         <div class="side-account-sub">${esc(syncStatusText())}</div>
         <div class="side-account-actions"><button class="btn btn-lime" data-action="sync-now">立即同步</button><button class="btn btn-outline" data-action="sign-out">退出</button></div>`
      : `<div class="side-account-name ${offlineCache ? 'offline' : ''}"><span class="sync-dot"></span>${offlineCache ? '离线模式' : '仅本机模式'}</div>
         <div class="side-account-sub">${offlineCache ? '显示本机缓存，联网后恢复同步。' : '登录后手机、电脑自动同步，并开启 AI 估算。'}</div>
         <div class="side-account-actions"><button class="btn btn-lime" data-action="open-login">登录 / 注册</button></div>`;
    sidebar.innerHTML = `
      <button class="brand brand-side brand-btn" data-action="nav" data-view="home" aria-label="食刻 · 回到今日">
        ${brandMarkHtml()}
        <span><span class="brand-name">食刻</span><span class="brand-sub">练得认真，吃得明白</span></span>
      </button>
      <nav class="side-nav" aria-label="主导航">
        ${NAV_ITEMS.map((it) => `<button class="side-nav-item ${ui.view === it.view ? 'active' : ''}" data-action="nav" data-view="${it.view}">${icon(it.icon, 20)}<span>${it.label}</span>${it.view === 'add' ? '<span class="side-nav-badge">AI</span>' : ''}</button>`).join('')}
      </nav>
      <div class="side-foot">
        <div class="side-goal">
          <div class="side-goal-title">当前目标</div>
          <div class="side-goal-text">${esc(meta.label)} · ${esc(meta.paceLabel)}${esc(goalDeltaShort(meta))}</div>
          <div class="side-goal-chips"><span>${fmtInt(state.targets.kcal)} kcal</span><span>蛋白 ${fmtG(state.targets.protein)}g</span></div>
        </div>
        <div class="side-account">${sideAccount}</div>
      </div>`;
  }
  const topbar = $('#topbar');
  if (topbar) {
    topbar.innerHTML = `
      <button class="brand brand-btn" data-action="nav" data-view="home" aria-label="食刻 · 回到今日">
        ${brandMarkHtml()}<span class="brand-name">食刻</span>
      </button>
      <div class="topbar-actions">
        <button class="sync-pill ${info.key}" data-action="sync-pill" aria-label="同步状态：${esc(info.label)}"><span class="sync-dot"></span><span>${esc(info.label)}</span></button>
        <button class="avatar-btn" data-action="go-me" aria-label="我的账号">${esc(avatarInitial())}</button>
      </div>`;
    topbar.classList.toggle('scrolled', window.scrollY > 4);
  }
  const bottom = $('#bottomNav');
  if (bottom) {
    bottom.innerHTML = NAV_ITEMS.map((it) => `
      <button class="bnav-item ${it.view === 'add' ? 'nav-add' : ''} ${ui.view === it.view ? 'active' : ''}" data-action="nav" data-view="${it.view}" aria-label="${it.label}" ${ui.view === it.view ? 'aria-current="page"' : ''}>
        <span class="bnav-icon">${icon(it.icon, it.view === 'add' ? 22 : 20)}</span>
        <span>${it.label}</span>
      </button>`).join('');
  }
}

function renderViews() {
  if (!state) return;
  const renderers = { home: renderHome, add: renderAdd, trends: renderTrends, me: renderMe };
  for (const v of ['home', 'add', 'trends', 'me']) {
    const el = document.getElementById(`view-${v}`);
    if (!el) continue;
    if (v === ui.view) el.innerHTML = renderers[v]();
    el.classList.toggle('active', v === ui.view);
  }
}

function renderAll() {
  if (!ui.ready || !state) return;
  const app = $('#app');
  if (app) app.setAttribute('aria-hidden', 'false');
  renderChrome();
  renderViews();
}

/* ============================================================
   Calendar (built-in month picker)
   ============================================================ */
function markedDatesFor(context) {
  const set = new Set();
  if (context === 'weight') {
    state.weights.forEach((w) => { if (!w.deletedAt) set.add(w.date); });
  } else if (context === 'exercise') {
    state.exercises.forEach((x) => { if (!x.deletedAt) set.add(x.date); });
  } else {
    state.entries.forEach((e) => { if (!e.deletedAt) set.add(e.date); });
    state.weights.forEach((w) => { if (!w.deletedAt) set.add(w.date); });
  }
  return set;
}

function monthAdd(monthStr, delta) {
  const parts = String(monthStr || '').split('-').map(Number);
  const d = new Date(parts[0] || new Date().getFullYear(), (parts[1] || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
}

function calendarHTML(opts) {
  const today = todayStr();
  const context = opts.context || 'home';
  const selected = opts.selected || today;
  const month = opts.month || `${selected.slice(0, 8)}01`;
  const max = opts.max || today;
  const marked = opts.marked || new Set();
  const parts = month.split('-').map(Number);
  const y = parts[0], m = parts[1];
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const startWd = (first.getDay() + 6) % 7; // Monday first
  const curMonth = `${today.slice(0, 8)}01`;
  const canNext = month < curMonth;
  const cells = [];
  for (let i = 0; i < startWd; i++) cells.push('<span class="cal-cell cal-empty" aria-hidden="true"></span>');
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${y}-${pad2(m)}-${pad2(day)}`;
    const disabled = date > max;
    const cls = ['cal-cell', 'cal-day'];
    if (date === today) cls.push('today');
    if (date === selected) cls.push('selected');
    if (marked.has(date)) cls.push('marked');
    if (disabled) cls.push('disabled');
    cells.push(`<button type="button" class="${cls.join(' ')}" data-action="cal-pick" data-date="${date}" data-context="${context}" ${disabled ? 'disabled' : ''} aria-label="${formatDateLabel(date)}${marked.has(date) ? '，有记录' : ''}" ${date === selected ? 'aria-current="date"' : ''}><span>${day}</span>${marked.has(date) ? '<i class="cal-dot"></i>' : ''}</button>`);
  }
  return `<div class="cal" data-context="${context}">
    <div class="cal-head">
      <button type="button" class="cal-nav" data-action="cal-prev" data-context="${context}" aria-label="上个月">${icon('chevronLeft', 16)}</button>
      <div class="cal-title">${y}年${m}月</div>
      <button type="button" class="cal-nav" data-action="cal-next" data-context="${context}" aria-label="下个月" ${canNext ? '' : 'disabled'}>${icon('chevronRight', 16)}</button>
    </div>
    <div class="cal-week" aria-hidden="true"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
    <div class="cal-grid">${cells.join('')}</div>
    <div class="cal-foot">
      <span class="cal-legend"><i class="cal-dot"></i>有记录</span>
      <button type="button" class="cal-today-btn" data-action="cal-today" data-context="${context}">回到今天</button>
    </div>
  </div>`;
}

/* ============================================================
   Home
   ============================================================ */
function dateNavHTML() {
  const date = ui.selectedDate, today = todayStr(), isToday = date === today;
  const open = ui.cal && ui.cal.context === 'home';
  return `<div class="date-nav" aria-label="切换日期">
    <button class="date-nav-btn" data-action="date-prev" aria-label="前一天">${icon('chevronLeft', 18)}</button>
    <button type="button" class="date-display" data-action="toggle-calendar" data-context="home" aria-haspopup="dialog" aria-expanded="${open ? 'true' : 'false'}">${icon('calendar', 15)}<span>${isToday ? '今天 · ' + formatShortDate(date) : formatDateLabel(date)}</span></button>
    <button class="date-nav-btn" data-action="date-next" aria-label="后一天" ${isToday ? 'disabled' : ''}>${icon('chevronRight', 18)}</button>
    ${!isToday ? '<button class="today-chip" data-action="date-today">回到今天</button>' : ''}
    ${open ? `<div class="cal-pop" id="homeCalendar" role="dialog" aria-label="选择日期">${calendarHTML({ month: ui.cal.month, selected: date, context: 'home', marked: markedDatesFor('home') })}</div>` : ''}
  </div>`;
}

function ringSvg(pct, over) {
  const r = 34, c = 2 * Math.PI * r;
  const clamped = clamp(pct, 0, 100);
  const dash = (clamped / 100) * c;
  return `<svg viewBox="0 0 88 88" aria-hidden="true">
    <circle cx="44" cy="44" r="${r}" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="7"/>
    <circle cx="44" cy="44" r="${r}" fill="none" stroke="${over ? '#ff9d82' : '#d7f27a'}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 44 44)"/>
  </svg>`;
}

function macroRow(key, label, value, target, unit, featured, helper) {
  const pct = target > 0 ? (value / target) * 100 : 0;
  const width = clamp(pct, 0, 100);
  const diff = round1(value - target);
  const isOver = diff > (unit === 'kcal' ? 1 : 0.05);
  const isDone = !isOver && diff >= -(unit === 'kcal' ? 1 : 0.05);
  let status;
  if (key === 'protein') {
    status = isDone
      ? `<span class="ok">已达标${diff > 0.5 ? ` · 超出 ${fmtG(diff)}g` : ''}</span>`
      : `<span>还差 ${fmtG(-diff)}g</span>`;
  } else if (isOver) {
    status = `<span class="over">超出 ${fmtG(-diff)}${unit === 'kcal' ? ' kcal' : unit}</span>`;
  } else if (isDone) {
    status = '<span class="ok">已达标</span>';
  } else {
    status = `<span>${key === 'kcal' ? '还可摄入' : '还剩'} ${fmtG(-diff)}${unit === 'kcal' ? ' kcal' : unit}</span>`;
  }
  const fillOver = isOver && key !== 'protein';
  return `<div class="macro-row ${featured ? 'featured' : ''}">
    <div class="macro-top">
      <div class="macro-name"><span class="dot dot-${key}"></span>${label}${featured ? '<span class="macro-flag">优先</span>' : ''}</div>
      <div class="macro-right"><span class="macro-nums">${fmtG(value)}<span> / ${fmtG(target)}${unit === 'kcal' ? ' kcal' : unit}</span></span><span class="macro-pct">${Math.round(pct)}%</span></div>
    </div>
    <div class="macro-bar"><div class="macro-fill fill-${key} ${fillOver ? 'over' : ''}" style="width:${width.toFixed(1)}%"></div></div>
    <div class="macro-foot">${status}<span>${helper || ''}</span></div>
  </div>`;
}

function renderHome() {
  const date = ui.selectedDate, today = todayStr(), isToday = date === today;
  const totals = totalsFor(date);
  const t = state.targets;
  const meta = goalMeta();
  const en = energyFor(date);
  const budgetKcal = Math.round(t.kcal + en.exerciseKcal);
  const remKcal = Math.round(budgetKcal - totals.kcal);
  const over = remKcal < 0;
  const kcalPct = budgetKcal > 0 ? (totals.kcal / budgetKcal) * 100 : 0;
  const proteinPct = t.protein > 0 ? (totals.protein / t.protein) * 100 : 0;

  // 今天还能吃 = 目标 + 当日运动消耗 − 已摄入；同时展示当前缺口与计划缺口。
  const plannedGap = Math.round(en.tdee - t.kcal);
  const gapNow = en.gap;
  const gapNowText = `当前${gapNow >= 0 ? '缺口' : '盈余'} ${fmtInt(Math.abs(gapNow))} kcal`;
  const planGapText = Math.abs(plannedGap) <= 20
    ? '维持热量'
    : `${plannedGap > 0 ? '计划缺口' : '计划盈余'} ${fmtInt(Math.abs(plannedGap))} kcal`;
  let heroSub;
  if (over) heroSub = `已摄入 ${fmtInt(totals.kcal)} / 目标 ${fmtInt(budgetKcal)} kcal${en.exerciseKcal ? `（含运动 +${fmtInt(en.exerciseKcal)}）` : ''} · 超出 ${fmtInt(-remKcal)} kcal · ${gapNowText}`;
  else if (totals.count === 0) heroSub = `已摄入 0 / 目标 ${fmtInt(budgetKcal)} kcal · 今日消耗估算 ${fmtInt(en.totalBurn)} kcal · ${planGapText}`;
  else heroSub = `已摄入 ${fmtInt(totals.kcal)} / 目标 ${fmtInt(budgetKcal)} kcal${en.exerciseKcal ? `（含运动 +${fmtInt(en.exerciseKcal)}）` : ''} · ${gapNowText} · ${planGapText}`;

  const hero = `<section class="hero card-dark" aria-label="今日热量概览">
    <div class="hero-top">
      <span class="hero-badge">${icon('flame', 13)} ${esc(meta.badge)}</span>
      <span class="hero-date">${isToday ? '今天' : formatDateLabel(date)}</span>
    </div>
    <div class="hero-main">
      <div class="hero-remaining">
        <div class="hero-label">${over ? '已超出目标' : (isToday ? '今天还能吃' : '当日还可摄入')}</div>
        <div class="hero-number ${over ? 'over' : ''}">${fmtInt(Math.abs(remKcal))}<span>kcal</span></div>
        <div class="hero-sub">${heroSub}</div>
        ${isToday ? `<button type="button" class="hero-craving-btn" data-action="open-craving">${icon('sparkles', 15)} 我想吃 <span>AI 算热量与建议</span></button>` : ''}
      </div>
      <div class="hero-ring" aria-hidden="true">
        ${ringSvg(kcalPct, over)}
        <div class="hero-ring-label"><strong>${Math.min(999, Math.round(kcalPct))}%</strong><span>热量进度</span></div>
      </div>
    </div>
    <div class="hero-foot">
      <div><span>蛋白质</span><strong>${fmtG(totals.protein)} / ${fmtG(t.protein)}g</strong></div>
      <div><span>蛋白达成率</span><strong>${Math.round(proteinPct)}%</strong></div>
      <div><span>添加糖</span><strong>${fmtG(totals.addedSugar)} / ≤${fmtG(t.addedSugar)}g</strong></div>
    </div>
  </section>`;

  const weightNow = Math.max(1, currentWeight());
  const sugarOver = totals.addedSugar > t.addedSugar + 0.05;
  const sugarPct = t.addedSugar > 0 ? (totals.addedSugar / t.addedSugar) * 100 : 0;
  const macros = `<section class="card macro-card" aria-label="营养进度">
    <div class="card-head">
      <div><h2>营养进度</h2><p>蛋白质优先，其余留有余量</p></div>
      <span class="pill pill-lime">蛋白质优先</span>
    </div>
    <div class="macro-list">
      ${macroRow('protein', '蛋白质', totals.protein, t.protein, 'g', true, `约 ${(t.protein / weightNow).toFixed(1)} g/kg`)}
      ${macroRow('kcal', '热量', totals.kcal, budgetKcal, 'kcal', false, en.exerciseKcal ? `目标 ${fmtInt(t.kcal)} + 运动 ${fmtInt(en.exerciseKcal)}` : `目标 ${fmtInt(t.kcal)} kcal`)}
      ${macroRow('fat', '脂肪', totals.fat, t.fat, 'g', false, '建议占热量约 25%')}
      ${macroRow('carbs', '碳水', totals.carbs, t.carbs, 'g', false, '补足剩余热量')}
    </div>
    <div class="sugar-row" title="添加糖包含低糖豆浆等饮品中的糖；水果、牛奶中的天然糖不计入。">
      <span class="sugar-label"><span class="dot dot-sugar"></span>添加糖</span>
      <span class="sugar-val">${fmtG(totals.addedSugar)} / ≤${fmtG(t.addedSugar)}g</span>
      <div class="sugar-track"><div class="sugar-fill ${sugarOver ? 'over' : ''}" style="width:${clamp(sugarPct, 0, 100).toFixed(1)}%"></div></div>
      <span class="sugar-status ${sugarOver ? 'over' : 'ok'}">${sugarOver ? `超出 ${fmtG(totals.addedSugar - t.addedSugar)}g` : '在建议内'}</span>
    </div>
  </section>`;

  const meals = `<div class="meals-col">${MEAL_ORDER.map((m) => renderMealCard(m, date)).join('')}</div>`;
  const coach = renderCoachTip(date, totals);

  return `
    <div class="home-top">${dateNavHTML()}</div>
    <div class="home-grid">
      <div class="home-area-hero">${hero}</div>
      <div class="home-area-macros">${macros}</div>
      <div class="home-area-meals">${meals}</div>
      <div class="home-area-chart">${coach}</div>
    </div>`;
}

function renderEntry(e) {
  const tags = [];
  if (e.source === 'ai') tags.push('<span class="tag tag-ai">AI 估算</span>');
  if (e.source === 'custom') tags.push('<span class="tag tag-custom">自定义</span>');
  if (e.note) tags.push(`<span class="tag" title="${esc(e.note)}">备注</span>`);
  return `<button class="entry" data-action="edit-entry" data-id="${e.id}" aria-label="修改 ${esc(e.name)}">
    <span class="entry-main">
      <span class="entry-name">${esc(e.name)} ${tags.join('')}</span>
      <span class="entry-meta">${esc(portionLabel(e))} · 蛋白 ${fmtG(e.protein)}g · 脂肪 ${fmtG(e.fat)}g · 碳水 ${fmtG(e.carbs)}g</span>
    </span>
    <span class="entry-kcal"><strong>${fmtInt(e.kcal)}</strong><span>kcal</span></span>
    <span class="entry-chev">${icon('chevronRight', 16)}</span>
  </button>`;
}

const MEAL_EMPTY_TEXT = {
  breakfast: '早餐吃了吗？点右上角 ＋ 记录。',
  lunch: '午餐还没记录，点右上角 ＋ 添加。',
  dinner: '晚餐可以用鸡胸、牛肉或鱼收尾，点 ＋ 记录。',
  post: '练后 30–60 分钟内补蛋白，乳清 + 香蕉最省事；点 ＋ 记录。',
  snack: '加餐或零食吃了什么？点右上角 ＋ 记一笔。',
};

function renderMealCard(meal, date) {
  const m = MEALS[meal];
  const list = activeEntries(date, meal);
  const sum = sumEntries(list);
  return `<section class="card meal-card" aria-label="${m.label}">
    <div class="meal-head">
      <div class="meal-title">
        <span class="meal-icon" style="--mc:${m.accent};--mc-soft:${m.soft}">${icon(m.icon, 20)}</span>
        <div><h3>${m.label}</h3><p>${list.length ? `${list.length} 项 · 蛋白 ${fmtG(sum.protein)}g` : '还没记录'}</p></div>
      </div>
      <div class="meal-right">
        <div class="meal-kcal">${fmtInt(sum.kcal)}<span>kcal</span></div>
        <button class="meal-add" data-action="add-for-meal" data-meal="${meal}" aria-label="去记录${m.label}">${icon('plus', 18)}</button>
      </div>
    </div>
    ${list.length ? `<div class="entry-list">${list.map(renderEntry).join('')}</div>` : `<div class="meal-empty">${MEAL_EMPTY_TEXT[meal]}</div>`}
  </section>`;
}

function weekSummary(metric) {
  const series = weekSeries(metric);
  const target = metric === 'kcal' ? state.targets.kcal : state.targets.protein;
  const unit = metric === 'kcal' ? 'kcal' : 'g';
  const recorded = series.filter((d) => d.hasData && d.value > 0);
  if (!recorded.length) return '还没有记录，先从今天开始';
  const avg = recorded.reduce((s, d) => s + d.value, 0) / recorded.length;
  const hit = recorded.filter((d) => {
    const r = d.value / target;
    return metric === 'protein' ? r >= 0.9 : (r >= 0.9 && r <= 1.1);
  }).length;
  return `已记录 ${recorded.length}/7 天 · 平均 ${metric === 'kcal' ? fmtInt(avg) : fmtG(avg)}${unit} · ${hit} 天达标`;
}

function renderWeekChart(metric) {
  const target = metric === 'kcal' ? state.targets.kcal : state.targets.protein;
  const unit = metric === 'kcal' ? 'kcal' : 'g';
  const series = weekSeries(metric);
  const maxVal = Math.max(target * 1.25, ...series.map((d) => d.value), 1);
  const targetPct = clamp((target / maxVal) * 100, 0, 100);
  const today = todayStr();
  const bars = series.map((d) => {
    const ratio = target > 0 ? d.value / target : 0;
    let color = '#b7c8bf', cls = '';
    if (!d.hasData || d.value <= 0) { color = '#e4dfd3'; cls = 'empty'; }
    else if (metric === 'protein') { color = ratio >= 0.9 ? '#2f7a5b' : ratio >= 0.6 ? '#d9a441' : '#a8c6b7'; }
    else { color = ratio > 1.1 ? '#e0603f' : ratio >= 0.9 ? '#2f7a5b' : ratio >= 0.6 ? '#d9a441' : '#a8c6b7'; }
    const h = d.value > 0 ? Math.max(3, Math.min(100, (d.value / maxVal) * 100)) : 0;
    const dt = parseDate(d.date);
    const dayLabel = d.date === today ? '今天' : `${dt.getMonth() + 1}/${dt.getDate()}`;
    const title = `${formatDateLabel(d.date)}：${d.value > 0 ? Math.round(d.value) + unit : '未记录'}`;
    return `<button class="week-col ${d.date === today ? 'today' : ''}" data-action="chart-day" data-date="${d.date}" title="${title}" aria-label="${title}，点击查看当天">
      <span class="week-val">${d.value > 0 ? Math.round(d.value) : '–'}</span>
      <span class="week-bar-area"><span class="week-bar ${cls}" style="height:${h.toFixed(1)}%;--bar:${color}"></span></span>
      <span class="week-day">${dayLabel}</span>
    </button>`;
  }).join('');
  const targetBottom = (21 + targetPct * 1.4).toFixed(1);
  const legend = metric === 'kcal'
    ? '<span class="legend-dot"><i style="background:#2f7a5b"></i>达标 90–110%</span><span class="legend-dot"><i style="background:#d9a441"></i>偏低 60–90%</span><span class="legend-dot"><i style="background:#e0603f"></i>超出 &gt;110%</span>'
    : '<span class="legend-dot"><i style="background:#2f7a5b"></i>达标 ≥90%</span><span class="legend-dot"><i style="background:#d9a441"></i>待补足 60–90%</span><span class="legend-dot"><i style="background:#a8c6b7"></i>偏低 &lt;60%</span>';
  return `<div class="week-chart">
    <div class="week-bars">
      <div class="week-target" style="bottom:${targetBottom}px"><span>目标 ${Math.round(target)}${unit === 'g' ? 'g' : ' kcal'}</span></div>
      ${bars}
    </div>
    <div class="week-legend">${legend}</div>
  </div>`;
}

function renderWeekCard(extraClass = '') {
  const metric = ui.weekMetric === 'protein' ? 'protein' : 'kcal';
  return `<section class="card chart-card ${extraClass}" aria-label="最近 7 天营养达成">
    <div class="card-head">
      <div><h2>最近 7 天摄入达成</h2><p>${weekSummary(metric)}</p></div>
      <div class="seg-control" role="tablist" aria-label="切换指标">
        <button class="${metric === 'kcal' ? 'active' : ''}" data-action="set-week-metric" data-metric="kcal" role="tab" aria-selected="${metric === 'kcal'}">热量</button>
        <button class="${metric === 'protein' ? 'active' : ''}" data-action="set-week-metric" data-metric="protein" role="tab" aria-selected="${metric === 'protein'}">蛋白质</button>
      </div>
    </div>
    ${renderWeekChart(metric)}
  </section>`;
}

function renderCoachTip(date, totals) {
  const t = state.targets;
  const remP = round1(t.protein - totals.protein);
  const remK = Math.round(t.kcal + energyFor(date).exerciseKcal - totals.kcal);
  let p1, p2 = '';
  if (totals.count === 0) {
    p1 = '先记下第一餐，进度会自动算好。常吃的食物可以在「记录」页点一下食物库直接添加。';
  } else if (remK < -150) {
    p1 = `今天热量已超出 ${fmtInt(-remK)} kcal。不用补偿性节食，下一餐正常吃、少油少糖，明天回到节奏就好。`;
  } else if (remP > 0.5) {
    const sug = remP >= 45 ? '1 勺乳清 + 150g 鸡胸（约 70g 蛋白）'
      : remP >= 25 ? '1 勺乳清 + 1 根香蕉（约 26g 蛋白）'
        : remP >= 12 ? '1 杯无糖酸奶 + 1 个鸡蛋（约 12g 蛋白）'
          : '1 个鸡蛋或 1 杯无糖酸奶（约 6g 蛋白）';
    p1 = `蛋白质还差 ${fmtG(remP)}g，可以补：${sug}。`;
  } else {
    p1 = '蛋白质已达标，接下来把蔬菜、饮水和睡眠补足，恢复会更好。';
  }
  if (totals.count > 0) {
    if (remK >= 0 && remK < 250 && remP <= 0.5) p2 = `热量只剩约 ${fmtInt(remK)} kcal，饿的话优先选高蛋白、低油的食物。`;
    else if (remK > 500 && remP > 0.5) p2 = `离热量目标还有 ${fmtInt(remK)} kcal，不用硬凑，按饿感吃到八分饱即可。`;
  }
  return `<section class="coach-card" aria-label="饮食建议">
    <div class="coach-icon">${icon('sparkles', 18)}</div>
    <div><h3>${date === todayStr() ? '今日小建议' : '当日小建议'}</h3><p>${p1}</p>${p2 ? `<p>${p2}</p>` : ''}</div>
  </section>`;
}

/* ============================================================
   Add: composer (text match + AI), meal log, food library
   ============================================================ */
const CN_NUM = { 半: 0.5, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const MEASURE_RE = '个|杯|碗|份|根|片|勺|颗|只|袋|瓶|罐|盒';

function parseComposerText(raw) {
  const s = String(raw || '').trim();
  let amount = null, unit = null, text = s;
  const endRe = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(g|克|ml|毫升|${MEASURE_RE})\\s*$`, 'i');
  const mEnd = s.match(endRe);
  if (mEnd) {
    amount = Number(mEnd[1]);
    unit = mEnd[2].toLowerCase();
    text = s.slice(0, mEnd.index).trim();
  } else {
    const startRe = new RegExp(`^([半一二两三四五六七八九十]+|\\d+(?:\\.\\d+)?)\\s*(${MEASURE_RE})\\s*(.+)$`);
    const mStart = s.match(startRe);
    if (mStart) {
      const numStr = mStart[1];
      const n = /^\d/.test(numStr) ? Number(numStr) : CN_NUM[numStr];
      if (n != null && Number.isFinite(n) && mStart[3]) { amount = n; unit = mStart[2]; text = mStart[3].trim(); }
    }
  }
  return { amount, unit, text: text || s };
}

function foodCoreName(f) {
  return String(f.name || '').replace(/（.*?）/g, '').replace(/\(.*?\)/g, '').trim();
}

function composerMatches(raw) {
  const q = String(raw || '').trim();
  if (!q) return [];
  const cleaned = q.replace(/^(我|今天|早餐|午餐|晚餐|练后|加餐|零食)?(吃了|喝了|吃|喝)?/, '').trim();
  const parsed = parseComposerText(cleaned || q);
  const text = parsed.text.toLowerCase().replace(/^[我吃喝了的有]+/, '').trim();
  if (!text) return [];
  const out = [];
  for (const f of allFoods()) {
    const core = foodCoreName(f).toLowerCase();
    const full = f.name.toLowerCase();
    let score = 0;
    if (text === core || text === full) score = 5;
    else if (text.includes(core)) score = 4;
    else if (core.includes(text) || full.includes(text)) score = 3;
    if (score > 0) out.push({ food: f, score });
  }
  // 用户自己的食物（自定义或修改过的默认食物）优先，其次按匹配度和名称长度
  out.sort((a, b) => b.score - a.score || ((b.food.custom || b.food.edited) ? 1 : 0) - ((a.food.custom || a.food.edited) ? 1 : 0) || a.food.name.length - b.food.name.length);
  return out.slice(0, 4).map(({ food }) => {
    let amount = Number(food.defaultAmount) || Number(food.servingGrams) || 100;
    const unit = food.baseUnit === 'ml' ? 'ml' : 'g';
    if (parsed.amount != null && parsed.amount > 0) {
      const u = parsed.unit || '';
      if (u === 'g' || u === '克' || u === 'ml' || u === '毫升') amount = parsed.amount;
      else amount = parsed.amount * (Number(food.servingGrams) || 100);
      amount = roundAmount(clamp(amount, 1, 5000));
    }
    return { food, amount, unit };
  });
}

function composerMatchHTML() {
  const raw = ui.composerText || '';
  if (!raw.trim()) return '';
  const matches = composerMatches(raw);
  if (!matches.length) return '<span class="match-none">食物库没有直接匹配，点「AI 估算」让 AI 来估</span>';
  return `<span class="match-label">食物库匹配 · 点一下直接加入</span>${matches.map((m) => {
    const n = nutritionFor(m.food.per100, m.amount);
    return `<button type="button" class="match-chip" data-action="composer-pick" data-id="${esc(m.food.id)}" data-amount="${m.amount}"><span>${esc(m.food.name)} <strong>${fmtAmount(m.amount)}${m.unit}</strong></span><em>${fmtInt(n.kcal)} kcal ＋</em></button>`;
  }).join('')}`;
}

function renderComposerMatch() {
  const el = $('#composerMatch');
  if (el) el.innerHTML = composerMatchHTML();
}

function foodRowHTML(f) {
  const catClass = CATEGORY_CLASS[f.category] || 'custom';
  const initial = CATEGORY_INITIAL[f.category] || '食';
  let sub;
  if (f.category === '外卖') {
    const n = nutritionFor(f.per100, f.servingGrams);
    sub = `1${f.servingName}约 ${fmtAmount(f.servingGrams)}g · ${fmtInt(n.kcal)} kcal · 蛋白 ${fmtG(n.protein)}g`;
  } else {
    sub = `每100${f.baseUnit} · ${fmtInt(f.per100.kcal)} kcal · 蛋白 ${fmtG(f.per100.protein)}g · 默认 ${fmtAmount(f.defaultAmount || f.servingGrams)}${f.baseUnit}`;
  }
  let tag = '';
  if (f.custom) tag = '<span class="tag tag-custom">自定义</span>';
  else if (f.edited) tag = '<span class="tag tag-custom">已修改</span>';
  // 所有食物（含默认食物与自定义食物）：整行点击不加入记录，右侧提供「编辑」和「＋ 添加」两个独立按钮
  return `<div class="food-row food-row-custom" data-food-id="${esc(f.id)}">
    <span class="food-avatar cat-${catClass}">${initial}</span>
    <span class="food-info">
      <span class="food-name">${esc(f.name)}${tag}</span>
      <span class="food-sub">${esc(sub)}</span>
    </span>
    <span class="food-actions">
      <button type="button" class="food-edit" data-action="edit-custom-food" data-id="${esc(f.id)}" aria-label="编辑食物 ${esc(f.name)}" title="编辑">${icon('edit', 15)}</button>
      <button type="button" class="food-add" data-action="pick-food" data-id="${esc(f.id)}" aria-label="按默认份量添加 ${esc(f.name)}" title="按默认份量添加 ${fmtAmount(f.defaultAmount || f.servingGrams)}${f.baseUnit}">${icon('plus', 16)}</button>
    </span>
  </div>`;
}

function filteredFoods() {
  const q = ui.searchQuery.trim().toLowerCase();
  const cat = ui.searchCategory;
  return allFoods().filter((f) => {
    if (cat !== '全部' && f.category !== cat) return false;
    if (!q) return true;
    return f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q) || String(f.note || '').toLowerCase().includes(q);
  });
}

function renderFoodRows() {
  const foods = filteredFoods();
  if (foods.length) return foods.map(foodRowHTML).join('');
  const q = ui.searchQuery.trim();
  if (!q && ui.searchCategory === '自定义') {
    return `<div class="empty-state"><div class="empty-icon">${icon('edit', 20)}</div><strong>还没有自定义食物</strong><span>把常吃的私房菜或固定品牌产品加进来，下次就能直接搜索。</span><button class="btn btn-small btn-dark" data-action="open-custom-food">${icon('plus', 14)} 新建自定义食物</button></div>`;
  }
  return `<div class="empty-state"><div class="empty-icon">${icon('search', 20)}</div><strong>没找到「${esc(q || ui.searchCategory)}」</strong><span>试试更短的关键词，或者把它加为自定义食物。</span><button class="btn btn-small btn-dark" data-action="open-custom-food" data-name="${esc(q)}">${icon('plus', 14)} 自定义这个食物</button></div>`;
}

function renderFoodSection() {
  const chips = $('#catChips');
  if (chips) {
    chips.innerHTML = CATEGORIES.map((c) => `<button class="cat-chip ${ui.searchCategory === c ? 'active' : ''}" data-action="set-category" data-category="${c}" aria-pressed="${ui.searchCategory === c}">${c}</button>`).join('');
  }
  const list = $('#foodList');
  if (list) list.innerHTML = renderFoodRows();
  const clear = $('.search-clear');
  if (clear) clear.classList.toggle('hidden', !ui.searchQuery);
}

function renderFoodListOnly() {
  const list = $('#foodList');
  if (list) list.innerHTML = renderFoodRows();
  const clear = $('.search-clear');
  if (clear) clear.classList.toggle('hidden', !ui.searchQuery);
}

function renderAddedCard(meal, date) {
  const list = activeEntries(date, meal);
  const sum = sumEntries(list);
  const m = MEALS[meal];
  return `<section class="card added-card" aria-label="${m.label}已记录">
    <div class="added-head">
      <div><h3>${m.label}已记录</h3><p>${list.length ? `${list.length} 项 · 蛋白 ${fmtG(sum.protein)}g · 点条目可改份量或删除` : '还没有记录，在下方食物库点一下就能加上，或在上面输入 / 拍照。'}</p></div>
      <strong class="added-kcal">${fmtInt(sum.kcal)}<span>kcal</span></strong>
    </div>
    ${list.length ? `<div class="added-list">${list.map((e) => `<button class="added-chip" data-action="edit-entry" data-id="${e.id}" aria-label="修改 ${esc(e.name)}"><span class="added-chip-name">${esc(e.name)}</span><em>${fmtInt(e.kcal)} kcal</em>${icon('chevronRight', 12)}</button>`).join('')}</div>` : ''}
  </section>`;
}

function renderAdd() {
  const date = ui.selectedDate, today = todayStr(), isToday = date === today;
  const totals = totalsFor(date);
  const meal = MEALS[ui.addMeal] ? ui.addMeal : 'lunch';
  const limit = Number(state.settings.aiDailyLimit) || AI_DEFAULT_LIMIT;
  const remaining = aiRemaining();
  const aiDisabled = remaining <= 0;
  const dots = limit <= 12 ? `<span class="quota-dots" aria-hidden="true">${Array.from({ length: limit }, (_, i) => `<i class="quota-dot ${i < remaining ? 'left' : ''}"></i>`).join('')}</span>` : '';
  let aiHint;
  if (aiDisabled) aiHint = '今日 AI 次数已用完，明天再来；先用食物库记录。';
  else if (!currentSession) aiHint = '登录后可用 AI 估算（文字 / 拍照），首次登录会自动合并本机记录；不登录也能用食物库记录。';
  else aiHint = `AI 结果为估算值，保存前可在确认卡里修改；识别到自定义食物时会默认优先采用。文字与拍照共用每日 ${limit} 次。`;
  const calOpen = ui.cal && ui.cal.context === 'add';

  const composer = `<section class="composer card-dark" aria-label="记录框">
    <div class="composer-head">
      <div>
        <span class="ai-pill">${icon('sparkles', 13)} 记录框 · AI 估算</span>
        <h2>${esc(MEALS[meal].label)}吃了什么？</h2>
      </div>
      <div class="composer-quota">剩余 <strong>${remaining}</strong>/${limit} 次 ${dots}</div>
    </div>
    <form data-form="composer" id="composerForm" class="composer-box" autocomplete="off" novalidate>
      <textarea id="composerInput" name="text" rows="2" maxlength="200" placeholder="例如：两个鸡蛋、一杯豆浆、一根香蕉；也可以写 鸡胸 150g" aria-label="输入你吃了什么">${esc(ui.composerText || '')}</textarea>
      <div class="composer-match" id="composerMatch">${composerMatchHTML()}</div>
      <div class="composer-actions">
        <button type="submit" class="btn btn-lime composer-ai">${icon('sparkles', 18)} AI 估算</button>
        <button type="button" class="btn btn-ghost-light composer-cam" data-action="ai-camera">${icon('camera', 18)} 拍照</button>
        <button type="button" class="btn btn-ghost-light composer-cam composer-cam-icon" data-action="ai-album" aria-label="从相册选图" title="从相册选图">${icon('image', 18)}</button>
      </div>
    </form>
    <div class="ai-note">${aiHint}</div>
  </section>`;

  return `
    <div class="add-context card-soft">
      <div class="context-line">
        <button type="button" class="context-date" data-action="toggle-calendar" data-context="add" aria-haspopup="dialog" aria-expanded="${calOpen ? 'true' : 'false'}">${icon('calendar', 15)}<span>记录到 <strong>${isToday ? '今天' : formatDateLabel(date)}</strong></span>${icon('chevronRight', 12)}</button>
        <span class="context-totals">已摄入 ${fmtInt(totals.kcal)} kcal · 蛋白 ${fmtG(totals.protein)}g</span>
      </div>
      ${calOpen ? `<div class="cal-pop cal-pop-inline" id="addCalendar" role="dialog" aria-label="选择记录日期">${calendarHTML({ month: ui.cal.month, selected: date, context: 'add', marked: markedDatesFor('add') })}</div>` : ''}
      <div class="context-meal-label">食物 / 拍照记录到</div>
      <div class="meal-seg" role="tablist" aria-label="选择餐次">
        ${MEAL_ORDER.map((k) => `<button class="${k === meal ? 'active' : ''}" data-action="set-add-meal" data-meal="${k}" role="tab" aria-selected="${k === meal}">${MEALS[k].label}</button>`).join('')}
      </div>
    </div>
    ${composer}
    ${renderAddedCard(meal, date)}
    <section class="add-foods" id="addFoods" aria-label="食物库">
      <div class="section-head"><div><h2>食物库</h2><p>点一下按默认份量加入${MEALS[meal].label}，记完在上方改份量</p></div><button class="btn btn-small btn-outline" data-action="open-custom-food">${icon('plus', 14)} 自定义食物</button></div>
      <div class="search-box">${icon('search', 18)}<input id="foodSearchInput" type="search" placeholder="搜鸡胸、豆浆、外卖…" value="${esc(ui.searchQuery)}" autocomplete="off" enterkeyhint="search" aria-label="搜索食物"><button class="search-clear ${ui.searchQuery ? '' : 'hidden'}" data-action="clear-search" aria-label="清空搜索">${icon('x', 15)}</button></div>
      <div class="cat-chips" id="catChips" role="group" aria-label="食物分类">
        ${CATEGORIES.map((c) => `<button class="cat-chip ${ui.searchCategory === c ? 'active' : ''}" data-action="set-category" data-category="${c}" aria-pressed="${ui.searchCategory === c}">${c}</button>`).join('')}
      </div>
      <div class="food-list" id="foodList">${renderFoodRows()}</div>
    </section>`;
}

/* ============================================================
   Trends
   ============================================================ */
function lineChartSvg(points, opts) {
  if (!points || !points.length) {
    return `<div class="line-empty"><div class="empty-icon">${icon(opts.emptyIcon || 'chart', 20)}</div><span>${esc(opts.emptyText || '暂无数据')}</span></div>`;
  }
  const W = 360, H = 190, L = 40, R = 16, T = 20, B = 30;
  const plotW = W - L - R, plotH = H - T - B;
  const values = points.map((p) => p.value);
  let min = Math.min(...values), max = Math.max(...values);
  const pad = min === max ? (opts.unit === 'kg' ? 1 : 2) : (max - min) * 0.24;
  min -= pad; max += pad;
  const xAt = (i) => points.length === 1 ? L + plotW / 2 : L + (plotW * i) / (points.length - 1);
  const yAt = (v) => T + plotH * (1 - (v - min) / (max - min));
  const color = opts.color || '#2f7a5b';
  const gid = `grad_${opts.id || 'line'}`;
  const linePath = points.map((p, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)} ${yAt(p.value).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${xAt(points.length - 1).toFixed(1)} ${T + plotH} L${xAt(0).toFixed(1)} ${T + plotH} Z`;
  const ticks = [max, (max + min) / 2, min];
  const grid = ticks.map((v) => {
    const y = yAt(v).toFixed(1);
    return `<line x1="${L}" y1="${y}" x2="${W - R}" y2="${y}" stroke="rgba(24,37,31,.08)" stroke-width="1" stroke-dasharray="${v === min ? '0' : '3 4'}"/>
      <text x="${L - 7}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#7b857c">${fmtG(v)}</text>`;
  }).join('');
  const xIdx = points.length <= 4 ? points.map((_, i) => i) : Array.from(new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]));
  const xLabels = xIdx.map((i) => {
    const d = parseDate(points[i].date);
    return `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9.5" fill="#7b857c">${d.getMonth() + 1}/${d.getDate()}</text>`;
  }).join('');
  const dots = points.length <= 16 ? points.map((p, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(p.value).toFixed(1)}" r="3" fill="#fffdf8" stroke="${color}" stroke-width="2"><title>${formatDateLabel(p.date)}：${fmtG(p.value)}${opts.unit}</title></circle>`).join('') : '';
  const last = points[points.length - 1];
  const lx = xAt(points.length - 1), ly = yAt(last.value);
  const labelX = clamp(lx, L + 34, W - R - 24);
  const labelY = Math.max(T - 4, ly - 12);
  const lastLabel = `<text x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${color}">${fmtG(last.value)}${opts.unit}</text>
    <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5.5" fill="${color}" stroke="#fffdf8" stroke-width="2.5"/>`;
  return `<div class="line-chart">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.ariaLabel || '趋势图')}">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.22"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${grid}
      <path d="${areaPath}" fill="url(#${gid})"/>
      <path d="${linePath}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
      ${lastLabel}
      ${xLabels}
    </svg>
  </div>`;
}

function energyBarsHTML() {
  const end = todayStr();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(end, -i);
    const en = energyFor(date);
    days.push({
      date, intake: en.intake, bmr: en.bmr, activity: en.dailyActivity, ex: en.exerciseKcal,
      base: en.baseBurn, burn: en.totalBurn, gap: en.gap, hasIntake: en.hasIntake, exCount: en.exerciseCount,
    });
  }
  const maxVal = Math.max(1, ...days.map((d) => Math.max(d.intake, d.burn)));
  const bars = days.map((d) => {
    const hi = Math.max(2, (d.intake / maxVal) * 100);
    const hb = Math.max(2, (d.burn / maxVal) * 100);
    const dt = parseDate(d.date);
    const label = d.date === end ? '今天' : `${dt.getMonth() + 1}/${dt.getDate()}`;
    const gapText = d.hasIntake ? (d.gap >= 0 ? `缺口 ${fmtInt(d.gap)}` : `盈余 ${fmtInt(-d.gap)}`) : '未记录饮食';
    const title = `${formatDateLabel(d.date)}：摄入 ${fmtInt(d.intake)} kcal；消耗估算 ${fmtInt(d.burn)} kcal = 基础代谢 ${fmtInt(d.bmr)} + 日常活动 ${fmtInt(d.activity)} + 运动消耗 ${fmtInt(d.ex)}${d.ex > 0 ? `（${d.exCount} 项运动记录）` : '（未记录运动）'}；${gapText}`;
    const stack = [
      d.ex > 0 ? `<i class="eb-seg eb-ex" style="flex:${d.ex} 0 0"></i>` : '',
      `<i class="eb-seg eb-activity" style="flex:${Math.max(0, d.activity)} 0 0"></i>`,
      `<i class="eb-seg eb-bmr" style="flex:${Math.max(0, d.bmr)} 0 0"></i>`,
    ].join('');
    return `<div class="eb-col ${d.date === end ? 'today' : ''}" title="${title}" aria-label="${title}">
      <div class="eb-bars">
        <span class="eb-bar eb-in ${d.intake > 0 ? '' : 'zero'}" style="height:${d.hasIntake ? hi.toFixed(1) : 2}%"></span>
        <span class="eb-bar eb-out eb-stack" style="height:${hb.toFixed(1)}%">${stack}</span>
      </div>
      <span class="eb-day">${label}</span>
    </div>`;
  }).join('');
  return `<div class="eb-chart">
    <div class="eb-cols">${bars}</div>
    <div class="week-legend eb-legend">
      <span class="legend-dot"><i style="background:#2f7a5b"></i>摄入</span>
      <span class="legend-dot"><i style="background:#e2a43b"></i>基础代谢<em>估算</em></span>
      <span class="legend-dot"><i style="background:#f0c674"></i>日常活动<em>估算</em></span>
      <span class="legend-dot"><i style="background:#e0603f"></i>运动消耗<em>记录</em></span>
      <span class="legend-dot"><i style="background:#e4dfd3"></i>未记录</span>
    </div>
  </div>`;
}

function renderEnergyCard() {
  const today = todayStr();
  const en = energyFor(today);
  const plan = currentPlan();
  const recorded = [];
  for (let i = 0; i < 7; i++) {
    const e = energyFor(addDays(today, -i));
    if (e.hasIntake) recorded.push(e);
  }
  const avgGap = recorded.length ? Math.round(recorded.reduce((s, d) => s + d.gap, 0) / recorded.length) : null;
  const avgText = avgGap == null ? '记录饮食后显示最近 7 天平均缺口'
    : (avgGap >= 0 ? `最近 7 天平均缺口 ${fmtInt(avgGap)} kcal/天` : `最近 7 天平均盈余 ${fmtInt(-avgGap)} kcal/天`);
  const gapOver = en.gap < 0;
  const gapLabel = !en.hasIntake ? '今日缺口' : (gapOver ? '今日预计盈余' : '今日预计缺口');
  const gapValue = en.hasIntake ? Math.abs(en.gap) : 0;
  const hasEx = en.exerciseKcal > 0;
  const base = en.baseBurn;
  return `<section class="card energy-card" aria-label="热量收支">
    <div class="card-head">
      <div><h2>热量收支</h2><p>${avgText}</p></div>
      <span class="pill pill-amber">估算</span>
    </div>
    <div class="energy-stats">
      <div class="energy-stat"><span>今日摄入</span><strong>${fmtInt(en.intake)}<em>kcal</em></strong></div>
      <div class="energy-stat burn" title="今日消耗 = 基础估算 ${fmtInt(base)} + 运动消耗 ${fmtInt(en.exerciseKcal)} kcal">
        <span>今日消耗</span>
        <strong>${fmtInt(en.totalBurn)}<em>kcal</em></strong>
        <i class="stat-flag ${hasEx ? 'has-ex' : ''}">${hasEx ? '含运动' : '不含运动'}</i>
      </div>
      <div class="energy-stat gap ${gapOver ? 'over' : ''}"><span>${gapLabel}</span><strong>${en.hasIntake ? fmtInt(gapValue) : '—'}${en.hasIntake ? '<em>kcal</em>' : ''}</strong></div>
    </div>
    <div class="energy-parts" aria-label="今日消耗构成">
      <div class="energy-part-head"><span>今日消耗构成</span><em>基础估算${hasEx ? ' + 运动记录' : '，不含运动'}</em></div>
      <div class="energy-part">
        <i class="ep-dot bmr"></i>
        <div class="ep-copy"><strong>基础代谢</strong><span><em class="ep-tag">估算</em>静息消耗，不含运动</span></div>
        <div class="ep-val">${fmtInt(en.bmr)}<small>kcal</small></div>
      </div>
      <div class="energy-part">
        <i class="ep-dot activity"></i>
        <div class="ep-copy"><strong>日常活动</strong><span><em class="ep-tag">估算</em>基础代谢 × ${esc(plan.activity.factor)} 的差额</span></div>
        <div class="ep-val">${fmtInt(en.dailyActivity)}<small>kcal</small></div>
      </div>
      <div class="energy-part ${hasEx ? 'on' : ''}">
        <i class="ep-dot ex"></i>
        <div class="ep-copy"><strong>运动消耗</strong><span><em class="ep-tag ex ${hasEx ? '' : 'muted'}">${hasEx ? '已记录' : '未记录'}</em>${hasEx ? `今日 ${en.exerciseCount} 项 · ${en.exerciseMinutes} 分钟` : '今日未记录运动，按 0 计入'}</span></div>
        <div class="ep-val">${fmtInt(en.exerciseKcal)}<small>kcal</small></div>
      </div>
      <div class="energy-sum">
        <span>今日消耗 = 基础估算 + 运动消耗</span>
        <strong>${fmtInt(base)} + ${fmtInt(en.exerciseKcal)} = ${fmtInt(en.totalBurn)}<small>kcal</small></strong>
      </div>
    </div>
    ${energyBarsHTML()}
    <p class="energy-note">基础估算 = 基础代谢（Mifflin-St Jeor 估算）+ 日常活动（活动系数 ${esc(plan.activity.factor)}，${esc(plan.activity.label)}），不含运动；今日消耗 = 基础估算 + 当天已记录的运动消耗；缺口 = 今日消耗 − 今日摄入。数值为估算，仅供参考。</p>
  </section>`;
}

function renderExerciseCard() {
  const today = todayStr();
  const week = exerciseWeekSummary();
  const recent = activeExercises().slice(0, 6);
  const rows = recent.map((x) => {
    const t = EXERCISE_TYPES.find((k) => k.id === x.type) || EXERCISE_TYPES[EXERCISE_TYPES.length - 1];
    return `<div class="ex-row">
      <span class="ex-icon">${icon(t.icon, 16)}</span>
      <div class="ex-info"><strong>${esc(x.name)}</strong><span>${x.date === today ? '今天' : formatShortDate(x.date)} · ${x.minutes} 分钟 · ${INTENSITIES[x.intensity] || '中等'}</span></div>
      <span class="ex-kcal">${fmtInt(x.kcal)}<em>kcal</em></span>
      <button type="button" class="icon-btn subtle" data-action="exercise-delete" data-id="${x.id}" aria-label="删除 ${esc(x.name)} 记录">${icon('trash', 15)}</button>
    </div>`;
  }).join('');
  return `<section class="card exercise-card" aria-label="运动消耗">
    <div class="card-head">
      <div><h2>运动消耗</h2><p>${week.count ? `近 7 天 ${week.count} 次 · ${week.minutes} 分钟 · 约 ${fmtInt(week.kcal)} kcal` : '记录力量或有氧运动，热量消耗会更准'}</p></div>
      <button type="button" class="btn btn-small btn-lime" data-action="open-exercise">${icon('plus', 14)} 记录运动</button>
    </div>
    ${rows ? `<div class="ex-list">${rows}</div>` : '<div class="ex-empty">还没有运动记录。练完点右上角「记录运动」，会按运动类型、时长和强度估算消耗。</div>'}
  </section>`;
}

function trendsInsight() {
  const kcalSeries = weekSeries('kcal');
  const proteinSeries = weekSeries('protein');
  const recordedKcal = kcalSeries.filter((d) => d.hasData && d.value > 0);
  const recordedProtein = proteinSeries.filter((d) => d.hasData && d.value > 0);
  const w = weightStats(), waist = waistStats();
  const lines = [];
  if (!recordedKcal.length) {
    lines.push('开始记录后，这里会根据最近 7 天给出节奏建议。');
  } else {
    const avg = recordedKcal.reduce((s, d) => s + d.value, 0) / recordedKcal.length;
    const proteinHit = recordedProtein.filter((d) => d.value >= state.targets.protein * 0.9).length;
    const kcalHit = recordedKcal.filter((d) => d.value >= state.targets.kcal * 0.9 && d.value <= state.targets.kcal * 1.1).length;
    lines.push(`最近 7 天记录了 ${recordedKcal.length} 天，平均摄入 ${fmtInt(avg)} kcal；蛋白质达标 ${proteinHit}/${recordedProtein.length} 天，热量落在目标 ±10% 的有 ${kcalHit} 天。`);
    lines.push(kcalHit >= 4 ? '整体节奏比较稳，继续保持。' : '不用追求每天都精准，先把周平均拉回目标区间。');
  }
  if (w.count >= 2 && w.weeks >= 0.5) {
    const r = w.rate;
    let verdict;
    if (r < -0.9) verdict = '掉得偏快，注意蛋白质和恢复，避免掉肌肉。';
    else if (r < -0.7) verdict = '略快于目标，留意训练状态和饥饿感。';
    else if (r <= -0.3) verdict = '接近 -0.4~-0.7 kg/周 的目标节奏。';
    else if (r < 0.1) verdict = '变化偏慢，可以再核对一下饮食记录是否完整。';
    else verdict = '体重在上升；如果在增肌期可接受，否则需要检查热量缺口。';
    lines.push(`体重从 ${fmtG(w.first)} kg 到 ${fmtG(w.last)} kg，约 ${r > 0 ? '+' : ''}${fmtG(r)} kg/周：${verdict}`);
  }
  if (waist.count >= 2) {
    lines.push(`腰围从 ${fmtG(waist.first)} cm 到 ${fmtG(waist.last)} cm${waist.days >= 7 ? `，约 ${waist.rate > 0 ? '+' : ''}${fmtG(waist.rate)} cm/周（参考：每 2 周约 -1 cm）` : ''}。`);
  }
  return `<section class="coach-card" aria-label="阶段节奏总结">
    <div class="coach-icon">${icon('target', 18)}</div>
    <div><h3>这段时间的节奏</h3>${lines.map((l) => `<p>${l}</p>`).join('')}</div>
  </section>`;
}

function renderTrends() {
  const w = weightStats(), waist = waistStats();
  const latestW = currentWeight();
  const meta = goalMeta();
  const weightSub = w.count > 1
    ? `较起始 ${w.delta > 0 ? '+' : ''}${fmtG(w.delta)} kg${w.weeks >= 0.5 ? ` · 约 ${w.rate > 0 ? '+' : ''}${fmtG(w.rate)} kg/周` : ''}`
    : '这是起点，每周固定时间称重，趋势会更有参考价值';
  const waistSub = waist.count
    ? `腰围 ${fmtG(waist.last)} cm${waist.count > 1 ? ` · 较首次 ${waist.delta > 0 ? '+' : ''}${fmtG(waist.delta)} cm` : ''}`
    : '腰围还没有记录。每 2 周量一次，参考节奏约 -1 cm。';
  const weightDeltaCls = w.delta < 0 ? 'down' : (w.delta > 0 ? 'up' : '');
  const weightDeltaText = w.count >= 2 ? `${w.delta > 0 ? '+' : ''}${fmtG(w.delta)} kg` : '等待更多记录';
  const waistDeltaCls = waist.delta == null ? '' : (waist.delta < 0 ? 'down' : (waist.delta > 0 ? 'up' : ''));
  const waistDeltaText = waist.count >= 2 ? `${waist.delta > 0 ? '+' : ''}${fmtG(waist.delta)} cm` : (waist.count === 1 ? '已记录 1 次' : '未记录');
  return `
    <section class="checkin-card card-dark" aria-label="身体数据打卡">
      <div class="checkin-copy">
        <span class="hero-badge">${icon('scale', 13)} 每周打卡</span>
        <h2>${fmtG(latestW)}<span>kg</span></h2>
        <p>${weightSub} · ${waistSub}</p>
      </div>
      <div class="checkin-actions">
        <button class="btn btn-lime" data-action="open-weight">${icon('scale', 18)} 记录体重</button>
        <button class="btn btn-ghost-light" data-action="open-exercise">${icon('dumbbell', 18)} 记录运动</button>
      </div>
    </section>
    <div class="trends-grid">
      ${renderEnergyCard()}
      ${renderExerciseCard()}
      <section class="card chart-card" aria-label="体重趋势">
        <div class="card-head">
          <div><h2>体重趋势</h2><p>${w.count > 1 ? `共 ${w.count} 个记录点 · 起始 ${fmtG(w.first)} kg` : '记录两次以上，就能看到趋势'}</p></div>
          <span class="delta-chip ${weightDeltaCls}">${weightDeltaText}</span>
        </div>
        ${lineChartSvg(w.points.map((p) => ({ date: p.date, value: p.weight })), { id: 'weight', unit: 'kg', color: '#2f7a5b', emptyIcon: 'scale', emptyText: '记录两次以上，就能看到体重趋势', ariaLabel: '体重趋势图' })}
      </section>
      <section class="card chart-card" aria-label="腰围趋势">
        <div class="card-head">
          <div><h2>腰围趋势</h2><p>${waist.count ? `共 ${waist.count} 次记录${waist.count > 1 ? ` · 起始 ${fmtG(waist.first)} cm` : ''}` : '每 2 周量一次，关注腹部脂肪变化'}</p></div>
          <span class="delta-chip ${waistDeltaCls}">${waistDeltaText}</span>
        </div>
        ${lineChartSvg(waist.points.map((p) => ({ date: p.date, value: p.waist })), { id: 'waist', unit: 'cm', color: '#7654a0', emptyIcon: 'ruler', emptyText: '记录腰围后生成趋势，参考节奏约每 2 周 -1cm', ariaLabel: '腰围趋势图' })}
      </section>
    </div>
    ${renderWeekCard('trends-full')}
    ${trendsInsight()}
  `;
}

/* ============================================================
   Me
   ============================================================ */
function rangeTextFor(key) {
  if (key === 'protein') return '建议 150–165 g（约 1.9–2.1 g/kg）';
  if (key === 'addedSugar') return '≤25 g/天，含糖饮料每周 ≤1–2 份';
  const [a, b] = TARGET_RANGES[key];
  return `建议 ${a}–${b} ${TARGET_UNITS[key]}`;
}

function planTagText(plan) {
  const meta = goalMeta();
  const d = plan.actualDelta;
  if (d < 0) return `${meta.paceLabel}缺口 ${-d} kcal/天`;
  if (d > 0) return `${meta.paceLabel}盈余 ${d} kcal/天`;
  return '维持热量';
}

function planWeeklyText(plan) {
  const wk = plan.weeklyKg;
  if (!wk) return '体重预计保持稳定';
  return `预计体重约 ${wk > 0 ? '+' : ''}${fmtG(wk)} kg/周`;
}

function goalRangeHint(key, plan) {
  if (key === 'protein') return `约 ${(plan.protein / plan.weight).toFixed(1)} g/kg · 优先吃够`;
  if (key === 'kcal') return `基础代谢 ${fmtInt(plan.bmr)} · 日常消耗 ${fmtInt(plan.tdee)} kcal`;
  if (key === 'fat') return '约 25% 热量，不低于 0.7 g/kg';
  if (key === 'carbs') return '补足剩余热量';
  return '≤25 g/天，含糖饮料每周 ≤1–2 份';
}

function planSummaryText(plan) {
  const p = PACES[plan.pace];
  const d = Math.abs(plan.actualDelta);
  const wk = plan.weeklyKg;
  const wkText = wk === 0 ? '体重预计保持稳定' : `预计体重约 ${wk > 0 ? '+' : ''}${fmtG(wk)} kg/周`;
  if (plan.goal === 'maintain') return `按「保持 · ${p.label}」方案，吃到日常消耗（约 ${fmtInt(plan.tdee)} kcal/天），${wkText}。蛋白质吃够、训练照常即可。`;
  if (plan.goal === 'bulk') return `按「增肌 · ${p.label}」方案，每天比日常消耗多吃约 ${d} kcal，${wkText}。配合规律力量训练，增肌效率更高。`;
  if (plan.goal === 'cut') return `按「减脂 · ${p.label}」方案，每天比日常消耗少吃约 ${d} kcal，${wkText}。蛋白质优先吃够，配合力量训练尽量保住肌肉。`;
  return `按「减脂增肌 · ${p.label}」方案，每天比日常消耗少吃约 ${d} kcal，${wkText}。蛋白质优先吃够，配合力量训练同步减脂增肌。`;
}

function remindersCardHTML() {
  if (!isNativeApp()) return '';
  const list = reminderSettings();
  return `<section class="me-card card" aria-label="手机提醒">
    <div class="card-head"><h2>手机提醒</h2><span class="pill pill-lime">本地通知</span></div>
    <p class="reminder-note">到点由手机本地提醒，不消耗网络和 AI 次数。点通知可直接进入对应页面。</p>
    <div class="reminder-list">
      ${list.map((r) => `<div class="reminder-row">
        <label class="reminder-toggle">
          <input type="checkbox" data-reminder-role="toggle" data-key="${r.key}" ${r.enabled ? 'checked' : ''} aria-label="开启${r.label}">
          <span class="reminder-switch" aria-hidden="true"></span>
          <span class="reminder-label">${r.label}</span>
        </label>
        <input class="reminder-time" type="time" step="300" value="${r.time}" data-reminder-role="time" data-key="${r.key}" aria-label="${r.label}时间" ${r.enabled ? '' : 'disabled'}>
      </div>`).join('')}
    </div>
    <p class="me-note reminder-tip">首次开启会请求通知权限；安卓部分机型还需要在系统设置里允许「食刻」的通知与后台运行，提醒才会准时。</p>
  </section>`;
}

function renderMe() {
  const meta = goalMeta();
  const plan = currentPlan();
  const name = displayName();
  const w = currentWeight();
  const height = Number(state.profile.height) || 178;
  const bmi = height > 0 ? w / Math.pow(height / 100, 2) : 0;
  const waist = currentWaist();
  const info = syncInfo();
  const standalone = isStandalone();
  const entryCount = state.entries.filter((e) => !e.deletedAt).length;
  const weightCount = state.weights.filter((x) => !x.deletedAt).length;
  const customCount = state.customFoods.filter((f) => !f.deletedAt).length;
  const exerciseCount = state.exercises.filter((x) => !x.deletedAt).length;
  const limit = Number(state.settings.aiDailyLimit) || AI_DEFAULT_LIMIT;
  const used = aiUsageToday();
  const remaining = aiRemaining();
  const pct = limit > 0 ? (used / limit) * 100 : 0;
  const act = activityMeta();
  const sexLabel = state.profile.sex === 'female' ? '女' : '男';
  const accountCopy = currentSession
    ? `<strong>已登录${currentSession.user ? ' · ' + esc(displayName()) : ''}</strong><span>${esc(syncStatusText())}</span>`
    : `<strong>${offlineCache ? '离线模式' : '仅本机模式'}</strong><span>${offlineCache ? '显示本机缓存，联网后恢复同步。' : '登录后手机、电脑自动同步，并开启 AI 估算。'}</span>`;
  const accountActions = currentSession
    ? (ui.sessionExpired
        ? `<button class="btn btn-small btn-lime" data-action="reauth">${icon('login', 14)} 重新登录</button><button class="btn btn-small btn-ghost-light" data-action="sign-out">${icon('logout', 14)} 退出</button>`
        : `<button class="btn btn-small btn-lime" data-action="sync-now">${icon('sync', 14)} 立即同步</button><button class="btn btn-small btn-ghost-light" data-action="sign-out">${icon('logout', 14)} 退出</button>`)
    : `<button class="btn btn-small btn-lime" data-action="open-login">${icon('login', 14)} 登录 / 注册</button>`;
  return `
    <div class="me-grid">
      <section class="profile-card card-dark" aria-label="个人资料">
        <div class="profile-top">
          <div class="profile-avatar">${esc(avatarInitial())}</div>
          <div class="profile-info">
            <h2>${esc(name)}<button type="button" class="profile-name-edit" data-action="open-nickname" aria-label="修改昵称" title="修改昵称">${icon('edit', 13)}</button></h2>
            <p>${esc(meta.badge)} · ${esc(act.label)}</p>
            <div class="profile-tags"><span class="profile-tag">${esc(planTagText(plan))}</span><span class="profile-tag">蛋白 ${fmtG(state.targets.protein)}g</span></div>
          </div>
        </div>
        <div class="profile-metrics">
          <div><span>身高</span><strong>${fmtG(height)}</strong><em>cm</em></div>
          <div><span>体重</span><strong>${fmtG(w)}</strong><em>kg</em></div>
          <div><span>BMI</span><strong>${bmi.toFixed(1)}</strong><em>${bmi >= 24 ? '偏高' : (bmi < 18.5 ? '偏低' : '正常')}</em></div>
          <div><span>腰围</span><strong>${waist != null ? fmtG(waist) : '—'}</strong><em>${waist != null ? 'cm' : '未记录'}</em></div>
        </div>
        <div class="account-strip">
          <div class="account-icon">${icon(currentSession ? 'cloud' : (offlineCache ? 'cloudOff' : 'login'), 18)}</div>
          <div class="account-copy">${accountCopy}</div>
          <div class="account-actions">${accountActions}</div>
        </div>
      </section>

      <section class="me-card card" aria-label="每日目标">
        <div class="card-head">
          <h2>每日目标</h2>
          <div class="head-actions">
            <button class="btn btn-xs btn-dark" data-action="open-goal-wizard">${icon('target', 13)} 重新设置目标</button>
            <button class="btn btn-xs btn-outline" data-action="open-settings">${icon('edit', 13)} 手动微调</button>
          </div>
        </div>
        <div class="goal-now">
          <div class="goal-now-main"><span class="goal-badge">${icon('flame', 13)} ${esc(meta.badge)}</span><strong>${esc(meta.label)} · ${esc(meta.paceLabel)}</strong></div>
          <p>${esc(planTagText(plan))} · ${esc(planWeeklyText(plan))}；基础代谢约 ${fmtInt(plan.bmr)} kcal，日常消耗约 ${fmtInt(plan.tdee)} kcal。</p>
        </div>
        <div class="goal-list">
          ${['protein', 'kcal', 'fat', 'carbs', 'addedSugar'].map((key) => `
            <div class="goal-item">
              <div class="goal-name"><span class="dot dot-${key === 'addedSugar' ? 'sugar' : key}"></span><div>${TARGET_LABELS[key]}<small>${goalRangeHint(key, plan)}</small></div></div>
              <div class="goal-val">${key === 'addedSugar' ? '≤ ' : ''}${fmtG(state.targets[key])}<span>${TARGET_UNITS[key]}</span></div>
            </div>`).join('')}
        </div>
        <p class="me-note">目标由「性别、年龄、身高、体重、训练频率 + 目标」按 Mifflin-St Jeor 公式自动计算；可点「重新设置目标」按新目标重算，或「手动微调」单独改某一项。</p>
      </section>

      <section class="me-card card" aria-label="AI 拍照估算">
        <div class="card-head"><h2>AI 估算</h2><span class="pill pill-lime">每日上限 ${limit} 次</span></div>
        <div class="quota-meter"><div class="quota-meter-track"><div class="quota-meter-fill" style="width:${clamp(pct, 0, 100).toFixed(1)}%"></div></div><strong>今日剩余 ${remaining} 次</strong></div>
        <div class="info-row"><span>今日已用</span><strong>${used} 次</strong></div>
        <div class="info-row"><span>使用方式</span><strong>文字 / 拍照 / 食物名称估算</strong></div>
        <div class="info-row"><span>识图模型</span><strong>自动选择可用模型</strong></div>
        <div class="info-row"><span>图片处理</span><strong>本机压缩至 1024px · JPEG 0.7</strong></div>
        <p class="me-note">文字和拍照共用每日次数。常吃的食物可以先用食物库或自定义食物记好；AI 估算遇到已自定义的食物会默认优先采用你的数值，没有对应的也可以把 AI 结果保存为自定义食物。识别结果为估算值，保存前请核对份量；应用不保存任何模型密钥。</p>
        <div class="me-actions"><button class="btn btn-small btn-outline btn-block" data-action="open-settings">调整每日上限</button></div>
      </section>

      <section class="me-card card" aria-label="身体数据">
        <div class="card-head"><h2>身体数据</h2><button class="btn btn-small btn-outline" data-action="open-profile">${icon('edit', 14)} 编辑</button></div>
        <div class="info-row"><span>性别 / 年龄</span><strong>${sexLabel} · ${state.profile.age} 岁</strong></div>
        <div class="info-row"><span>身高</span><strong>${fmtG(height)} cm</strong></div>
        <div class="info-row"><span>训练频率</span><strong>${esc(act.label)}</strong></div>
        <div class="info-row"><span>起始体重</span><strong>${fmtG(state.profile.startWeight)} kg（${formatDateLabel(state.profile.startDate)}）</strong></div>
        <div class="info-row"><span>当前体重</span><strong>${fmtG(w)} kg</strong></div>
        <div class="info-row"><span>最近腰围</span><strong>${waist != null ? fmtG(waist) + ' cm' : '未记录'}</strong></div>
        <p class="me-note">参考节奏：体重每周 -0.4~0.7 kg；腰围每 2 周约 -1 cm。体重会受水分、盐分和训练影响，看 2–4 周趋势更可靠。</p>
      </section>

      ${remindersCardHTML()}

      <section class="me-card card" aria-label="数据与备份">
        <div class="card-head"><h2>数据与备份</h2><span class="pill ${info.key === 'synced' ? 'pill-forest' : 'pill-muted'}">${esc(info.label)}</span></div>
        <div class="info-row"><span>饮食记录</span><strong>${entryCount} 条</strong></div>
        <div class="info-row"><span>体重 / 腰围记录</span><strong>${weightCount} 条</strong></div>
        <div class="info-row"><span>运动记录</span><strong>${exerciseCount} 条</strong></div>
        <div class="info-row"><span>自定义食物</span><strong>${customCount} 个</strong></div>
        <p class="me-note">记录优先保存在本机，登录后自动同步到云端。导出文件包含饮食记录、运动、体重腰围、自定义食物与目标；导入会与现有数据合并，同一条记录以更新时间较新的为准。</p>
        <div class="me-actions">
          <button class="btn btn-small btn-dark" data-action="export-data">${icon('download', 15)} 导出 JSON 备份</button>
          <button class="btn btn-small btn-outline" data-action="import-data">${icon('upload', 15)} 导入备份</button>
        </div>
      </section>

      ${isNativeApp() ? '' : `<section class="me-card card" aria-label="安装应用">
        <div class="card-head"><h2>安装到手机 / 电脑</h2><span class="install-state ${standalone ? '' : 'pending'}">${standalone ? icon('check', 14) + ' 已安装' : '可安装'}</span></div>
        <p class="me-note" style="border-top:0;padding-top:0;margin-top:0">安装后可从主屏幕或桌面直接打开，支持离线记录；联网后自动同步到你的账号。${standalone ? '你当前已经在应用模式下运行。' : ''}</p>
        <div class="me-actions"><button class="btn btn-small btn-dark btn-block" data-action="install-app">${icon('install', 16)} ${standalone ? '查看安装说明' : '安装食刻'}</button></div>
      </section>`}
    </div>
    <p class="footnote">营养与热量为常见食物的估算值，仅供参考，不构成医疗或营养处方建议。<br>如有慢性病、代谢疾病或特殊健康状况，请咨询医生或注册营养师。</p>`;
}

function isStandalone() {
  try {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  } catch (e) { return false; }
}

/* ============================================================
   First-run wizard / goal re-setup
   ============================================================ */
function wizardLoginHTML() {
  if (currentSession) {
    return `<div class="wizard-login is-on">
      <span class="wizard-login-icon">${icon('check', 16)}</span>
      <div class="wizard-login-copy">
        <strong>已登录 · ${esc(displayName())}</strong>
        <span>完成设置后，记录会自动同步到账号，并可使用 AI 估算。</span>
      </div>
    </div>`;
  }
  return `<div class="wizard-login">
    <span class="wizard-login-icon">${icon('cloud', 17)}</span>
    <div class="wizard-login-copy">
      <strong>已有账号？登录后自动同步</strong>
      <span>手机和电脑共用一份记录，并开启 AI 估算；也可以先完成设置，稍后在「我的」里登录。</span>
    </div>
    <button type="button" class="btn btn-outline btn-small wizard-login-btn" data-action="wizard-login">${icon('login', 15)} 登录</button>
  </div>`;
}

function wizardStep1HTML(d, mode) {
  return `<p class="eyebrow">第 1 步 / 共 3 步</p>
    <h2 class="wizard-h">先认识一下你</h2>
    <p class="wizard-sub">用性别、年龄、身高、体重估算基础代谢，之后随时可以在「我的」里修改。</p>
    <div class="wizard-card card">
      <div class="form-field"><label>性别</label>
        <div class="unit-switch wizard-sex" role="group" aria-label="性别">
          <button type="button" data-action="wizard-sex" data-value="male" class="${d.sex === 'male' ? 'active' : ''}">男</button>
          <button type="button" data-action="wizard-sex" data-value="female" class="${d.sex === 'female' ? 'active' : ''}">女</button>
        </div>
      </div>
      <div class="form-grid wizard-grid">
        <div class="form-field"><label for="wzAge">年龄</label><input id="wzAge" type="number" inputmode="numeric" min="14" max="90" step="1" value="${d.age}"><small>14–90 岁</small></div>
        <div class="form-field"><label for="wzHeight">身高 (cm)</label><input id="wzHeight" type="number" inputmode="decimal" min="120" max="230" step="0.5" value="${fmtG(d.height)}"><small>120–230 cm</small></div>
        <div class="form-field span-2"><label for="wzWeight">体重 (kg)</label><input id="wzWeight" type="number" inputmode="decimal" min="30" max="300" step="0.1" value="${fmtG(d.weight)}"><small>用于估算基础代谢、每日消耗和蛋白质需求</small></div>
      </div>
      <p class="field-error hidden" id="wizardError"></p>
    </div>
    ${mode === 'onboarding' ? wizardLoginHTML() : ''}`;
}

function wizardStep2HTML(d) {
  return `<p class="eyebrow">第 2 步 / 共 3 步</p>
    <h2 class="wizard-h">训练频率和目标</h2>
    <p class="wizard-sub">训练频率决定日常消耗系数；目标决定热量是缺口、盈余还是维持。</p>
    <div class="wizard-card card">
      <span class="field-label">每周训练频率</span>
      <div class="option-list">
        ${ACTIVITY_ORDER.map((k) => `<button type="button" class="option-item ${d.activity === k ? 'active' : ''}" data-action="wizard-activity" data-value="${k}"><span class="option-radio"></span><span class="option-copy"><strong>${ACTIVITY_LEVELS[k].label}</strong><small>${ACTIVITY_LEVELS[k].desc} · 活动系数 ${ACTIVITY_LEVELS[k].factor}</small></span></button>`).join('')}
      </div>
      <span class="field-label">你的目标</span>
      <div class="option-grid">
        ${GOAL_ORDER.map((k) => `<button type="button" class="option-item ${d.goal === k ? 'active' : ''}" data-action="wizard-goal" data-value="${k}"><span class="option-radio"></span><span class="option-copy"><strong>${GOALS[k].label}</strong><small>${GOALS[k].desc}</small></span></button>`).join('')}
      </div>
    </div>`;
}

function wizardStep3HTML(d) {
  const plan = planFor({ ...state.profile, sex: d.sex, age: d.age, height: d.height, activity: d.activity }, d.goal, d.pace, d.weight);
  return `<p class="eyebrow">第 3 步 / 共 3 步</p>
    <h2 class="wizard-h">选择节奏，确认方案</h2>
    <p class="wizard-sub">已按「${esc(GOALS[d.goal].label)}」和你的身高体重、训练频率算好每日目标。</p>
    <div class="wizard-card card">
      <span class="field-label">节奏</span>
      <div class="option-grid">
        ${['gentle', 'standard'].map((pk) => {
          const delta = GOAL_DELTAS[d.goal][pk];
          const dt = delta < 0 ? `每天 ${delta} kcal` : delta > 0 ? `每天 +${delta} kcal` : '维持热量';
          return `<button type="button" class="option-item ${d.pace === pk ? 'active' : ''}" data-action="wizard-pace" data-value="${pk}"><span class="option-radio"></span><span class="option-copy"><strong>${PACES[pk].label}</strong><small>${PACES[pk].desc} · ${dt}</small></span></button>`;
        }).join('')}
      </div>
      <div class="plan-preview">
        <div class="plan-kcal"><span>每日目标</span><strong>${fmtInt(plan.kcal)}<em>kcal</em></strong><small>基础代谢约 ${fmtInt(plan.bmr)} · 日常消耗约 ${fmtInt(plan.tdee)} kcal</small></div>
        <div class="plan-macros">
          <div class="featured"><span>蛋白质</span><strong>${fmtG(plan.protein)}g</strong><em>${(plan.protein / plan.weight).toFixed(1)} g/kg</em></div>
          <div><span>脂肪</span><strong>${fmtG(plan.fat)}g</strong><em>约 25% 热量</em></div>
          <div><span>碳水</span><strong>${fmtG(plan.carbs)}g</strong><em>补足剩余热量</em></div>
          <div><span>添加糖</span><strong>≤${fmtG(plan.addedSugar)}g</strong><em>含糖饮料每周 ≤1–2 份</em></div>
        </div>
        <p class="plan-text">${esc(planSummaryText(plan))}</p>
      </div>
      <p class="field-error hidden" id="wizardError"></p>
    </div>`;
}

function renderWizard() {
  const root = $('#wizardRoot');
  if (!root || !ui.wizard) return;
  const w = ui.wizard;
  const step = w.step;
  const isEdit = w.mode === 'edit';
  let body;
  if (step === 1) body = wizardStep1HTML(w.data, w.mode);
  else if (step === 2) body = wizardStep2HTML(w.data);
  else body = wizardStep3HTML(w.data);
  root.innerHTML = `<div class="wizard-shell">
    <div class="wizard-top">
      <div class="wizard-brand">${brandMarkHtml()}<span class="wizard-brand-name">食刻</span><span class="wizard-mode">${isEdit ? '重新设置目标' : '首次设置'}</span></div>
      ${isEdit ? `<button type="button" class="sheet-close" data-action="wizard-close" aria-label="关闭">${icon('x', 18)}</button>` : ''}
    </div>
    <div class="wizard-progress" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
    <div class="wizard-body">${body}</div>
    <div class="wizard-foot">
      ${step > 1 ? `<button type="button" class="btn btn-outline wizard-back" data-action="wizard-prev">上一步</button>` : ''}
      <button type="button" class="btn btn-lime wizard-next" data-action="wizard-next">${step === 3 ? (isEdit ? '保存新目标' : '开始使用') : '下一步'}</button>
    </div>
  </div>`;
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
}

/* ============================================================
   Exercise sheet
   ============================================================ */
function exerciseSheetHTML() {
  const d = ui.exerciseDraft;
  const today = todayStr();
  const dateLabel = d.date === today ? '今天' : formatDateLabel(d.date);
  const kcal = exerciseKcalFor(d.type, d.intensity, d.minutes, currentWeight());
  const t = EXERCISE_TYPES.find((x) => x.id === d.type) || EXERCISE_TYPES[0];
  const calOpen = ui.cal && ui.cal.context === 'exercise';
  return `<div class="sheet-head">
      <div><p class="eyebrow">运动消耗</p><h2>记录运动</h2><p>按运动类型、时长和强度估算消耗（MET × 体重 × 时长）。</p></div>
      <button type="button" class="sheet-close" data-action="close-sheet" aria-label="关闭">${icon('x', 18)}</button>
    </div>
    <form data-form="exercise" novalidate>
      <input type="hidden" id="exDate" name="date" value="${d.date}">
      <button type="button" class="input date-btn" id="exDateBtn" data-action="toggle-calendar" data-context="exercise" aria-expanded="${calOpen ? 'true' : 'false'}">${icon('calendar', 15)}<span id="exDateLabel">${dateLabel}</span>${icon('chevronRight', 12)}</button>
      <div id="exerciseCalendar" class="cal-inline ${calOpen ? '' : 'hidden'}">${calOpen ? calendarHTML({ month: ui.cal.month, selected: d.date, context: 'exercise', marked: markedDatesFor('exercise') }) : ''}</div>
      <span class="field-label">运动类型</span>
      <div class="ex-type-grid" role="group" aria-label="运动类型">
        ${EXERCISE_TYPES.map((x) => `<button type="button" class="ex-type ${d.type === x.id ? 'active' : ''}" data-action="ex-type" data-type="${x.id}">${icon(x.icon, 18)}<span>${x.name}</span></button>`).join('')}
      </div>
      <div class="form-grid" style="margin-top:14px">
        <div class="form-field"><label for="exMinutes">时长 (分钟)</label><input id="exMinutes" name="minutes" type="number" inputmode="numeric" min="1" max="600" step="5" value="${d.minutes}"></div>
        <div class="form-field"><label>强度</label>
          <div class="unit-switch ex-int" role="group" aria-label="强度">
            ${INTENSITY_ORDER.map((k) => `<button type="button" data-action="ex-intensity" data-intensity="${k}" class="${d.intensity === k ? 'active' : ''}">${INTENSITIES[k]}</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="quick-amounts">${[20, 30, 45, 60].map((m) => `<button type="button" class="quick-amount ${d.minutes === m ? 'active' : ''}" data-action="ex-minutes" data-minutes="${m}">${m} 分钟</button>`).join('')}</div>
      <div class="ex-preview" aria-live="polite">
        <div><span>预计消耗</span><strong><span id="exKcal">${fmtInt(kcal)}</span><em>kcal</em></strong></div>
        <p id="exPreviewText">${esc(t.name)} · ${d.minutes} 分钟 · ${INTENSITIES[d.intensity]} · 按当前体重 ${fmtG(currentWeight())} kg 估算</p>
      </div>
      <div class="form-field" style="margin-top:12px"><label for="exNote">备注（可选）</label><input id="exNote" name="note" type="text" maxlength="40" value="${esc(d.note || '')}" placeholder="如 练腿、户外跑"></div>
      <p class="field-error hidden" id="exError"></p>
      <div class="sheet-actions">
        <button type="submit" class="btn btn-lime btn-block">保存运动记录</button>
      </div>
    </form>`;
}
