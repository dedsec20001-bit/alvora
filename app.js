'use strict';

/* ALVora для iPhone: веб-приложение на экран «Домой».
   Повторяет Android-версию 0.5.0: кольцо категорий, подкатегории, архив,
   долги, календарь платежей. Данные хранятся в localStorage этого устройства.
   Резервная копия совместима с Android-версией (тот же JSON). */

const VERSION = '0.5.1';
const KEY = 'alvora.v1';
const NB = '\u00A0';
const DAY = 86400000;
const T = { EXPENSE: 0, INCOME: 1, TRANSFER: 2 };
const K = { REGULAR: 0, SAVINGS: 1, OWED: 2, IOWE: 3 };
const KIND_TITLE = ['Обычный', 'Накопительный', 'Мне должны', 'Я должен'];
const isDebt = (a) => a.kind === K.OWED || a.kind === K.IOWE;
const REPEATS = [['Один раз', 'один раз'], ['Каждую неделю', 'каждую неделю'], ['Каждый месяц', 'каждый месяц'], ['Каждый год', 'каждый год']];

const RED = '#FF3B30', GREEN = '#34C759', GRAY = '#8E8E93', NOTE = '#FFB800';
const SYMBOLS = { RUB: '₽', USD: '$', EUR: '€', KZT: '₸', BYN: 'Br', UAH: '₴', GBP: '£', CNY: '¥', TRY: '₺', PLN: 'zł' };
const CURRENCIES = Object.keys(SYMBOLS);
const PALETTE = ['#FF9500', '#FF2D55', '#5856D6', '#34C759', '#FF3B30', '#AF52DE', '#32ADE6', '#FFB800', '#007AFF', '#A2845E',
  '#30B0C7', '#FF6482', '#248A3D', '#C93400', '#8E8E93'];
const CAT_ICONS = ['cart', 'cafe', 'food', 'bus', 'taxi', 'fuel', 'home', 'key', 'bolt', 'phone', 'wifi', 'health',
  'pill', 'sport', 'shirt', 'bag', 'gift', 'fun', 'game', 'book', 'family', 'travel', 'beauty',
  'receipt', 'paw', 'tool', 'box', 'more', 'salary', 'work', 'percent', 'cashback', 'invest'];
const ACC_ICONS = ['card', 'cash', 'wallet', 'bank', 'jar', 'safe', 'goal', 'invest', 'lend', 'borrow', 'credit', 'globe'];
const PAY_ICONS = ['home', 'key', 'credit', 'card', 'bank', 'phone', 'wifi', 'bolt', 'health', 'sport',
  'book', 'family', 'fun', 'game', 'receipt', 'fuel', 'taxi', 'paw', 'shirt', 'more'];
// Версии до 0.3.0 хранили смайлики — переводим на ключи линейных значков
const LEGACY = { '🛒': 'cart', '☕': 'cafe', '🍔': 'food', '🚌': 'bus', '🚕': 'taxi', '⛽': 'fuel', '🏠': 'home', '💡': 'bolt',
  '📱': 'phone', '💊': 'health', '👕': 'shirt', '🎬': 'fun', '🎮': 'game', '🎁': 'gift', '✈️': 'travel', '📚': 'book', '🐾': 'paw',
  '💇': 'beauty', '🏋️': 'sport', '🍷': 'food', '🧸': 'family', '🔧': 'tool', '💳': 'card', '📦': 'box', '💼': 'salary',
  '💰': 'percent', '📈': 'invest', '🏦': 'bank', '👛': 'wallet', '💵': 'cash' };

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const WD_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const KINDS = { day: 'День', week: 'Неделя', month: 'Месяц', year: 'Год', all: 'Всё время' };

/* ---------------- Деньги и калькулятор ---------------- */

const Money = {
  symbol: (c) => SYMBOLS[c] || c,
  group: (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB),
  format(minor, cur, plus = false) {
    const sign = minor < 0 ? '−' : (plus && minor > 0 ? '+' : '');
    const a = Math.abs(minor), w = Math.floor(a / 100), f = a % 100;
    return sign + Money.group(w) + (f ? ',' + String(f).padStart(2, '0') : '') + NB + Money.symbol(cur);
  },
  plain(minor) {
    const a = Math.abs(minor), w = Math.floor(a / 100), f = a % 100;
    return (minor < 0 ? '-' : '') + w + (f ? ',' + String(f).padStart(2, '0') : '');
  },
  /** «12,5» → 1250; null, если не число. */
  parse(text) {
    let t = String(text).trim().replace(/[\s ]/g, '').replace(',', '.').replace('−', '-');
    if (!t || t === '.' || t === '-' || !/^-?\d*\.?\d*$/.test(t)) return null;
    const neg = t.startsWith('-');
    if (neg) t = t.slice(1);
    const [w = '', f = ''] = t.split('.');
    let cents = Number(w || '0') * 100 + Number((f + '00').slice(0, 2));
    if (f.length > 2 && f[2] >= '5') cents += 1;
    if (!Number.isSafeInteger(cents)) return null;
    return neg ? -cents : cents;
  },
};

const Calc = {
  eval(expr) {
    const e = String(expr).trim();
    if (!e) return null;
    let total = 0, sign = 1, cur = '';
    for (const ch of e) {
      if (ch === '+' || ch === '-') {
        if (!cur) return null;
        const v = Money.parse(cur); if (v === null) return null;
        total += sign * v; cur = ''; sign = ch === '+' ? 1 : -1;
      } else cur += ch;
    }
    if (!cur) return total;
    const v = Money.parse(cur); if (v === null) return null;
    return total + sign * v;
  },
  hasOps: (e) => /[+-]/.test(e),
  input(cur, key, allowOps = true) {
    if (key === '⌫') return cur.slice(0, -1);
    const last = cur.slice(-1);
    const seg = cur.split(/[+-]/).pop();
    if (key === '+' || key === '-') {
      if (!allowOps || !cur) return cur;
      if (last === '+' || last === '-' || last === ',') return cur.slice(0, -1) + key;
      return cur + key;
    }
    if (cur.length >= 24) return cur;
    if (key === ',') {
      if (seg.includes(',')) return cur;
      return seg ? cur + ',' : cur + '0,';
    }
    if (!/^\d$/.test(key)) return cur;
    if (seg.includes(',') && seg.split(',')[1].length >= 2) return cur;
    if (seg === '0') return cur.slice(0, -1) + key;
    return cur + key;
  },
};

/* ---------------- Даты и периоды ---------------- */

const epochDay = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
const fromEpoch = (n) => { const u = new Date(n * DAY); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); };
const today = () => epochDay(new Date());
const isoDate = (n) => { const d = fromEpoch(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return epochDay(new Date(y, m - 1, d)); };
/** Плюс k месяцев; 31-е в коротком месяце становится последним днём, как в Java plusMonths. */
const addMonths = (n, k) => {
  const d = fromEpoch(n), y = d.getFullYear(), m = d.getMonth() + k;
  return epochDay(new Date(y, m, Math.min(d.getDate(), new Date(y, m + 1, 0).getDate())));
};
const dayMonth = (n) => { const d = fromEpoch(n); return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`; };
const fullDate = (n) => `${dayMonth(n)} ${fromEpoch(n).getFullYear()}`;
const shortDate = (n) => { const d = fromEpoch(n); return `${d.getDate()} ${MONTHS_GEN[d.getMonth()].slice(0, 3)}`; };

function relDate(n) {
  const t = today();
  if (n === t) return 'Сегодня';
  if (n === t - 1) return 'Вчера';
  if (n === t + 1) return 'Завтра';
  return dayMonth(n) + (fromEpoch(n).getFullYear() !== fromEpoch(t).getFullYear() ? ` ${fromEpoch(n).getFullYear()}` : '');
}
const dayHeader = (n) => `${relDate(n)}, ${WEEKDAYS[fromEpoch(n).getDay()]}`;

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function range(p) {
  const d = fromEpoch(p.anchor);
  switch (p.kind) {
    case 'day': return [p.anchor, p.anchor];
    case 'week': { const s = p.anchor - ((d.getDay() + 6) % 7); return [s, s + 6]; }
    case 'month': return [epochDay(new Date(d.getFullYear(), d.getMonth(), 1)), epochDay(new Date(d.getFullYear(), d.getMonth() + 1, 0))];
    case 'year': return [epochDay(new Date(d.getFullYear(), 0, 1)), epochDay(new Date(d.getFullYear(), 11, 31))];
    default: return [-Infinity, Infinity];
  }
}

function shift(p, n) {
  switch (p.kind) {
    case 'day': return { ...p, anchor: p.anchor + n };
    case 'week': return { ...p, anchor: p.anchor + 7 * n };
    case 'month': return { ...p, anchor: addMonths(p.anchor, n) };
    case 'year': return { ...p, anchor: addMonths(p.anchor, 12 * n) };
    default: return p;
  }
}

function periodLabel(p) {
  const d = fromEpoch(p.anchor);
  switch (p.kind) {
    case 'day': return fullDate(p.anchor);
    case 'week': { const [s, e] = range(p); return `${shortDate(s)} – ${shortDate(e)}`; }
    case 'month': return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    case 'year': return String(d.getFullYear());
    default: return 'Всё время';
  }
}

/* ---------------- Календарь платежей ---------------- */

const Planner = {
  /** Сколько платежей можно поставить в календарь, null — без конца. */
  limit: (p) => p.repeat === 0 ? 1 : p.count > 0 ? Math.max(p.count - p.paidBefore, 0) : null,
  dateOf: (p, i) => p.repeat === 0 ? p.start : p.repeat === 1 ? p.start + 7 * i : addMonths(p.start, p.repeat === 2 ? i : 12 * i),
  occurrences(p, from, to) {
    const lim = Planner.limit(p), out = [];
    for (let i = 0; (lim === null || i < lim) && i <= 10000; i++) {
      const d = Planner.dateOf(p, i);
      if (d > to) break;
      if (d >= from) out.push(d);
    }
    return out;
  },
  dues(payments, marks, from, to) {
    const byKey = new Map(marks.map((m) => [m.paymentId + ':' + m.due, m]));
    return payments.flatMap((p) => Planner.occurrences(p, from, to).map((d) => ({ p, date: d, mark: byKey.get(p.id + ':' + d) || null })))
      .sort((a, b) => a.date - b.date || a.p.name.localeCompare(b.p.name));
  },
  progress(p, marks) {
    if (!(p.count > 0)) return null;
    const paid = Math.min(p.paidBefore + marks.filter((m) => m.paymentId === p.id).length, p.count);
    const left = p.count - paid;
    return { total: p.count, paid, left, leftSum: left * p.amount, frac: paid / p.count };
  },
  next(p, marks, from) {
    return Planner.dues([p], marks, from, addMonths(from, 24)).find((d) => !d.mark)?.date ?? null;
  },
};

/* ---------------- Хранилище ---------------- */

let db;
const ui = {
  tab: 'categories', settings: false, period: { kind: 'month', anchor: today() }, catType: T.EXPENSE,
  catArchive: false, accTab: 'acc', accArchive: false, filter: { acc: null, cat: null },
  calMonth: null, calSel: today(),
};

function seedData() {
  const accounts = [['Наличные', 'cash', '#34C759', K.REGULAR], ['Карта', 'card', '#007AFF', K.REGULAR], ['Накопления', 'jar', '#FF9500', K.SAVINGS]]
    .map(([name, icon, color, kind], i) => ({ id: i + 1, name, currency: 'RUB', initial: 0, color, icon, position: i, kind, archived: false }));
  const exp = [['Продукты', 'cart', '#FF9500'], ['Кафе', 'cafe', '#FF2D55'], ['Транспорт', 'bus', '#5856D6'], ['Дом', 'home', '#34C759'],
    ['Связь', 'phone', '#32ADE6'], ['Здоровье', 'health', '#FF3B30'], ['Одежда', 'shirt', '#AF52DE'], ['Развлечения', 'fun', '#FFB800'],
    ['Подарки', 'gift', '#FF6482'], ['Другое', 'more', '#8E8E93']];
  const inc = [['Зарплата', 'salary', '#34C759'], ['Подарки', 'gift', '#FF6482'], ['Другое', 'percent', '#30B0C7']];
  let id = 10;
  const cat = (type) => ([name, icon, color], i) => ({ id: id++, name, type, color, icon, budget: 0, position: i, parentId: null, archived: false });
  const categories = [...exp.map(cat(T.EXPENSE)), ...inc.map(cat(T.INCOME))];
  return { accounts, categories, txs: [], payments: [], marks: [], notes: [], nextId: 100 };
}

const defaultSettings = () => ({ theme: 'auto', currency: 'RUB', payWriteTx: true });

/** Приводит данные старых версий к текущему виду. */
function migrate(d) {
  d.accounts.forEach((a) => { a.icon = LEGACY[a.icon] || a.icon; a.kind ??= K.REGULAR; a.archived ??= false; a.debtTotal ??= 0; });
  d.categories.forEach((c) => { c.icon = LEGACY[c.icon] || c.icon; c.parentId ??= null; c.archived ??= false; c.budget ??= 0; });
  d.payments ??= []; d.marks ??= []; d.notes ??= [];
  d.settings = { ...defaultSettings(), ...(d.settings || {}) };
  return d;
}

let firstRun = false;
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { db = migrate(JSON.parse(raw)); return; }
  } catch (e) { /* повреждённые данные — начнём заново */ }
  db = { ...seedData(), settings: defaultSettings() };
  firstRun = true;
  save();
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('Не удалось сохранить: память браузера переполнена'); }
}

const newId = () => db.nextId++;
const byPos = (a, b) => a.position - b.position || a.id - b.id;
const account = (id) => db.accounts.find((a) => a.id === id);
const category = (id) => id == null ? undefined : db.categories.find((c) => c.id === id);
const accCur = (id) => account(id)?.currency;
const activeAccounts = () => db.accounts.filter((a) => !a.archived).sort(byPos);
const plainAccounts = () => activeAccounts().filter((a) => !isDebt(a));
const topCategories = (type) => db.categories.filter((c) => c.type === type && c.parentId == null && !c.archived).sort(byPos);
const archivedCategories = (type) => db.categories.filter((c) => c.type === type && c.parentId == null && c.archived).sort(byPos);
const subcategories = (pid) => db.categories.filter((c) => c.parentId === pid && !c.archived).sort(byPos);
const rootOf = (id) => { const c = category(id); return c?.parentId ?? id ?? null; };
const sortedTxs = () => [...db.txs].sort((a, b) => b.date - a.date || b.createdAt - a.createdAt || b.id - a.id);
const periodTxs = () => { const [s, e] = range(ui.period); return sortedTxs().filter((t) => t.date >= s && t.date <= e); };
const historyTxs = () => {
  const { acc, cat } = ui.filter;
  return periodTxs().filter((t) => (acc == null || t.accountId === acc || t.toAccountId === acc) &&
    (cat == null || t.categoryId === cat || rootOf(t.categoryId) === cat));
};

function balance(a) {
  let b = a.initial;
  for (const t of db.txs) {
    if (t.type === T.EXPENSE && t.accountId === a.id) b -= t.amount;
    else if (t.type === T.INCOME && t.accountId === a.id) b += t.amount;
    else if (t.type === T.TRANSFER) {
      if (t.accountId === a.id) b -= t.amount;
      if (t.toAccountId === a.id) b += t.toAmount ?? t.amount;
    }
  }
  return b;
}

/**
 * Долг: сколько осталось вернуть (left) и общая сумма (total), как в 1Money.
 * Общая сумма задаётся вручную, только для процента: взял 100, отдал 50 — вернул 50 %.
 * Прошлые закрытые долги на процент не влияют; без общей суммы кружка нет.
 */
function debt(a) {
  const b = balance(a);
  const left = a.kind === K.IOWE ? Math.max(-b, 0) : Math.max(b, 0);
  const total = a.debtTotal > 0 ? a.debtTotal : 0;
  const used = a.initial !== 0 || total > 0 || db.txs.some((t) => t.accountId === a.id || t.toAccountId === a.id);
  return { left, total, returned: total > 0 ? Math.min(Math.max((total - left) / total, 0), 1) : 0, closed: left === 0 && used };
}

/** Суммы по категориям (подкатегории входят в родителя); только счета в основной валюте. */
function sumByCategory(txs, type) {
  const cur = db.settings.currency, out = new Map();
  for (const t of txs) {
    if (t.type !== type || accCur(t.accountId) !== cur) continue;
    const k = rootOf(t.categoryId);
    out.set(k, (out.get(k) || 0) + t.amount);
  }
  return out;
}
const total = (txs, type) => [...sumByCategory(txs, type).values()].reduce((a, b) => a + b, 0);

/* ---------------- Резервная копия (формат Android-версии) ---------------- */

const colorToInt = (hex) => (0xFF000000 | parseInt(hex.slice(1), 16)) | 0;
const intToColor = (n) => '#' + ((n >>> 0) & 0xFFFFFF).toString(16).padStart(6, '0').toUpperCase();

function encodeBackup() {
  return JSON.stringify({
    app: 'koshel', version: 1,
    accounts: db.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, initial: a.initial, color: colorToInt(a.color),
      icon: a.icon, position: a.position, kind: a.kind, archived: !!a.archived, debtTotal: a.debtTotal || 0 })),
    categories: db.categories.map((c) => ({ id: c.id, name: c.name, type: c.type, color: colorToInt(c.color), icon: c.icon,
      budget: c.budget || 0, position: c.position, parentId: c.parentId ?? null, archived: !!c.archived })),
    tx: db.txs.map((t) => ({ id: t.id, type: t.type, amount: t.amount, accountId: t.accountId, toAccountId: t.toAccountId ?? null,
      toAmount: t.toAmount ?? null, categoryId: t.categoryId ?? null, date: t.date, note: t.note || '', createdAt: t.createdAt })),
    payments: db.payments.map((p) => ({ id: p.id, name: p.name, amount: p.amount, icon: p.icon, color: colorToInt(p.color), start: p.start,
      repeat: p.repeat, count: p.count, paidBefore: p.paidBefore, accountId: p.accountId ?? null, categoryId: p.categoryId ?? null })),
    marks: db.marks.map((m) => ({ paymentId: m.paymentId, due: m.due, txId: m.txId ?? null })),
    notes: db.notes.map((n) => ({ id: n.id, date: n.date, text: n.text })),
  }, null, 2);
}

function decodeBackup(text) {
  const o = JSON.parse(text);
  if (o.app !== 'koshel') throw new Error('это не резервная копия ALVora');
  if (o.version !== 1) throw new Error('неподдерживаемая версия копии');
  const num = (v, name) => { if (!Number.isFinite(v)) throw new Error(`повреждено поле ${name}`); return v; };
  const opt = (v) => (v == null ? null : num(v, 'id'));
  const icon = (s) => LEGACY[s] || String(s);
  const accounts = o.accounts.map((a) => ({ id: num(a.id, 'id'), name: String(a.name), currency: String(a.currency), initial: num(a.initial, 'initial'),
    color: intToColor(num(a.color, 'color')), icon: icon(a.icon), position: a.position | 0, kind: [0, 1, 2, 3].includes(a.kind) ? a.kind : 0, archived: !!a.archived, debtTotal: Number.isFinite(a.debtTotal) && a.debtTotal > 0 ? a.debtTotal : 0 }));
  const categories = o.categories.map((c) => ({ id: num(c.id, 'id'), name: String(c.name), type: num(c.type, 'type'), color: intToColor(num(c.color, 'color')),
    icon: icon(c.icon), budget: c.budget || 0, position: c.position | 0, parentId: opt(c.parentId), archived: !!c.archived }));
  const txs = o.tx.map((t) => ({ id: num(t.id, 'id'), type: num(t.type, 'type'), amount: num(t.amount, 'amount'), accountId: num(t.accountId, 'accountId'),
    toAccountId: opt(t.toAccountId), toAmount: t.toAmount == null ? null : num(t.toAmount, 'toAmount'), categoryId: opt(t.categoryId),
    date: num(t.date, 'date'), note: String(t.note || ''), createdAt: t.createdAt || 0 }));
  const accIds = new Set(accounts.map((a) => a.id)), catIds = new Set(categories.map((c) => c.id)), txIds = new Set(txs.map((t) => t.id));
  if (accIds.size !== accounts.length || catIds.size !== categories.length) throw new Error('повторяются счета или категории');
  if (txIds.size !== txs.length) throw new Error('повторяются операции');
  for (const c of categories) if (c.parentId != null && (!catIds.has(c.parentId) || c.parentId === c.id)) throw new Error('повреждены подкатегории');
  for (const t of txs) {
    if (!(t.amount > 0) || !accIds.has(t.accountId)) throw new Error(`повреждена операция ${t.id}`);
    if (t.type === T.TRANSFER && !accIds.has(t.toAccountId)) throw new Error(`повреждён перевод ${t.id}`);
    if (t.categoryId != null && !catIds.has(t.categoryId)) throw new Error(`неизвестная категория в операции ${t.id}`);
  }
  const payments = (o.payments || []).map((p) => ({ id: num(p.id, 'id'), name: String(p.name), amount: num(p.amount, 'amount'), icon: icon(p.icon || 'receipt'),
    color: intToColor(num(p.color, 'color')), start: num(p.start, 'start'), repeat: [0, 1, 2, 3].includes(p.repeat) ? p.repeat : 2,
    count: p.count | 0, paidBefore: p.paidBefore | 0, accountId: accIds.has(p.accountId) ? p.accountId : null,
    categoryId: catIds.has(p.categoryId) ? p.categoryId : null }));
  const payIds = new Set(payments.map((p) => p.id));
  if (payIds.size !== payments.length) throw new Error('повреждены платежи');
  const seen = new Set();
  const marks = (o.marks || []).map((m) => ({ paymentId: num(m.paymentId, 'paymentId'), due: num(m.due, 'due'), txId: txIds.has(m.txId) ? m.txId : null }))
    .filter((m) => payIds.has(m.paymentId) && !seen.has(m.paymentId + ':' + m.due) && seen.add(m.paymentId + ':' + m.due));
  const notes = (o.notes || []).map((n) => ({ id: num(n.id, 'id'), date: num(n.date, 'date'), text: String(n.text) }));
  const maxId = Math.max(0, ...accounts.map((a) => a.id), ...categories.map((c) => c.id), ...txs.map((t) => t.id),
    ...payments.map((p) => p.id), ...notes.map((n) => n.id));
  return { accounts, categories, txs, payments, marks, notes, nextId: maxId + 1 };
}

async function exportBackup() {
  const name = `alvora-${isoDate(today())}.json`;
  const file = new File([encodeBackup()], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Резервная копия ALVora' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function importBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const b = decodeBackup(String(r.result));
      if (!confirm(`Заменить все данные копией?\nСчетов: ${b.accounts.length}, категорий: ${b.categories.length}, операций: ${b.txs.length}.`)) return;
      db = { ...b, settings: db.settings };
      ui.filter = { acc: null, cat: null };
      save(); render(); toast('Данные восстановлены');
    } catch (e) { toast('Не удалось прочитать копию: ' + e.message); }
  };
  r.readAsText(file);
}

/* ---------------- Пример данных для знакомства ---------------- */

function demoData() {
  const d = seedData();
  let seed = 20261217;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const t0 = today();
  const cat = (name, type = T.EXPENSE) => d.categories.find((c) => c.name === name && c.type === type && c.parentId == null).id;
  let id = 100;
  d.accounts[0].initial = 5000000;   // Наличные
  d.accounts[1].initial = 8500000;   // Карта
  d.accounts[2].initial = 15000000;  // Накопления
  d.accounts.push({ id: 4, name: 'Саша', currency: 'RUB', initial: 300000, color: '#32ADE6', icon: 'lend', position: 3, kind: K.OWED, archived: false, debtTotal: 500000 });
  d.accounts.push({ id: 5, name: 'Кредит на машину', currency: 'RUB', initial: -42000000, color: '#C93400', icon: 'credit', position: 4, kind: K.IOWE, archived: false, debtTotal: 63000000 });
  d.categories.find((c) => c.name === 'Продукты').budget = 3500000;
  d.categories.find((c) => c.name === 'Кафе').budget = 800000;
  const sub = (parent, name, icon) => {
    const p = d.categories.find((c) => c.id === cat(parent));
    const c = { id: id++, name, type: T.EXPENSE, color: p.color, icon: icon || p.icon, budget: 0, position: d.categories.filter((x) => x.parentId === p.id).length, parentId: p.id, archived: false };
    d.categories.push(c); return c.id;
  };
  const taxi = sub('Транспорт', 'Такси', 'taxi'), metro = sub('Транспорт', 'Метро'), fuel = sub('Транспорт', 'Бензин', 'fuel');
  const coffee = sub('Кафе', 'Кофе с собой');
  const old = { id: id++, name: 'Старый спортзал', type: T.EXPENSE, color: '#5856D6', icon: 'sport', budget: 0, position: 20, parentId: null, archived: true };
  d.categories.push(old);
  const tx = (type, amount, accountId, categoryId, date, note = '') =>
    d.txs.push({ id: id++, type, amount, accountId, toAccountId: null, toAmount: null, categoryId, date, note, createdAt: date * DAY + d.txs.length });
  for (let day = t0 - 75; day <= t0; day++) {
    if (rnd() < 0.7) tx(T.EXPENSE, Math.round(400 + rnd() * 3200) * 100, rnd() < 0.7 ? 2 : 1, cat('Продукты'), day);
    if (rnd() < 0.35) tx(T.EXPENSE, Math.round(250 + rnd() * 1400) * 100, 2, cat('Кафе'), day);
    if (rnd() < 0.3) tx(T.EXPENSE, Math.round(180 + rnd() * 120) * 100, rnd() < 0.5 ? 1 : 2, coffee, day);
    if (rnd() < 0.25) tx(T.EXPENSE, Math.round(300 + rnd() * 600) * 100, 2, taxi, day);
    if (rnd() < 0.4) tx(T.EXPENSE, 6500, 2, metro, day);
    if (rnd() < 0.08) tx(T.EXPENSE, Math.round(2500 + rnd() * 1000) * 100, 2, fuel, day, 'АЗС');
    if (rnd() < 0.05) tx(T.EXPENSE, Math.round(1500 + rnd() * 6000) * 100, 2, cat('Одежда'), day);
    if (rnd() < 0.06) tx(T.EXPENSE, Math.round(500 + rnd() * 2500) * 100, 2, cat('Развлечения'), day);
    if (rnd() < 0.04) tx(T.EXPENSE, Math.round(400 + rnd() * 3000) * 100, 2, cat('Здоровье'), day, 'Аптека');
    const dom = fromEpoch(day).getDate();
    if (dom === 10) tx(T.INCOME, 9500000, 2, cat('Зарплата', T.INCOME), day);
    if (dom === 25) tx(T.INCOME, 6000000, 2, cat('Зарплата', T.INCOME), day, 'Аванс');
    if (dom === 3) tx(T.EXPENSE, 70000, 2, cat('Связь'), day, 'Интернет');
    if (dom === 15) tx(T.EXPENSE, 2500000, 2, cat('Дом'), day, 'Аренда');
  }
  tx(T.EXPENSE, 350000, 2, old.id, t0 - 70, 'Абонемент');
  d.txs.push({ id: id++, type: T.TRANSFER, amount: 1000000, accountId: 2, toAccountId: 3, toAmount: null, categoryId: null, date: t0 - 20, note: 'В копилку', createdAt: (t0 - 20) * DAY });
  // Календарь: аренда, интернет и кредит с прогрессом
  const nextDay = (dom) => { const n = fromEpoch(t0); let s = epochDay(new Date(n.getFullYear(), n.getMonth(), dom)); if (s < t0) s = addMonths(s, 1); return s; };
  d.payments.push({ id: id++, name: 'Аренда квартиры', amount: 2500000, icon: 'home', color: '#34C759', start: addMonths(nextDay(15), -2), repeat: 2, count: 0, paidBefore: 0, accountId: 2, categoryId: cat('Дом') });
  d.payments.push({ id: id++, name: 'Интернет', amount: 70000, icon: 'wifi', color: '#32ADE6', start: nextDay(t0 % 2 ? 18 : 19), repeat: 2, count: 0, paidBefore: 0, accountId: 2, categoryId: cat('Связь') });
  d.payments.push({ id: id++, name: 'Кредит на машину', amount: 1750000, icon: 'credit', color: '#C93400', start: nextDay(20), repeat: 2, count: 36, paidBefore: 12, accountId: 2, categoryId: null });
  const rent = d.payments[0];
  for (const due of Planner.occurrences(rent, t0 - 70, t0)) d.marks.push({ paymentId: rent.id, due, txId: null });
  d.notes.push({ id: id++, date: t0 + 2, text: 'Отдать Саше книгу и напомнить про долг' });
  d.nextId = id;
  return d;
}

/* ---------------- Отрисовка: общие детали ---------------- */

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (m, plus) => Money.format(m, db.settings.currency, plus);
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };

/** Линейный значок по ключу; null — ключ незнакомый. */
function svgIcon(key, color = 'currentColor', size) {
  const k = ICON_PATHS[key] ? key : LEGACY[key];
  if (!k) return null;
  const sz = size ? ` width="${size}" height="${size}"` : '';
  return `<svg class="li"${sz} viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[k]}"/></svg>`;
}
const ico = (key, size = 22, color = 'currentColor') => svgIcon(key, color, size) || svgIcon('box', color, size);

/** Значок на цветной подложке: белый на цвете или цветной на бледном (soft). */
function badge(key, color, size = 40, { sq = false, soft = false } = {}) {
  const inner = svgIcon(key, soft ? color : '#fff') ?? `<span class="emo">${esc(key)}</span>`;
  const s = typeof size === 'number' ? size + 'px' : size;
  return `<span class="ic${sq ? ' sq' : ''}" style="--s:${s};background:${soft ? hexA(color, 0.16) : color}">${inner}</span>`;
}

function toast(msg) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function applyTheme() {
  const t = db.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}

const seg = (options, value, action) =>
  `<div class="seg">${options.map(([v, t]) => `<button data-a="${action}" data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const archiveRow = (n, open, action) =>
  `<button class="arch-row" data-a="${action}">${ico('box', 20, 'var(--text2)')}<span class="grow">Архив · ${n}</span>${ico(open ? 'chevron_down' : 'chevron', 18, 'var(--text2)')}</button>`;
/** Кольцо прогресса; r и толщина — в долях поля 36×36. */
const progressRing = (frac, color, { r = 15.5, sw = 3, track = 'var(--fill)' } = {}) => {
  const C = 2 * Math.PI * r, d = C * Math.min(Math.max(frac, 0), 1);
  return `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="${r}" fill="none" stroke="${track}" stroke-width="${sw}"/>
    ${d > 0 ? `<circle cx="18" cy="18" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${d} ${C}" transform="rotate(-90 18 18)"/>` : ''}</svg>`;
};
const bar = (frac, color, h = 6) => `<span class="bar" style="height:${h}px"><i style="width:${Math.min(100, Math.max(0, frac * 100))}%;background:${color}"></i></span>`;

/* ---------------- Отрисовка: каркас ---------------- */

function render() {
  applyTheme();
  renderTop();
  renderTabs();
  const main = $('#main');
  main.className = !ui.settings && ui.tab === 'categories' ? 'flush' : '';
  main.innerHTML = ui.settings ? settingsView()
    : ui.tab === 'accounts' ? accountsView()
    : ui.tab === 'categories' ? categoriesView()
    : ui.tab === 'history' ? historyView()
    : ui.tab === 'calendar' ? calendarView()
    : overviewView();
  layoutRing();
  document.querySelector('.fab')?.remove();
  if (!ui.settings && ui.tab === 'history') {
    document.body.insertAdjacentHTML('beforeend', `<button class="fab" data-a="newTx" aria-label="Новая операция">${ico('plus', 28, '#fff')}</button>`);
  }
}

function renderTop() {
  const btn = (a, icon, label, hidden) => `<button class="icon-btn" data-a="${a}" aria-label="${label}" ${hidden ? 'style="visibility:hidden"' : ''}>${ico(icon, 22)}</button>`;
  if (ui.settings) {
    $('#top').innerHTML = `${btn('closeSettings', 'chevron_left', 'Назад')}<div class="period"><b>Настройки</b></div><span></span><span></span>`;
    return;
  }
  if (ui.tab === 'calendar') {
    const m = calMonth();
    $('#top').innerHTML = `${btn('calPrev', 'chevron_left', 'Предыдущий месяц')}
      <button class="period" data-a="calToday"><b>${MONTHS[m.m]} ${m.y}</b><small>Календарь</small></button>
      ${btn('calNext', 'chevron', 'Следующий месяц')}${btn('openSettings', 'settings', 'Настройки')}`;
    return;
  }
  const p = ui.period, can = p.kind !== 'all';
  $('#top').innerHTML = `${btn('prev', 'chevron_left', 'Назад', !can)}
    <button class="period" data-a="periodSheet"><b>${periodLabel(p)}</b><small>${KINDS[p.kind]} ${ico('chevron_down', 12)}</small></button>
    ${btn('next', 'chevron', 'Вперёд', !can)}${btn('openSettings', 'settings', 'Настройки')}`;
}

function renderTabs() {
  const tabs = [['accounts', 'Счета', 'tab_accounts'], ['categories', 'Категории', 'tab_categories'], ['history', 'История', 'tab_history'],
    ['calendar', 'Календарь', 'tab_calendar'], ['overview', 'Обзор', 'tab_overview']];
  $('#tabs').innerHTML = tabs.map(([k, t, i]) =>
    `<button data-a="tab" data-v="${k}" class="${!ui.settings && ui.tab === k ? 'on' : ''}">${ico(i, 25)}<span>${t}</span></button>`).join('');
}

/* ---------------- Категории: кольцо, как в 1Money ---------------- */

const RING_POS = [[1, 1], [1, 2], [1, 3], [1, 4], [2, 1], [2, 4], [3, 1], [3, 4], [4, 1], [4, 2], [4, 3], [4, 4]];

function donutSvg(segments) {
  const sw = 7.5, r = 50 - sw / 2, sum = segments.reduce((a, s) => a + s[1], 0);
  const circle = (c) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
  if (!sum) return `<svg viewBox="0 0 100 100">${circle('var(--track)')}</svg>`;
  if (segments.length === 1) return `<svg viewBox="0 0 100 100">${circle(segments[0][0])}</svg>`;
  const capDeg = (sw / 2 / r) * 180 / Math.PI, gap = 5 + capDeg * 2;
  const pt = (deg) => { const a = (deg - 90) * Math.PI / 180; return `${(50 + r * Math.cos(a)).toFixed(3)} ${(50 + r * Math.sin(a)).toFixed(3)}`; };
  let start = 0, out = '';
  for (const [color, v] of segments) {
    const sweep = 360 * v / sum, a0 = start + gap / 2, len = Math.max(sweep - gap, 0.01);
    out += `<path d="M ${pt(a0)} A ${r} ${r} 0 ${len > 180 ? 1 : 0} 1 ${pt(a0 + len)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`;
    start += sweep;
  }
  return `<svg viewBox="0 0 100 100">${out}</svg>`;
}

function catTile(c, amount, showBudget, action = 'catTap') {
  // Кольцо бюджета снаружи кружка, как в Android-версии
  const ring = showBudget && c.budget > 0 ? progressRing(amount / c.budget, amount > c.budget ? RED : c.color, { r: 17, sw: 2 }) : '';
  return `<button class="tile" data-a="${action}" data-v="${c.id}">
    <span class="name">${esc(c.name)}</span>
    <span class="holder">${ring}${badge(c.icon, c.color, 'var(--circ)', { soft: amount <= 0 })}</span>
    <span class="amt" style="color:${amount > 0 ? c.color : 'var(--text3)'}">${fmt(Math.max(amount, 0))}</span></button>`;
}

function categoriesView() {
  const type = ui.catType, cats = topCategories(type), txs = periodTxs();
  const sums = sumByCategory(txs, type);
  const exp = total(txs, T.EXPENSE), inc = total(txs, T.INCOME), isExp = type === T.EXPENSE;
  const showBudget = isExp && ui.period.kind === 'month';
  const slots = [...cats.map((c) => catTile(c, sums.get(c.id) || 0, showBudget)),
    `<button class="tile" data-a="newCat"><span class="name">Новая</span><span class="holder"><span class="ic add" style="--s:var(--circ)">${svgIcon('plus', 'var(--accent)')}</span></span><span class="amt">&nbsp;</span></button>`];
  const segs = cats.filter((c) => sums.get(c.id) > 0).map((c) => [c.color, sums.get(c.id)]);
  if (sums.get(null) > 0) segs.push([GRAY, sums.get(null)]);

  const ring = slots.slice(0, 12).map((h, i) => `<div class="slot" style="grid-area:${RING_POS[i][0]}/${RING_POS[i][1]}">${h}</div>`).join('');
  const extra = slots.slice(12).map((h) => `<div class="slot">${h}</div>`).join('');
  const archived = archivedCategories(type);
  return `<div class="ringpage">${ring}
      <div class="donut">${donutSvg(segs)}
        <button class="dc" data-a="toggleType" aria-label="Переключить расходы и доходы">
          <span class="t">${isExp ? 'Расходы' : 'Доходы'}</span>
          <b style="color:${isExp ? RED : GREEN}">${fmt(isExp ? exp : inc)}</b>
          <small style="color:${hexA(isExp ? GREEN : RED, 0.8)}">${fmt(isExp ? inc : exp)}</small>
        </button></div>
    </div>
    ${extra ? `<div class="rows">${extra}</div>` : ''}
    ${archived.length ? `<div class="pad">${archiveRow(archived.length, ui.catArchive, 'catArchive')}</div>
      ${ui.catArchive ? `<div class="rows dim">${archived.map((c) => `<div class="slot">${catTile(c, sums.get(c.id) || 0, false, 'catEdit')}</div>`).join('')}</div>` : ''}` : ''}
    <p class="hint">Нажмите на категорию, чтобы записать ${isExp ? 'расход' : 'доход'}. Долгое нажатие — изменить.<br>Нажмите на середину кольца, чтобы переключить расходы и доходы.</p>`;
}

/** Плитки подстраиваются под экран: 12 вокруг кольца на первой странице, остальные ниже. */
function layoutRing() {
  const main = $('#main');
  if (!main.classList.contains('flush')) return;
  const page = main.clientHeight, row = (page - 12) / 4, col = (main.clientWidth - 12) / 4;
  main.style.setProperty('--page', page + 'px');
  main.style.setProperty('--row', row + 'px');
  main.style.setProperty('--circ', Math.max(30, Math.min(col * 0.72, row - 46, 62)) + 'px');
}

/* ---------------- Счета и долги ---------------- */

function accountRow(a) {
  const b = balance(a);
  return `<button class="row" data-a="accMenu" data-v="${a.id}">${badge(a.icon, a.color, 32, { sq: true })}
    <span class="grow title">${esc(a.name)}</span><span class="val ${b < 0 ? 'red' : ''}">${Money.format(b, a.currency)}</span>${ico('chevron', 16, 'var(--text3)')}</button>`;
}

function debtRow(a) {
  const d = debt(a), owed = a.kind === K.OWED;
  const sub = d.closed ? 'закрыт' : d.total > 0 ? `из ${Money.format(d.total, a.currency)}` : '';
  const frac = d.closed ? 1 : d.returned;
  return `<button class="row" data-a="accMenu" data-v="${a.id}">${badge(a.icon, a.color, 34)}
    <span class="grow"><span class="title">${esc(a.name)}</span><span class="sub">${sub}</span></span>
    <b style="color:${owed ? GREEN : RED};font-weight:600">${Money.format(d.left, a.currency)}</b>
    <span class="pring">${d.total > 0 || d.closed ? `${progressRing(frac, owed ? GREEN : '#FF9500')}<small>${Math.floor(frac * 100)}</small>` : ''}</span></button>`;
}

const actionRow = (icon, text, action, v = '') =>
  `<button class="row link" data-a="${action}" data-v="${v}"><span class="ic" style="--s:32px">${ico(icon, 22, 'var(--accent)')}</span>${text}</button>`;
const group = (rows, inset = 60) => `<div class="group" style="--inset:${inset}px">${rows.join('')}</div>`;

function accountsView() {
  const archived = db.accounts.filter((a) => a.archived).sort(byPos);
  let html = seg([['acc', 'Счета'], ['debt', 'Долги']], ui.accTab, 'accTab');
  if (ui.accTab === 'acc') {
    const cur = db.settings.currency, money = activeAccounts().filter((a) => !isDebt(a));
    const regular = money.filter((a) => a.kind === K.REGULAR), savings = money.filter((a) => a.kind === K.SAVINGS);
    const totals = new Map();
    for (const a of regular) totals.set(a.currency, (totals.get(a.currency) || 0) + balance(a));
    const main = totals.get(cur) || 0;
    const savTotal = savings.filter((a) => a.currency === cur).reduce((s, a) => s + balance(a), 0);
    html += `<div class="card big">
        <small>Все счета</small><div class="${main < 0 ? 'red' : ''}">${fmt(main)}</div>
        ${savings.length ? `<span class="sub2">С накоплениями: ${fmt(main + savTotal)}</span>` : ''}
        ${[...totals].filter(([c]) => c !== cur).map(([c, v]) => `<span class="other">${Money.format(v, c)}</span>`).join('')}
      </div>
      <div class="sec-h"><span>Счета</span></div>
      ${group([...regular.map(accountRow), actionRow('plus', 'Добавить счёт', 'newAcc', K.REGULAR)])}
      <div class="sec-h"><span>Сбережения</span><span>${savings.length ? fmt(savTotal) : ''}</span></div>
      ${group([...savings.map(accountRow), actionRow('plus', 'Добавить накопительный счёт', 'newAcc', K.SAVINGS)])}
      <div class="gap"></div>${group([actionRow('transfer', 'Перевод между счетами', 'transfer')])}`;
  } else {
    const debts = activeAccounts().filter(isDebt).map((a) => [a, debt(a)]);
    const open = (kind) => debts.filter(([a, d]) => a.kind === kind && !d.closed).map(([a]) => a);
    const owed = open(K.OWED), iOwe = open(K.IOWE), closed = debts.filter(([, d]) => d.closed).map(([a]) => a);
    const cur = db.settings.currency, sum = (list) => list.filter((a) => a.currency === cur).reduce((s, a) => s + debt(a).left, 0);
    const assets = activeAccounts().filter((a) => !isDebt(a) && a.currency === cur).reduce((s, a) => s + balance(a), 0) + sum(owed);
    const liab = sum(iOwe);
    html += `<div class="sec-h"><span>Мне должны</span><span>${owed.length ? fmt(sum(owed), true) : ''}</span></div>
      ${group([...owed.map(debtRow), actionRow('plus', 'Мне должны…', 'newAcc', K.OWED)])}
      <div class="sec-h"><span>Я должен</span><span>${iOwe.length ? fmt(-sum(iOwe)) : ''}</span></div>
      ${group([...iOwe.map(debtRow), actionRow('plus', 'Я должен…', 'newAcc', K.IOWE)])}
      ${closed.length ? `<div class="sec-h"><span>Закрытые</span></div><div class="dim">${group(closed.map(debtRow))}</div>` : ''}
      <div class="card tri"><span><small>Активы</small><b>${fmt(assets)}</b></span>
        <span><small>Долги</small><b class="${liab > 0 ? 'red' : ''}">${fmt(-liab)}</b></span>
        <span><small>Итого</small><b class="${assets >= liab ? 'green' : 'red'}">${fmt(assets - liab)}</b></span></div>
      <p class="foot">Дать в долг или вернуть — через меню долга: нажмите на него. Деньги спишутся с обычного счёта или придут на него.</p>`;
  }
  if (archived.length) {
    html += `<div class="gap"></div>${archiveRow(archived.length, ui.accArchive, 'accArchive')}
      ${ui.accArchive ? `<div class="dim" style="margin-top:8px">${group(archived.map((a) => isDebt(a) ? debtRow(a) : accountRow(a)))}</div>` : ''}
      <p class="foot">Архивные счета не входят в баланс и не предлагаются при записи операций. Их история остаётся.</p>`;
  }
  return html;
}

/* ---------------- История ---------------- */

function txRow(t) {
  const a = account(t.accountId), cur = a?.currency || db.settings.currency, c = category(t.categoryId), tr = t.type === T.TRANSFER;
  const parent = category(c?.parentId);
  const title = tr ? 'Перевод' : c?.name || 'Без категории';
  const sub = (tr ? `${a?.name || '?'} → ${account(t.toAccountId)?.name || '?'}` : (parent ? parent.name + ' · ' : '') + (a?.name || '?')) + (t.note ? ' · ' + t.note : '');
  const amount = t.type === T.EXPENSE ? Money.format(-t.amount, cur) : t.type === T.INCOME ? Money.format(t.amount, cur, true) : Money.format(t.amount, cur);
  const color = t.type === T.INCOME ? GREEN : tr ? 'var(--text2)' : 'var(--text)';
  return `<button class="row" data-a="editTx" data-v="${t.id}">${badge(tr ? 'transfer' : c?.icon || 'more', tr ? GRAY : c?.color || '#C7C7CC', 36)}
    <span class="grow"><span class="title">${esc(title)}</span><span class="sub">${esc(sub)}</span></span>
    <b style="font-weight:600;color:${color};white-space:nowrap">${amount}</b></button>`;
}

function historyView() {
  const txs = historyTxs(), f = account(ui.filter.acc)?.name ?? category(ui.filter.cat)?.name;
  const chip = f ? `<button class="fchip" data-a="clearFilter">Только: ${esc(f)} ${ico('close', 14)}</button>` : '';
  if (!txs.length) return chip + '<div class="empty"><b>Нет операций</b>За этот период ничего не записано.<br>Нажмите «+», чтобы добавить.</div>';
  const groups = new Map();
  for (const t of txs) { if (!groups.has(t.date)) groups.set(t.date, []); groups.get(t.date).push(t); }
  const cur = db.settings.currency;
  let html = chip + `<div class="cards"><div class="card"><small>Доходы</small><b class="green">${fmt(total(txs, T.INCOME), true)}</b></div>
    <div class="card"><small>Расходы</small><b class="red">${fmt(-total(txs, T.EXPENSE))}</b></div></div>`;
  let n = 0;
  for (const [day, list] of groups) {
    if (++n > 120) { html += '<p class="foot">Показаны последние 120 дней периода. Выберите период поменьше, чтобы увидеть остальное.</p>'; break; }
    const dayExp = list.filter((t) => t.type === T.EXPENSE && accCur(t.accountId) === cur).reduce((s, t) => s + t.amount, 0);
    html += `<div class="sec-h"><span>${dayHeader(day)}</span><span>${dayExp ? fmt(-dayExp) : ''}</span></div>${group(list.map(txRow), 64)}`;
  }
  return html + '<div style="height:90px"></div>';
}

/* ---------------- Календарь ---------------- */

function calMonth() {
  if (!ui.calMonth) { const d = fromEpoch(today()); ui.calMonth = { y: d.getFullYear(), m: d.getMonth() }; }
  return ui.calMonth;
}

function whenLabel(d) {
  const days = d - today();
  if (days < 0) return 'просрочен';
  if (days === 0) return 'сегодня';
  if (days === 1) return 'завтра';
  if (days < 7) return `через ${days} ${plural(days, 'день', 'дня', 'дней')}`;
  return shortDate(d);
}

function dueRow(d, whenText, clickAction, clickValue) {
  const p = d.p, prog = Planner.progress(p, db.marks), overdue = !d.mark && d.date < today();
  const sub = [whenText, prog ? `осталось ${prog.left} из ${prog.total} · ${fmt(prog.leftSum)}` : REPEATS[p.repeat][1]].filter(Boolean).join(' · ');
  return `<div class="row due"><button class="grow-btn" data-a="${clickAction}" data-v="${clickValue}">${badge(p.icon, p.color, 40)}
      <span class="grow"><span class="title">${esc(p.name)}</span><span class="sub" style="${overdue ? `color:${RED}` : ''}">${esc(sub)}</span>
      ${prog ? bar(prog.frac, p.color, 4) : ''}</span></button>
    <span class="due-r"><b>${fmt(p.amount)}</b>
      ${d.mark ? `<button class="paid" data-a="unpay" data-v="${p.id}:${d.date}">${ico('check', 16, GREEN)} Оплачено</button>`
        : `<button class="pay" style="background:${overdue ? RED : 'var(--accent)'}" data-a="pay" data-v="${p.id}:${d.date}">Оплатить</button>`}</span></div>`;
}

function calendarView() {
  const { y, m } = calMonth(), t0 = today();
  const first = epochDay(new Date(y, m, 1)), last = epochDay(new Date(y, m + 1, 0));
  const monthDues = Planner.dues(db.payments, db.marks, first, last);
  const byDay = new Map(); monthDues.forEach((d) => { if (!byDay.has(d.date)) byDay.set(d.date, []); byDay.get(d.date).push(d); });
  const notesBy = new Map(); db.notes.forEach((n) => { if (!notesBy.has(n.date)) notesBy.set(n.date, []); notesBy.get(n.date).push(n); });
  const sel = ui.calSel;
  let html = '';
  if (monthDues.length) {
    const paid = monthDues.filter((d) => d.mark).reduce((s, d) => s + d.p.amount, 0), left = monthDues.filter((d) => !d.mark).reduce((s, d) => s + d.p.amount, 0);
    html += `<div class="card sum"><div class="sum-r"><span><small>Осталось оплатить</small><b class="xl">${fmt(left)}</b></span>
      <span style="text-align:right"><small>Оплачено</small><b class="green">${fmt(paid)}</b></span></div>${bar(paid + left ? paid / (paid + left) : 0, GREEN)}</div>`;
  }
  const offset = (fromEpoch(first).getDay() + 6) % 7, days = last - first + 1, rows = Math.ceil((offset + days) / 7);
  let cells = WD_SHORT.map((w, i) => `<span class="wd ${i >= 5 ? 'we' : ''}">${w}</span>`).join('');
  for (let i = 0; i < rows * 7; i++) {
    const dn = i - offset + 1;
    if (dn < 1 || dn > days) { cells += '<span></span>'; continue; }
    const d = first + dn - 1, dues = byDay.get(d) || [], hasNote = notesBy.has(d), we = i % 7 >= 5;
    const dots = dues.slice(0, hasNote ? 2 : 3).map((x) => `<i style="background:${x.mark ? hexA(x.p.color, 0.35) : d < t0 ? RED : x.p.color}"></i>`).join('') +
      (hasNote ? `<i style="background:${NOTE}"></i>` : '');
    cells += `<button class="day ${d === sel ? 'sel' : ''} ${d === t0 ? 'today' : ''} ${we ? 'we' : ''}" data-a="calSel" data-v="${d}"><span>${dn}</span><span class="dots">${dots}</span></button>`;
  }
  html += `<div class="card cal" id="calGrid">${cells}</div>`;

  const dayDues = Planner.dues(db.payments, db.marks, sel, sel), dayNotes = notesBy.get(sel) || [];
  html += `<div class="sec-h"><span>${dayHeader(sel)}</span></div><div class="group" style="--inset:68px">
    ${dayDues.map((d) => dueRow(d, null, 'editPay', d.p.id)).join('')}
    ${dayNotes.map((n) => `<button class="row" data-a="editNote" data-v="${n.id}"><span class="ic" style="--s:40px;background:${hexA(NOTE, 0.2)}">${svgIcon('note', NOTE)}</span>
      <span class="grow note-t">${esc(n.text)}</span></button>`).join('')}
    ${dayDues.length || dayNotes.length ? '' : '<div class="row muted">В этот день ничего нет</div>'}
    <div class="add2"><button data-a="newPay">${ico('plus', 20, 'var(--accent)')} Платёж</button><button data-a="newNote">${ico('note', 20, 'var(--accent)')} Заметка</button></div></div>`;

  if (!db.payments.length) {
    html += '<p class="foot">Добавьте аренду, кредит или подписку — календарь покажет, когда платить и сколько осталось.</p>';
  } else {
    const upcoming = Planner.dues(db.payments, db.marks, t0 - 31, t0 + 45).filter((d) => !d.mark).slice(0, 6);
    if (upcoming.length) html += `<div class="sec-h"><span>Ближайшие платежи</span></div>${group(upcoming.map((d) => dueRow(d, whenLabel(d.date), 'calSel', d.date)), 68)}`;
    html += `<div class="sec-h"><span>Все платежи</span><span>${db.payments.length}</span></div>${group(db.payments.map((p) => {
      const prog = Planner.progress(p, db.marks), next = Planner.next(p, db.marks, t0 - 31);
      const sub = (prog && prog.left === 0 ? 'выплачен полностью' : prog ? `осталось ${prog.left} из ${prog.total} · ${fmt(prog.leftSum)}` : REPEATS[p.repeat][1]) + (next != null ? ' · ' + shortDate(next) : '');
      return `<button class="row" data-a="editPay" data-v="${p.id}">${badge(p.icon, p.color, 40)}
        <span class="grow"><span class="title">${esc(p.name)}</span><span class="sub">${esc(sub)}</span>${prog ? bar(prog.frac, p.color, 4) : ''}</span>
        <b style="font-weight:600;white-space:nowrap">${fmt(p.amount)}</b>${ico('chevron', 16, 'var(--text3)')}</button>`;
    }), 68)}`;
  }
  return html + '<p class="foot">На iPhone веб-версия не присылает напоминания — они есть в Android-версии.</p>';
}

/* ---------------- Обзор ---------------- */

function overviewView() {
  const txs = periodTxs(), inc = total(txs, T.INCOME), exp = total(txs, T.EXPENSE);
  const sums = sumByCategory(txs, T.EXPENSE), cats = topCategories(T.EXPENSE);
  const budgeted = cats.filter((c) => c.budget > 0);
  const ranked = cats.map((c) => [c, sums.get(c.id) || 0]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const line = (l, v, color, bold) => `<div class="row"><span class="grow">${l}</span><b style="color:${color};font-weight:${bold ? 700 : 600}">${v}</b></div>`;
  let budget;
  if (ui.period.kind !== 'month') budget = '<p class="foot">Бюджет показывается, когда выбран период «Месяц». Нажмите на название периода вверху.</p>';
  else if (!budgeted.length) budget = '<p class="foot">Лимиты не заданы. На вкладке «Категории» долго нажмите на категорию расходов и укажите «Бюджет в месяц».</p>';
  else {
    const limit = budgeted.reduce((s, c) => s + c.budget, 0), spent = budgeted.reduce((s, c) => s + (sums.get(c.id) || 0), 0);
    budget = group([line('Всего по лимитам', `${fmt(spent)} из ${fmt(limit)}`, spent > limit ? RED : 'var(--text)'), ...budgeted.map((c) => {
      const v = sums.get(c.id) || 0, over = v > c.budget;
      return `<div class="row col"><span class="r1">${badge(c.icon, c.color, 28)}<span class="grow title">${esc(c.name)}</span>
        <small style="color:${over ? RED : 'var(--text2)'}">${over ? '−' + fmt(v - c.budget) : 'осталось ' + fmt(c.budget - v)}</small></span>
        ${bar(v / c.budget, over ? RED : c.color)}</div>`;
    })], 16);
  }
  return `<div class="sec-h"><span>Итоги за период</span></div>
    ${group([line('Доходы', fmt(inc, true), GREEN), line('Расходы', fmt(-exp), RED), line('Разница', fmt(inc - exp, true), inc >= exp ? GREEN : RED, true)], 16)}
    <div class="sec-h"><span>Бюджет на месяц</span></div>${budget}
    <div class="sec-h"><span>Структура расходов</span></div>
    ${ranked.length ? group(ranked.map(([c, v]) => `<button class="row" data-a="catHistory" data-v="${c.id}">${badge(c.icon, c.color, 32)}
      <span class="grow"><span class="r1"><span class="grow title">${esc(c.name)}</span><small style="color:var(--text2)">${Math.floor(v / exp * 100)}%</small></span>
      ${bar(v / exp, c.color, 4)}</span><b class="amt-col">${fmt(v)}</b></button>`)) + '<p class="foot">Нажмите на категорию, чтобы увидеть её операции.</p>'
      : '<p class="foot">Расходов за этот период нет.</p>'}`;
}

/* ---------------- Настройки ---------------- */

function settingsView() {
  const s = db.settings, standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return `<div class="sec-h"><span>Оформление</span></div>
    <div class="group" style="padding:2px 12px">${seg([['auto', 'Авто'], ['light', 'Светлая'], ['dark', 'Тёмная']], s.theme, 'theme')}</div>
    <div class="sec-h"><span>Валюта</span></div>
    <div class="field"><label><span>Основная валюта</span>
      <select id="curSel">${CURRENCIES.map((c) => `<option value="${c}" ${c === s.currency ? 'selected' : ''}>${c} ${Money.symbol(c)}</option>`).join('')}</select></label></div>
    <p class="foot">В основной валюте считаются баланс, диаграммы и бюджет. Счета в других валютах показывают свой остаток отдельно.</p>
    <div class="sec-h"><span>Резервная копия</span></div>
    ${group([actionRow('export', 'Сохранить копию в файл', 'export'), actionRow('import', 'Восстановить из файла', 'import')])}
    <p class="foot">Данные хранятся только на этом устройстве. Сохраняйте копию в «Файлы» или iCloud Drive. Копия подходит и для Android-версии ALVora.</p>
    <div class="sec-h"><span>Попробовать</span></div>
    ${group([actionRow('start', 'Заполнить примером', 'demo'),
      `<button class="row" data-a="wipe"><span class="ic" style="--s:32px">${ico('trash', 22, RED)}</span><span style="color:${RED}">Удалить все данные</span></button>`])}
    <p class="foot">Пример заполнит приложение вымышленными счетами, тратами за два месяца, долгами и платежами — удобно, чтобы всё посмотреть.</p>
    ${standalone ? '' : `<div class="sec-h"><span>Как приложение</span></div>
      <p class="foot" style="padding-top:0">В Safari нажмите «Поделиться» ${ico('export', 14)} → «На экран „Домой“». ALVora откроется на весь экран и будет работать без интернета.</p>`}
    <div class="sec-h"><span>О приложении</span></div>
    ${group([`<div class="row"><span class="grow">Версия</span><span class="val">${VERSION}</span></div>`], 16)}
    <p class="foot">ALVora — личный учёт расходов и доходов. Без рекламы, подписок и регистрации.</p><div style="height:24px"></div>`;
}

/* ---------------- Нижние листы ---------------- */

let sh = null; // открытый лист: { kind, ... }

function openSheet(state) { sh = state; renderSheet(true); }
function closeSheet() { sh = null; renderSheet(); }

function renderSheet(anim = false) {
  if (!sh) { $('#layer').innerHTML = ''; return; }
  const body = SHEETS[sh.kind]();
  const scroll = $('#layer .sheet')?.scrollTop || 0;
  $('#layer').innerHTML = `<div class="overlay" data-a="closeSheet"></div><div class="sheet ${anim ? 'anim' : ''}"><div class="grabber"></div>${body}</div>`;
  if (!anim) $('#layer .sheet').scrollTop = scroll;
}

const sheetHead = (title, right = '<span style="width:64px"></span>', left = '<button data-a="closeSheet">Отмена</button>') =>
  `<div class="sheet-h">${left}<b>${title}</b>${right}</div>`;
const iconGrid = (choices, selected, color, action) =>
  `<div class="pick-grid">${choices.map((k) => `<button data-a="${action}" data-v="${k}" style="${k === selected ? `background:${color}` : ''}">${ico(k, 22, k === selected ? '#fff' : 'var(--text)')}</button>`).join('')}</div>`;
const colorGrid = (selected, action) =>
  `<div class="pick-grid">${PALETTE.map((c) => `<button class="color ${c === selected ? 'on' : ''}" data-a="${action}" data-v="${c}" style="background:${c}"></button>`).join('')}</div>`;
const accOptions = (sel, filter = () => true) => {
  const list = activeAccounts().filter(filter);
  if (sel != null && !list.some((a) => a.id === sel) && account(sel)) list.push(account(sel));
  return list.map((x) => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
};
const catOptions = (sel) => `<option value="">Без категории</option>` + db.categories.filter((c) => c.type === T.EXPENSE && (!c.archived || c.id === sel))
  .sort((a, b) => (rootOf(a.id) === rootOf(b.id) ? (a.parentId == null ? -1 : b.parentId == null ? 1 : byPos(a, b)) : byPos(category(rootOf(a.id)), category(rootOf(b.id)))))
  .map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.parentId != null ? '   ' : ''}${esc(c.name)}</option>`).join('');

const SHEETS = {
  /* ----- Операция ----- */
  tx() {
    const e = sh, a = account(e.accountId), to = account(e.toAccountId), tr = e.type === T.TRANSFER;
    const cross = tr && a && to && a.currency !== to.currency;
    const picker = (label, acc, id) => `<label class="picker">${acc ? badge(acc.icon, acc.color, 30, { sq: true }) : ''}<span class="pk"><small>${label}</small><span>${esc(acc?.name || 'Не выбран')}</span></span>
      <select data-pick="${id}">${accOptions(acc?.id)}</select></label>`;
    const amountBox = (expr, cur, on, label, target) => {
      const r = Calc.eval(expr);
      return `<button class="amount ${on ? 'on' : ''}" data-a="target" data-v="${target}">${label ? `<small>${label}</small>` : ''}
        <b style="color:${e.type === T.EXPENSE ? RED : e.type === T.INCOME ? GREEN : 'var(--accent)'}">${esc((expr || '0').replace(/-/g, ' − ').replace(/\+/g, ' + '))} ${Money.symbol(cur)}</b>
        ${Calc.hasOps(expr) && r !== null ? `<span class="res">= ${Money.format(r, cur)}</span>` : ''}</button>`;
    };
    let cats = '';
    if (!tr) {
      const root = rootOf(e.categoryId), list = topCategories(e.type);
      if (root != null && !list.some((c) => c.id === root) && category(root)) list.push(category(root));
      cats = `<div class="chips">${list.map((c) => `<button class="chip ${c.id === root ? 'on' : ''}" data-a="edCat" data-v="${c.id}">${badge(c.icon, c.color, 40)}<span>${esc(c.name)}</span></button>`).join('')}</div>`;
      const subs = root != null ? subcategories(root) : [];
      const cur = category(e.categoryId);
      if (cur?.archived && cur.parentId != null) subs.push(cur);
      if (subs.length) {
        const p = category(root);
        cats += `<div class="subchips">${[p, ...subs].map((c) => `<button class="subchip ${c.id === e.categoryId ? 'on' : ''}" style="--c:${p.color}" data-a="edCat" data-v="${c.id}">${esc(c === p ? c.name : c.name)}</button>`).join('')}</div>`;
      }
    }
    const keys = ['7', '8', '9', '⌫', '4', '5', '6', '-', '1', '2', '3', '+', ',', '0', '=', '✓'];
    return sheetHead(e.id ? 'Операция' : 'Новая операция', e.id ? '<button data-a="deleteTx" style="color:var(--red)">Удалить</button>' : undefined) +
      seg([[T.EXPENSE, 'Расход'], [T.INCOME, 'Доход'], [T.TRANSFER, 'Перевод']], e.type, 'edType') +
      amountBox(e.expr, a?.currency || db.settings.currency, !cross || e.target === 0, cross ? 'Списано' : '', 0) +
      (cross ? amountBox(e.toExpr, to.currency, e.target === 1, 'Зачислено', 1) : '') +
      `<div class="pickers">${tr ? picker('Со счёта', a, 'from') + picker('На счёт', to, 'to') : picker('Счёт', a, 'from')}</div>${cats}
      <div class="pickers"><label class="picker" style="flex:1">${ico('calendar', 20, 'var(--accent)')}<span class="pk"><small>Дата</small><span>${relDate(e.date)}</span></span>
        <input type="date" id="edDate" value="${isoDate(e.date)}"></label>
        <input class="note" id="edNote" placeholder="Заметка" maxlength="200" value="${esc(e.note)}"></div>
      ${e.error ? `<p class="err">${esc(e.error)}</p>` : ''}
      <div class="keypad">${keys.map((k) => `<button data-a="key" data-v="${k}" class="${k === '✓' ? 'ok' : /[⌫+\-=]/.test(k) ? 'op' : ''}">${k === '-' ? '−' : k === '✓' ? ico('check', 26, '#fff') : k}</button>`).join('')}</div>`;
  },

  /* ----- Период ----- */
  period() {
    const t0 = today(), p = ui.period, isToday = p.kind === 'day' && p.anchor === t0;
    const tiles = [['Сегодня', dayMonth(t0), 'calendar', 'day', isToday], ['Неделя', periodLabel({ kind: 'week', anchor: t0 }), 'calendar', 'week', p.kind === 'week'],
      ['Месяц', periodLabel({ kind: 'month', anchor: t0 }), 'calendar', 'month', p.kind === 'month'], ['Год', String(fromEpoch(t0).getFullYear()), 'clock', 'year', p.kind === 'year'],
      ['Выбрать день', 'в календаре', 'calendar', 'pick', p.kind === 'day' && !isToday], ['Всё время', 'с первой записи', 'infinity', 'all', p.kind === 'all']];
    return `<div class="sheet-h center"><b>Период</b></div><div class="ptiles">${tiles.map(([t, h, i, k, on]) =>
      `<${k === 'pick' ? 'label' : 'button'} class="ptile ${on ? 'on' : ''}" ${k === 'pick' ? '' : `data-a="setPeriod" data-v="${k}"`}>${ico(i, 22)}<b>${t}</b><small>${esc(h)}</small>
      ${k === 'pick' ? `<input type="date" id="pickDay" value="${isoDate(p.kind === 'day' ? p.anchor : t0)}">` : ''}</${k === 'pick' ? 'label' : 'button'}>`).join('')}</div>`;
  },

  /* ----- Меню счёта ----- */
  accMenu() {
    const a = account(sh.id);
    if (!a) return '';
    const b = balance(a), shown = a.kind === K.IOWE ? -b : b;
    const label = a.kind === K.OWED ? 'Осталось вернуть мне' : a.kind === K.IOWE ? 'Осталось отдать' : 'Остаток на счёте';
    const acts = (a.kind === K.OWED ? [['Дать в долг', 'up', RED, 'in'], ['Вернули', 'down', GREEN, 'out']]
      : a.kind === K.IOWE ? [['Занять ещё', 'down', GREEN, 'out'], ['Вернуть', 'up', RED, 'in']]
      : [['Пополнить', 'up', GREEN, 'income'], ['Списать', 'down', RED, 'expense'], ['Перевести', 'transfer', 'var(--accent)', 'out']])
      .concat([['Операции', 'tab_history', 'var(--accent)', 'history'], ['Изменить', 'edit', 'var(--accent)', 'edit'],
        ['Баланс', 'cashback', 'var(--accent)', 'balance'], [a.archived ? 'Из архива' : 'В архив', 'box', 'var(--accent)', 'archive']]);
    return `<div class="acc-card" style="background:${a.color}">
        <div class="r1"><span class="ic sq" style="--s:40px;background:rgba(255,255,255,.22)">${svgIcon(a.icon, '#fff') || esc(a.icon)}</span>
          <b class="grow">${esc(a.name)}</b><small>${KIND_TITLE[a.kind]}</small></div>
        <small>${label}</small><div class="big">${Money.format(shown, a.currency)}</div></div>
      <div class="acts">${acts.map(([t, i, c, v]) => `<button data-a="accAct" data-v="${v}">${ico(i, 24, c)}<span>${t}</span></button>`).join('')}</div>
      ${group([`<button class="row" data-a="accAct" data-v="delete">${ico('trash', 20, RED)}<span style="color:${RED}">${isDebt(a) ? 'Удалить долг' : 'Удалить счёт'}</span></button>`], 16)}`;
  },

  /* ----- Счёт: создать или изменить ----- */
  accEdit() {
    const it = sh.item, isNew = !it.id, debtKind = isDebt(it);
    const used = !isNew && db.txs.some((t) => t.accountId === it.id || t.toAccountId === it.id);
    const title = !isNew ? (debtKind ? 'Долг' : 'Счёт') : debtKind ? 'Новый долг' : 'Новый счёт';
    const segK = (opts) => `<div class="seg">${opts.map(([v, t]) => `<button data-a="aKind" data-v="${v}" class="${it.kind === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    return sheetHead(title, '<button class="strong" data-a="saveAcc">Готово</button>') +
      `<div class="center-ic">${badge(it.icon, it.color, 72, { sq: !debtKind })}</div>
      ${segK([[K.REGULAR, 'Счёт'], [K.SAVINGS, 'Копилка']])}${segK([[K.OWED, 'Мне должны'], [K.IOWE, 'Я должен']])}
      <div class="field">
        <label><span>${it.kind === K.OWED ? 'Кто должен' : it.kind === K.IOWE ? 'Кому должен' : 'Название'}</span><input id="fName" maxlength="40" value="${esc(it.name)}" placeholder="Обязательно"></label>
        <label><span>${!debtKind ? 'Начальный остаток' : isNew ? 'Сумма долга' : 'Долг на начало учёта'}</span><input id="fNum" inputmode="decimal" value="${esc(sh.text)}" placeholder="0"></label>
        ${debtKind ? `<label><span>Общая сумма долга</span><input id="fTotal" inputmode="decimal" value="${esc(sh.total || '')}" placeholder="${isNew ? 'как сумма долга' : 'не задана'}"></label>` : ''}
        <label><span>Валюта</span><select id="fCur" ${used ? 'disabled' : ''}>${CURRENCIES.map((c) => `<option value="${c}" ${c === it.currency ? 'selected' : ''}>${c} ${Money.symbol(c)}</option>`).join('')}</select></label>
      </div>
      ${debtKind ? '<p class="foot">Общая сумма — сколько всего заняли или дали в долг. По ней видно, какая часть уже возвращена. На остаток не влияет. Можно оставить пустым.</p>' : ''}
      ${used ? '<p class="foot">Валюту нельзя сменить, пока у счёта есть операции.</p>' : ''}
      ${sh.error ? `<p class="err" style="margin-top:8px">${esc(sh.error)}</p>` : ''}
      <div class="sec-h"><span>Значок</span></div>${iconGrid(ACC_ICONS, it.icon, it.color, 'fIcon')}
      <div class="sec-h"><span>Цвет</span></div>${colorGrid(it.color, 'fColor')}<div style="height:16px"></div>`;
  },

  /* ----- Фактический остаток ----- */
  balance() {
    const a = account(sh.id);
    return sheetHead('Фактический остаток', '<button class="strong" data-a="saveBalance">Готово</button>') +
      `<p class="foot" style="padding:0 4px 10px">Укажите, сколько на самом деле. Разница не попадёт в расходы и доходы.</p>
      <div class="field"><label><span>${esc(a.name)}, ${Money.symbol(a.currency)}</span><input id="fNum" inputmode="decimal" value="${esc(sh.text)}"></label></div>
      ${sh.error ? `<p class="err" style="margin-top:8px">${esc(sh.error)}</p>` : ''}<div style="height:24px"></div>`;
  },

  /* ----- Категория ----- */
  catEdit() {
    const it = sh.item, isNew = !it.id, isSub = it.parentId != null;
    const used = isNew ? 0 : db.txs.filter((t) => t.categoryId === it.id || (!isSub && rootOf(t.categoryId) === it.id)).length;
    const subs = isNew || isSub ? [] : db.categories.filter((c) => c.parentId === it.id).sort(byPos);
    const title = isSub ? 'Подкатегория' : isNew ? (it.type === T.EXPENSE ? 'Новая категория расходов' : 'Новая категория доходов') : 'Категория';
    return sheetHead(title, '<button class="strong" data-a="saveCat">Готово</button>') +
      `<div class="center-ic">${badge(it.icon, it.color, 72)}</div>
      <div class="field">
        <label><span>Название</span><input id="fName" maxlength="30" value="${esc(it.name)}" placeholder="Обязательно"></label>
        ${it.type === T.EXPENSE && !isSub ? `<label><span>Бюджет в месяц</span><input id="fNum" inputmode="decimal" value="${esc(sh.text)}" placeholder="без лимита"></label>` : ''}
      </div>
      ${sh.error ? `<p class="err" style="margin-top:8px">${esc(sh.error)}</p>` : ''}
      ${used ? `<button class="tonal" data-a="catHistory" data-v="${it.id}">${ico('clock', 20, 'var(--accent)')} Операции категории · ${used}</button>` : ''}
      ${isSub || isNew ? '' : `<div class="sec-h"><span>Подкатегории</span></div>
        <div class="group" style="--inset:16px">${subs.map((c) => `<div class="row"><span class="grow title ${c.archived ? 'muted' : ''}">${esc(c.name)}</span>
          <button class="x" data-a="delSub" data-v="${c.id}" aria-label="Удалить подкатегорию">${ico('close', 18, 'var(--text2)')}</button></div>`).join('')}
          <div class="row addsub"><input id="subName" maxlength="30" placeholder="Например, Такси" value="${esc(sh.sub || '')}"><button data-a="addSub" class="strong">Добавить</button></div></div>
        <p class="foot">При записи операции выберите категорию, а под ней — подкатегорию. Траты подкатегорий входят в сумму категории.</p>`}
      <div class="sec-h"><span>Значок</span></div>${iconGrid(CAT_ICONS, it.icon, it.color, 'fIcon')}
      <div class="sec-h"><span>Цвет</span></div>${colorGrid(it.color, 'fColor')}
      ${isNew ? '' : `<div class="gap"></div>${group([
        ...(isSub ? [] : [`<button class="row link" data-a="catArchiveToggle">${ico('box', 20, 'var(--accent)')}${it.archived ? 'Вернуть из архива' : 'Убрать в архив'}</button>`]),
        `<button class="row" data-a="deleteCat">${ico('trash', 20, RED)}<span style="color:${RED}">${isSub ? 'Удалить подкатегорию' : 'Удалить категорию'}</span></button>`], 16)}`}
      <div style="height:16px"></div>`;
  },

  /* ----- Платёж в календаре ----- */
  payEdit() {
    const it = sh.item, loan = sh.loan, isNew = !it.id;
    const repeats = loan ? [2, 1] : [0, 1, 2, 3];
    const c = parseInt(sh.count, 10) || 0, pb = parseInt(sh.paidBefore, 10) || 0, amt = Money.parse(sh.amount) || 0;
    return sheetHead(isNew ? 'Новый платёж' : 'Платёж', '<button class="strong" data-a="savePay">Готово</button>') +
      seg([[0, 'Регулярный'], [1, 'Кредит']], loan ? 1 : 0, 'payLoan') +
      `<div class="field">
        <label><span>Название</span><input id="pName" maxlength="40" value="${esc(it.name)}" placeholder="${loan ? 'Кредит, рассрочка' : 'Аренда квартиры'}"></label>
        <label><span>Сумма платежа, ${Money.symbol(db.settings.currency)}</span><input id="pAmount" inputmode="decimal" value="${esc(sh.amount)}" placeholder="0"></label>
        ${loan ? `<label><span>Всего платежей</span><input id="pCount" inputmode="numeric" value="${esc(sh.count)}" placeholder="12"></label>
          <label><span>Уже оплачено</span><input id="pPaid" inputmode="numeric" value="${esc(sh.paidBefore)}" placeholder="0"></label>` : ''}
        <label><span>Повтор</span><select id="pRepeat">${repeats.map((r) => `<option value="${r}" ${r === it.repeat ? 'selected' : ''}>${REPEATS[r][0]}</option>`).join('')}</select></label>
        <label><span>${loan ? 'Ближайший платёж' : 'Дата платежа'}</span><span class="val2">${fullDate(it.start)}</span><input type="date" class="cover" id="pStart" value="${isoDate(it.start)}"></label>
        <label><span>Со счёта</span><select id="pAcc"><option value="">Не выбран</option>${accOptions(it.accountId, (a) => !isDebt(a))}</select></label>
        <label><span>Категория</span><select id="pCat">${catOptions(it.categoryId)}</select></label>
      </div>
      ${loan && c > 0 && pb < c ? `<p class="foot">Осталось ${c - pb} ${plural(c - pb, 'платёж', 'платежа', 'платежей')} · ${fmt((c - pb) * amt)}</p>` : ''}
      ${sh.error ? `<p class="err" style="margin-top:8px">${esc(sh.error)}</p>` : ''}
      <div class="sec-h"><span>Значок</span></div>${iconGrid(PAY_ICONS, it.icon, it.color, 'fIcon')}
      <div class="sec-h"><span>Цвет</span></div>${colorGrid(it.color, 'fColor')}
      ${isNew ? '' : `<div class="gap"></div>${group([`<button class="row" data-a="deletePay">${ico('trash', 20, RED)}<span style="color:${RED}">Удалить платёж</span></button>`], 16)}`}
      <div style="height:16px"></div>`;
  },

  /* ----- Оплата ----- */
  pay() {
    const p = db.payments.find((x) => x.id === sh.pid);
    return sheetHead(`Оплата · ${esc(p.name)}`, '<button class="strong" data-a="confirmPay">Оплачено</button>') +
      `<p class="foot" style="padding:0 4px 10px">Платёж за ${fullDate(sh.due)}</p>
      <div class="field">
        <label><span>Сумма, ${Money.symbol(db.settings.currency)}</span><input id="payAmount" inputmode="decimal" value="${esc(sh.amount)}"></label>
        <label class="sw-row"><span class="grow"><span>Записать расход в историю</span><small>${sh.write ? 'Сумма спишется со счёта' : 'Будет только отметка в календаре'}</small></span>
          <input type="checkbox" class="sw" id="payWrite" ${sh.write ? 'checked' : ''}></label>
        ${sh.write ? `<label><span>Со счёта</span><select id="payAcc">${accOptions(sh.accountId, (a) => !isDebt(a))}</select></label>
          <label><span>Категория</span><select id="payCat">${catOptions(sh.categoryId)}</select></label>` : ''}
      </div>
      ${sh.error ? `<p class="err" style="margin-top:8px">${esc(sh.error)}</p>` : ''}<div style="height:24px"></div>`;
  },

  /* ----- Заметка на день ----- */
  note() {
    return sheetHead(`Заметка · ${dayMonth(sh.date)}`, '<button class="strong" data-a="saveNote">Готово</button>') +
      `<textarea id="noteText" class="textarea" maxlength="500" rows="5" placeholder="Например: позвонить хозяйке квартиры">${esc(sh.text)}</textarea>
      ${sh.id ? group([`<button class="row" data-a="deleteNote">${ico('trash', 20, RED)}<span style="color:${RED}">Удалить заметку</span></button>`], 16) : ''}
      <div style="height:24px"></div>`;
  },

  /* ----- Первый запуск ----- */
  welcome() {
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    return `<div class="welcome"><img src="icons/icon-192.png" alt="" width="72" height="72"><b>ALVora</b>
      <p>Учёт расходов и доходов: категории кольцом, подкатегории, долги и календарь платежей. Данные остаются только на этом устройстве.</p>
      <button class="btn primary" data-a="welcomeDemo">Посмотреть на примере</button>
      <button class="btn" data-a="closeSheet">Начать с чистого листа</button>
      ${standalone ? '' : `<p class="small">Совет: в Safari нажмите «Поделиться» → «На экран „Домой“», и ALVora откроется как обычное приложение.</p>`}
      <p class="small">Пример можно убрать в настройках: «Удалить все данные».</p></div>`;
  },
};

/* ---------------- Операция: открыть, ввод, сохранить ---------------- */

function openTx(t, preset = {}) {
  const from = account(preset.accountId) || plainAccounts()[0] || activeAccounts()[0];
  if (!t && !from) { toast('Сначала добавьте счёт'); return; }
  const type = t?.type ?? preset.type ?? T.EXPENSE;
  const accountId = t?.accountId ?? from.id;
  let toAccountId = t?.toAccountId ?? preset.toAccountId ?? null;
  if (type === T.TRANSFER && toAccountId == null) {
    toAccountId = (plainAccounts().find((a) => a.id !== accountId) || activeAccounts().find((a) => a.id !== accountId))?.id ?? null;
    if (toAccountId == null) { toast('Для перевода нужны хотя бы два счёта'); return; }
  }
  openSheet({
    kind: 'tx', id: t?.id || 0, type, target: 0,
    expr: t ? Money.plain(t.amount) : '', toExpr: t?.toAmount != null ? Money.plain(t.toAmount) : '',
    accountId, toAccountId, categoryId: t?.categoryId ?? preset.categoryId ?? null,
    date: t?.date ?? today(), note: t?.note || '', createdAt: t?.createdAt || Date.now(), error: '',
  });
}

function pressKey(k) {
  if (k === '✓') return saveTx();
  sh.error = '';
  const a = account(sh.accountId), to = account(sh.toAccountId);
  const cross = sh.type === T.TRANSFER && a && to && a.currency !== to.currency;
  const field = cross && sh.target === 1 ? 'toExpr' : 'expr';
  if (k === '=') {
    const v = Calc.eval(sh[field]);
    if (v !== null && v >= 0) sh[field] = Money.plain(v);
  } else sh[field] = Calc.input(sh[field], k, field === 'expr');
  renderSheet();
}

function saveTx() {
  const e = sh, amount = Calc.eval(e.expr), a = account(e.accountId), to = account(e.toAccountId);
  const fail = (m) => { e.error = m; renderSheet(); };
  if (amount === null || amount <= 0) return fail('Введите сумму больше нуля');
  if (!a) return fail('Выберите счёт');
  const t = { id: e.id || newId(), type: e.type, amount, accountId: a.id, toAccountId: null, toAmount: null, categoryId: null,
    date: e.date, note: e.note.trim(), createdAt: e.createdAt };
  if (e.type === T.TRANSFER) {
    if (!to || to.id === a.id) return fail('Выберите другой счёт для зачисления');
    t.toAccountId = to.id;
    if (a.currency !== to.currency) {
      const v = Calc.eval(e.toExpr);
      if (v === null || v <= 0) { e.target = 1; return fail('Введите сумму зачисления'); }
      t.toAmount = v;
    }
  } else {
    const c = category(e.categoryId);
    if (!c || c.type !== e.type) return fail('Выберите категорию');
    t.categoryId = c.id;
  }
  const i = db.txs.findIndex((x) => x.id === t.id);
  if (i >= 0) db.txs[i] = t; else db.txs.push(t);
  save(); closeSheet(); render();
}

function deleteTx(id) {
  db.txs = db.txs.filter((t) => t.id !== id);
  db.marks.forEach((m) => { if (m.txId === id) m.txId = null; });
}

/* ---------------- Счета: действия и сохранение ---------------- */

function accAction(v) {
  const a = account(sh.id), other = plainAccounts().find((x) => x.id !== a.id);
  closeSheet();
  switch (v) {
    case 'income': return openTx(null, { type: T.INCOME, accountId: a.id });
    case 'expense': return openTx(null, { type: T.EXPENSE, accountId: a.id });
    case 'out': return openTx(null, { type: T.TRANSFER, accountId: a.id, toAccountId: other?.id });
    case 'in': return other ? openTx(null, { type: T.TRANSFER, accountId: other.id, toAccountId: a.id }) : toast('Нужен ещё один обычный счёт');
    case 'history': ui.filter = { acc: a.id, cat: null }; ui.tab = 'history'; return render();
    case 'edit': return openAccEdit(a);
    case 'balance': { const b = balance(a); return openSheet({ kind: 'balance', id: a.id, text: Money.plain(a.kind === K.IOWE ? -b : b), error: '' }); }
    case 'archive':
      a.archived = !a.archived; save(); render();
      return toast(a.archived ? `«${a.name}» в архиве` : `«${a.name}» снова в списке счетов`);
    case 'delete': {
      const n = db.txs.filter((t) => t.accountId === a.id || t.toAccountId === a.id).length;
      if (!confirm(`Удалить счёт «${a.name}»?\n` + (n ? `Вместе со счётом удалятся все его операции (${n}).` : 'Операций у счёта нет.'))) return;
      const gone = new Set(db.txs.filter((t) => t.accountId === a.id || t.toAccountId === a.id).map((t) => t.id));
      db.txs = db.txs.filter((t) => !gone.has(t.id));
      db.marks.forEach((m) => { if (gone.has(m.txId)) m.txId = null; });
      db.payments.forEach((p) => { if (p.accountId === a.id) p.accountId = null; });
      db.accounts = db.accounts.filter((x) => x.id !== a.id);
      if (ui.filter.acc === a.id) ui.filter.acc = null;
      save(); render();
    }
  }
}

function openAccEdit(a) {
  const shown = a.kind === K.IOWE ? -a.initial : a.initial;
  openSheet({ kind: 'accEdit', item: { ...a }, text: shown ? Money.plain(shown) : '', total: a.debtTotal > 0 ? Money.plain(a.debtTotal) : '', error: '' });
}

function saveAcc() {
  const it = sh.item, name = it.name.trim(), init = sh.text.trim() ? Money.parse(sh.text) : 0;
  const total = (sh.total || '').trim() ? Money.parse(sh.total) : 0;
  if (!name) { sh.error = 'Введите название'; return renderSheet(); }
  if (init === null || (isDebt(it) && init < 0)) { sh.error = 'Неверная сумма'; return renderSheet(); }
  if (total === null || total < 0) { sh.error = 'Неверная общая сумма долга'; return renderSheet(); }
  // Новый долг без общей суммы — берём начальную сумму, чтобы сразу был кружок
  const debtTotal = !isDebt(it) ? 0 : total > 0 ? total : !it.id ? init : 0;
  const a = { ...it, name, initial: it.kind === K.IOWE ? -init : init, debtTotal };
  if (!a.id) { a.id = newId(); a.position = db.accounts.length; db.accounts.push(a); }
  else db.accounts[db.accounts.findIndex((x) => x.id === a.id)] = a;
  save(); closeSheet(); render();
}

/* ---------------- Категории: сохранение, подкатегории, архив ---------------- */

function openCatEdit(c) {
  openSheet({ kind: 'catEdit', item: { ...c }, text: c.budget ? Money.plain(c.budget) : '', sub: '', error: '' });
}

function saveCat(close = true) {
  const it = sh.item, name = it.name.trim();
  if (!name) { sh.error = 'Введите название'; renderSheet(); return false; }
  const budget = it.type === T.EXPENSE && it.parentId == null && sh.text.trim() ? Money.parse(sh.text) : 0;
  if (budget === null || budget < 0) { sh.error = 'Неверная сумма'; renderSheet(); return false; }
  const c = { ...it, name, budget };
  if (!c.id) { c.id = newId(); c.position = db.categories.filter((x) => x.type === c.type && x.parentId == c.parentId).length; db.categories.push(c); }
  else db.categories[db.categories.findIndex((x) => x.id === c.id)] = c;
  // Подкатегории носят значок и цвет родителя
  if (c.parentId == null) db.categories.forEach((x) => { if (x.parentId === c.id) { x.color = c.color; } });
  sh.item = { ...c };
  save();
  if (close) { closeSheet(); render(); }
  return true;
}

function addSub() {
  const name = (sh.sub || '').trim();
  if (!name) return toast('Введите название подкатегории');
  if (!sh.item.id && !saveCat(false)) return;
  const p = sh.item;
  if (db.categories.some((c) => c.parentId === p.id && c.name.toLowerCase() === name.toLowerCase())) return toast('Такая подкатегория уже есть');
  db.categories.push({ id: newId(), name, type: p.type, color: p.color, icon: p.icon, budget: 0,
    position: db.categories.filter((c) => c.parentId === p.id).length, parentId: p.id, archived: false });
  sh.sub = ''; save(); renderSheet(); render();
}

function deleteCategory(c) {
  const ids = new Set([c.id, ...db.categories.filter((x) => x.parentId === c.id).map((x) => x.id)]);
  db.txs.forEach((t) => { if (ids.has(t.categoryId)) t.categoryId = null; });
  db.payments.forEach((p) => { if (ids.has(p.categoryId)) p.categoryId = null; });
  db.categories = db.categories.filter((x) => !ids.has(x.id));
  if (ids.has(ui.filter.cat)) ui.filter.cat = null;
}

/* ---------------- Календарь: платежи, оплата, заметки ---------------- */

function openPayEdit(p) {
  const item = p ? { ...p } : { id: 0, name: '', amount: 0, icon: 'receipt', color: PALETTE[db.payments.length % PALETTE.length], start: ui.calSel,
    repeat: 2, count: 0, paidBefore: 0, accountId: plainAccounts()[0]?.id ?? null, categoryId: null };
  openSheet({ kind: 'payEdit', item, loan: item.count > 0, amount: item.amount ? Money.plain(item.amount) : '',
    count: item.count ? String(item.count) : '', paidBefore: item.paidBefore ? String(item.paidBefore) : '', error: '' });
}

function savePay() {
  const it = sh.item, name = it.name.trim(), amount = Money.parse(sh.amount);
  const c = parseInt(sh.count, 10) || 0, pb = parseInt(sh.paidBefore, 10) || 0;
  sh.error = !name ? 'Введите название' : !(amount > 0) ? 'Введите сумму платежа'
    : sh.loan && !(c >= 1 && c <= 600) ? 'Сколько всего платежей?' : sh.loan && pb >= c ? 'Уже оплачено должно быть меньше, чем всего' : '';
  if (sh.error) return renderSheet();
  const p = { ...it, name, amount, count: sh.loan ? c : 0, paidBefore: sh.loan ? pb : 0 };
  if (sh.loan && p.repeat !== 1) p.repeat = 2;
  if (!p.id) { p.id = newId(); db.payments.push(p); } else db.payments[db.payments.findIndex((x) => x.id === p.id)] = p;
  save(); closeSheet(); render();
}

function confirmPay() {
  const p = db.payments.find((x) => x.id === sh.pid), amount = Money.parse(sh.amount);
  if (sh.write && !(amount > 0)) { sh.error = 'Неверная сумма'; return renderSheet(); }
  if (sh.write && !account(sh.accountId)) { sh.error = 'Сначала добавьте счёт'; return renderSheet(); }
  let txId = null;
  if (sh.write) {
    txId = newId();
    db.txs.push({ id: txId, type: T.EXPENSE, amount, accountId: sh.accountId, toAccountId: null, toAmount: null,
      categoryId: sh.categoryId, date: today(), note: p.name, createdAt: Date.now() });
  }
  db.marks = db.marks.filter((m) => !(m.paymentId === p.id && m.due === sh.due));
  db.marks.push({ paymentId: p.id, due: sh.due, txId });
  const write = sh.write;
  db.settings.payWriteTx = write;
  save(); closeSheet(); render();
  toast(write ? 'Оплачено, расход записан' : 'Отмечено как оплаченное');
}

function unpay(pid, due) {
  const m = db.marks.find((x) => x.paymentId === pid && x.due === due);
  if (!m) return;
  if (m.txId != null && !confirm('Снять отметку «Оплачено»?\nЗаписанный тогда расход тоже удалится.')) return;
  if (m.txId != null) db.txs = db.txs.filter((t) => t.id !== m.txId);
  db.marks = db.marks.filter((x) => x !== m);
  save(); render();
}

/* ---------------- События ---------------- */

const actions = {
  tab: (v) => { ui.tab = v; ui.settings = false; render(); $('#main').scrollTop = 0; },
  prev: () => { ui.period = shift(ui.period, -1); render(); },
  next: () => { ui.period = shift(ui.period, 1); render(); },
  periodSheet: () => openSheet({ kind: 'period' }),
  setPeriod: (v) => { ui.period = { kind: v, anchor: today() }; closeSheet(); render(); },
  openSettings: () => { ui.settings = true; render(); $('#main').scrollTop = 0; },
  closeSettings: () => { ui.settings = false; render(); },
  closeSheet: () => closeSheet(),

  toggleType: () => { ui.catType = ui.catType === T.EXPENSE ? T.INCOME : T.EXPENSE; ui.catArchive = false; render(); },
  catTap: (v) => { const c = category(Number(v)); openTx(null, { type: c.type, categoryId: c.id }); },
  catEdit: (v) => openCatEdit(category(Number(v))),
  catArchive: () => { ui.catArchive = !ui.catArchive; render(); },
  newCat: () => openCatEdit({ id: 0, name: '', type: ui.catType, color: PALETTE[db.categories.length % PALETTE.length],
    icon: ui.catType === T.EXPENSE ? 'box' : 'percent', budget: 0, position: 0, parentId: null, archived: false }),
  saveCat: () => saveCat(),
  addSub: () => addSub(),
  delSub: (v) => {
    const c = category(Number(v)), n = db.txs.filter((t) => t.categoryId === c.id).length;
    if (!confirm(`Удалить подкатегорию «${c.name}»?` + (n ? `\nЕё операции (${n}) перейдут в «${sh.item.name}».` : ''))) return;
    db.txs.forEach((t) => { if (t.categoryId === c.id) t.categoryId = c.parentId; });
    db.payments.forEach((p) => { if (p.categoryId === c.id) p.categoryId = c.parentId; });
    db.categories = db.categories.filter((x) => x.id !== c.id);
    save(); renderSheet(); render();
  },
  catArchiveToggle: () => {
    if (!saveCat(false)) return;
    const c = category(sh.item.id);
    c.archived = !c.archived; save(); closeSheet(); render();
    toast(c.archived ? `«${c.name}» в архиве` : `«${c.name}» снова среди категорий`);
  },
  deleteCat: () => {
    const c = category(sh.item.id), n = db.txs.filter((t) => t.categoryId === c.id || rootOf(t.categoryId) === c.id).length;
    if (!confirm(`Удалить «${c.name}»?` + (n ? `\nОперации (${n}) останутся без категории.` : ''))) return;
    deleteCategory(c); save(); closeSheet(); render();
  },
  catHistory: (v) => { ui.filter = { acc: null, cat: Number(v) }; ui.tab = 'history'; ui.settings = false; closeSheet(); render(); $('#main').scrollTop = 0; },
  clearFilter: () => { ui.filter = { acc: null, cat: null }; render(); },

  accTab: (v) => { ui.accTab = v; render(); },
  accArchive: () => { ui.accArchive = !ui.accArchive; render(); },
  accMenu: (v) => openSheet({ kind: 'accMenu', id: Number(v) }),
  accAct: (v) => accAction(v),
  newAcc: (v) => {
    const kind = Number(v) || 0;
    openAccEdit({ id: 0, name: '', currency: db.settings.currency, initial: 0, color: PALETTE[(db.accounts.length + 3) % PALETTE.length],
      icon: kind === K.OWED ? 'lend' : kind === K.IOWE ? 'borrow' : kind === K.SAVINGS ? 'jar' : 'card', position: 0, kind, archived: false });
  },
  aKind: (v) => { sh.item.kind = Number(v); sh.error = ''; renderSheet(); },
  saveAcc: () => saveAcc(),
  saveBalance: () => {
    const a = account(sh.id), v = Money.parse(sh.text);
    if (v === null) { sh.error = 'Неверная сумма'; return renderSheet(); }
    const target = a.kind === K.IOWE ? -v : v;
    a.initial += target - balance(a);
    save(); closeSheet(); render(); toast('Остаток исправлен');
  },
  transfer: () => openTx(null, { type: T.TRANSFER }),

  newTx: () => openTx(null, { accountId: ui.filter.acc ?? undefined, categoryId: ui.filter.cat ?? undefined,
    type: category(ui.filter.cat)?.type ?? T.EXPENSE }),
  editTx: (v) => openTx(db.txs.find((t) => t.id === Number(v))),
  deleteTx: () => { if (!confirm('Удалить операцию?')) return; deleteTx(sh.id); save(); closeSheet(); render(); },
  edType: (v) => {
    sh.type = Number(v); sh.error = ''; sh.target = 0;
    if (sh.type === T.TRANSFER && (!sh.toAccountId || sh.toAccountId === sh.accountId)) {
      sh.toAccountId = (plainAccounts().find((a) => a.id !== sh.accountId) || activeAccounts().find((a) => a.id !== sh.accountId))?.id ?? null;
    }
    if (sh.type !== T.TRANSFER && category(sh.categoryId)?.type !== sh.type) sh.categoryId = null;
    renderSheet();
  },
  edCat: (v) => { sh.categoryId = Number(v); sh.error = ''; renderSheet(); },
  target: (v) => { sh.target = Number(v); renderSheet(); },
  key: (v) => pressKey(v),
  fIcon: (v) => { sh.item.icon = v; renderSheet(); },
  fColor: (v) => { sh.item.color = v; renderSheet(); },

  calPrev: () => { const m = calMonth(); ui.calMonth = m.m ? { y: m.y, m: m.m - 1 } : { y: m.y - 1, m: 11 }; render(); },
  calNext: () => { const m = calMonth(); ui.calMonth = m.m < 11 ? { y: m.y, m: m.m + 1 } : { y: m.y + 1, m: 0 }; render(); },
  calToday: () => { ui.calMonth = null; ui.calSel = today(); render(); },
  calSel: (v) => {
    ui.calSel = Number(v); const d = fromEpoch(ui.calSel); ui.calMonth = { y: d.getFullYear(), m: d.getMonth() };
    const keep = $('#main').scrollTop; render(); $('#main').scrollTop = keep;
  },
  newPay: () => openPayEdit(null),
  editPay: (v) => openPayEdit(db.payments.find((p) => p.id === Number(v))),
  payLoan: (v) => { sh.loan = v === '1'; sh.error = ''; if (sh.loan && ![1, 2].includes(sh.item.repeat)) sh.item.repeat = 2; renderSheet(); },
  savePay: () => savePay(),
  deletePay: () => {
    if (!confirm(`Удалить платёж «${sh.item.name}»?\nОн исчезнет из календаря. Уже записанные расходы останутся в истории.`)) return;
    db.marks = db.marks.filter((m) => m.paymentId !== sh.item.id);
    db.payments = db.payments.filter((p) => p.id !== sh.item.id);
    save(); closeSheet(); render();
  },
  pay: (v) => {
    const [pid, due] = v.split(':').map(Number), p = db.payments.find((x) => x.id === pid);
    openSheet({ kind: 'pay', pid, due, amount: Money.plain(p.amount), write: db.settings.payWriteTx,
      accountId: account(p.accountId)?.id ?? plainAccounts()[0]?.id ?? null, categoryId: p.categoryId, error: '' });
  },
  confirmPay: () => confirmPay(),
  unpay: (v) => { const [pid, due] = v.split(':').map(Number); unpay(pid, due); },
  newNote: () => openSheet({ kind: 'note', id: 0, date: ui.calSel, text: '' }),
  editNote: (v) => { const n = db.notes.find((x) => x.id === Number(v)); openSheet({ kind: 'note', id: n.id, date: n.date, text: n.text }); },
  saveNote: () => {
    const text = sh.text.trim();
    if (!text) { if (sh.id) db.notes = db.notes.filter((n) => n.id !== sh.id); }
    else if (sh.id) db.notes.find((n) => n.id === sh.id).text = text;
    else db.notes.push({ id: newId(), date: sh.date, text });
    save(); closeSheet(); render();
  },
  deleteNote: () => { db.notes = db.notes.filter((n) => n.id !== sh.id); save(); closeSheet(); render(); },

  theme: (v) => { db.settings.theme = v; save(); render(); },
  export: () => exportBackup(),
  import: () => $('#importFile').click(),
  demo: () => {
    if (db.txs.length && !confirm('Заменить ваши данные примером?\nСохраните копию, если они нужны.')) return;
    db = { ...demoData(), settings: db.settings }; ui.filter = { acc: null, cat: null };
    save(); ui.settings = false; ui.tab = 'categories'; render(); toast('Пример загружен');
  },
  welcomeDemo: () => { db = { ...demoData(), settings: db.settings }; save(); closeSheet(); render(); toast('Пример загружен — всё можно менять'); },
  wipe: () => {
    if (!confirm('Удалить все данные?\nСчета, операции, платежи и заметки исчезнут с этого устройства.')) return;
    db = { ...seedData(), settings: db.settings }; ui.filter = { acc: null, cat: null };
    save(); render(); toast('Данные удалены');
  },
};

// Долгое нажатие на плитку категории — редактирование
let pressTimer = null, longPressed = false, pressXY = null;
document.addEventListener('pointerdown', (e) => {
  const tile = e.target.closest('[data-a="catTap"]');
  longPressed = false;
  if (!tile) return;
  pressXY = [e.clientX, e.clientY];
  pressTimer = setTimeout(() => {
    longPressed = true;
    if (navigator.vibrate) navigator.vibrate(10);
    openCatEdit(category(Number(tile.dataset.v)));
  }, 500);
});
document.addEventListener('pointermove', (e) => {
  if (pressXY && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 10) clearTimeout(pressTimer);
}, true);
['pointerup', 'pointercancel', 'scroll'].forEach((ev) => document.addEventListener(ev, () => { clearTimeout(pressTimer); pressXY = null; }, true));
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.tile')) e.preventDefault(); });

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  if (longPressed && el.dataset.a === 'catTap') { longPressed = false; return; }
  actions[el.dataset.a]?.(el.dataset.v, el);
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'curSel') { db.settings.currency = t.value; save(); render(); }
  else if (t.id === 'pickDay' && t.value) { ui.period = { kind: 'day', anchor: fromIso(t.value) }; closeSheet(); render(); }
  else if (t.dataset.pick === 'from') { sh.accountId = Number(t.value); sh.error = ''; renderSheet(); }
  else if (t.dataset.pick === 'to') { sh.toAccountId = Number(t.value); sh.error = ''; renderSheet(); }
  else if (t.id === 'edDate' && t.value) { sh.date = fromIso(t.value); renderSheet(); }
  else if (t.id === 'fCur') { sh.item.currency = t.value; }
  else if (t.id === 'pRepeat') { sh.item.repeat = Number(t.value); }
  else if (t.id === 'pStart' && t.value) { sh.item.start = fromIso(t.value); renderSheet(); }
  else if (t.id === 'pAcc') { sh.item.accountId = t.value ? Number(t.value) : null; }
  else if (t.id === 'pCat') { sh.item.categoryId = t.value ? Number(t.value) : null; }
  else if (t.id === 'payWrite') { sh.write = t.checked; renderSheet(); }
  else if (t.id === 'payAcc') { sh.accountId = Number(t.value); }
  else if (t.id === 'payCat') { sh.categoryId = t.value ? Number(t.value) : null; }
  else if (t.id === 'importFile' && t.files[0]) { importBackup(t.files[0]); t.value = ''; }
});

document.addEventListener('input', (e) => {
  const t = e.target, map = { edNote: ['note'], fNum: ['text'], fTotal: ['total'], subName: ['sub'], pAmount: ['amount'], pCount: ['count'], pPaid: ['paidBefore'],
    payAmount: ['amount'], noteText: ['text'] };
  if (!sh) return;
  if (t.id === 'fName') sh.item.name = t.value;
  else if (t.id === 'pName') sh.item.name = t.value;
  else if (map[t.id]) sh[map[t.id][0]] = t.value;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'subName') { e.preventDefault(); addSub(); }
});

// Листать месяцы календаря жестом влево-вправо
let swipeX = null;
document.addEventListener('touchstart', (e) => { swipeX = e.target.closest('#calGrid') ? e.touches[0].clientX : null; }, { passive: true });
document.addEventListener('touchend', (e) => {
  if (swipeX === null) return;
  const dx = e.changedTouches[0].clientX - swipeX; swipeX = null;
  if (dx > 60) actions.calPrev(); else if (dx < -60) actions.calNext();
}, { passive: true });

window.addEventListener('resize', layoutRing);

/* ---------------- Запуск ---------------- */

load();
// Ссылка вида #history открывает нужную вкладку (удобно для проверки)
{
  const h = location.hash.slice(1);
  if (h === 'demo') { db = { ...demoData(), settings: db.settings }; save(); firstRun = false; }
  if (['accounts', 'categories', 'history', 'calendar', 'overview'].includes(h)) ui.tab = h;
  if (h === 'settings') ui.settings = true;
  if (h === 'debts') { ui.tab = 'accounts'; ui.accTab = 'debt'; }
}
render();
if (firstRun && !location.hash) openSheet({ kind: 'welcome' });
// Окна по ссылке — для проверки вида
{
  const h = location.hash, transport = topCategories(T.EXPENSE)[2];
  if (h === '#sheet') openTx(null, { categoryId: transport?.id });
  if (h === '#welcome') openSheet({ kind: 'welcome' });
  if (h === '#period') openSheet({ kind: 'period' });
  if (h === '#catedit' && transport) openCatEdit(transport);
  if (h === '#accmenu' && db.accounts[1]) openSheet({ kind: 'accMenu', id: db.accounts[1].id });
  if (h === '#accedit' && db.accounts[0]) openAccEdit(db.accounts[0]);
  if (h === '#payedit' && db.payments.length) { ui.tab = 'calendar'; render(); openPayEdit(db.payments[db.payments.length - 1]); }
  if (h === '#pay' && db.payments.length) { ui.tab = 'calendar'; render(); const p = db.payments[1]; actions.pay(`${p.id}:${p.start}`); }
  if (h === '#note') { ui.tab = 'calendar'; render(); actions.newNote(); }
}
if (navigator.storage?.persist) navigator.storage.persist();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

// Для автотестов логики
window.ALVora = { Money, Calc, range, shift, periodLabel, balance, debt, decodeBackup, encodeBackup, colorToInt, intToColor,
  Planner, addMonths, demoData, migrate, sumByCategory, get db() { return db; } };
