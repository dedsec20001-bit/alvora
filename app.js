'use strict';

/* ALVora для iPhone: веб-приложение на экран «Домой».
   Данные хранятся в localStorage этого устройства.
   Резервная копия совместима с Android-версией (тот же JSON). */

const VERSION = '0.2.0';
const KEY = 'alvora.v1';
const NB = ' ';
const DAY = 86400000;
const T = { EXPENSE: 0, INCOME: 1, TRANSFER: 2 };

const SYMBOLS = { RUB: '₽', USD: '$', EUR: '€', KZT: '₸', BYN: 'Br', UAH: '₴', GBP: '£', CNY: '¥', TRY: '₺', PLN: 'zł' };
const CURRENCIES = Object.keys(SYMBOLS);
const COLORS = ['#E57373', '#F06292', '#BA68C8', '#9575CD', '#7986CB', '#64B5F6', '#4DD0E1', '#4DB6AC',
  '#81C784', '#AED581', '#FFD54F', '#FFB74D', '#FF8A65', '#A1887F', '#90A4AE'];
const ICONS = ['🛒', '☕', '🍔', '🚌', '🚕', '⛽', '🏠', '💡', '📱', '💊', '👕', '🎬', '🎮', '🎁', '✈️', '📚', '🐾', '💇',
  '🏋️', '🍷', '🧸', '🔧', '💳', '📦', '💼', '💰', '📈', '🏦', '👛', '💵'];
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const KINDS = { day: 'День', week: 'Неделя', month: 'Месяц', year: 'Год', all: 'Всё время' };

const SVG = {
  left: '<svg viewBox="0 0 24 24"><path d="M15.4 4.6a1 1 0 0 1 0 1.4L9.4 12l6 6a1 1 0 1 1-1.4 1.4l-6.7-6.7a1 1 0 0 1 0-1.4L14 4.6a1 1 0 0 1 1.4 0z"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M8.6 4.6a1 1 0 0 1 1.4 0l6.7 6.7a1 1 0 0 1 0 1.4L10 19.4A1 1 0 1 1 8.6 18l6-6-6-6a1 1 0 0 1 0-1.4z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M13.9 2.6l.4 2.2c.6.2 1.2.5 1.7.9l2.1-.8 1.9 3.3-1.7 1.4a7 7 0 0 1 0 2l1.7 1.4-1.9 3.3-2.1-.8c-.5.4-1.1.7-1.7.9l-.4 2.2h-3.8l-.4-2.2c-.6-.2-1.2-.5-1.7-.9l-2.1.8-1.9-3.3 1.7-1.4a7 7 0 0 1 0-2L2.6 8.2l1.9-3.3 2.1.8c.5-.4 1.1-.7 1.7-.9l.4-2.2h3.8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>',
  accounts: '<svg viewBox="0 0 24 24"><path d="M5 5h13a2 2 0 0 1 2 2v2h-5a3 3 0 0 0 0 6h5v2a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z"/><path d="M15 10.5h6v3h-6a1.5 1.5 0 0 1 0-3z"/></svg>',
  categories: '<svg viewBox="0 0 24 24"><path d="M11 3.05A9 9 0 1 0 20.95 13H11z"/><path d="M13 3.05V11h7.95A9 9 0 0 0 13 3.05z"/></svg>',
  history: '<svg viewBox="0 0 24 24"><circle cx="5" cy="7" r="1.5"/><circle cx="5" cy="12" r="1.5"/><circle cx="5" cy="17" r="1.5"/><path d="M9 6h11a1 1 0 0 1 0 2H9a1 1 0 0 1 0-2zm0 5h11a1 1 0 0 1 0 2H9a1 1 0 0 1 0-2zm0 5h11a1 1 0 0 1 0 2H9a1 1 0 0 1 0-2z"/></svg>',
  overview: '<svg viewBox="0 0 24 24"><rect x="4" y="12" width="4" height="8" rx="1.5"/><rect x="10" y="7" width="4" height="13" rx="1.5"/><rect x="16" y="3" width="4" height="17" rx="1.5"/></svg>',
};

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
    let t = String(text).trim().replace(/[\s ]/g, '').replace(',', '.').replace('−', '-');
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

function relDate(n) {
  const t = today();
  if (n === t) return 'Сегодня';
  if (n === t - 1) return 'Вчера';
  const d = fromEpoch(n);
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}` + (d.getFullYear() !== fromEpoch(t).getFullYear() ? ` ${d.getFullYear()}` : '');
}
const dayHeader = (n) => `${relDate(n)}, ${WEEKDAYS[fromEpoch(n).getDay()]}`;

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
  const d = fromEpoch(p.anchor);
  switch (p.kind) {
    case 'day': return { ...p, anchor: p.anchor + n };
    case 'week': return { ...p, anchor: p.anchor + 7 * n };
    case 'month': {
      const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
      return { ...p, anchor: epochDay(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last))) };
    }
    case 'year': return { ...p, anchor: epochDay(new Date(d.getFullYear() + n, d.getMonth(), Math.min(d.getDate(), 28))) };
    default: return p;
  }
}

function periodLabel(p) {
  const d = fromEpoch(p.anchor);
  const short = (n) => { const x = fromEpoch(n); return `${x.getDate()} ${MONTHS_GEN[x.getMonth()].slice(0, 3)}`; };
  switch (p.kind) {
    case 'day': return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;
    case 'week': { const [s, e] = range(p); return `${short(s)} – ${short(e)}`; }
    case 'month': return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    case 'year': return String(d.getFullYear());
    default: return 'Всё время';
  }
}

/* ---------------- Хранилище ---------------- */

let db;
const ui = { tab: 'categories', period: { kind: 'month', anchor: today() }, catType: T.EXPENSE, settings: false };

function seed() {
  const accounts = [['Наличные', '👛'], ['Карта', '💳']].map(([name, icon], i) =>
    ({ id: i + 1, name, currency: 'RUB', initial: 0, color: COLORS[7 + i], icon, position: i }));
  const exp = [['Продукты', '🛒'], ['Кафе', '☕'], ['Транспорт', '🚌'], ['Дом', '🏠'], ['Связь', '📱'], ['Здоровье', '💊'],
    ['Одежда', '👕'], ['Развлечения', '🎬'], ['Подарки', '🎁'], ['Другое', '📦']];
  const inc = [['Зарплата', '💼'], ['Подарки', '🎁'], ['Другое', '💰']];
  let id = 1;
  const categories = [
    ...exp.map(([name, icon], i) => ({ id: id++, name, type: T.EXPENSE, color: COLORS[i % COLORS.length], icon, budget: 0, position: i })),
    ...inc.map(([name, icon], i) => ({ id: id++, name, type: T.INCOME, color: COLORS[(8 + i) % COLORS.length], icon, budget: 0, position: i })),
  ];
  return { accounts, categories, txs: [], nextId: 100, settings: { theme: 'auto', currency: 'RUB' } };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { db = JSON.parse(raw); return; }
  } catch (e) { /* повреждённые данные — начнём заново */ }
  db = seed();
  save();
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('Не удалось сохранить: память браузера переполнена'); }
}

const newId = () => db.nextId++;
const account = (id) => db.accounts.find((a) => a.id === id);
const category = (id) => db.categories.find((c) => c.id === id);
const accCur = (id) => account(id)?.currency;
const sortedTxs = () => [...db.txs].sort((a, b) => b.date - a.date || b.createdAt - a.createdAt || b.id - a.id);
const periodTxs = () => { const [s, e] = range(ui.period); return sortedTxs().filter((t) => t.date >= s && t.date <= e); };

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

/** Суммы по категориям; только счета в основной валюте. */
function sumByCategory(txs, type) {
  const cur = db.settings.currency, out = new Map();
  for (const t of txs) {
    if (t.type !== type || accCur(t.accountId) !== cur) continue;
    out.set(t.categoryId, (out.get(t.categoryId) || 0) + t.amount);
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
    accounts: db.accounts.map((a) => ({ ...a, color: colorToInt(a.color) })),
    categories: db.categories.map((c) => ({ ...c, color: colorToInt(c.color) })),
    tx: db.txs.map((t) => ({ id: t.id, type: t.type, amount: t.amount, accountId: t.accountId, toAccountId: t.toAccountId ?? null,
      toAmount: t.toAmount ?? null, categoryId: t.categoryId ?? null, date: t.date, note: t.note || '', createdAt: t.createdAt })),
  }, null, 2);
}

function decodeBackup(text) {
  const o = JSON.parse(text);
  if (o.app !== 'koshel') throw new Error('это не резервная копия ALVora');
  if (o.version !== 1) throw new Error('неподдерживаемая версия копии');
  const num = (v, name) => { if (!Number.isFinite(v)) throw new Error(`повреждено поле ${name}`); return v; };
  const accounts = o.accounts.map((a) => ({ id: num(a.id, 'id'), name: String(a.name), currency: String(a.currency), initial: num(a.initial, 'initial'),
    color: intToColor(num(a.color, 'color')), icon: String(a.icon), position: a.position | 0 }));
  const categories = o.categories.map((c) => ({ id: num(c.id, 'id'), name: String(c.name), type: num(c.type, 'type'), color: intToColor(num(c.color, 'color')),
    icon: String(c.icon), budget: c.budget || 0, position: c.position | 0 }));
  const txs = o.tx.map((t) => ({ id: num(t.id, 'id'), type: num(t.type, 'type'), amount: num(t.amount, 'amount'), accountId: num(t.accountId, 'accountId'),
    toAccountId: t.toAccountId ?? null, toAmount: t.toAmount ?? null, categoryId: t.categoryId ?? null, date: num(t.date, 'date'),
    note: String(t.note || ''), createdAt: t.createdAt || 0 }));
  const accIds = new Set(accounts.map((a) => a.id)), catIds = new Set(categories.map((c) => c.id));
  if (accIds.size !== accounts.length || catIds.size !== categories.length) throw new Error('повторяются счета или категории');
  for (const t of txs) {
    if (!(t.amount > 0) || !accIds.has(t.accountId)) throw new Error(`повреждена операция ${t.id}`);
    if (t.type === T.TRANSFER && !accIds.has(t.toAccountId)) throw new Error(`повреждён перевод ${t.id}`);
    if (t.categoryId != null && !catIds.has(t.categoryId)) throw new Error(`неизвестная категория в операции ${t.id}`);
  }
  const maxId = Math.max(0, ...accounts.map((a) => a.id), ...categories.map((c) => c.id), ...txs.map((t) => t.id));
  return { accounts, categories, txs, nextId: maxId + 1 };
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
      save(); render(); toast('Данные восстановлены');
    } catch (e) { toast('Не удалось прочитать копию: ' + e.message); }
  };
  r.readAsText(file);
}

/* ---------------- Отрисовка ---------------- */

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (icon, color, size = 40, sq = false) =>
  `<span class="ic${sq ? ' sq' : ''}" style="--s:${size}px;font-size:${Math.round(size * 0.52)}px;line-height:1;background:${color}">${esc(icon)}</span>`;
const fmt = (m, plus) => Money.format(m, db.settings.currency, plus);

function toast(msg) {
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

function render() {
  applyTheme();
  renderTop();
  renderTabs();
  const main = $('#main');
  main.innerHTML = ui.settings ? settingsView()
    : ui.tab === 'accounts' ? accountsView()
    : ui.tab === 'categories' ? categoriesView()
    : ui.tab === 'history' ? historyView()
    : overviewView();
  document.querySelector('.fab')?.remove();
  if (!ui.settings && ui.tab === 'history') {
    document.body.insertAdjacentHTML('beforeend', '<button class="fab" data-a="newTx" aria-label="Новая операция">+</button>');
  }
}

function renderTop() {
  if (ui.settings) {
    $('#top').innerHTML = `<button class="icon-btn" data-a="closeSettings" aria-label="Назад">${SVG.left}</button>
      <div class="period"><b>Настройки</b></div><span></span><span></span>`;
    return;
  }
  const p = ui.period, can = p.kind !== 'all';
  $('#top').innerHTML = `
    <button class="icon-btn" data-a="prev" ${can ? '' : 'style="visibility:hidden"'} aria-label="Назад">${SVG.left}</button>
    <div class="period-wrap"><div class="period"><b>${periodLabel(p)}</b><small>${KINDS[p.kind]} ▾</small></div>
      <select id="kindSel" aria-label="Период">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === p.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>
    </div>
    <button class="icon-btn" data-a="next" ${can ? '' : 'style="visibility:hidden"'} aria-label="Вперёд">${SVG.right}</button>
    <button class="icon-btn" data-a="openSettings" aria-label="Настройки">${SVG.gear}</button>`;
}

function renderTabs() {
  const tabs = [['accounts', 'Счета'], ['categories', 'Категории'], ['history', 'Операции'], ['overview', 'Обзор']];
  $('#tabs').innerHTML = tabs.map(([k, t]) =>
    `<button data-a="tab" data-v="${k}" class="${!ui.settings && ui.tab === k ? 'on' : ''}">${SVG[k]}<span>${t}</span></button>`).join('');
}

function seg(options, value, action) {
  return `<div class="seg">${options.map(([v, t]) => `<button data-a="${action}" data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
}

function donutSvg(segments) {
  const r = 42, C = 2 * Math.PI * r, sum = segments.reduce((a, s) => a + s[1], 0);
  if (!sum) return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--fill)" stroke-width="11"/></svg>`;
  const gap = segments.length > 1 ? 0.8 : 0;
  let off = 0, out = '';
  for (const [color, v] of segments) {
    const len = C * v / sum, dash = Math.max(len - gap, 0.3);
    out += `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${color}" stroke-width="11" stroke-dasharray="${dash} ${C - dash}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"/>`;
    off += len;
  }
  return `<svg viewBox="0 0 100 100">${out}</svg>`;
}

function ringSvg(frac, color) {
  const r = 25, C = 2 * Math.PI * r, d = C * Math.min(Math.max(frac, 0), 1);
  return `<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="${r}" fill="none" stroke="var(--fill)" stroke-width="3"/>
    <circle cx="27" cy="27" r="${r}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${d} ${C}" transform="rotate(-90 27 27)"/></svg>`;
}

// Плитки кольцом: 4 сверху, по 2 по бокам от диаграммы, остальные ниже
const RING_POS = [[1, 1], [1, 2], [1, 3], [1, 4], [2, 1], [2, 4], [3, 1], [3, 4]];

function categoriesView() {
  const type = ui.catType, cats = db.categories.filter((c) => c.type === type).sort((a, b) => a.position - b.position || a.id - b.id);
  const sums = sumByCategory(periodTxs(), type), sum = [...sums.values()].reduce((a, b) => a + b, 0);
  const color = type === T.EXPENSE ? 'var(--red)' : 'var(--green)';
  const showBudget = type === T.EXPENSE && ui.period.kind === 'month';
  const segs = cats.filter((c) => sums.get(c.id) > 0).map((c) => [c.color, sums.get(c.id)]);
  if (sums.get(null) > 0) segs.push(['#8E8E93', sums.get(null)]);

  const tiles = [...cats.map((c) => {
    const v = sums.get(c.id) || 0;
    const ring = showBudget && c.budget > 0 ? ringSvg(v / c.budget, v > c.budget ? 'var(--red)' : c.color) : '';
    return `<button class="tile" data-a="catTap" data-v="${c.id}">
      <span class="name">${esc(c.name)}</span>
      <span class="holder">${ring}${ic(c.icon, c.color, 44)}</span>
      <span class="amt" style="${v ? `color:${color}` : ''}">${v ? fmt(v) : '0'}</span></button>`;
  }), `<button class="tile" data-a="newCat"><span class="name">Новая</span><span class="holder"><span class="plus">+</span></span><span class="amt">&nbsp;</span></button>`];

  const placed = tiles.map((html, i) => {
    const pos = RING_POS[i];
    return pos ? html.replace('class="tile"', `class="tile" style="grid-row:${pos[0]};grid-column:${pos[1]}"`) : html;
  }).join('');

  return seg([[T.EXPENSE, 'Расходы'], [T.INCOME, 'Доходы']], type, 'catType') +
    `<div class="ring">${placed}
      <div class="donut">${donutSvg(segs)}<div class="c"><small>${type === T.EXPENSE ? 'Расходы' : 'Доходы'}</small><b style="color:${color}">${fmt(sum)}</b></div></div>
    </div>` +
    (db.txs.length ? '' : '<p class="hint">Нажмите на категорию, чтобы записать операцию.<br>Долгое нажатие — изменить категорию.</p>');
}

function accountsView() {
  const cur = db.settings.currency, totals = new Map();
  const accs = [...db.accounts].sort((a, b) => a.position - b.position || a.id - b.id);
  for (const a of accs) totals.set(a.currency, (totals.get(a.currency) || 0) + balance(a));
  const main = totals.get(cur) || 0;
  const others = [...totals].filter(([c]) => c !== cur).map(([c, v]) => `<div class="other">${Money.format(v, c)}</div>`).join('');
  return `<div class="big-total"><small>Всего</small><div class="${main < 0 ? 'red' : ''}">${fmt(main)}</div>${others}</div>
    <div class="sec-h"><span>Счета</span></div>
    <div class="group" style="--inset:60px">
      ${accs.map((a) => { const b = balance(a); return `<button class="row" data-a="editAcc" data-v="${a.id}">${ic(a.icon, a.color, 32, true)}
        <span class="grow title">${esc(a.name)}</span><span class="val ${b < 0 ? 'red' : ''}">${Money.format(b, a.currency)}</span><span class="chev">›</span></button>`; }).join('')}
      <button class="row link" data-a="newAcc"><span class="ic" style="--s:32px;color:var(--accent)">＋</span>Добавить счёт</button>
    </div>
    <div class="sec-h"></div>
    <div class="group"><button class="row link" data-a="transfer"><span class="ic" style="--s:32px;color:var(--accent)">⇄</span>Перевод между счетами</button></div>`;
}

function txRow(t) {
  const a = account(t.accountId), cur = a?.currency || db.settings.currency, c = category(t.categoryId);
  const tr = t.type === T.TRANSFER;
  const icon = tr ? '⇄' : c?.icon || '❔', color = tr ? '#8E8E93' : c?.color || '#C7C7CC';
  const title = tr ? 'Перевод' : c?.name || 'Без категории';
  const sub = (tr ? `${a?.name || '?'} → ${account(t.toAccountId)?.name || '?'}` : a?.name || '?') + (t.note ? ' · ' + t.note : '');
  const amount = t.type === T.EXPENSE ? Money.format(-t.amount, cur) : t.type === T.INCOME ? Money.format(t.amount, cur, true) : Money.format(t.amount, cur);
  const cls = t.type === T.INCOME ? 'green' : '';
  return `<button class="row" data-a="editTx" data-v="${t.id}">${ic(icon, color, 36)}
    <span class="grow"><span class="title" style="display:block">${esc(title)}</span><span class="sub" style="display:block">${esc(sub)}</span></span>
    <b class="${cls}" style="font-weight:600;${tr ? 'color:var(--text2)' : ''}">${amount}</b></button>`;
}

function historyView() {
  const txs = periodTxs();
  if (!txs.length) return '<div class="empty"><b>Нет операций</b>За этот период ничего не записано.<br>Нажмите «+», чтобы добавить.</div>';
  const groups = new Map();
  for (const t of txs) { if (!groups.has(t.date)) groups.set(t.date, []); groups.get(t.date).push(t); }
  const cur = db.settings.currency;
  let html = `<div class="cards"><div class="card"><small>Доходы</small><b class="green">${fmt(total(txs, T.INCOME), true)}</b></div>
    <div class="card"><small>Расходы</small><b class="red">${fmt(-total(txs, T.EXPENSE))}</b></div></div>`;
  for (const [day, list] of groups) {
    const dayExp = list.filter((t) => t.type === T.EXPENSE && accCur(t.accountId) === cur).reduce((s, t) => s + t.amount, 0);
    html += `<div class="sec-h"><span>${dayHeader(day)}</span><span>${dayExp ? fmt(-dayExp) : ''}</span></div>
      <div class="group" style="--inset:64px">${list.map(txRow).join('')}</div>`;
  }
  return html + '<div style="height:80px"></div>';
}

function overviewView() {
  const txs = periodTxs(), inc = total(txs, T.INCOME), exp = total(txs, T.EXPENSE);
  const sums = sumByCategory(txs, T.EXPENSE);
  const cats = db.categories.filter((c) => c.type === T.EXPENSE);
  const budgeted = cats.filter((c) => c.budget > 0);
  const ranked = cats.map((c) => [c, sums.get(c.id) || 0]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const line = (l, v, cls, bold) => `<div class="row"><span class="grow">${l}</span><b class="${cls}" style="font-weight:${bold ? 700 : 600}">${v}</b></div>`;

  let budget;
  if (ui.period.kind !== 'month') budget = '<p class="foot">Бюджет показывается, когда выбран период «Месяц». Нажмите на название периода вверху.</p>';
  else if (!budgeted.length) budget = '<p class="foot">Лимиты не заданы. На вкладке «Категории» долго нажмите на категорию расходов и укажите «Бюджет в месяц».</p>';
  else {
    const limit = budgeted.reduce((s, c) => s + c.budget, 0), spent = budgeted.reduce((s, c) => s + (sums.get(c.id) || 0), 0);
    budget = `<div class="group">${line('Всего по лимитам', `${fmt(spent)} из ${fmt(limit)}`, spent > limit ? 'red' : '')}
      ${budgeted.map((c) => {
        const v = sums.get(c.id) || 0, over = v > c.budget;
        return `<div class="row" style="display:block">
          <div style="display:flex;align-items:center;gap:10px">${ic(c.icon, c.color, 28)}<span class="grow title">${esc(c.name)}</span>
          <small class="${over ? 'red' : ''}" style="color:var(--text2)">${over ? '−' + fmt(v - c.budget) : 'осталось ' + fmt(c.budget - v)}</small></div>
          <div class="bar"><i style="width:${Math.min(100, v / c.budget * 100)}%;background:${over ? 'var(--red)' : c.color}"></i></div></div>`;
      }).join('')}</div>`;
  }

  return `<div class="sec-h"><span>Итоги за период</span></div>
    <div class="group">${line('Доходы', fmt(inc, true), 'green')}${line('Расходы', fmt(-exp), 'red')}${line('Разница', fmt(inc - exp, true), inc >= exp ? 'green' : 'red', true)}</div>
    <div class="sec-h"><span>Бюджет на месяц</span></div>${budget}
    <div class="sec-h"><span>Структура расходов</span></div>
    ${ranked.length ? `<div class="group" style="--inset:60px">${ranked.map(([c, v]) => `<div class="row">${ic(c.icon, c.color, 32)}
      <span class="grow"><span style="display:flex"><span class="grow title">${esc(c.name)}</span><small style="color:var(--text2)">${Math.floor(v / exp * 100)}%</small></span>
      <span class="bar" style="display:block;height:4px;margin-top:6px"><i style="width:${v / exp * 100}%;background:${c.color}"></i></span></span>
      <b class="amt-col">${fmt(v)}</b></div>`).join('')}</div>` : '<p class="foot">Расходов за этот период нет.</p>'}`;
}

function settingsView() {
  const s = db.settings;
  return `<div class="sec-h"><span>Оформление</span></div>
    <div class="group" style="padding:2px 12px">${seg([['auto', 'Авто'], ['light', 'Светлая'], ['dark', 'Тёмная']], s.theme, 'theme')}</div>
    <div class="sec-h"><span>Валюта</span></div>
    <div class="field"><label><span>Основная валюта</span>
      <select id="curSel">${CURRENCIES.map((c) => `<option value="${c}" ${c === s.currency ? 'selected' : ''}>${c} ${Money.symbol(c)}</option>`).join('')}</select></label></div>
    <p class="foot">В основной валюте считаются баланс, диаграммы и бюджет. Счета в других валютах показывают свой остаток отдельно.</p>
    <div class="sec-h"><span>Резервная копия</span></div>
    <div class="group"><button class="row link" data-a="export">Сохранить копию в файл</button><button class="row link" data-a="import">Восстановить из файла</button></div>
    <p class="foot">Данные хранятся только на этом iPhone. Сохраняйте копию в «Файлы» или iCloud Drive. Копия подходит и для Android-версии ALVora.</p>
    <div class="sec-h"><span>О приложении</span></div>
    <div class="group"><div class="row"><span class="grow">Версия</span><span class="val">${VERSION}</span></div></div>
    <p class="foot">ALVora — личный учёт расходов и доходов. Без рекламы, подписок и интернета.</p>`;
}

/* ---------------- Лист ввода операции ---------------- */

let ed = null;

function openTx(t) {
  const first = db.accounts[0];
  if (!first) { toast('Сначала добавьте счёт'); return; }
  ed = {
    id: t?.id || 0, type: t?.type ?? T.EXPENSE,
    expr: t ? Money.plain(t.amount) : '', toExpr: t?.toAmount != null ? Money.plain(t.toAmount) : '', target: 0,
    accountId: t?.accountId ?? first.id,
    toAccountId: t?.toAccountId ?? db.accounts.find((a) => a.id !== (t?.accountId ?? first.id))?.id ?? null,
    categoryId: t?.categoryId ?? null, date: t?.date ?? today(), note: t?.note || '', createdAt: t?.createdAt || Date.now(), error: '',
  };
  renderSheet(true);
}

function renderSheet(anim = false) {
  if (!ed) { $('#layer').innerHTML = ''; return; }
  const a = account(ed.accountId), to = account(ed.toAccountId), tr = ed.type === T.TRANSFER;
  const cross = tr && a && to && a.currency !== to.currency;
  const accOpts = (sel) => db.accounts.map((x) => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const picker = (label, acc, id) => `<label class="picker">${acc ? ic(acc.icon, acc.color, 30, true) : ''}<span style="min-width:0"><small>${label}</small><span>${esc(acc?.name || 'Не выбран')}</span></span>
    <select data-pick="${id}">${accOpts(acc?.id)}</select></label>`;
  const amountBox = (expr, cur, on, label, target) => {
    const r = Calc.eval(expr);
    return `<button class="amount ${on ? 'on' : ''}" data-a="target" data-v="${target}">${label ? `<small>${label}</small>` : ''}
      <b style="color:${ed.type === T.EXPENSE ? 'var(--red)' : ed.type === T.INCOME ? 'var(--green)' : 'var(--accent)'}">${esc((expr || '0').replace(/-/g, ' − ').replace(/\+/g, ' + '))} ${Money.symbol(cur)}</b>
      ${Calc.hasOps(expr) && r !== null ? `<span class="res">= ${Money.format(r, cur)}</span>` : ''}</button>`;
  };
  const cats = db.categories.filter((c) => c.type === ed.type).sort((x, y) => x.position - y.position || x.id - y.id);
  const keys = ['7', '8', '9', '⌫', '4', '5', '6', '-', '1', '2', '3', '+', ',', '0', '=', '✓'];

  $('#layer').innerHTML = `<div class="overlay" data-a="closeSheet"></div>
    <div class="sheet ${anim ? 'anim' : ''}">
      <div class="grabber"></div>
      <div class="sheet-h"><button data-a="closeSheet">Отмена</button><b>${ed.id ? 'Операция' : 'Новая операция'}</b>
        ${ed.id ? '<button data-a="deleteTx" style="color:var(--red)">Удалить</button>' : '<span style="width:60px"></span>'}</div>
      ${seg([[T.EXPENSE, 'Расход'], [T.INCOME, 'Доход'], [T.TRANSFER, 'Перевод']], ed.type, 'edType')}
      ${amountBox(ed.expr, a?.currency || db.settings.currency, !cross || ed.target === 0, cross ? 'Списано' : '', 0)}
      ${cross ? amountBox(ed.toExpr, to.currency, ed.target === 1, 'Зачислено', 1) : ''}
      <div class="pickers">${tr ? picker('Со счёта', a, 'from') + picker('На счёт', to, 'to') : picker('Счёт', a, 'from')}</div>
      ${tr ? '' : `<div class="chips">${cats.map((c) => `<button class="chip ${c.id === ed.categoryId ? 'on' : ''}" data-a="edCat" data-v="${c.id}">${ic(c.icon, c.color, 40)}<span>${esc(c.name)}</span></button>`).join('')}</div>`}
      <div class="pickers"><label class="picker" style="flex:1"><span><small>Дата</small><span>📅 ${relDate(ed.date)}</span></span>
        <input type="date" id="edDate" value="${isoDate(ed.date)}"></label>
        <input class="note" id="edNote" placeholder="Заметка" maxlength="200" value="${esc(ed.note)}"></div>
      ${ed.error ? `<p class="err">${esc(ed.error)}</p>` : ''}
      <div class="keypad">${keys.map((k) => `<button data-a="key" data-v="${k}" class="${k === '✓' ? 'ok' : /[⌫+\-=]/.test(k) ? 'op' : ''}">${k === '-' ? '−' : k}</button>`).join('')}</div>
    </div>`;
}

function pressKey(k) {
  if (k === '✓') return saveTx();
  ed.error = '';
  const a = account(ed.accountId), to = account(ed.toAccountId);
  const cross = ed.type === T.TRANSFER && a && to && a.currency !== to.currency;
  const field = cross && ed.target === 1 ? 'toExpr' : 'expr';
  if (k === '=') {
    const v = Calc.eval(ed[field]);
    if (v !== null && v >= 0) ed[field] = Money.plain(v);
  } else ed[field] = Calc.input(ed[field], k, field === 'expr');
  renderSheet();
}

function saveTx() {
  const amount = Calc.eval(ed.expr), a = account(ed.accountId), to = account(ed.toAccountId);
  const fail = (m) => { ed.error = m; renderSheet(); };
  if (amount === null || amount <= 0) return fail('Введите сумму больше нуля');
  if (!a) return fail('Выберите счёт');
  const t = { id: ed.id || newId(), type: ed.type, amount, accountId: a.id, toAccountId: null, toAmount: null, categoryId: null,
    date: ed.date, note: ed.note.trim(), createdAt: ed.createdAt };
  if (ed.type === T.TRANSFER) {
    if (!to || to.id === a.id) return fail('Выберите другой счёт для зачисления');
    t.toAccountId = to.id;
    if (a.currency !== to.currency) {
      const v = Calc.eval(ed.toExpr);
      if (v === null || v <= 0) { ed.target = 1; return fail('Введите сумму зачисления'); }
      t.toAmount = v;
    }
  } else {
    const c = category(ed.categoryId);
    if (!c || c.type !== ed.type) return fail('Выберите категорию');
    t.categoryId = c.id;
  }
  const i = db.txs.findIndex((x) => x.id === t.id);
  if (i >= 0) db.txs[i] = t; else db.txs.push(t);
  save(); ed = null; renderSheet(); render();
}

/* ---------------- Редакторы счёта и категории ---------------- */

let form = null; // { kind: 'acc'|'cat', item }

function openForm(kind, item) {
  form = { kind, item: { ...item }, text: kind === 'acc' ? (item.initial ? Money.plain(item.initial) : '') : (item.budget ? Money.plain(item.budget) : '') };
  renderForm(true);
}

function renderForm(anim = false) {
  if (!form) { $('#layer').innerHTML = ''; return; }
  const it = form.item, acc = form.kind === 'acc', isNew = !it.id;
  const used = acc && !isNew && db.txs.some((t) => t.accountId === it.id || t.toAccountId === it.id);
  const title = acc ? (isNew ? 'Новый счёт' : 'Счёт') : (isNew ? (it.type === T.EXPENSE ? 'Новая категория расходов' : 'Новая категория доходов') : 'Категория');
  $('#layer').innerHTML = `<div class="overlay" data-a="closeForm"></div>
    <div class="sheet ${anim ? 'anim' : ''}">
      <div class="grabber"></div>
      <div class="sheet-h"><button data-a="closeForm">Отмена</button><b>${title}</b><button class="strong" data-a="saveForm">Готово</button></div>
      <div style="display:flex;justify-content:center;margin:8px 0 16px">${ic(it.icon, it.color, 72, acc)}</div>
      <div class="field">
        <label><span>Название</span><input id="fName" maxlength="${acc ? 40 : 30}" value="${esc(it.name)}" placeholder="Обязательно"></label>
        ${acc ? `<label><span>Начальный остаток</span><input id="fNum" inputmode="decimal" value="${esc(form.text)}" placeholder="0"></label>
          <label><span>Валюта</span><select id="fCur" ${used ? 'disabled' : ''}>${CURRENCIES.map((c) => `<option value="${c}" ${c === it.currency ? 'selected' : ''}>${c} ${Money.symbol(c)}</option>`).join('')}</select></label>`
        : it.type === T.EXPENSE ? `<label><span>Бюджет в месяц</span><input id="fNum" inputmode="decimal" value="${esc(form.text)}" placeholder="без лимита"></label>` : ''}
      </div>
      ${used ? '<p class="foot">Валюту нельзя сменить, пока у счёта есть операции.</p>' : ''}
      <div class="sec-h"><span>Значок</span></div>
      <div class="pick-grid">${ICONS.map((x) => `<button data-a="fIcon" data-v="${x}" style="${x === it.icon ? `background:${it.color}` : ''}">${x}</button>`).join('')}</div>
      <div class="sec-h"><span>Цвет</span></div>
      <div class="pick-grid">${COLORS.map((c) => `<button class="color ${c === it.color ? 'on' : ''}" data-a="fColor" data-v="${c}" style="background:${c}"></button>`).join('')}</div>
      ${isNew ? '' : `<div class="sec-h"></div><div class="group"><button class="row danger" data-a="deleteForm">${acc ? 'Удалить счёт' : 'Удалить категорию'}</button></div>`}
    </div>`;
}

function saveForm() {
  const it = form.item, name = it.name.trim();
  if (!name) return toast('Введите название');
  const num = form.text.trim() ? Money.parse(form.text) : 0;
  if (num === null || (form.kind === 'cat' && num < 0)) return toast('Неверная сумма');
  if (form.kind === 'acc') {
    const a = { ...it, name, initial: num };
    if (!a.id) { a.id = newId(); db.accounts.push(a); } else db.accounts[db.accounts.findIndex((x) => x.id === a.id)] = a;
  } else {
    const c = { ...it, name, budget: it.type === T.EXPENSE ? num : 0 };
    if (!c.id) { c.id = newId(); db.categories.push(c); } else db.categories[db.categories.findIndex((x) => x.id === c.id)] = c;
  }
  save(); form = null; renderForm(); render();
}

function deleteForm() {
  const it = form.item;
  if (form.kind === 'acc') {
    const n = db.txs.filter((t) => t.accountId === it.id || t.toAccountId === it.id).length;
    if (!confirm(`Удалить счёт «${it.name}»?` + (n ? `\nВместе с ним удалятся операции: ${n}.` : ''))) return;
    db.txs = db.txs.filter((t) => t.accountId !== it.id && t.toAccountId !== it.id);
    db.accounts = db.accounts.filter((a) => a.id !== it.id);
  } else {
    const n = db.txs.filter((t) => t.categoryId === it.id).length;
    if (!confirm(`Удалить категорию «${it.name}»?` + (n ? `\nОперации (${n}) останутся без категории.` : ''))) return;
    db.txs.forEach((t) => { if (t.categoryId === it.id) t.categoryId = null; });
    db.categories = db.categories.filter((c) => c.id !== it.id);
  }
  save(); form = null; renderForm(); render();
}

/* ---------------- События ---------------- */

const actions = {
  tab: (v) => { ui.tab = v; ui.settings = false; render(); $('#main').scrollTop = 0; },
  prev: () => { ui.period = shift(ui.period, -1); render(); },
  next: () => { ui.period = shift(ui.period, 1); render(); },
  openSettings: () => { ui.settings = true; render(); },
  closeSettings: () => { ui.settings = false; render(); },
  catType: (v) => { ui.catType = Number(v); render(); },
  catTap: (v) => { openTx(null); ed.type = ui.catType; ed.categoryId = Number(v); renderSheet(true); },
  newCat: () => openForm('cat', { id: 0, name: '', type: ui.catType, color: COLORS[db.categories.length % COLORS.length],
    icon: ui.catType === T.EXPENSE ? '📦' : '💰', budget: 0, position: db.categories.length }),
  newAcc: () => openForm('acc', { id: 0, name: '', currency: db.settings.currency, initial: 0,
    color: COLORS[(db.accounts.length + 5) % COLORS.length], icon: '💳', position: db.accounts.length }),
  editAcc: (v) => openForm('acc', account(Number(v))),
  transfer: () => { if (db.accounts.length < 2) return toast('Для перевода нужны хотя бы два счёта'); openTx(null); ed.type = T.TRANSFER; renderSheet(true); },
  newTx: () => openTx(null),
  editTx: (v) => openTx(db.txs.find((t) => t.id === Number(v))),
  closeSheet: () => { ed = null; renderSheet(); },
  deleteTx: () => {
    if (!confirm('Удалить операцию?')) return;
    db.txs = db.txs.filter((t) => t.id !== ed.id); save(); ed = null; renderSheet(); render();
  },
  edType: (v) => {
    ed.type = Number(v); ed.error = ''; ed.target = 0;
    if (ed.type === T.TRANSFER && (!ed.toAccountId || ed.toAccountId === ed.accountId)) ed.toAccountId = db.accounts.find((a) => a.id !== ed.accountId)?.id ?? null;
    if (ed.type !== T.TRANSFER && category(ed.categoryId)?.type !== ed.type) ed.categoryId = null;
    renderSheet();
  },
  edCat: (v) => { ed.categoryId = Number(v); ed.error = ''; renderSheet(); },
  target: (v) => { ed.target = Number(v); renderSheet(); },
  key: (v) => pressKey(v),
  closeForm: () => { form = null; renderForm(); },
  saveForm: () => saveForm(),
  deleteForm: () => deleteForm(),
  fIcon: (v) => { form.item.icon = v; renderForm(); },
  fColor: (v) => { form.item.color = v; renderForm(); },
  theme: (v) => { db.settings.theme = v; save(); render(); },
  export: () => exportBackup(),
  import: () => $('#importFile').click(),
};

// Долгое нажатие на категорию — редактирование
let pressTimer = null, longPressed = false;
document.addEventListener('pointerdown', (e) => {
  const tile = e.target.closest('[data-a="catTap"]');
  longPressed = false;
  if (!tile) return;
  pressTimer = setTimeout(() => {
    longPressed = true;
    if (navigator.vibrate) navigator.vibrate(10);
    openForm('cat', category(Number(tile.dataset.v)));
  }, 500);
});
['pointerup', 'pointercancel', 'pointerleave', 'scroll'].forEach((ev) => document.addEventListener(ev, () => clearTimeout(pressTimer), true));
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.tile')) e.preventDefault(); });

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  if (longPressed && el.dataset.a === 'catTap') { longPressed = false; return; }
  actions[el.dataset.a]?.(el.dataset.v, el);
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'kindSel') { ui.period = { kind: t.value, anchor: today() }; render(); }
  else if (t.id === 'curSel') { db.settings.currency = t.value; save(); render(); }
  else if (t.dataset.pick === 'from') { ed.accountId = Number(t.value); ed.error = ''; renderSheet(); }
  else if (t.dataset.pick === 'to') { ed.toAccountId = Number(t.value); ed.error = ''; renderSheet(); }
  else if (t.id === 'edDate' && t.value) { ed.date = fromIso(t.value); renderSheet(); }
  else if (t.id === 'fCur') { form.item.currency = t.value; }
  else if (t.id === 'importFile' && t.files[0]) { importBackup(t.files[0]); t.value = ''; }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'edNote') ed.note = t.value;
  else if (t.id === 'fName') form.item.name = t.value;
  else if (t.id === 'fNum') form.text = t.value;
});

/* ---------------- Запуск ---------------- */

load();
// Ссылка вида #history открывает нужную вкладку (удобно для проверки)
{ const h = location.hash.slice(1); if (['accounts', 'categories', 'history', 'overview'].includes(h)) ui.tab = h; if (h === 'settings') ui.settings = true; }
render();
if (location.hash === '#sheet') { openTx(null); ed.categoryId = db.categories[0]?.id ?? null; ed.expr = '350+120'; renderSheet(); }
if (navigator.storage?.persist) navigator.storage.persist();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

// Для автотестов логики
window.ALVora = { Money, Calc, range, shift, periodLabel, balance, decodeBackup, encodeBackup, colorToInt, intToColor };
