/* ============================================================
   2. App state, local persistence, cloud sync, auth, AI
   ============================================================ */

let state = null;
let cloud = null;
let currentSession = null;
let currentUid = null;
let offlineCache = false;
let authBusy = false;
let syncPromise = null;
let syncQueued = false;
let syncTimer = null;
let lastPullAt = 0;
let pollTimer = null;
const cloudSync = { status: 'guest', lastSyncedAt: 0, message: '' };

const ui = {
  ready: false,
  view: 'home',
  selectedDate: todayStr(),
  addMeal: defaultMealForNow(),
  searchQuery: '',
  searchCategory: '全部',
  weekMetric: 'kcal',
  sheetType: null,
  sheetLocked: false,
  lastFocus: null,
  ai: null,
  aiRunId: 0,
  portion: null,
  authError: '',
  loginBusy: false,
  loginReason: '',
  installPrompt: null,
  guestMergedCount: 0,
  customDraft: null,
  customAi: null,
  customAiRunId: 0,
  customSugarAi: null,
  customSugarAiRunId: 0,
  cal: { context: null, month: '' },
  composerText: '',
  exerciseDraft: null,
  wizard: null,
  nativeAuthPending: false,
  loginForm: null,
  sessionExpired: false,
  craving: null,
  cravingRunId: 0,
  nicknamePrompted: false,
};

/* ---------- native app shell (Capacitor) ---------- */
function isNativeApp() {
  try {
    const c = window.Capacitor;
    return !!(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform());
  } catch (e) { return false; }
}

function nativePlugin(name) {
  try {
    const c = window.Capacitor;
    return (c && c.Plugins && c.Plugins[name]) || null;
  } catch (e) { return null; }
}

function cloudSessionStorageKey() {
  return 'workbuddy-cloud.session.' + PUBLIC_CONFIG.publishableKey;
}

const REMINDER_STORAGE_KEY = 'shike-reminders-v1';
const REMINDER_DEFS = Object.freeze([
  { key: 'breakfast', id: 4301, label: '早餐提醒', defaultTime: '08:00', title: '早餐时间', body: '该吃早餐啦，记一笔开启今天的节奏。' },
  { key: 'lunch', id: 4302, label: '午餐提醒', defaultTime: '12:00', title: '午餐时间', body: '午饭吃了什么？花 10 秒记一下吧。' },
  { key: 'dinner', id: 4303, label: '晚餐提醒', defaultTime: '18:30', title: '晚餐时间', body: '晚餐别忘了补足蛋白质，吃完顺手记一笔。' },
  { key: 'weight', id: 4304, label: '记录体重', defaultTime: '07:30', title: '称体重时间', body: '早上空腹称重最准，记一下体重和腰围。' },
]);

function isValidTimeStr(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

function reminderSettings() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(REMINDER_STORAGE_KEY) || 'null'); } catch (e) { stored = null; }
  const map = {};
  if (Array.isArray(stored)) {
    for (const item of stored) {
      if (item && typeof item.key === 'string') map[item.key] = item;
    }
  }
  return REMINDER_DEFS.map((def) => {
    const saved = map[def.key] || {};
    return {
      ...def,
      enabled: !!saved.enabled,
      time: isValidTimeStr(saved.time) ? saved.time : def.defaultTime,
    };
  });
}

function saveReminderSettings(list) {
  const out = list.map((r) => ({ key: r.key, enabled: !!r.enabled, time: isValidTimeStr(r.time) ? r.time : '08:00' }));
  try { localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(out)); } catch (e) { /* ignore */ }
  return out;
}

function defaultMealForNow() {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 14) return 'lunch';
  if (h < 17) return 'snack';
  if (h < 21) return 'dinner';
  return 'post';
}

/* ---------- state shape & normalization ---------- */
function defaultState() {
  const now = Date.now();
  return {
    version: APP_VERSION,
    profile: { name: '', sex: 'male', age: 28, height: 178, startWeight: 79, startDate: todayStr(), activity: 'moderate' },
    goal: { type: 'recomp', pace: 'gentle' },
    targets: { kcal: 2300, protein: 160, fat: 70, carbs: 240, addedSugar: 25 },
    settings: { aiDailyLimit: AI_DEFAULT_LIMIT },
    entries: [],
    customFoods: [],
    foodOverrides: [],
    weights: [],
    exercises: [],
    aiUsage: { date: todayStr(), count: 0 },
    onboardingDone: false,
    onboardingAt: 0,
    profileUpdatedAt: 0,
    targetsUpdatedAt: 0,
    settingsUpdatedAt: 0,
    goalUpdatedAt: 0,
    meta: { clientId: newId('c'), createdAt: new Date(now).toISOString() },
  };
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id) return null;
  const amount = num(raw.amount, 0, 0, 100000);
  if (amount <= 0) return null;
  const p = raw.per100 && typeof raw.per100 === 'object' ? raw.per100 : {};
  const per100 = {
    kcal: num(p.kcal, amount > 0 ? num(raw.kcal, 0) * 100 / amount : 0, 0, 20000),
    protein: num(p.protein, amount > 0 ? num(raw.protein, 0) * 100 / amount : 0, 0, 1000),
    fat: num(p.fat, amount > 0 ? num(raw.fat, 0) * 100 / amount : 0, 0, 1000),
    carbs: num(p.carbs, amount > 0 ? num(raw.carbs, 0) * 100 / amount : 0, 0, 2000),
    addedSugar: num(p.addedSugar, amount > 0 ? num(raw.addedSugar, 0) * 100 / amount : 0, 0, 1000),
  };
  const n = nutritionFor(per100, amount);
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString();
  const source = ['combo', 'food', 'custom', 'ai', 'manual'].includes(raw.source) ? raw.source : 'food';
  return {
    id,
    date: isValidDateStr(raw.date) ? raw.date : todayStr(),
    meal: MEALS[raw.meal] ? raw.meal : 'lunch',
    name: String(raw.name || '未命名食物').trim().slice(0, 40) || '未命名食物',
    foodId: raw.foodId ? String(raw.foodId) : null,
    amount,
    unit: raw.unit === 'ml' ? 'ml' : 'g',
    servingName: String(raw.servingName || '份').trim().slice(0, 4) || '份',
    servingGrams: num(raw.servingGrams, 100, 1, 100000),
    per100: {
      kcal: round2(per100.kcal), protein: round2(per100.protein), fat: round2(per100.fat),
      carbs: round2(per100.carbs), addedSugar: round2(per100.addedSugar),
    },
    kcal: n.kcal, protein: n.protein, fat: n.fat, carbs: n.carbs, addedSugar: n.addedSugar,
    source,
    confidence: raw.confidence == null ? null : clamp(num(raw.confidence, 0, 0, 1), 0, 1),
    note: String(raw.note || '').slice(0, 200),
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : createdAt,
    deletedAt: typeof raw.deletedAt === 'string' && raw.deletedAt ? raw.deletedAt : null,
  };
}

function normalizeCustomFood(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const name = String(raw.name || '').trim().slice(0, 24);
  if (!id || !name) return null;
  const p = raw.per100 && typeof raw.per100 === 'object' ? raw.per100 : {};
  const servingGrams = num(raw.servingGrams, 100, 1, 5000);
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString();
  /* per100.carbs = total carbohydrate (INCLUDES added sugar); per100.addedSugar = the added-sugar subset.
     They are stored separately and never added together when calculating totals, so sugar is not double counted. */
  const carbs = num(p.carbs, 0, 0, 100);
  return {
    id,
    name,
    category: '自定义',
    baseUnit: raw.baseUnit === 'ml' ? 'ml' : 'g',
    servingName: String(raw.servingName || '份').trim().slice(0, 4) || '份',
    servingGrams,
    defaultAmount: servingGrams,
    per100: {
      kcal: num(p.kcal, 0, 0, 900), protein: num(p.protein, 0, 0, 100), fat: num(p.fat, 0, 0, 100),
      carbs,
      addedSugar: Math.min(num(p.addedSugar, 0, 0, 100), carbs),
    },
    custom: true,
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : createdAt,
    deletedAt: typeof raw.deletedAt === 'string' && raw.deletedAt ? raw.deletedAt : null,
  };
}

/* User edits to a built-in FOODS item. Stored separately from customFoods so the
   built-in keeps its original category / id; soft-deleted when reset to default. */
function normalizeFoodOverride(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const base = FOODS.find((f) => f.id === id);
  if (!base) return null;
  const p = raw.per100 && typeof raw.per100 === 'object' ? raw.per100 : {};
  const servingGrams = num(raw.servingGrams, base.servingGrams, 1, 5000);
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString();
  const carbs = num(p.carbs, base.per100.carbs, 0, 100);
  return {
    id,
    name: String(raw.name || '').trim().slice(0, 24) || base.name,
    baseUnit: raw.baseUnit === 'ml' ? 'ml' : raw.baseUnit === 'g' ? 'g' : (base.baseUnit === 'ml' ? 'ml' : 'g'),
    servingName: String(raw.servingName || base.servingName || '份').trim().slice(0, 4) || base.servingName || '份',
    servingGrams,
    defaultAmount: num(raw.defaultAmount, base.defaultAmount || servingGrams, 1, 5000),
    per100: {
      kcal: num(p.kcal, base.per100.kcal, 0, 900),
      protein: num(p.protein, base.per100.protein, 0, 100),
      fat: num(p.fat, base.per100.fat, 0, 100),
      carbs,
      addedSugar: Math.min(num(p.addedSugar, base.per100.addedSugar, 0, 100), carbs),
    },
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : createdAt,
    deletedAt: typeof raw.deletedAt === 'string' && raw.deletedAt ? raw.deletedAt : null,
  };
}

function foodOverrideFor(id) {
  if (!state || !Array.isArray(state.foodOverrides)) return null;
  return state.foodOverrides.find((o) => o.id === id && !o.deletedAt) || null;
}

function applyFoodOverride(base, o) {
  if (!base || !o) return base;
  return {
    ...base,
    name: o.name,
    baseUnit: o.baseUnit === 'ml' ? 'ml' : 'g',
    servingName: o.servingName,
    servingGrams: o.servingGrams,
    defaultAmount: o.defaultAmount || o.servingGrams,
    per100: { ...o.per100 },
    edited: true,
  };
}

function normalizeWeight(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id || !isValidDateStr(raw.date)) return null;
  const weight = num(raw.weight, 0, 0, 500);
  if (weight <= 0) return null;
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString();
  return {
    id,
    date: raw.date,
    weight: round1(weight),
    waist: raw.waist == null || raw.waist === '' ? null : round1(num(raw.waist, 0, 0, 300)),
    note: String(raw.note || '').slice(0, 80),
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : createdAt,
    deletedAt: typeof raw.deletedAt === 'string' && raw.deletedAt ? raw.deletedAt : null,
  };
}

function normalizeExercise(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id) return null;
  const type = EXERCISE_TYPES.find((t) => t.id === raw.type) || EXERCISE_TYPES[EXERCISE_TYPES.length - 1];
  const minutes = Math.round(num(raw.minutes, 0, 1, 600));
  if (minutes <= 0) return null;
  const intensity = INTENSITIES[raw.intensity] ? raw.intensity : 'moderate';
  const met = num(raw.met, type.mets[intensity], 1, 25);
  const kcal = Math.round(num(raw.kcal, 0, 0, 6000));
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString();
  return {
    id,
    date: isValidDateStr(raw.date) ? raw.date : todayStr(),
    type: type.id,
    name: String(raw.name || type.name).trim().slice(0, 20) || type.name,
    minutes,
    intensity,
    met: round1(met),
    kcal,
    note: String(raw.note || '').slice(0, 60),
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : createdAt,
    deletedAt: typeof raw.deletedAt === 'string' && raw.deletedAt ? raw.deletedAt : null,
  };
}

function dedupeWeights(list) {
  const byDate = new Map();
  for (const w of list) {
    if (!w || !w.date) continue;
    const cur = byDate.get(w.date);
    if (!cur) { byDate.set(w.date, w); continue; }
    const wu = timeValue(w.updatedAt), cu = timeValue(cur.updatedAt);
    if (wu > cu || (wu === cu && String(w.id) > String(cur.id))) byDate.set(w.date, w);
  }
  return Array.from(byDate.values()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

function normalizeState(raw) {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
  const t = raw.targets && typeof raw.targets === 'object' ? raw.targets : {};
  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const meta = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  d.profile = {
    name: sanitizeNickname(p.name),
    sex: p.sex === 'female' ? 'female' : 'male',
    age: Math.round(num(p.age, 28, 14, 90)),
    height: num(p.height, 178, 120, 230),
    startWeight: num(p.startWeight, 79, 30, 300),
    startDate: isValidDateStr(p.startDate) ? p.startDate : todayStr(),
    activity: ACTIVITY_LEVELS[p.activity] ? p.activity : 'moderate',
  };
  const g = raw.goal && typeof raw.goal === 'object' ? raw.goal : {};
  d.goal = {
    type: GOALS[g.type] ? g.type : 'recomp',
    pace: PACES[g.pace] ? g.pace : 'gentle',
  };
  d.targets = {
    kcal: num(t.kcal, 2300, 1200, 5000),
    protein: num(t.protein, 160, 60, 300),
    fat: num(t.fat, 70, 30, 200),
    carbs: num(t.carbs, 240, 50, 600),
    addedSugar: num(t.addedSugar, 25, 0, 100),
  };
  d.settings = { aiDailyLimit: clampInt(s.aiDailyLimit == null ? AI_DEFAULT_LIMIT : s.aiDailyLimit, 1, 20) };
  d.entries = Array.isArray(raw.entries) ? raw.entries.map(normalizeEntry).filter(Boolean) : [];
  d.customFoods = Array.isArray(raw.customFoods) ? raw.customFoods.map(normalizeCustomFood).filter(Boolean) : [];
  d.foodOverrides = Array.isArray(raw.foodOverrides) ? raw.foodOverrides.map(normalizeFoodOverride).filter(Boolean) : [];
  d.weights = Array.isArray(raw.weights) ? dedupeWeights(raw.weights.map(normalizeWeight).filter(Boolean)) : [];
  d.exercises = Array.isArray(raw.exercises) ? raw.exercises.map(normalizeExercise).filter(Boolean) : [];
  d.onboardingDone = !!raw.onboardingDone;
  d.onboardingAt = num(raw.onboardingAt, 0, 0, 1e16);
  d.goalUpdatedAt = num(raw.goalUpdatedAt, 0, 0, 1e16);
  const au = raw.aiUsage && typeof raw.aiUsage === 'object' ? raw.aiUsage : null;
  d.aiUsage = au ? { date: isValidDateStr(au.date) ? au.date : todayStr(), count: clampInt(au.count, 0, 999) } : { date: todayStr(), count: 0 };
  d.profileUpdatedAt = num(raw.profileUpdatedAt, 0, 0, 1e16);
  d.targetsUpdatedAt = num(raw.targetsUpdatedAt, 0, 0, 1e16);
  d.settingsUpdatedAt = num(raw.settingsUpdatedAt, 0, 0, 1e16);
  d.meta = {
    clientId: String(meta.clientId || d.meta.clientId),
    createdAt: typeof meta.createdAt === 'string' && meta.createdAt ? meta.createdAt : d.meta.createdAt,
  };
  return d;
}

/* ---------- merging (local + cloud + import) ---------- */
/* Records store updatedAt as ISO strings, while profile/targets use numeric timestamps.
   Normalize both forms so "newer wins" works for edits and soft deletes across devices. */
function timeValue(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string' && v) {
    const t = Date.parse(v);
    if (Number.isFinite(t)) return t;
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function mergeById(a, b) {
  const map = new Map();
  for (const item of [...(a || []), ...(b || [])]) {
    if (!item || !item.id) continue;
    const cur = map.get(item.id);
    if (!cur) { map.set(item.id, item); continue; }
    const iu = timeValue(item.updatedAt), cu = timeValue(cur.updatedAt);
    if (iu > cu) { map.set(item.id, item); continue; }
    if (iu === cu) {
      const aJson = JSON.stringify(item), cJson = JSON.stringify(cur);
      if (aJson > cJson) map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort((x, y) => String(x.id).localeCompare(String(y.id)));
}

function pickNewer(localVal, localTs, remoteVal, remoteTs) {
  if ((Number(remoteTs) || 0) > (Number(localTs) || 0)) return { value: remoteVal, ts: Number(remoteTs) || 0 };
  return { value: localVal, ts: Number(localTs) || 0 };
}

function mergeStates(localRaw, remoteRaw) {
  const l = normalizeState(localRaw);
  const r = normalizeState(remoteRaw);
  const out = defaultState();
  const prof = pickNewer(l.profile, l.profileUpdatedAt, r.profile, r.profileUpdatedAt);
  const targ = pickNewer(l.targets, l.targetsUpdatedAt, r.targets, r.targetsUpdatedAt);
  const sett = pickNewer(l.settings, l.settingsUpdatedAt, r.settings, r.settingsUpdatedAt);
  out.profile = { ...prof.value };
  out.targets = { ...targ.value };
  out.settings = { ...sett.value };
  out.profileUpdatedAt = prof.ts;
  out.targetsUpdatedAt = targ.ts;
  out.settingsUpdatedAt = sett.ts;
  const goalPick = pickNewer(l.goal, l.goalUpdatedAt, r.goal, r.goalUpdatedAt);
  out.goal = { ...goalPick.value };
  out.goalUpdatedAt = goalPick.ts;
  out.onboardingDone = l.onboardingDone || r.onboardingDone;
  out.onboardingAt = Math.max(Number(l.onboardingAt) || 0, Number(r.onboardingAt) || 0);
  out.entries = mergeById(l.entries, r.entries);
  out.customFoods = mergeById(l.customFoods, r.customFoods);
  out.foodOverrides = mergeById(l.foodOverrides, r.foodOverrides);
  out.weights = dedupeWeights(mergeById(l.weights, r.weights));
  out.exercises = mergeById(l.exercises, r.exercises);
  // AI usage: same day → take max; otherwise the later date wins.
  if (l.aiUsage.date === r.aiUsage.date) out.aiUsage = { date: l.aiUsage.date, count: Math.max(l.aiUsage.count, r.aiUsage.count) };
  else out.aiUsage = (l.aiUsage.date > r.aiUsage.date ? l.aiUsage : r.aiUsage);
  out.meta = {
    clientId: l.meta.clientId || r.meta.clientId,
    createdAt: [l.meta.createdAt, r.meta.createdAt].filter(Boolean).sort()[0] || new Date().toISOString(),
  };
  return out;
}

function hasContent(s) {
  if (!s) return false;
  return s.entries.some((e) => !e.deletedAt) || s.weights.some((w) => !w.deletedAt) || s.customFoods.some((f) => !f.deletedAt)
    || s.foodOverrides.some((o) => !o.deletedAt)
    || s.exercises.some((x) => !x.deletedAt)
    || Number(s.profileUpdatedAt) > 0 || Number(s.targetsUpdatedAt) > 0 || Number(s.settingsUpdatedAt) > 0
    || !!s.onboardingDone || Number(s.goalUpdatedAt) > 0;
}

/* ---------- derived data ---------- */
function activeEntries(date, meal) {
  return state.entries
    .filter((e) => !e.deletedAt && e.date === date && (!meal || e.meal === meal))
    .sort((a, b) => (String(a.createdAt).localeCompare(String(b.createdAt))) || String(a.id).localeCompare(String(b.id)));
}

function sumEntries(list) {
  const out = { kcal: 0, protein: 0, fat: 0, carbs: 0, addedSugar: 0, count: 0 };
  for (const e of list || []) {
    out.kcal += Number(e.kcal) || 0;
    out.protein += Number(e.protein) || 0;
    out.fat += Number(e.fat) || 0;
    out.carbs += Number(e.carbs) || 0;
    out.addedSugar += Number(e.addedSugar) || 0;
    out.count += 1;
  }
  out.kcal = Math.round(out.kcal);
  out.protein = round1(out.protein);
  out.fat = round1(out.fat);
  out.carbs = round1(out.carbs);
  out.addedSugar = round1(out.addedSugar);
  return out;
}

function totalsFor(date) { return sumEntries(activeEntries(date)); }

function weekSeries(metric) {
  const end = todayStr();
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(end, -i);
    const totals = totalsFor(date);
    out.push({ date, value: metric === 'kcal' ? totals.kcal : totals.protein, hasData: totals.count > 0 });
  }
  return out;
}

const DEFAULT_NICKNAME = '训练者';

function sanitizeNickname(value) {
  return String(value == null ? '' : value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
}

function displayName() {
  const own = sanitizeNickname(state && state.profile ? state.profile.name : '');
  return own || DEFAULT_NICKNAME;
}
function avatarInitial() { return displayName().slice(0, 1).toUpperCase(); }

function weightRecords() {
  return state.weights.filter((w) => !w.deletedAt && w.weight > 0).sort((a, b) => a.date.localeCompare(b.date));
}
function weightSeries() {
  const pts = weightRecords().map((w) => ({ date: w.date, weight: w.weight, waist: w.waist, baseline: false }));
  const sd = state.profile.startDate;
  const sw = Number(state.profile.startWeight) || 0;
  if (sw > 0 && !pts.some((p) => p.date <= sd)) {
    pts.unshift({ date: sd, weight: sw, waist: null, baseline: true });
  }
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}
function waistSeries() {
  return state.weights.filter((w) => !w.deletedAt && w.waist != null && w.waist > 0)
    .map((w) => ({ date: w.date, waist: w.waist })).sort((a, b) => a.date.localeCompare(b.date));
}
function currentWeight() {
  const pts = weightSeries();
  return pts.length ? pts[pts.length - 1].weight : Number(state.profile.startWeight) || 0;
}
function currentWaist() {
  const pts = waistSeries();
  return pts.length ? pts[pts.length - 1].waist : null;
}
function weightStats() {
  const pts = weightSeries();
  const first = pts[0], last = pts[pts.length - 1];
  const delta = round1(last.weight - first.weight);
  const days = Math.max(1, daysBetween(first.date, last.date));
  const weeks = days / 7;
  const rate = pts.length > 1 ? round1(delta / weeks) : null;
  return { points: pts, first: first.weight, last: last.weight, delta, days, weeks, rate, count: pts.length };
}
function waistStats() {
  const pts = waistSeries();
  if (!pts.length) return { points: [], first: null, last: null, delta: null, days: 0, rate: null, count: 0 };
  const first = pts[0], last = pts[pts.length - 1];
  const delta = round1(last.waist - first.waist);
  const days = Math.max(1, daysBetween(first.date, last.date));
  const rate = pts.length > 1 ? round1(delta / (days / 7)) : null;
  return { points: pts, first: first.waist, last: last.waist, delta, days, rate, count: pts.length };
}
function weightRecordForDate(date) {
  const list = state.weights.filter((w) => !w.deletedAt && w.date === date);
  if (!list.length) return null;
  return list.sort((a, b) => (timeValue(b.updatedAt) - timeValue(a.updatedAt)))[0];
}

/* ---------- goals, energy plan, exercises ---------- */
function goalType() { return GOALS[state.goal && state.goal.type] ? state.goal.type : 'recomp'; }
function goalPace() { return PACES[state.goal && state.goal.pace] ? state.goal.pace : 'gentle'; }
function goalMeta() {
  const type = goalType(), pace = goalPace();
  return {
    type, pace,
    label: GOALS[type].label,
    badge: GOALS[type].badge,
    desc: GOALS[type].desc,
    paceLabel: PACES[pace].label,
    delta: GOAL_DELTAS[type][pace],
  };
}
function goalDeltaLabel(meta) {
  const m = meta || goalMeta();
  if (m.delta < 0) return `缺口 ${-m.delta} kcal`;
  if (m.delta > 0) return `盈余 ${m.delta} kcal`;
  return '维持热量';
}
function goalDeltaShort(meta) {
  const m = meta || goalMeta();
  if (m.delta < 0) return '缺口';
  if (m.delta > 0) return '盈余';
  return '维持';
}
function activityMeta(profile) {
  const p = profile || state.profile;
  return ACTIVITY_LEVELS[p && p.activity] || ACTIVITY_LEVELS.moderate;
}

/* Mifflin-St Jeor BMR → TDEE → goal-adjusted daily plan. Pure function. */
function planFor(profile, goalKey, paceKey, weight) {
  const p = profile || {};
  const sex = p.sex === 'female' ? 'female' : 'male';
  const age = clamp(Math.round(num(p.age, 28, 14, 90)), 14, 90);
  const height = clamp(num(p.height, 178, 120, 230), 120, 230);
  const w = clamp(num(weight, 79, 30, 300), 30, 300);
  const act = ACTIVITY_LEVELS[p.activity] || ACTIVITY_LEVELS.moderate;
  const bmrRaw = 10 * w + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161);
  const tdeeRaw = bmrRaw * act.factor;
  const gt = GOALS[goalKey] ? goalKey : 'recomp';
  const pk = PACES[paceKey] ? paceKey : 'gentle';
  const delta = GOAL_DELTAS[gt][pk];
  const floor = sex === 'male' ? 1500 : 1200;
  let kcalRaw = tdeeRaw + delta;
  if (kcalRaw < floor) kcalRaw = floor;
  const kcal = Math.round(kcalRaw / 10) * 10;
  const pPerKg = gt === 'cut' && pk === 'standard' ? 2.2 : GOALS[gt].proteinPerKg;
  const protein = Math.max(60, Math.round((w * pPerKg) / 5) * 5);
  let fat = Math.round(((kcal * 0.25) / 9) / 5) * 5;
  fat = Math.max(fat, Math.round((w * 0.7) / 5) * 5);
  let carbs = Math.round((kcal - protein * 4 - fat * 9) / 4 / 5) * 5;
  if (carbs < 60) carbs = 60;
  const actualDelta = Math.round(kcal - tdeeRaw);
  return {
    sex, age, height, weight: w, activity: act, goal: gt, pace: pk,
    bmr: Math.round(bmrRaw), tdee: Math.round(tdeeRaw), delta, actualDelta,
    kcal, protein, fat, carbs, addedSugar: 25,
    weeklyKg: round1((actualDelta * 7) / 7700),
  };
}
function currentPlan() {
  return planFor(state.profile, goalType(), goalPace(), Math.max(1, currentWeight()));
}

function activeExercises(date) {
  return state.exercises
    .filter((x) => !x.deletedAt && (!date || x.date === date))
    .sort((a, b) => (String(b.createdAt).localeCompare(String(a.createdAt))) || String(b.id).localeCompare(String(a.id)));
}
function exerciseSummary(date) {
  const list = activeExercises(date);
  let kcal = 0, minutes = 0;
  for (const x of list) { kcal += Number(x.kcal) || 0; minutes += Number(x.minutes) || 0; }
  return { count: list.length, kcal: Math.round(kcal), minutes, list };
}
function exerciseWeekSummary() {
  const end = todayStr();
  let count = 0, minutes = 0, kcal = 0;
  for (let i = 0; i < 7; i++) {
    const s = exerciseSummary(addDays(end, -i));
    count += s.count; minutes += s.minutes; kcal += s.kcal;
  }
  return { count, minutes, kcal };
}
function exerciseKcalFor(typeId, intensity, minutes, weight) {
  const t = EXERCISE_TYPES.find((x) => x.id === typeId) || EXERCISE_TYPES[EXERCISE_TYPES.length - 1];
  const met = t.mets[INTENSITIES[intensity] ? intensity : 'moderate'];
  return Math.round(met * (Number(weight) || 79) * (Number(minutes) || 0) / 60);
}
/* Daily energy balance: burn = BMR × activity factor + logged exercise; gap = burn − intake. */
function energyFor(date) {
  const plan = currentPlan();
  const ex = exerciseSummary(date);
  const intake = totalsFor(date).kcal;
  const dailyActivity = Math.max(0, Math.round(plan.tdee - plan.bmr));
  const totalBurn = plan.tdee + ex.kcal;
  return {
    bmr: plan.bmr, tdee: plan.tdee, dailyActivity,
    baseBurn: plan.tdee, exerciseKcal: ex.kcal, exerciseCount: ex.count, exerciseMinutes: ex.minutes,
    totalBurn, intake, hasIntake: intake > 0, gap: Math.round(totalBurn - intake),
  };
}

function aiUsageToday() {
  return state.aiUsage && state.aiUsage.date === todayStr() ? clampInt(state.aiUsage.count, 0, 999) : 0;
}
function aiRemaining() {
  return Math.max(0, (Number(state.settings.aiDailyLimit) || AI_DEFAULT_LIMIT) - aiUsageToday());
}
function incrementAiUsage() {
  const today = todayStr();
  if (!state.aiUsage || state.aiUsage.date !== today) state.aiUsage = { date: today, count: 0 };
  state.aiUsage.count = clampInt(state.aiUsage.count + 1, 0, 999);
  saveStateLocal();
  scheduleSync(500);
}

/* ---------- local persistence ---------- */
function stateKey(uid) { return uid ? `${STORAGE_PREFIX}${uid}` : `${STORAGE_PREFIX}guest`; }

function normalizePhoneDigits(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('86')) digits = digits.slice(2);
  if (digits.length === 15 && digits.startsWith('0086')) digits = digits.slice(4);
  return digits;
}

function normalizeInviteCode(value) {
  return String(value || '').trim().toUpperCase();
}

function isValidInviteCode(value) {
  const code = normalizeInviteCode(value);
  if (!code) return false;
  return INVITE_CODES.some((item) => normalizeInviteCode(item) === code);
}

function readAuthorizedPhones() {
  try {
    const raw = JSON.parse(localStorage.getItem(AUTHORIZED_PHONES_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => normalizePhoneDigits(item)).filter((item) => /^1\d{10}$/.test(item));
  } catch (e) {
    return [];
  }
}

function isPhoneAuthorized(phone) {
  const digits = normalizePhoneDigits(phone);
  return !!digits && readAuthorizedPhones().includes(digits);
}

function markPhoneAuthorized(phone) {
  const digits = normalizePhoneDigits(phone);
  if (!/^1\d{10}$/.test(digits)) return;
  const list = readAuthorizedPhones();
  if (list.includes(digits)) return;
  list.push(digits);
  try {
    localStorage.setItem(AUTHORIZED_PHONES_KEY, JSON.stringify(list));
  } catch (e) { /* ignore */ }
}

/* ---------- cloud invite RPC (private edition only) ---------- */
const INVITE_RPC_NAMES = Object.freeze({
  check: 'is_phone_authorized',
  validate: 'validate_invite_code',
  authorize: 'authorize_phone_with_invite',
});

function inviteRpcErrorText(err) {
  const code = String(err && (err.code || (err.error && err.error.code)) || '');
  const msg = String(err && (err.message || err.error_description || (err.error && err.error.message)) || '');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return '网络不可用，请检查网络后重试';
  if (code === 'PGRST202' || /could not find the function|function .* does not exist/i.test(msg)) {
    return '云端邀请码校验尚未就绪，请稍后重试';
  }
  if (code === '42501' || /permission denied/i.test(msg)) return '没有权限校验邀请码，请联系管理员';
  if (/failed to fetch|networkerror|network request failed|load failed|timeout|timed out/i.test(msg)) {
    return '网络不可用或连接超时，请检查网络后重试';
  }
  return '邀请码校验失败，请稍后重试';
}

function parseInviteRpcPayload(raw) {
  let payload = raw;
  if (Array.isArray(payload)) payload = payload.length === 1 ? payload[0] : null;
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); } catch (e) { return null; }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  if (typeof payload.ok !== 'boolean') return null;
  return {
    ok: payload.ok,
    reason: typeof payload.reason === 'string' ? payload.reason : (payload.ok ? 'ok' : 'invalid'),
    message: typeof payload.message === 'string' ? payload.message : '',
    authorized: typeof payload.authorized === 'boolean' ? payload.authorized : undefined,
  };
}

async function callInviteRpc(name, params) {
  if (!CLOUD_INVITE_RPC_ENABLED) return { ok: false, reason: 'disabled', message: '当前版本未启用云端邀请码校验' };
  if (!cloud || !cloud.database || typeof cloud.database.rpc !== 'function') {
    return { ok: false, reason: 'rpc_unavailable', message: '邀请码校验服务不可用，请检查网络后重试' };
  }
  try {
    const res = await cloud.database.rpc(name, params);
    if (!res || res.error) return { ok: false, reason: 'rpc_error', message: inviteRpcErrorText(res && res.error) };
    const payload = parseInviteRpcPayload(res.data);
    if (!payload) return { ok: false, reason: 'bad_response', message: '邀请码校验返回异常，请稍后重试' };
    return payload;
  } catch (e) {
    return { ok: false, reason: 'rpc_error', message: inviteRpcErrorText(e) };
  }
}

function inviteResultMessage(result, fallback) {
  const reason = result && result.reason;
  const map = {
    empty: '请输入邀请码后再注册',
    invalid: '邀请码无效，请检查后重试',
    disabled: '该邀请码已停用',
    expired: '该邀请码已过期',
    exhausted: '该邀请码使用次数已达上限',
    phone_invalid: '手机号格式不正确',
    already_authorized: '该手机号已授权',
  };
  if (map[reason]) return map[reason];
  if (result && result.message) return result.message;
  return fallback || '邀请码校验失败，请稍后重试';
}

async function checkPhoneAuthorizedCloud(phone) {
  if (!CLOUD_INVITE_RPC_ENABLED) return { ok: false, reason: 'disabled', message: '当前版本未启用云端邀请码校验' };
  const digits = normalizePhoneDigits(phone);
  if (!/^1\d{10}$/.test(digits)) return { ok: false, reason: 'phone_invalid', message: '手机号格式不正确' };
  const res = await callInviteRpc(INVITE_RPC_NAMES.check, { p_phone: digits });
  if (!res.ok) return res;
  if (typeof res.authorized !== 'boolean') return { ok: false, reason: 'bad_response', message: '邀请码校验返回异常，请稍后重试' };
  return res;
}

async function validateInviteCodeCloud(phone, code) {
  if (!CLOUD_INVITE_RPC_ENABLED) return { ok: false, reason: 'disabled', message: '当前版本未启用云端邀请码校验' };
  const digits = normalizePhoneDigits(phone);
  if (!/^1\d{10}$/.test(digits)) return { ok: false, reason: 'phone_invalid', message: '手机号格式不正确' };
  const normalized = normalizeInviteCode(code);
  if (normalized.length > 64) return { ok: false, reason: 'invalid', message: '邀请码无效，请检查后重试' };
  return callInviteRpc(INVITE_RPC_NAMES.validate, { p_phone: digits, p_code: normalized });
}

async function authorizePhoneCloud(phone, code) {
  if (!CLOUD_INVITE_RPC_ENABLED) return { ok: false, reason: 'disabled', message: '当前版本未启用云端邀请码校验' };
  const digits = normalizePhoneDigits(phone);
  if (!/^1\d{10}$/.test(digits)) return { ok: false, reason: 'phone_invalid', message: '手机号格式不正确' };
  const normalized = normalizeInviteCode(code);
  if (normalized.length > 64) return { ok: false, reason: 'invalid', message: '邀请码无效，请检查后重试' };
  return callInviteRpc(INVITE_RPC_NAMES.authorize, { p_phone: digits, p_code: normalized });
}

function saveStateLocal() {
  try {
    localStorage.setItem(stateKey(currentUid), JSON.stringify(state));
    return true;
  } catch (e) {
    if (typeof showToast === 'function') showToast('本机存储空间不足，请先导出备份');
    return false;
  }
}

function loadStateForCurrentUser() {
  const raw = readJSON(stateKey(currentUid));
  state = raw ? normalizeState(raw) : defaultState();
  if (!raw) saveStateLocal();
}

/* ---------- mutations ---------- */
function entryFromFood(food, amount, opts) {
  const n = nutritionFor(food.per100, amount);
  const now = new Date().toISOString();
  return {
    id: newId('e'),
    date: opts.date,
    meal: opts.meal,
    name: food.name,
    foodId: food.id || null,
    amount: roundAmount(amount),
    unit: food.baseUnit === 'ml' ? 'ml' : 'g',
    servingName: food.servingName || '份',
    servingGrams: Number(food.servingGrams) || 100,
    per100: {
      kcal: round2(food.per100.kcal), protein: round2(food.per100.protein), fat: round2(food.per100.fat),
      carbs: round2(food.per100.carbs), addedSugar: round2(food.per100.addedSugar),
    },
    kcal: n.kcal, protein: n.protein, fat: n.fat, carbs: n.carbs, addedSugar: n.addedSugar,
    source: opts.source || 'food',
    confidence: opts.confidence == null ? null : opts.confidence,
    note: opts.note || '',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

function pushEntries(entries) {
  if (!entries || !entries.length) return [];
  state.entries.push(...entries);
  saveStateLocal();
  scheduleSync();
  return entries.map((e) => e.id);
}

function addFoodQuick(foodId, amount, meal) {
  const food = foodById(foodId);
  if (!food || !MEALS[meal]) return;
  const entry = entryFromFood(food, amount, { date: ui.selectedDate, meal, source: food.custom ? 'custom' : 'food' });
  const ids = pushEntries([entry]);
  refreshAfterAdd();
  showToast(`已加入${MEALS[meal].label} · ${food.name} ${portionLabel(entry)}（${fmtInt(entry.kcal)} kcal）`, '撤销', () => undoNewEntries(ids));
}

function refreshAfterAdd() {
  if (typeof renderKeepingScroll === 'function') renderKeepingScroll();
  else renderAll();
}

function undoNewEntries(ids) {
  const now = new Date().toISOString();
  for (const e of state.entries) {
    if (ids.includes(e.id) && !e.deletedAt) { e.deletedAt = now; e.updatedAt = now; }
  }
  saveStateLocal();
  scheduleSync();
  renderAll();
  showToast('已撤销');
}

function deleteEntryById(id) {
  const entry = state.entries.find((e) => e.id === id && !e.deletedAt);
  if (!entry) return;
  const now = new Date().toISOString();
  entry.deletedAt = now;
  entry.updatedAt = now;
  saveStateLocal();
  scheduleSync();
  renderAll();
  showToast(`已删除 · ${entry.name}`, '撤销', () => {
    entry.deletedAt = null;
    entry.updatedAt = new Date().toISOString();
    saveStateLocal();
    scheduleSync();
    renderAll();
    showToast('已恢复');
  });
}

function restoreEntry(id) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;
  entry.deletedAt = null;
  entry.updatedAt = new Date().toISOString();
  saveStateLocal();
  scheduleSync();
  renderAll();
}

function deleteCustomFood(id) {
  const food = state.customFoods.find((f) => f.id === id && !f.deletedAt);
  if (!food) return;
  const now = new Date().toISOString();
  food.deletedAt = now;
  food.updatedAt = now;
  saveStateLocal();
  scheduleSync();
}

function portionLabel(e) {
  const base = `${fmtAmount(e.amount)}${e.unit}`;
  if (e.servingGrams > 0) {
    const s = e.amount / e.servingGrams;
    if (s >= 0.45) {
      const rounded = Math.round(s * 2) / 2;
      if (Math.abs(s - rounded) < 0.075) {
        const label = rounded === 1 ? `1${e.servingName}` : `${fmtServings(rounded)}${e.servingName}`;
        return `${base}（${label}）`;
      }
    }
  }
  return base;
}

/* ---------- auth & sync ---------- */
function initCloud() {
  try {
    if (!window.WorkBuddyCloud || typeof window.WorkBuddyCloud.createWorkBuddyCloud !== 'function') return null;
    return window.WorkBuddyCloud.createWorkBuddyCloud({
      endpoint: PUBLIC_CONFIG.endpoint,
      oauthRelayBaseUrl: PUBLIC_CONFIG.oauthRelayBaseUrl,
      publishableKey: PUBLIC_CONFIG.publishableKey,
    });
  } catch (e) {
    return null;
  }
}

function friendlyAuthError(error) {
  const msg = String(error && error.message || '');
  const kind = String(error && error.kind || '');
  if (kind === 'network' || /failed to fetch|networkerror|network request failed/i.test(msg)) return '网络连接失败，请检查网络后重试。';
  if (/localhost|127\.0\.0\.1|callback|redirect|origin|domain|not allowed|invalid.*redirect/i.test(msg)) {
    return '当前地址无法完成 WorkBuddy 授权登录。请在发布后的 HTTPS 地址打开应用；本机预览仍可离线记录。';
  }
  return msg || '登录失败，请重试。';
}

function clearAuthParams(url) {
  for (const key of ['code', 'state', 'provider', 'error', 'error_description', 'error_uri']) url.searchParams.delete(key);
  history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

async function restoreAuth() {
  const url = new URL(location.href);
  const hasCode = url.searchParams.has('code');
  const hasError = url.searchParams.has('error');
  if (hasCode || hasError) {
    const provider = url.searchParams.get('provider');
    if (provider === 'workbuddy') {
      if (typeof cloud.auth.handleWorkBuddyCallback !== 'function') {
        ui.authError = '登录组件版本不匹配，请刷新页面后重试。';
        clearAuthParams(url);
        return null;
      }
      try {
        const { data: session, error } = await cloud.auth.handleWorkBuddyCallback();
        clearAuthParams(url);
        if (error) { ui.authError = friendlyAuthError(error); return null; }
        if (session) return session;
      } catch (e) {
        clearAuthParams(url);
        ui.authError = friendlyAuthError(e);
        return null;
      }
    } else {
      clearAuthParams(url);
      ui.authError = '授权回调缺少有效的登录方式，请重新登录。';
      return null;
    }
  }
  try {
    const { data: session, error } = await cloud.auth.getSession();
    if (error) {
      if (error.kind === 'network' || error.kind === 'backend-unavailable') ui.sessionRestoreFailed = true;
      return null;
    }
    return session || null;
  } catch (e) {
    ui.sessionRestoreFailed = true;
    return null;
  }
}

async function doLogin() {
  if (authBusy) return;
  if (!cloud) { showLoginError('云端组件未加载，可能处于离线状态。请联网后刷新页面再登录。'); return; }
  authBusy = true;
  updateLoginButton();
  try {
    if (isNativeApp()) {
      // 原生 App：登录必须在系统浏览器 + 已发布域名下完成，再通过 shike://auth 把会话回传
      ui.nativeAuthPending = true;
      closeSheet(true);
      ui.loginBusy = false;
      authBusy = false;
      openNativeBrowser(nativeAuthEntryUrl());
      showToast('请在浏览器中完成登录，完成后会自动回到食刻');
      return;
    }
    const back = new URL(location.href);
    back.pathname = '/';
    back.hash = '';
    for (const key of ['code', 'state', 'provider', 'error', 'error_description', 'error_uri']) back.searchParams.delete(key);
    const { data, error } = await cloud.auth.signInWithOAuth({ provider: 'workbuddy', redirectTo: back.toString() });
    if (error) { authBusy = false; updateLoginButton(); showLoginError(friendlyAuthError(error)); return; }
    if (!data || !data.url) { authBusy = false; updateLoginButton(); showLoginError('登录服务未返回授权地址，请稍后重试。'); return; }
    location.assign(data.url);
  } catch (e) {
    authBusy = false;
    updateLoginButton();
    showLoginError(friendlyAuthError(e));
  }
}

function openNativeBrowser(url) {
  const Browser = nativePlugin('Browser');
  if (Browser && typeof Browser.open === 'function') {
    try {
      const res = Browser.open({ url });
      if (res && typeof res.catch === 'function') res.catch(() => { try { window.open(url, '_blank'); } catch (e) { /* ignore */ } });
      return;
    } catch (e) { /* fall through */ }
  }
  try { window.open(url, '_blank'); } catch (e) { /* ignore */ }
}

function nativeAuthEntryUrl() {
  try {
    const u = new URL(PUBLIC_CONFIG.endpoint + '/');
    if (PUBLIC_CONFIG.shareCode) u.searchParams.set('sharecode', PUBLIC_CONFIG.shareCode);
    u.searchParams.set('native_auth', '1');
    return u.toString();
  } catch (e) {
    return `${PUBLIC_CONFIG.endpoint}/?sharecode=${encodeURIComponent(PUBLIC_CONFIG.shareCode || '')}&native_auth=1`;
  }
}

async function signOut() {
  clearTimeout(syncTimer);
  syncTimer = null;
  try { if (cloud && currentSession) await cloud.auth.signOut(); } catch (e) { /* local sign-out still applies */ }
  currentSession = null;
  currentUid = null;
  offlineCache = false;
  ui.sessionExpired = false;
  try { localStorage.removeItem(LAST_SESSION_KEY); } catch (e) { /* ignore */ }
  cloudSync.status = 'guest'; cloudSync.lastSyncedAt = 0; cloudSync.message = '';
  syncQueued = false; syncPromise = null;
  loadStateForCurrentUser();
  closeSheet();
  ui.view = 'home';
  renderAll();
  showToast('已退出登录，本机数据仍保留');
}

async function mergeGuestOnLogin() {
  const guestRaw = readJSON(stateKey(null));
  if (!guestRaw) return;
  const guest = normalizeState(guestRaw);
  if (!hasContent(guest)) {
    try { localStorage.removeItem(stateKey(null)); } catch (e) { /* ignore */ }
    return;
  }
  const merged = mergeStates(state, guest);
  state = merged;
  saveStateLocal();
  try { localStorage.removeItem(stateKey(null)); } catch (e) { /* ignore */ }
  ui.guestMergedCount = guest.entries.filter((e) => !e.deletedAt).length;
}

function syncInfo() {
  if (!currentSession) {
    if (offlineCache) return { key: 'offline', label: '离线', icon: 'cloudOff' };
    return { key: 'guest', label: '仅本机', icon: 'cloudOff' };
  }
  switch (cloudSync.status) {
    case 'syncing': return { key: 'syncing', label: '同步中', icon: 'sync' };
    case 'synced': return { key: 'synced', label: '已同步', icon: 'cloud' };
    case 'offline': return { key: 'offline', label: '离线', icon: 'cloudOff' };
    case 'error': return { key: 'error', label: '同步失败', icon: 'alert' };
    default: return { key: 'syncing', label: '同步中', icon: 'sync' };
  }
}

function syncStatusText() {
  if (!currentSession) {
    return offlineCache ? '离线模式 · 显示本机缓存，联网后恢复同步' : '仅保存在这台设备';
  }
  switch (cloudSync.status) {
    case 'synced': return `已同步${cloudSync.lastSyncedAt ? ' · ' + timeAgo(cloudSync.lastSyncedAt) : ''}`;
    case 'syncing': return '正在同步到云端…';
    case 'offline': return '当前离线，修改已保存在本机，联网后自动同步';
    case 'error': return cloudSync.message || '同步暂时失败，修改已保存在本机';
    default: return '准备同步…';
  }
}

function setSyncStatus(status, message = '') {
  cloudSync.status = status;
  if (message) cloudSync.message = message;
  if (status === 'synced') { cloudSync.lastSyncedAt = Date.now(); cloudSync.message = ''; }
  renderChrome();
  if (ui.ready && ui.view === 'me') renderMe();
}

function syncErrorInfo(err) {
  const raw = err && typeof err === 'object' ? err : {};
  const nested = raw.error && typeof raw.error === 'object' ? raw.error : null;
  const rawCode = String(
    raw.code
    || (nested && (nested.code || nested.error))
    || (typeof raw.error === 'string' ? raw.error : '')
    || '',
  );
  const rawMsg = String(
    raw.message
    || raw.error_description
    || (nested && (nested.message || nested.error_description))
    || (typeof raw.error === 'string' ? raw.error : '')
    || '',
  );
  const status = Number(raw.status || raw.statusCode || (nested && (nested.status || nested.statusCode)) || 0) || 0;
  return { code: rawCode, message: rawMsg, status, kind: String(raw.kind || '') };
}

function isAuthSyncError(err) {
  const info = syncErrorInfo(err);
  const text = `${info.code} ${info.message} ${info.kind}`;
  return info.status === 401
    || /invalid_grant|unauthenticated|login_required|unauthorized|jwt|session is invalid|token.*(expired|invalid)|expired.*token|登录已过期|未授权/i.test(text);
}

// SDK 的数据库请求把 HTTP 状态码放在返回对象外层，这里补回错误对象，便于识别 401 / 42501 等
function dbResultError(res, fallbackMsg) {
  const r = res && typeof res === 'object' ? res : {};
  const inner = r.error && typeof r.error === 'object' ? r.error : null;
  const e = new Error(
    (inner && (inner.error_description || inner.message))
    || (typeof r.error === 'string' ? r.error : '')
    || (r.error_description || '')
    || fallbackMsg
    || '云端请求失败',
  );
  e.status = Number(r.status || r.statusCode || 0) || 0;
  e.code = String((inner && (inner.code || inner.error)) || (typeof r.error === 'string' ? r.error : '') || '');
  if (inner && inner.error_description) e.error_description = inner.error_description;
  e.raw = r;
  return e;
}

function friendlySyncError(err) {
  const info = syncErrorInfo(err);
  const code = info.code;
  const status = info.status;
  const msg = `${info.message} ${info.code}`.trim();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return '网络不可用，修改已保存在本机，联网后会自动同步。';
  if (isAuthSyncError(err)) return '登录已过期，请在「我的」里点「重新登录」再同步。';
  if (code === '42P01') return '云端数据表尚未就绪，请稍后再试。';
  if (code === '42501') return '没有权限读写云端数据，请重新登录后再试。';
  if (/failed to fetch|networkerror|network request failed|load failed|timeout|timed out/i.test(msg)) return '网络不稳定，修改已保存在本机，稍后会自动重试。';
  if (/revision conflict/i.test(msg)) return '云端数据刚被其他设备更新，请稍后重试同步。';
  if (status >= 500) return '云端服务暂时不可用，修改已保存在本机，稍后会自动重试。';
  return '同步暂时失败，修改已保存在本机，稍后会自动重试。';
}

async function refreshSessionForSync() {
  if (!cloud || typeof cloud.auth.refreshSession !== 'function') return false;
  try {
    const res = await cloud.auth.refreshSession();
    const session = res && res.data ? res.data : null;
    if (session && session.user) {
      currentSession = session;
      currentUid = session.user.id || currentUid;
      saveLastSession(session);
      ui.sessionExpired = false;
      return true;
    }
  } catch (e) { /* ignore */ }
  return false;
}

function scheduleSync(delay = 1200) {
  if (!currentSession) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncTimer = null; syncNow(); }, delay);
}

function renderAfterSync() {
  if (!ui.ready) return;
  // 同步把账号的「已完成首次设置」状态合并回来后，立即收起问卷、进入主界面（无需刷新）
  if (typeof dismissOnboardingIfComplete === 'function') dismissOnboardingIfComplete({ rerender: false });
  const active = document.activeElement;
  const activeId = active && active.id ? active.id : null;
  const selStart = active && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  renderChrome();
  renderViews();
  if (activeId) {
    const el = document.getElementById(activeId);
    if (el && typeof el.focus === 'function') {
      try {
        el.focus({ preventScroll: true });
        if (selStart != null && typeof el.setSelectionRange === 'function') el.setSelectionRange(selStart, selStart);
      } catch (e) { /* ignore */ }
    }
  }
}

async function syncNow() {
  if (!currentSession || !cloud) return;
  if (syncPromise) { syncQueued = true; return syncPromise; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSyncStatus('offline', '网络不可用，修改已保存在本机，联网后会自动同步。');
    return;
  }
  syncPromise = (async () => {
    setSyncStatus('syncing');
    let done = false;
    let lastErr = null;
    let authRetryLeft = 1;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      try {
        const selRes = await cloud.database.from(CLOUD_TABLE).select('data,revision,updated_at').limit(1);
        if (selRes && selRes.error) throw dbResultError(selRes, '读取云端数据失败');
        const rows = selRes ? selRes.data : null;
        const row = Array.isArray(rows) && rows.length ? rows[0] : null;
        const remote = row ? normalizeState(row.data) : null;
        const baseRev = row ? (Number(row.revision) || 0) : 0;
        const localBefore = state;
        const merged = remote ? mergeStates(localBefore, remote) : normalizeState(localBefore);
        const stateChanged = !deepEqual(merged, localBefore);
        if (stateChanged) {
          state = merged;
          saveStateLocal();
          renderAfterSync();
        }
        const needPush = !remote || !deepEqual(merged, remote);
        if (!needPush) { done = true; break; }
        if (!row) {
          const insRes = await cloud.database.from(CLOUD_TABLE)
            .insert({ data: merged, revision: 1, owner_name: (currentSession && currentSession.user && currentSession.user.name) || null })
            .select('revision');
          if (insRes && insRes.error) {
            const insE = dbResultError(insRes, '写入云端数据失败');
            if (insE.code === '23505' || /23505|duplicate key/i.test(insE.message)) { lastErr = insE; continue; }
            throw insE;
          }
          const inserted = insRes ? insRes.data : null;
          if (!Array.isArray(inserted) || !inserted.length) throw new Error('云端未返回写入结果');
          done = true;
        } else {
          const nextRev = baseRev + 1;
          const updRes = await cloud.database.from(CLOUD_TABLE)
            .update({
              data: merged, revision: nextRev, updated_at: new Date().toISOString(),
              owner_name: (currentSession && currentSession.user && currentSession.user.name) || null,
            })
            .eq('revision', baseRev)
            .select('revision');
          if (updRes && updRes.error) throw dbResultError(updRes, '更新云端数据失败');
          const updated = updRes ? updRes.data : null;
          if (!Array.isArray(updated) || updated.length === 0) { lastErr = new Error('revision conflict'); continue; }
          done = true;
        }
      } catch (e) {
        lastErr = e;
        console.warn('[sync] 同步失败：', syncErrorInfo(e), e && e.raw ? e.raw : '');
        if (isAuthSyncError(e)) {
          // 令牌失效：先用 refresh token 自动续期一次，再重试；仍失败则提示重新登录
          if (authRetryLeft > 0) {
            authRetryLeft -= 1;
            const refreshed = await refreshSessionForSync();
            if (refreshed) { attempt -= 1; continue; }
          }
          const wasExpired = ui.sessionExpired;
          ui.sessionExpired = true;
          if (!wasExpired && ui.ready) showToast('登录已过期，请在「我的」里重新登录');
          break;
        }
        // Do not retry permission / schema errors.
        const code = String(e && (e.code || (e.error && e.error.code)) || '');
        if (code === '42P01' || code === '42501') break;
      }
    }
    syncPromise = null;
    if (done) {
      lastPullAt = Date.now();
      ui.sessionExpired = false;
      setSyncStatus('synced');
    } else {
      setSyncStatus('error', friendlySyncError(lastErr || {}));
    }
    if (syncQueued) { syncQueued = false; scheduleSync(350); }
  })();
  return syncPromise;
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (!ui.ready || !currentSession || offlineCache) return;
    if (document.visibilityState !== 'visible') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (ui.sheetType) return;
    if (Date.now() - lastPullAt < 30000) return;
    syncNow();
  }, 30000);
}

/* ---------- AI: image compression, model call, parsing ---------- */
const FOOD_VISION_SYSTEM_PROMPT = `你是健身饮食记录应用「食刻」的餐食营养估算助手。你会收到一张用户餐食照片，需要估算其中每种食物或饮品的份量和营养。
要求：
1. 只输出一个 JSON 对象，不要 Markdown 代码块，不要输出额外解释。
2. JSON 结构：{"items":[{"name":"菜名","grams":克数,"kcal":热量千卡,"protein":蛋白质克数,"fat":脂肪克数,"carbs":碳水克数,"addedSugar":添加糖克数,"confidence":0到1之间的小数,"note":"简短备注"}],"confidence":整体置信度0到1,"note":"整体备注"}。
3. items 按照片中实际可见的食物拆分，最多 8 项；合并同一道菜，不要把餐具、桌面或包装算进去。
4. grams 是估算的可食部分重量（g），不是盘子重量。请参考常见中份量，例如一碗米饭约150g、一个鸡蛋约50g、一勺乳清蛋白约30g、一杯豆浆约250–300ml（按1ml≈1g估算克数）。
5. 营养值要对应估算的 grams 总量。中餐外卖、肠粉等含油或酱汁的食物，请把烹调油和酱汁计入，不要低报。
6. addedSugar 只估算添加糖（含糖饮料、酱汁、甜点中的糖），不要计入水果、牛奶中的天然糖。
7. 如果照片里没有可识别的食物，返回 {"items":[],"confidence":0,"note":"未识别到食物"}。
8. confidence 表示你对菜名和份量估算的把握：常见菜约0.7–0.9；看不清或份量不确定时给0.3–0.6，并在 note 中说明。
9. 只做营养估算，不提供医疗建议；不要编造品牌或精确到个位的营养标签。`;

const FOOD_TEXT_SYSTEM_PROMPT = `你是健身饮食记录应用「食刻」的餐食营养估算助手。用户会用一句或几句中文描述自己吃了什么（可能包含菜名、数量、份量或品牌），你需要估算其中每种食物或饮品的份量和营养。
要求：
1. 只输出一个 JSON 对象，不要 Markdown 代码块，不要输出额外解释。
2. JSON 结构：{"items":[{"name":"菜名","grams":克数,"kcal":热量千卡,"protein":蛋白质克数,"fat":脂肪克数,"carbs":碳水克数,"addedSugar":添加糖克数,"confidence":0到1之间的小数,"note":"简短备注"}],"confidence":整体置信度0到1,"note":"整体备注"}。
3. 按用户提到的每种食物拆分，最多 8 项；"两个鸡蛋"合并为一项并在 grams 里给出总重量（约 100g），不要把数量拆成多项；"一杯豆浆"按 250–300ml（1ml≈1g）估算。
4. 用户写了份量（如 150g、一碗、半份、一瓶）就按用户给的估算；没写份量时按常见中份量估算。
5. 营养值要对应估算的 grams 总量。中餐外卖、肠粉等含油或酱汁的食物，把烹调油和酱汁计入，不要低报。
6. addedSugar 只估算添加糖（含糖饮料、酱汁、甜点中的糖），不要计入水果、牛奶中的天然糖。
7. 如果描述里没有任何可识别的食物（例如只有"你好"），返回 {"items":[],"confidence":0,"note":"未识别到食物"}。
8. confidence 表示你对菜名和份量估算的把握：常见菜约0.7–0.9；份量模糊或菜名不明确时给0.3–0.6，并在 note 中说明。
9. 只做营养估算，不提供医疗建议；不要编造品牌或精确到个位的营养标签。`;

const FOOD_BY_NAME_SYSTEM_PROMPT = `你是健身饮食记录应用「食刻」的食物营养估算助手。用户会给出一种食物或饮品的名称（可能是常见家常菜、外卖或包装食品），你需要估算它每 100g 或每 100ml 的营养成分，用来填写「自定义食物」表单。
要求：
1. 只输出一个 JSON 对象，不要 Markdown 代码块，不要输出额外解释。
2. JSON 结构：{"name":"规范名称","baseUnit":"g或ml","kcal":每100单位热量千卡,"protein":蛋白质克数,"fat":脂肪克数,"carbs":碳水克数,"addedSugar":添加糖克数,"confidence":0到1之间的小数,"servingName":"份/杯/个/碗/片/勺等","servingGrams":一份约多少克或毫升,"note":"简短备注"}。
3. 所有营养数值都按每 100g（固体）或每 100ml（饮品，1ml≈1g）给出，不要给出一整份的数值。饮品（豆浆、牛奶、咖啡、奶茶、果汁、汽水、酒等）baseUnit 用 "ml"，其余用 "g"。
4. carbs 是总碳水化合物（包含其中的糖）；addedSugar 只是添加糖部分（含糖饮料、酱汁、甜点中的糖），必须小于或等于 carbs。水果、牛奶中的天然糖不计入 addedSugar。不要因为填写了 addedSugar 就从 carbs 中扣除，carbs 始终是总碳水。
5. kcal 是每 100 单位的热量，应与蛋白质、脂肪、碳水大致对应（蛋白质/碳水约 4 kcal/g，脂肪约 9 kcal/g），可考虑酒精等，但不要高估或低报。
6. 常见品名按大众做法或常见配方估算；名称包含品牌、口味或做法时按对应产品估算；不确定时给较低 confidence（0.3–0.6）并在 note 中说明假设。
7. 如果名称无法识别为食物（如乱码、非食物名称），返回 {"name":"","kcal":0,"protein":0,"fat":0,"carbs":0,"addedSugar":0,"confidence":0,"note":"无法识别"}。
8. confidence 表示对数值的把握：常见普通食物约 0.8–0.9；品牌、外卖等差异较大的约 0.5–0.7；很不确定约 0.3–0.5。
9. 只做营养估算，不提供医疗建议；不要编造精确到个位的营养标签。`;

const SUGAR_ESTIMATE_SYSTEM_PROMPT = `你是健身饮食记录应用「食刻」的添加糖估算助手。用户会给出一种食物或饮品的名称，以及它每 100g 或每 100ml 的总碳水含量，请你估算其中「添加糖」的含量（同样按每 100g 或每 100ml 计）。
要求：
1. 只输出一个 JSON 对象，不要 Markdown 代码块，不要输出额外解释。
2. JSON 结构：{"addedSugar": 每100单位添加糖克数, "confidence": 0到1之间的小数, "note": "简短备注"}。
3. addedSugar 只包括添加糖（白砂糖、蔗糖、果葡糖浆、蜂蜜、糖浆等，以及含糖饮料、酱汁、甜点中的糖）；水果、蔬菜、牛奶中的天然糖（果糖、乳糖）不计入。
4. addedSugar 必须 ≥ 0 且 ≤ 用户给出的总碳水 carbs；不要重复加糖。如果这种食物通常不含添加糖，addedSugar 填 0。
5. 参考常见配方或营养成分表估算：纯豆浆/纯牛奶/无糖茶/黑咖啡/纯肉/鸡蛋/米饭/蔬菜/水果/坚果/燕麦片等通常 addedSugar 为 0；低糖豆浆约 3–5g/100ml；普通含糖豆浆约 5–7g/100ml；可乐约 10.6g/100ml；全糖奶茶约 9–12g/100ml；番茄酱约 20g/100g；沙拉酱视口味约 5–15g/100g。名称含「无糖 / 0糖 / 低糖 / 微糖 / 半糖 / 少糖 / 全糖 / 原味 / 低脂」等字样时据此调整。
6. 如果无法判断，给较低 confidence（0.3–0.5）并在 note 中说明假设；不要给医疗建议。
7. 只输出 JSON，不要输出计算过程。`;

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('无法解码图片，请换一张 JPG 或 PNG 照片。')); };
    img.src = url;
  });
}

async function compressImage(file) {
  if (!file) throw new Error('没有选择图片');
  const typeOk = file.type ? /^image\//i.test(file.type) : /\.(jpe?g|png|webp|bmp|heic|heif)$/i.test(file.name || '');
  if (!typeOk) throw new Error('请选择图片文件（JPG、PNG 或 WebP）。');
  if (file.size > 15 * 1024 * 1024) throw new Error('图片超过 15MB，请换一张小一点的照片。');
  let source = null, w = 0, h = 0;
  try {
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file, { imageOrientation: 'from-image' });
      w = source.width; h = source.height;
    }
  } catch (e) { source = null; }
  if (!source) {
    const img = await loadImageElement(file);
    source = img; w = img.naturalWidth || img.width; h = img.naturalHeight || img.height;
  }
  if (!w || !h) throw new Error('图片尺寸异常，请换一张照片。');
  const maxSide = 1024;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持图片压缩，请手动搜索记录。');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(source, 0, 0, cw, ch);
  if (source && typeof source.close === 'function') { try { source.close(); } catch (e) { /* ignore */ } }
  const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
  if (!dataUrl.startsWith('data:image/jpeg')) throw new Error('图片压缩失败，请换一张 JPG 或 PNG 照片。');
  const bytes = Math.round((dataUrl.length - (dataUrl.indexOf(',') + 1)) * 3 / 4);
  if (bytes > 2.5 * 1024 * 1024) throw new Error('压缩后的图片仍然过大，请换一张照片。');
  return { dataUrl, width: cw, height: ch, bytes };
}

async function pickChatModel(needImages) {
  const models = await cloud.llm.models.list();
  const list = Array.isArray(models) ? models : [];
  const usable = list.filter((m) => m && m.disabled !== true && m.enabled !== false
    && (!needImages || (m.supportsImages === true && m.disabledMultimodal !== true)));
  if (!usable.length) {
    const err = new Error(needImages ? 'no vision model' : 'no text model');
    err.code = needImages ? 'no_vision_model' : 'no_model';
    throw err;
  }
  const preferred = needImages
    ? ['glm-5.3-flash', 'minimax-m3.1-flash', 'space-bunny', 'deepseek-v4.1-flash', 'hy4flash-free', 'hy4flash', 'hy4std', 'auto']
    : ['deepseek-v4.1-flash', 'glm-5.3-flash', 'hy4flash-free', 'minimax-m3.1-flash', 'hy4flash', 'hy4std', 'space-bunny', 'auto'];
  let model = null;
  for (const id of preferred) { model = usable.find((m) => m.id === id); if (model) break; }
  if (!model) model = usable[0];
  return model;
}

async function streamChat(model, messages, signal) {
  let text = '';
  let finishReason = null;
  for await (const chunk of cloud.llm.chat.completions.create({
    model: model.id,
    messages,
    stream: true,
    stream_options: { include_usage: true },
    temperature: 0.2,
    signal,
  })) {
    const choice = chunk && chunk.choices && chunk.choices[0];
    const delta = choice && choice.delta;
    if (delta && delta.content) text += delta.content;
    if (choice && choice.finish_reason) finishReason = choice.finish_reason;
  }
  return { text, modelId: model.id, modelName: model.name || model.id, finishReason };
}

async function callFoodVision(dataUrl, signal) {
  const model = await pickChatModel(true);
  const messages = [
    { role: 'system', content: FOOD_VISION_SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'text', text: '请识别这张餐食照片，按系统要求只输出 JSON。' },
        { type: 'image_url', image_url: { url: dataUrl } },
      ],
    },
  ];
  return streamChat(model, messages, signal);
}

async function callFoodText(text, signal) {
  const model = await pickChatModel(false);
  const messages = [
    { role: 'system', content: FOOD_TEXT_SYSTEM_PROMPT },
    { role: 'user', content: `我吃了：${String(text || '').trim()}\n请按系统要求只输出 JSON。` },
  ];
  return streamChat(model, messages, signal);
}

async function callFoodByName(name, signal) {
  const model = await pickChatModel(false);
  const messages = [
    { role: 'system', content: FOOD_BY_NAME_SYSTEM_PROMPT },
    { role: 'user', content: `食物名称：${String(name || '').trim()}\n请按系统要求估算每 100g/ml 的营养，并只输出 JSON。` },
  ];
  return streamChat(model, messages, signal);
}

async function callSugarEstimate(info, signal) {
  const model = await pickChatModel(false);
  const unit = info && info.unit === 'ml' ? 'ml' : 'g';
  const messages = [
    { role: 'system', content: SUGAR_ESTIMATE_SYSTEM_PROMPT },
    { role: 'user', content: `食物名称：${String((info && info.name) || '').trim()}\n总碳水：${fmtG(info && info.carbs)}g / 100${unit}\n请估算每 100${unit} 的添加糖克数，只输出 JSON。` },
  ];
  return streamChat(model, messages, signal);
}

/* ---------- 「我想吃」 craving estimate & advice ---------- */
const CRAVING_TAG_META = Object.freeze({
  high_protein: { label: '优质蛋白', positive: true },
  low_fat: { label: '低脂', positive: true },
  low_sugar: { label: '低添加糖', positive: true },
  whole_food: { label: '天然少加工', positive: true },
  high_fat: { label: '高脂', negative: true },
  high_sugar: { label: '高糖', negative: true },
  fried: { label: '油炸', negative: true },
  processed: { label: '深加工', negative: true },
});
const CRAVING_POSITIVE_TAGS = ['high_protein', 'low_fat', 'low_sugar', 'whole_food'];
const CRAVING_NEGATIVE_TAGS = ['high_fat', 'high_sugar', 'fried', 'processed'];
const CRAVING_TAG_ALIASES = {
  high_protein: ['high_protein', 'highprotein', '优质蛋白', '高蛋白', '蛋白'],
  low_fat: ['low_fat', 'lowfat', '低脂', '低脂肪'],
  low_sugar: ['low_sugar', 'lowsugar', '低糖', '低添加糖', '无糖'],
  whole_food: ['whole_food', 'wholefood', '天然', '天然食材', '少加工', '原型食物'],
  high_fat: ['high_fat', 'highfat', '高脂', '高脂肪', '油腻'],
  high_sugar: ['high_sugar', 'highsugar', '高糖', '高添加糖', '甜品', '甜'],
  fried: ['fried', '油炸', '炸物', '油炸食品'],
  processed: ['processed', '深加工', '加工食品', '超加工', '零食'],
};
const FOOD_CRAVING_SYSTEM_PROMPT = `你是健身饮食记录应用「食刻」的“我想吃”食物营养估算助手。用户会输入此刻想吃的食物或饮品（可能包含份量、品牌或做法），你需要估算常见 1 份的营养，并按系统要求只输出一个 JSON 对象，不要 Markdown 代码块，也不要输出额外解释。

JSON 结构：
{"name":"食物名称","portionLabel":"一份/一杯/两块…","grams":一份的克数或毫升数,"kcal":热量千卡,"protein":蛋白质克数,"fat":脂肪克数,"carbs":碳水克数,"addedSugar":添加糖克数,"tags":["标签"],"confidence":0到1之间的小数,"note":"简短备注"}

要求：
1. 默认按常见 1 份估算（例如一杯奶茶 500ml、一份薯条 100g、两块炸鸡 200g、一勺蛋白粉 30g、一块鸡胸肉 150g）；如果用户写了具体数量、克数或大小（如半杯、两块、200g），按用户写的估算，并让 portionLabel 与 grams 对应。
2. tags 从以下英文标签中选最符合的，可多选，判断不了就少选、不要编造：high_protein（每份≥15g 蛋白且蛋白供能≥30%）、low_fat（脂肪低）、low_sugar（添加糖少）、whole_food（天然或少加工的原型食物，如肉蛋奶、蔬果、全谷物、豆制品）、high_fat（脂肪供能>40% 或明显油腻）、high_sugar（添加糖≥10g 或明显高糖甜品/含糖饮料）、fried（油炸/酥脆做法）、processed（高盐高油高糖的深加工零食/腌制品/速食；蛋白粉等营养补剂不要标 processed）。
3. 添加糖只算真正添加的糖（白砂糖、糖浆、蜂蜜等），水果和牛奶中的天然糖不计入 addedSugar，但 carbs 是总碳水。
4. kcal 应与蛋白质、脂肪、碳水大致对应（蛋白质/碳水约 4 kcal/g，脂肪约 9 kcal/g）；奶茶、炸物、外卖不要低报。
5. 份量按可食部分估算（不含骨头、包装、餐具）；饮料按 1ml≈1g 换算成 grams。
6. 例如：蛋白粉一勺约 120 kcal、蛋白 24g、脂肪 1.5g、碳水 3g、添加糖 0，tags 含 high_protein、low_fat、low_sugar；鸡胸肉 150g 约 170 kcal、蛋白 31g、脂肪 3.6g、碳水 0，tags 含 high_protein、low_fat、low_sugar、whole_food。
7. 如果完全无法识别为食物，返回 {"name":"","kcal":0,"confidence":0,"note":"无法识别"}。
8. 只做营养估算，不给医疗或营养处方建议。`;

function normalizeCravingTags(raw) {
  const list = [];
  const push = (v) => {
    if (v == null) return;
    const s = String(v).trim().toLowerCase();
    if (!s) return;
    for (const [key, aliases] of Object.entries(CRAVING_TAG_ALIASES)) {
      if (aliases.includes(s) && !list.includes(key)) list.push(key);
    }
  };
  if (Array.isArray(raw)) raw.forEach(push);
  else if (typeof raw === 'string') raw.split(/[,，、/\s]+/).forEach(push);
  return list;
}

async function callCravingEstimate(text, signal) {
  const model = await pickChatModel(false);
  const messages = [
    { role: 'system', content: FOOD_CRAVING_SYSTEM_PROMPT },
    { role: 'user', content: `我想吃：${String(text || '').trim()}\n请按系统要求估算常见一份的营养并只输出 JSON。` },
  ];
  return streamChat(model, messages, signal);
}

function parseCravingResult(text) {
  const rawText = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const jsonText = findJsonObject(rawText);
  if (!jsonText) {
    const err = new Error('empty result'); err.code = 'parse'; throw err;
  }
  let obj;
  try {
    obj = JSON.parse(jsonText.replace(/,\s*([}\]])/g, '$1'));
  } catch (e) {
    const err = new Error('invalid json'); err.code = 'parse'; throw err;
  }
  if (!obj || typeof obj !== 'object') {
    const err = new Error('invalid result'); err.code = 'parse'; throw err;
  }
  const pick = (...keys) => { for (const k of keys) { if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k]; } return undefined; };
  const name = String(pick('name', 'food', 'dish', '名称', '食物') || '').trim().slice(0, 30);
  const rawKcal = parseAiNumber(pick('kcal', 'calories', 'energy', '热量', '卡路里'), NaN);
  if (!name || !Number.isFinite(rawKcal)) {
    const err = new Error('no food'); err.code = 'no_food'; throw err;
  }
  const grams = Math.round(clamp(parseAiNumber(pick('grams', 'weight', '克数', '重量', 'g'), 100), 1, 3000));
  let protein = clamp(parseAiNumber(pick('protein', 'protein_g', '蛋白质', '蛋白'), 0), 0, 500);
  let fat = clamp(parseAiNumber(pick('fat', '脂肪'), 0), 0, 500);
  let carbs = clamp(parseAiNumber(pick('carbs', 'carb', 'carbohydrate', 'carbohydrates', '碳水', '碳水化合物'), 0), 0, 1000);
  let addedSugar = clamp(parseAiNumber(pick('addedSugar', 'added_sugar', 'sugar', '添加糖', '糖'), 0), 0, 500);
  const kcal = Math.round(clamp(rawKcal, 0, 8000));
  let confidence = parseAiNumber(pick('confidence', '置信度', 'conf'), 0.6);
  if (confidence > 1 && confidence <= 100) confidence = confidence / 100;
  confidence = clamp(confidence, 0, 1);
  const portionLabel = String(pick('portionLabel', 'portion', 'serving', '份量', '份数') || '').trim().slice(0, 20) || '一份';
  const note = String(pick('note', '备注', 'remark', 'comment') || '').trim().slice(0, 140);
  return {
    name, portionLabel, grams, kcal,
    protein: round1(protein), fat: round1(fat), carbs: round1(carbs), addedSugar: round1(addedSugar),
    tags: normalizeCravingTags(pick('tags', 'tag', 'labels')),
    confidence: round2(confidence), note,
  };
}

function cravingNutrientsFor(result, grams) {
  const baseG = Math.max(1, Number(result && result.grams) || 100);
  const ratio = Math.max(0, Number(grams) || 0) / baseG;
  const scale = (v) => round2((Number(v) || 0) * ratio);
  return {
    grams: Math.round(Number(grams) || 0),
    kcal: Math.round((Number(result && result.kcal) || 0) * ratio),
    protein: round1(scale(result && result.protein)),
    fat: round1(scale(result && result.fat)),
    carbs: round1(scale(result && result.carbs)),
    addedSugar: round1(scale(result && result.addedSugar)),
  };
}

function cravingHealthTags(result, n) {
  const set = new Set(normalizeCravingTags(result && result.tags));
  const kcal = Math.max(1, Number(n.kcal) || 0);
  const pShare = (n.protein * 4) / kcal;
  const fShare = (n.fat * 9) / kcal;
  if (n.protein >= 15 && pShare >= 0.30) set.add('high_protein');
  if (fShare > 0.45 || n.fat >= 20) set.add('high_fat');
  if (n.addedSugar >= 10 || (n.addedSugar * 4) / kcal >= 0.25) set.add('high_sugar');
  if (n.fat <= 8 && fShare <= 0.35) set.add('low_fat');
  if (n.addedSugar <= 5) set.add('low_sugar');
  if (set.has('high_fat') || set.has('fried')) set.delete('low_fat');
  if (set.has('high_sugar')) set.delete('low_sugar');
  if (set.has('fried') || set.has('processed')) set.delete('whole_food');
  return set;
}

function buildCravingAdvice(result, grams) {
  const date = todayStr();
  const totals = totalsFor(date);
  const t = state.targets;
  const en = energyFor(date);
  const budgetKcal = Math.round(t.kcal + en.exerciseKcal);
  const consumedKcal = Math.round(totals.kcal);
  const remBefore = budgetKcal - consumedKcal;
  const n = cravingNutrientsFor(result, grams);
  const remAfter = remBefore - n.kcal;
  const alreadyOver = remBefore < 0;
  const excess = Math.max(0, n.kcal - remBefore);
  const proteinRem = round1(t.protein - totals.protein);
  const fatRem = round1(t.fat - totals.fat);
  const sugarRem = round1(t.addedSugar - totals.addedSugar);
  const tags = cravingHealthTags(result, n);
  const positive = CRAVING_POSITIVE_TAGS.filter((k) => tags.has(k));
  const negatives = CRAVING_NEGATIVE_TAGS.filter((k) => tags.has(k));
  const blockingNegative = ['high_fat', 'high_sugar', 'fried'].some((k) => tags.has(k));
  const strongPositive = !blockingNegative && (tags.has('high_protein') || (tags.has('whole_food') && tags.has('low_fat') && tags.has('low_sugar')));

  let level;
  if (alreadyOver) level = 'avoid';
  else if (excess <= 0) level = strongPositive ? 'recommend' : 'ok';
  else if (excess <= 100) level = 'reduce';
  else if (strongPositive && excess <= 250) level = 'reduce';
  else level = 'avoid';

  const title = level === 'recommend' ? '推荐吃'
    : level === 'ok' ? '可以吃'
      : level === 'reduce' ? (strongPositive ? '推荐减量吃' : '减量 / 分食')
        : '不建议吃';

  const proteinAfter = round1(totals.protein + n.protein);
  const carbsAfter = round1(totals.carbs + n.carbs);
  const fatAfter = round1(totals.fat + n.fat);
  const sugarAfter = round1(totals.addedSugar + n.addedSugar);
  const sugarOver = sugarAfter > t.addedSugar + 0.05;

  const notes = [];
  if (sugarOver) {
    notes.push({ type: 'warn', text: `添加糖约 ${fmtG(n.addedSugar)}g，超过今日建议上限（≤${fmtG(t.addedSugar)}g）约 ${fmtG(sugarAfter - t.addedSugar)}g` });
  } else if (n.addedSugar >= 10) {
    notes.push({ type: 'warn', text: `添加糖约 ${fmtG(n.addedSugar)}g，占今日建议上限约 ${Math.round((n.addedSugar / Math.max(1, t.addedSugar)) * 100)}%，偏高` });
  }
  if (remAfter <= 0) {
    notes.push({ type: 'warn', text: `吃完后今日热量预算${remAfter < 0 ? '会超支' : '正好用完'}，后续不宜再吃正餐或零食（喝水、无糖茶没问题）` });
  } else if (remAfter < 150) {
    notes.push({ type: 'info', text: `吃完只剩 ${fmtInt(remAfter)} kcal，后面尽量不要再加餐，下一餐清淡些。` });
  }

  let suggestion;
  if (level === 'recommend') {
    if (tags.has('high_protein')) {
      const extras = [tags.has('low_fat') ? '低脂' : '', tags.has('low_sugar') ? '低添加糖' : ''].filter(Boolean).join('、');
      suggestion = `推荐食用：${result.name}属于优质蛋白${extras ? '，' + extras : ''}${proteinRem > 0.5 ? `，正好补足今日蛋白质缺口` : ''}。优先选无糖/少油做法，按这份量吃即可。`;
    } else {
      suggestion = '推荐食用：属于天然、低脂低糖的选择，解馋的同时不会给今天增加太多负担。';
    }
  } else if (level === 'ok') {
    if (negatives.length) {
      const tip = tags.has('high_sugar') ? '下次优先选无糖/半糖' : tags.has('fried') ? '下次可换烤/煮做法' : '注意控制份量';
      suggestion = `今天预算还够，可以少量解馋，但不建议经常吃；${tip}。`;
    } else if (tags.has('high_protein')) {
      suggestion = '在今日预算内可以吃，也有一定蛋白质；注意别影响正餐，适量即可。';
    } else {
      suggestion = '在今日预算内可以吃，注意别影响正餐和蛋白质摄入，适量解馋就好。';
    }
  } else if (level === 'reduce') {
    if (strongPositive) {
      suggestion = `营养方向不错${tags.has('high_protein') ? '（优质蛋白）' : ''}，但今天热量余量有限，建议减量后吃：比如只吃半份，或下一餐少些主食和油。`;
    } else if (excess > 0) {
      suggestion = `只超出约 ${fmtInt(excess)} kcal，如果很想吃，建议减量或分食（如只吃一半、选小份），下一餐少油少主食来平衡。`;
    } else {
      suggestion = '建议减量或分食，下一餐减少主食和油脂来平衡一下。';
    }
  } else {
    if (strongPositive) {
      suggestion = `虽然是${tags.has('high_protein') ? '优质蛋白' : '营养不错的选择'}，但今天已经超出目标 ${fmtInt(Math.max(0, -remBefore))} kcal，建议改到明天再吃，或换成更小份。`;
    } else if (excess > 0) {
      suggestion = `今天热量已经装不下这份了（会超约 ${fmtInt(excess)} kcal），建议先不吃，或换成更轻的替代：无糖茶、无糖酸奶、水果、少量坚果；真想吃可以明天留出预算。`;
    } else {
      suggestion = '今天已经超出目标，建议先不吃，或换成无糖茶、水果、无糖酸奶等更轻的选择。';
    }
  }

  return {
    date, budgetKcal, consumedKcal, remBefore, remAfter, excess, alreadyOver,
    consumed: { kcal: consumedKcal, protein: round1(totals.protein), carbs: round1(totals.carbs), fat: round1(totals.fat), addedSugar: round1(totals.addedSugar) },
    targets: { protein: t.protein, carbs: t.carbs, fat: t.fat, addedSugar: t.addedSugar },
    n, tags: Array.from(tags), positive, negatives,
    level, title, strongPositive, suggestion, notes,
    proteinAfter, carbsAfter, fatAfter, sugarAfter, sugarOver,
    proteinRem, fatRem, sugarRem,
  };
}

function findJsonObject(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  if (start < 0) return null;
  let depth = 0, inStr = false, escaped = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

function parseAiNumber(v, fallback) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  if (typeof v === 'string') {
    const m = v.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : fallback;
  }
  return fallback;
}

function normalizeAiItem(raw) {
  const pick = (...keys) => { for (const k of keys) { if (raw[k] !== undefined && raw[k] !== null && raw[k] !== '') return raw[k]; } return undefined; };
  const name = String(pick('name', 'dish', 'food', '菜名', '食物') || '').trim().slice(0, 30) || '未命名食物';
  let grams = parseAiNumber(pick('grams', 'weight', '克数', '重量', 'g'), 100);
  grams = Math.round(clamp(grams > 0 ? grams : 100, 1, 3000));
  let protein = clamp(parseAiNumber(pick('protein', 'protein_g', '蛋白质', '蛋白'), 0), 0, 500);
  let fat = clamp(parseAiNumber(pick('fat', '脂肪'), 0), 0, 500);
  let carbs = clamp(parseAiNumber(pick('carbs', 'carb', 'carbohydrate', 'carbohydrates', '碳水', '碳水化合物'), 0), 0, 1000);
  let addedSugar = clamp(parseAiNumber(pick('addedSugar', 'added_sugar', 'sugar', '添加糖', '糖'), 0), 0, 500);
  let kcal = parseAiNumber(pick('kcal', 'calories', 'energy', '热量', '卡路里'), NaN);
  if (!Number.isFinite(kcal)) kcal = protein * 4 + carbs * 4 + fat * 9;
  kcal = clamp(kcal, 0, 8000);
  let confidence = parseAiNumber(pick('confidence', '置信度', 'conf'), 0.6);
  if (confidence > 1 && confidence <= 100) confidence = confidence / 100;
  confidence = clamp(confidence, 0, 1);
  const note = String(pick('note', '备注', 'remark', 'comment') || '').trim().slice(0, 120);
  return {
    name, grams, kcal: Math.round(kcal), protein: round1(protein), fat: round1(fat),
    carbs: round1(carbs), addedSugar: round1(addedSugar), confidence: round2(confidence), note,
  };
}

function parseAiResult(text) {
  const rawText = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const jsonText = findJsonObject(rawText);
  if (!jsonText) {
    const err = new Error('empty result');
    err.code = 'parse';
    throw err;
  }
  let obj;
  try {
    obj = JSON.parse(jsonText.replace(/,\s*([}\]])/g, '$1'));
  } catch (e) {
    const err = new Error('invalid json');
    err.code = 'parse';
    throw err;
  }
  if (!obj || typeof obj !== 'object') {
    const err = new Error('invalid result'); err.code = 'parse'; throw err;
  }
  const rawItems = Array.isArray(obj.items) ? obj.items
    : Array.isArray(obj.foods) ? obj.foods
      : (obj.name || obj.dish || obj.kcal ? [obj] : []);
  const items = rawItems.filter((x) => x && typeof x === 'object').slice(0, 8).map(normalizeAiItem);
  if (!items.length) {
    const err = new Error('no food'); err.code = 'no_food'; throw err;
  }
  let conf = parseAiNumber(obj.confidence, NaN);
  if (!Number.isFinite(conf)) conf = items.reduce((s, x) => s + x.confidence, 0) / items.length;
  if (conf > 1 && conf <= 100) conf = conf / 100;
  conf = clamp(conf, 0, 1);
  const note = String(obj.note || obj.remark || obj['备注'] || '').trim().slice(0, 200);
  return { items, confidence: round2(conf), note };
}

/* Parse the per-100 nutrition JSON returned by callFoodByName (used by the custom food form). */
function parseFoodNameResult(text) {
  const rawText = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const jsonText = findJsonObject(rawText);
  if (!jsonText) {
    const err = new Error('empty result');
    err.code = 'parse';
    throw err;
  }
  let obj;
  try {
    obj = JSON.parse(jsonText.replace(/,\s*([}\]])/g, '$1'));
  } catch (e) {
    const err = new Error('invalid json');
    err.code = 'parse';
    throw err;
  }
  if (!obj || typeof obj !== 'object') {
    const err = new Error('invalid result');
    err.code = 'parse';
    throw err;
  }
  const pick = (...keys) => {
    for (const k of keys) {
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    }
    return undefined;
  };
  let kcal = parseAiNumber(pick('kcal', 'calories', 'energy', '热量', '卡路里'), NaN);
  const protein = round1(clamp(parseAiNumber(pick('protein', 'protein_g', '蛋白质'), 0), 0, 100));
  const fat = round1(clamp(parseAiNumber(pick('fat', '脂肪'), 0), 0, 100));
  const carbs = round1(clamp(parseAiNumber(pick('carbs', 'carb', 'carbohydrate', 'carbohydrates', '碳水', '碳水化合物'), 0), 0, 100));
  // added sugar is a subset of total carbs: clamp it so it can never exceed carbs
  const rawSugar = parseAiNumber(pick('addedSugar', 'added_sugar', 'sugar', '添加糖', '糖'), 0);
  const sugarClamped = rawSugar > carbs + 0.05;
  const addedSugar = round1(clamp(rawSugar, 0, carbs));
  if (!Number.isFinite(kcal)) kcal = protein * 4 + carbs * 4 + fat * 9;
  kcal = Math.round(clamp(kcal, 0, 900));
  if (kcal <= 0 && protein <= 0 && fat <= 0 && carbs <= 0) {
    const err = new Error('no food');
    err.code = 'no_food';
    throw err;
  }
  let confidence = parseAiNumber(pick('confidence', '置信度', 'conf'), 0.6);
  if (confidence > 1 && confidence <= 100) confidence = confidence / 100;
  confidence = clamp(confidence, 0, 1);
  const rawName = String(pick('name', 'food', '菜名', '名称') || '').trim();
  const rawUnit = String(pick('baseUnit', 'unit', '单位') || '').toLowerCase();
  const drinkRe = /(豆浆|牛奶|奶|咖啡|拿铁|美式|茶|果汁|橙汁|椰汁|可乐|汽水|饮|酒|水|ml|毫升)/i;
  const baseUnit = (rawUnit === 'ml' || rawUnit === '毫升') ? 'ml'
    : (rawUnit === 'g' || rawUnit === '克') ? 'g'
      : (drinkRe.test(rawName || rawText) ? 'ml' : 'g');
  let servingName = String(pick('servingName', 'serving_name', '一份名称') || '').trim().slice(0, 4);
  if (!servingName) servingName = baseUnit === 'ml' ? '杯' : '份';
  let servingGrams = parseAiNumber(pick('servingGrams', 'serving_grams', '一份克数'), NaN);
  if (!Number.isFinite(servingGrams) || servingGrams <= 0) servingGrams = baseUnit === 'ml' ? 250 : 100;
  servingGrams = Math.round(clamp(servingGrams, 1, 5000));
  let note = String(pick('note', '备注', 'remark', 'comment') || '').trim();
  if (sugarClamped) note = `${note ? note + '；' : ''}AI 给出的添加糖高于总碳水，已按碳水上限校正`;
  note = note.slice(0, 200);
  return {
    name: rawName.slice(0, 24),
    baseUnit,
    kcal,
    protein,
    fat,
    carbs,
    addedSugar,
    confidence: round2(confidence),
    servingName,
    servingGrams,
    note,
  };
}

/* Parse the JSON returned by callSugarEstimate. addedSugar is always clamped to [0, carbs]. */
function parseSugarResult(text, carbs) {
  const rawText = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const jsonText = findJsonObject(rawText);
  if (!jsonText) {
    const err = new Error('empty result');
    err.code = 'parse';
    throw err;
  }
  let obj;
  try {
    obj = JSON.parse(jsonText.replace(/,\s*([}\]])/g, '$1'));
  } catch (e) {
    const err = new Error('invalid json');
    err.code = 'parse';
    throw err;
  }
  if (!obj || typeof obj !== 'object') {
    const err = new Error('invalid result');
    err.code = 'parse';
    throw err;
  }
  const pick = (...keys) => {
    for (const k of keys) {
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    }
    return undefined;
  };
  const raw = parseAiNumber(pick('addedSugar', 'added_sugar', 'sugar', '添加糖', '糖'), NaN);
  if (!Number.isFinite(raw)) {
    const err = new Error('no sugar result');
    err.code = 'no_food';
    throw err;
  }
  const cap = clamp(Number(carbs) || 0, 0, 100);
  const clamped = raw > cap + 0.05;
  const addedSugar = round1(clamp(raw, 0, cap));
  let confidence = parseAiNumber(pick('confidence', '置信度', 'conf'), 0.6);
  if (confidence > 1 && confidence <= 100) confidence = confidence / 100;
  confidence = clamp(confidence, 0, 1);
  let note = String(pick('note', '备注', 'remark', 'comment') || '').trim();
  if (clamped) note = `${note ? note + '；' : ''}AI 给出的糖分高于总碳水，已按碳水上限校正`;
  return { addedSugar, confidence: round2(confidence), note: note.slice(0, 200), clamped };
}

function mapAiError(err) {
  const code = String(err && (err.error && err.error.code || err.code) || '');
  const status = err && err.status;
  if (code === 'login_required' || status === 401) {
    return { code: 'login', message: '登录已过期，请重新登录后再用 AI 估算。', hint: '重新登录后，回到「记录」页再拍一张即可。', retry: false };
  }
  if (code === 'capability_disabled') return { code: 'disabled', message: 'AI 服务当前未开启。', hint: '可以先用手动搜索或食物库记录。', retry: false };
  if (code === 'model_not_granted') return { code: 'model', message: '当前账号暂未开通可用的识图模型。', hint: '请先手动搜索记录，或稍后再试。', retry: false };
  if (code === 'no_vision_model') return { code: 'no_model', message: '当前没有可用的识图模型。', hint: '请改用手动搜索或食物库记录。', retry: false };
  if (code === 'no_model') return { code: 'no_model', message: '当前没有可用的估算模型。', hint: '请改用手动搜索或食物库记录。', retry: false };
  if (code === 'no_food') return { code: 'no_food', message: '没有识别到食物。', hint: '尽量拍全整餐、光线充足、少遮挡，或手动搜索。', retry: true };
  if (code === 'quota_rate_limited') return { code: 'rate', message: '请求有点频繁，请稍等片刻再试。', hint: '等几秒后点「再试一次」，或先手动记录。', retry: true };
  if (code.startsWith('quota_')) return { code: 'quota', message: '今日 AI 服务额度已用完。', hint: '明天再来，或先用食物库和手动搜索。', retry: false };
  if (code === 'gateway_stream_interrupted') return { code: 'busy', message: '识别过程被中断了。', hint: '检查网络后可以再试一次，或手动搜索。', retry: true };
  if (code.startsWith('gateway_') || code.startsWith('model_') || code.startsWith('internal_')) {
    return { code: 'busy', message: '识别服务暂时繁忙。', hint: '稍后再试，或先手动搜索记录。', retry: true };
  }
  if (code.startsWith('request_')) return { code: 'request', message: '这张照片没能识别成功。', hint: '换一张更清晰、拍全整餐的照片，或手动搜索。', retry: true };
  if (code.startsWith('auth_')) return { code: 'auth', message: '应用授权校验失败，请在正式发布地址打开应用。', hint: '如果仍然失败，请稍后再试或手动搜索。', retry: false };
  if (code === 'timeout') return { code: 'timeout', message: '识别超时了。', hint: '请检查网络后重试，或手动搜索。', retry: true };
  if (code === 'parse') return { code: 'parse', message: 'AI 返回的结果没能解析。', hint: '可以再试一次，或手动搜索。', retry: true };
  return { code: 'unknown', message: '识别失败，请稍后重试。', hint: '也可以先手动搜索或使用食物库。', retry: true };
}

/* Error mapping for "AI identify by name" inside the custom food form (manual filling is always available). */
function mapFoodNameAiError(err) {
  const code = String(err && (err.error && err.error.code || err.code) || '');
  const status = err && err.status;
  if (code === 'login_required' || status === 401) return { code: 'login', message: '登录已过期，请重新登录后再用 AI 识别。', hint: '也可以直接在下方手动填写营养数值。', retry: false };
  if (code === 'capability_disabled') return { code: 'disabled', message: 'AI 服务当前未开启。', hint: '请直接在下方手动填写营养数值。', retry: false };
  if (code === 'model_not_granted' || code === 'no_model') return { code: 'no_model', message: '当前没有可用的估算模型。', hint: '请直接在下方手动填写营养数值。', retry: false };
  if (code === 'no_food') return { code: 'no_food', message: '没能识别出这种食物的营养。', hint: '把名称写得更具体一些（如品牌、口味或做法）再试，或直接手动填写。', retry: true };
  if (code === 'quota_rate_limited') return { code: 'rate', message: '请求有点频繁，请稍等几秒再试。', hint: '也可以直接手动填写。', retry: true };
  if (code.startsWith('quota_')) return { code: 'quota', message: '今日 AI 服务额度已用完。', hint: '可以手动填写，或明天再来。', retry: false };
  if (code === 'timeout') return { code: 'timeout', message: 'AI 识别超时了。', hint: '请检查网络后重试，或直接手动填写。', retry: true };
  if (code === 'parse') return { code: 'parse', message: 'AI 返回的结果没能解析。', hint: '可以再试一次，或直接手动填写。', retry: true };
  if (code.startsWith('gateway_') || code.startsWith('model_') || code.startsWith('internal_')) {
    return { code: 'busy', message: '识别服务暂时繁忙，请稍后再试。', hint: '也可以直接手动填写。', retry: true };
  }
  if (code.startsWith('auth_')) return { code: 'auth', message: '应用授权校验失败，请在正式发布地址打开应用。', hint: '也可以直接手动填写。', retry: false };
  return { code: 'unknown', message: '识别失败，请稍后重试。', hint: '也可以直接手动填写营养数值。', retry: true };
}

/* ---------- custom food name matching (AI results / composer) ---------- */
function normalizeFoodName(s) {
  return String(s || '').toLowerCase()
    .replace(/[（(【\[].*?[)）\]】]/g, '')
    .replace(/[\s·・•,，。.、:：;；_\-/\\'"“”‘’]/g, '')
    .trim();
}

/* Find the user's own custom food that best matches a dish name. */
function findCustomFoodByName(name) {
  const n = normalizeFoodName(name);
  if (!n) return null;
  const customs = state.customFoods.filter((f) => !f.deletedAt);
  if (!customs.length) return null;
  const exact = customs.find((f) => normalizeFoodName(f.name) === n);
  if (exact) return exact;
  if (n.length < 2) return null;
  const cands = customs.filter((f) => {
    const fn = normalizeFoodName(f.name);
    if (!fn || fn.length < 2) return false;
    return n.includes(fn) || fn.includes(n);
  });
  if (!cands.length) return null;
  cands.sort((a, b) => Math.abs(normalizeFoodName(a.name).length - n.length) - Math.abs(normalizeFoodName(b.name).length - n.length));
  return cands[0];
}
