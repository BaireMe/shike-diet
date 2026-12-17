/* ============================================================
   1. Constants, icons, seed data, utilities
   ============================================================ */

const APP_VERSION = 1;
const CLOUD_TABLE = 'diet_state';
const AI_DEFAULT_LIMIT = 8;
const STORAGE_PREFIX = 'shike_state_v1_';
const LAST_SESSION_KEY = 'shike_last_session_v1';
const AUTHORIZED_PHONES_KEY = 'shike-authorized-phones-v1';
const APP_ID = 'shike';

/* publicConfig returned by WorkBuddy Cloud Service activation.
   These are app-facing public values (no secret); endpoint must be passed explicitly. */
const PUBLIC_CONFIG = Object.freeze({
  endpoint: 'https://fit-diet-log-02469.app.workbuddy.host',
  shareCode: 'XXBOA2A37M',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_RVJ4Nc9Q5Kfo3AhMsP26Fq_csVjQ48WjNG4KvIeLAvV5BSJmkXHxqmb',
});

/* 新手机号首次验证码注册需要的邀请码（可配置多个；比较时忽略大小写与首尾空格）。
   仅作为非私有版本的前端注册入口门槛；私有版本改由云数据库 RPC 校验，发布前请替换默认值。 */
const INVITE_CODES = Object.freeze(['SHIKE2026']);

/* 版本类型：private = 站长私有版本（使用个人云服务与云数据库邀请码 RPC）；
   public / 其他版本 = 不调用私有云数据库 RPC，保持原有本地逻辑。 */
const APP_EDITION = 'private';
const CLOUD_INVITE_RPC_ENABLED = APP_EDITION === 'private';

const MEALS = {
  breakfast: { label: '早餐', icon: 'sun', accent: '#c07a18', soft: '#fbf0dc' },
  lunch: { label: '午餐', icon: 'bowl', accent: '#3f66cc', soft: '#e9eefc' },
  dinner: { label: '晚餐', icon: 'moon', accent: '#7654a0', soft: '#f0e9f8' },
  post: { label: '练后', icon: 'dumbbell', accent: '#5b7a1e', soft: '#eef4dc' },
  snack: { label: '零食', icon: 'apple', accent: '#c0567a', soft: '#fbeaf0' },
};
const MEAL_ORDER = ['breakfast', 'lunch', 'dinner', 'post', 'snack'];

const CATEGORIES = ['全部', '主食', '蛋白', '豆奶', '蔬果', '外卖', '饮品', '加餐', '自定义'];
const CATEGORY_CLASS = {
  主食: 'staple', 蛋白: 'protein', 豆奶: 'soy', 蔬果: 'produce',
  外卖: 'takeout', 饮品: 'drink', 加餐: 'snack', 自定义: 'custom',
};
const CATEGORY_INITIAL = {
  主食: '主', 蛋白: '蛋', 豆奶: '豆', 蔬果: '蔬', 外卖: '外', 饮品: '饮', 加餐: '加', 自定义: '自',
};

const ICON_PATHS = {
  home: '<path d="M3.5 10.8 12 3.5l8.5 7.3V20a.8.8 0 0 1-.8.8h-5v-6.3H9.3v6.3h-5a.8.8 0 0 1-.8-.8z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chart: '<path d="M4 20V11M10 20V5M16 20v-6M3 20h18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  camera: '<path d="M4 8h3l1.4-2.2h7.2L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.2" r="3.4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 17 5-5 4 4 3-3 5 5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.5 4.5l1.6 1.6M17.9 17.9l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.5 19.5l1.6-1.6M17.9 6.1l1.6-1.6"/>',
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M8 8.5c0-1.6 1.4-1.8 1.4-3.4M12 8.5c0-1.6 1.4-1.8 1.4-3.4M16 8.5c0-1.6 1.4-1.8 1.4-3.4"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  moon: '<path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a7.2 7.2 0 1 0 11.1 11.1z"/>',
  sparkles: '<path d="m11 3 1.6 4.4L17 9l-4.4 1.6L11 15l-1.6-4.4L5 9l4.4-1.6z"/><path d="m18 14 .8 2.2 2.2.8-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z"/>',
  chevronLeft: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  chevronRight: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5"/>',
  scale: '<rect x="3.5" y="4" width="17" height="16" rx="4"/><path d="M8 9.5a5.5 5.5 0 0 1 8 0M12 12.5v2.5"/>',
  ruler: '<path d="m4 15.5 11.5-11.5 4.5 4.5L8.5 20z"/><path d="m8 11.5 1.8 1.8M11 8.5l1.8 1.8M14 5.5l1.8 1.8"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.6 1.4A4 4 0 0 1 17.5 18.5z"/>',
  cloudOff: '<path d="M3 3l18 18M7.5 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 9.6-2.3M15.5 7.8a6 6 0 0 1 2.5 2.1A4 4 0 0 1 17.5 18.5H9"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.2-4.2L4 8.5M4 4.5v4h4M4 13a8 8 0 0 0 14.2 4.2L20 15.5M20 19.5v-4h-4"/>',
  download: '<path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5M4.5 20h15"/>',
  upload: '<path d="M12 15.5v-11M7.5 8.5 12 4l4.5 4.5M4.5 20h15"/>',
  install: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M12 7v6M9.5 10.5 12 13l2.5-2.5"/>',
  logout: '<path d="M10 4H5.5a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 5.5 20H10M14.5 8l4 4-4 4M18.5 12H9"/>',
  lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="3"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
  alert: '<path d="M12 3.5 21.5 20h-19z"/><path d="M12 9.5v4.5M12 17v.2"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.2-4.2L4 8.5M4 4.5v4h4M4 13a8 8 0 0 0 14.2 4.2L20 15.5M20 19.5v-4h-4"/>',
  flame: '<path d="M12 21c3.9 0 6.5-2.6 6.5-6.2 0-2.7-1.5-4.7-3.3-6.4-.4 1.3-1 2.2-2 3-.2-3.1-1.7-6.1-4.4-8.4.2 3-1.1 5.2-2.4 7.2-.7 1.1-1 2.4-1 3.9C5.4 18.2 8.1 21 12 21z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  edit: '<path d="M4 20h4l11-11-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  login: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M9.5 8l-4 4 4 4M5.5 12H15"/>',
  shield: '<path d="M12 3 20 6v6c0 4.6-3.2 7.7-8 9-4.8-1.3-8-4.4-8-9V6z"/><path d="m8.5 12 2.4 2.4 4.6-4.8"/>',
  smartphone: '<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M10.5 18.5h3"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bolt: '<path d="M13 2.5 5.5 13.5h5.2L10 21.5l7.5-11h-5.2z"/>',
  bike: '<circle cx="5.5" cy="17" r="3.2"/><circle cx="18.5" cy="17" r="3.2"/><path d="M5.5 17 9 9.5h5l4.5 7.5M9 9.5l3.5 7.5M14 9.5l1.2-2.8h2.6"/>',
  waves: '<path d="M3 8c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M3 13c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M3 18c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0"/>',
  apple: '<path d="M12 7.8c-1.3-1.5-3.4-1.9-5.1-.8-1.9 1.2-2.8 3.7-2.2 6 .6 2.9 2.6 6 4.5 6 .8 0 1.3-.5 2.8-.5s2 .5 2.8.5c1.9 0 3.9-3.1 4.5-6 .6-2.3-.3-4.8-2.2-6-1.7-1.1-3.8-.7-5.1.8z"/><path d="M12 7.8c.1-2 1.4-3.5 3.4-4"/>',
};

function icon(name, size = 20) {
  const p = ICON_PATHS[name] || '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

/* Original bean-character brand mark: a round yellow bean kid munching a rice ball.
   (Inspired by "bean mascot" vibes, drawn from scratch for 食刻.) */
function beanSvg() {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect width="64" height="64" rx="15" fill="#173d2f"/>
    <circle cx="32" cy="32" r="21" fill="#1f4936"/>
    <ellipse cx="26.2" cy="48.6" rx="4.3" ry="2.7" fill="#f2b705"/>
    <ellipse cx="37.8" cy="48.6" rx="4.3" ry="2.7" fill="#f2b705"/>
    <path d="M32 11c8.3 0 13 6.4 13 15.6V36c0 7.3-5.5 12-13 12s-13-4.7-13-12V26.6C19 17.4 23.7 11 32 11z" fill="#ffd93d"/>
    <path d="M43.2 38.4 44.8 43.6" stroke="#f2b705" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M46.8 37.6c.9 0 1.6.5 2 1.3l4 7c.7 1.2-.1 2.7-1.5 2.7H42.3c-1.4 0-2.2-1.5-1.5-2.7l4-7c.4-.8 1.1-1.3 2-1.3z" fill="#fffdf8"/>
    <rect x="44.4" y="44.6" width="4.8" height="4.2" rx="1.1" fill="#173d2f"/>
    <circle cx="27.2" cy="27.6" r="2.3" fill="#173d2f"/>
    <circle cx="36.8" cy="27.6" r="2.3" fill="#173d2f"/>
    <circle cx="26.5" cy="26.9" r="0.75" fill="#fffdf8"/>
    <circle cx="36.1" cy="26.9" r="0.75" fill="#fffdf8"/>
    <circle cx="22.3" cy="33" r="2.1" fill="#f29b6e"/>
    <circle cx="41.7" cy="33" r="2.1" fill="#f29b6e"/>
    <ellipse cx="32" cy="38.2" rx="4.5" ry="5.3" fill="#173d2f"/>
    <ellipse cx="32" cy="42.1" rx="3" ry="1.9" fill="#f26b3a"/>
    <path d="M52.5 10.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="#ffe98a" opacity=".9"/>
  </svg>`;
}

/* ============================================================
   Goals, activity levels, exercises
   ============================================================ */
const GOALS = {
  cut: { label: '减脂', badge: '减脂期', desc: '温和热量缺口，优先减掉腹部脂肪，同时保住肌肉', proteinPerKg: 2.0 },
  recomp: { label: '减脂增肌', badge: '减脂增肌期', desc: '小幅缺口 + 高蛋白 + 力量训练，减脂同时增肌', proteinPerKg: 2.0 },
  bulk: { label: '增肌', badge: '增肌期', desc: '小幅热量盈余，给肌肉增长提供原料', proteinPerKg: 1.8 },
  maintain: { label: '保持', badge: '保持期', desc: '按日常消耗吃，保持体重和训练状态', proteinPerKg: 1.6 },
};
const GOAL_ORDER = ['cut', 'recomp', 'bulk', 'maintain'];
const PACES = {
  gentle: { label: '温和', desc: '更容易坚持，训练状态更稳' },
  standard: { label: '标准', desc: '进度更快，需要执行得更严格' },
};
const GOAL_DELTAS = {
  cut: { gentle: -350, standard: -550 },
  recomp: { gentle: -200, standard: -350 },
  bulk: { gentle: 200, standard: 350 },
  maintain: { gentle: 0, standard: 0 },
};
const ACTIVITY_LEVELS = {
  sedentary: { label: '几乎不运动', desc: '久坐为主，平时很少走动', factor: 1.2 },
  light: { label: '每周 1–2 次', desc: '偶尔散步或轻度运动', factor: 1.375 },
  moderate: { label: '每周 3–4 次', desc: '规律力量训练或有氧', factor: 1.55 },
  active: { label: '每周 5–6 次', desc: '训练频率较高', factor: 1.725 },
  very: { label: '几乎每天', desc: '每天训练或体力工作', factor: 1.9 },
};
const ACTIVITY_ORDER = ['sedentary', 'light', 'moderate', 'active', 'very'];
const EXERCISE_TYPES = [
  { id: 'strength', name: '力量训练', icon: 'dumbbell', mets: { light: 3.5, moderate: 5.0, hard: 6.0 } },
  { id: 'run', name: '跑步', icon: 'flame', mets: { light: 7.0, moderate: 9.0, hard: 11.0 } },
  { id: 'walk', name: '快走', icon: 'bolt', mets: { light: 3.5, moderate: 4.3, hard: 5.0 } },
  { id: 'cycle', name: '骑行', icon: 'bike', mets: { light: 4.0, moderate: 6.8, hard: 8.0 } },
  { id: 'swim', name: '游泳', icon: 'waves', mets: { light: 5.0, moderate: 7.0, hard: 9.0 } },
  { id: 'rope', name: '跳绳', icon: 'bolt', mets: { light: 8.0, moderate: 10.0, hard: 12.0 } },
  { id: 'ball', name: '球类运动', icon: 'target', mets: { light: 5.0, moderate: 6.5, hard: 8.0 } },
  { id: 'other', name: '其他运动', icon: 'sparkles', mets: { light: 3.0, moderate: 4.5, hard: 6.0 } },
];
const INTENSITIES = { light: '轻松', moderate: '中等', hard: '高强度' };
const INTENSITY_ORDER = ['light', 'moderate', 'hard'];

/* ============================================================
   Food library (per 100 g / 100 ml)
   Values are common-reference estimates, not lab measurements.
   ============================================================ */
function food100(id, name, category, baseUnit, servingName, servingGrams, defaultAmount, kcal, protein, fat, carbs, addedSugar, note = '') {
  return {
    id, name, category, baseUnit, servingName, servingGrams, defaultAmount,
    per100: { kcal, protein, fat, carbs, addedSugar },
    note,
  };
}
/* For restaurant/takeout items defined per serving; convert to per-100 values. */
function foodServing(id, name, category, servingName, servingGrams, kcal, protein, fat, carbs, addedSugar, note = '') {
  const f = 100 / servingGrams;
  return {
    id, name, category, baseUnit: 'g', servingName, servingGrams, defaultAmount: servingGrams,
    per100: {
      kcal: round2(kcal * f), protein: round2(protein * f), fat: round2(fat * f),
      carbs: round2(carbs * f), addedSugar: round2(addedSugar * f),
    },
    note,
  };
}

const FOODS = [
  // 主食
  food100('egg_roll', '双蛋肠粉', '主食', 'g', '份', 280, 280, 161, 8.2, 5.7, 18.6, 1.4, '按常见双蛋肠粉（含酱汁与少量油）估算；不同店家差异较大。'),
  food100('rice', '米饭（熟）', '主食', 'g', '碗', 150, 150, 116, 2.6, 0.3, 25.9, 0),
  food100('oats', '燕麦片（干）', '主食', 'g', '份', 50, 50, 377, 15, 6.7, 66, 0, '按干燕麦计重，50g 约为常见一次冲泡量。'),
  food100('whole_wheat_bread', '全麦面包', '主食', 'g', '片', 35, 70, 246, 9.5, 3.3, 45, 3.5),
  food100('sweet_potato', '蒸红薯', '主食', 'g', '份', 200, 200, 86, 1.6, 0.1, 20.1, 0),
  food100('corn', '煮玉米', '主食', 'g', '根', 200, 200, 112, 4, 1.2, 22.8, 0, '按可食部分约 200g 估算。'),
  // 蛋白
  food100('chicken_breast', '鸡胸肉（熟）', '蛋白', 'g', '份', 150, 150, 165, 31, 3.6, 0, 0),
  food100('egg', '鸡蛋（煮）', '蛋白', 'g', '个', 50, 50, 143, 12.6, 9.5, 0.7, 0),
  food100('lean_beef', '瘦牛肉（熟）', '蛋白', 'g', '份', 150, 150, 170, 26, 7, 0, 0),
  food100('salmon', '三文鱼', '蛋白', 'g', '份', 150, 150, 208, 20, 13, 0, 0),
  food100('basa', '巴沙鱼', '蛋白', 'g', '份', 150, 150, 90, 18, 1.5, 0, 0),
  food100('shrimp', '虾仁', '蛋白', 'g', '份', 150, 150, 99, 24, 0.3, 0, 0),
  food100('tofu', '北豆腐', '蛋白', 'g', '份', 150, 150, 116, 12.2, 7.2, 2.9, 0),
  food100('whey', '乳清蛋白粉', '蛋白', 'g', '勺', 30, 30, 400, 80, 6.7, 10, 3, '1 勺约 30g，含蛋白约 24g；按常见乳清蛋白估算。'),
  // 豆奶
  food100('soy_milk', '低糖豆浆', '豆奶', 'ml', '杯', 250, 250, 61, 5.5, 2.0, 5.2, 4.3, '按 5.5g 蛋白、5.2g 碳水、4.3g 糖/100ml 计算；脂肪为估算值，糖计入添加糖。'),
  food100('milk', '全脂牛奶', '豆奶', 'ml', '杯', 250, 250, 65, 3.3, 3.6, 4.9, 0, '牛奶中的乳糖为天然糖，不计入添加糖。'),
  food100('yogurt', '无糖酸奶', '豆奶', 'g', '杯', 150, 150, 62, 3.5, 3.3, 4.7, 0),
  // 蔬果
  food100('broccoli', '西兰花', '蔬果', 'g', '份', 200, 200, 34, 2.8, 0.4, 6.6, 0),
  food100('mixed_veg', '时蔬（少油）', '蔬果', 'g', '份', 200, 200, 22, 1.6, 0.3, 3.8, 0, '按清炒少油估算，约 200g 一份。'),
  food100('tomato', '番茄', '蔬果', 'g', '份', 150, 150, 18, 0.9, 0.2, 3.9, 0),
  food100('apple', '苹果', '蔬果', 'g', '个', 200, 200, 52, 0.3, 0.2, 13.8, 0, '水果中的天然糖不计入添加糖。'),
  food100('banana', '香蕉', '蔬果', 'g', '根', 120, 120, 93, 1.4, 0.2, 22, 0, '1 根约 120g（去皮）；天然糖不计入添加糖。'),
  // 外卖
  foodServing('takeout_generic', '外卖套餐（通用估算）', '外卖', '份', 600, 650, 30, 24, 75, 8, '按一荤一素一饭的常见外卖估算；建议拍照或用实际菜品替换。'),
  foodServing('takeout_huangmenji', '黄焖鸡米饭', '外卖', '份', 600, 780, 38, 32, 80, 9, '按带皮鸡肉、浓汁和一份米饭估算。'),
  foodServing('takeout_salad', '轻食鸡胸沙拉', '外卖', '份', 400, 430, 35, 18, 35, 6, '按鸡胸 120g、蔬菜、主食与酱汁估算。'),
  foodServing('takeout_beef_noodle', '牛肉面', '外卖', '份', 600, 620, 28, 18, 85, 6, '按一碗含汤面、牛肉和少量油估算。'),
  foodServing('takeout_rice_bowl', '盖浇饭', '外卖', '份', 550, 720, 26, 24, 95, 10, '按一份米饭 + 一份荤素浇头估算。'),
  foodServing('takeout_malatang', '麻辣烫', '外卖', '份', 600, 650, 28, 28, 68, 10, '按常见丸子、豆制品、蔬菜与麻酱/红油估算。'),
  // 饮品
  food100('latte', '无糖拿铁', '饮品', 'ml', '杯', 300, 300, 40, 2.2, 2.0, 3.5, 0),
  food100('americano', '美式咖啡', '饮品', 'ml', '杯', 300, 300, 2, 0.1, 0, 0.3, 0),
  food100('milk_tea', '奶茶（全糖）', '饮品', 'ml', '杯', 500, 500, 70, 1, 2.5, 11, 9, '含糖饮料，建议每周不超过 1–2 份。'),
  food100('cola', '可乐', '饮品', 'ml', '罐', 330, 330, 43, 0, 0, 10.6, 10.6, '含糖饮料，建议每周不超过 1–2 份。'),
  food100('orange_juice', '橙汁', '饮品', 'ml', '杯', 250, 250, 45, 0.7, 0.2, 10.4, 8.4),
  food100('beer', '啤酒', '饮品', 'ml', '罐', 330, 330, 43, 0.5, 0, 3.6, 0),
  // 加餐
  food100('oil', '烹调油', '加餐', 'g', '茶匙', 5, 5, 899, 0, 99.9, 0, 0, '1 茶匙约 5g；外卖的油已包含在对应菜品估算中。'),
  food100('nuts', '混合坚果', '加餐', 'g', '小把', 25, 25, 600, 18, 50, 20, 0),
];

const RECOMMENDED_TARGETS = Object.freeze({ kcal: 2300, protein: 160, fat: 70, carbs: 240, addedSugar: 25 });
const TARGET_RANGES = Object.freeze({
  kcal: [2200, 2400], protein: [150, 165], fat: [65, 75], carbs: [220, 260], addedSugar: [0, 25],
});
const TARGET_LABELS = Object.freeze({ kcal: '热量', protein: '蛋白质', fat: '脂肪', carbs: '碳水', addedSugar: '添加糖' });
const TARGET_UNITS = Object.freeze({ kcal: 'kcal', protein: 'g', fat: 'g', carbs: 'g', addedSugar: 'g' });

/* ============================================================
   Small utilities
   ============================================================ */
function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
function clampInt(n, min, max) { const v = parseInt(n, 10); return Number.isFinite(v) ? clamp(v, min, max) : min; }
function num(v, fallback = 0, min = -Infinity, max = Infinity) {
  const n = Number(v);
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
}
function round1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function roundAmount(n) { return Math.round((Number(n) || 0) * 10) / 10; }
function fmtInt(n) { return String(Math.round(Number(n) || 0)); }
function fmtG(n) {
  const v = round1(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
function fmtAmount(n) {
  const v = round1(n);
  return Number.isInteger(v) ? String(v) : String(parseFloat(v.toFixed(1)));
}
function fmtServings(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : String(parseFloat(v.toFixed(2)));
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function pad2(n) { return String(n).padStart(2, '0'); }
function dateStrFromDate(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function todayStr() { return dateStrFromDate(new Date()); }
function isValidDateStr(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseDate(s).getTime()); }
function parseDate(s) {
  const p = String(s || '').split('-').map(Number);
  return new Date(p[0], (p[1] || 1) - 1, p[2] || 1, 12, 0, 0, 0);
}
function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return dateStrFromDate(d);
}
function daysBetween(a, b) {
  const da = parseDate(a), db = parseDate(b);
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
function weekdayName(s) { return WEEKDAYS[parseDate(s).getDay()]; }
function formatShortDate(s) { const d = parseDate(s); return `${d.getMonth() + 1}月${d.getDate()}日`; }
function formatDateLabel(s) { return `${formatShortDate(s)} ${weekdayName(s)}`; }
function formatFullDate(s) { const d = parseDate(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${weekdayName(s)}`; }
function formatClock(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function timeAgo(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return `${Math.floor(diff / 86400000)} 天前`;
}
function newId(prefix) {
  let core;
  try {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') core = window.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  } catch (e) { core = null; }
  if (!core) core = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
  return `${prefix}_${core}`;
}
function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  if (typeof a === 'object') {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined).sort();
    const kb = Object.keys(b).filter((k) => b[k] !== undefined).sort();
    if (ka.length !== kb.length) return false;
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i] || !deepEqual(a[ka[i]], b[ka[i]])) return false;
    }
    return true;
  }
  return false;
}
function readJSON(key) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
function $(sel, root = document) { return root.querySelector(sel); }
function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function nutritionFor(per100, amount) {
  const f = (Number(amount) || 0) / 100;
  const p = per100 || {};
  return {
    kcal: Math.round((Number(p.kcal) || 0) * f),
    protein: round1((Number(p.protein) || 0) * f),
    fat: round1((Number(p.fat) || 0) * f),
    carbs: round1((Number(p.carbs) || 0) * f),
    addedSugar: round1((Number(p.addedSugar) || 0) * f),
  };
}
function foodById(id) {
  const base = FOODS.find((f) => f.id === id);
  if (base) return applyFoodOverride(base, foodOverrideFor(id));
  return state.customFoods.find((f) => f.id === id && !f.deletedAt) || null;
}
function allFoods() {
  const custom = state.customFoods.filter((f) => !f.deletedAt).map((f) => ({
    ...f, category: '自定义', custom: true, defaultAmount: f.defaultAmount || f.servingGrams || 100,
  }));
  const builtIn = FOODS.map((f) => applyFoodOverride(f, foodOverrideFor(f.id)));
  return builtIn.concat(custom);
}
