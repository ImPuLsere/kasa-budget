import { t, setLang } from './i18n.js';
import * as L from './logic.js';
import { bankProxy } from './firebase-config.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CURS = ['PLN', 'EUR', 'USD', 'UAH', 'GBP', 'CHF', 'CZK'];
const COLORS = ['#2f6f4f', '#3d5a80', '#b5523b', '#c08a2b', '#7a4e8a', '#4a7f86', '#8a6d3b', '#a8445f', '#5b6b3a', '#2d4f6b', '#9b5d34', '#6b6f78'];
const ICONS = ('shopping_cart nutrition bakery_dining liquor local_bar restaurant local_cafe local_pizza fastfood icecream delivery_dining '
  + 'directions_bus subway train local_taxi directions_car two_wheeler local_gas_station build local_parking garage shield '
  + 'home house key lightbulb water_drop local_fire_department wifi chair cleaning_services soap shopping_bag local_mall checkroom devices smartphone laptop_mac '
  + 'content_cut spa medication stethoscope dentistry local_hospital fitness_center sports_soccer pedal_bike pool '
  + 'celebration movie sports_esports music_note palette flight beach_access hotel luggage live_tv call school menu_book '
  + 'redeem cake diamond pets child_care toys inventory_2 receipt_long bolt handyman park favorite star notifications '
  + 'work payments credit_card account_balance account_balance_wallet savings trending_up sell paid currency_exchange emoji_events rocket_launch').split(' ');
const LOCALES = { ru: 'ru-RU', uk: 'uk-UA', pl: 'pl-PL', en: 'en-GB' };
// [вид, ключ, иконка, цвет, [[подкатегория, иконка]]]
const SEED = [
  ['exp', 'food', 'shopping_cart', '#2f6f4f', [['grocery', 'nutrition'], ['alcohol', 'liquor']]],
  ['exp', 'cafe', 'restaurant', '#b5523b', [['restaurant', 'local_pizza'], ['coffee', 'local_cafe'], ['delivery', 'delivery_dining']]],
  ['exp', 'transport', 'directions_bus', '#3d5a80', [['public', 'subway'], ['taxi', 'local_taxi']]],
  ['exp', 'car', 'directions_car', '#4a7f86', [['fuel', 'local_gas_station'], ['service', 'build'], ['parking', 'local_parking'], ['insurance', 'shield']]],
  ['exp', 'home', 'home', '#7a4e8a', [['rent', 'key'], ['utilities', 'lightbulb'], ['internet', 'wifi']]],
  ['exp', 'shopping', 'shopping_bag', '#a8445f', [['clothes', 'checkroom'], ['electronics', 'devices'], ['household', 'soap']]],
  ['exp', 'health', 'medication', '#9b5d34', [['pharmacy', 'medication'], ['doctor', 'stethoscope'], ['sport', 'fitness_center']]],
  ['exp', 'fun', 'celebration', '#c08a2b', [['cinema', 'movie'], ['games', 'sports_esports'], ['travel', 'flight']]],
  ['exp', 'subs', 'smartphone', '#2d4f6b', [['mobile', 'call'], ['streaming', 'live_tv']]],
  ['exp', 'edu', 'school', '#5b6b3a', []],
  ['exp', 'gifts', 'redeem', '#a8445f', []],
  ['exp', 'beauty', 'content_cut', '#7a4e8a', []],
  ['exp', 'pets', 'pets', '#8a6d3b', []],
  ['exp', 'other', 'inventory_2', '#6b6f78', []],
  ['inc', 'salary', 'work', '#2f6f4f', []],
  ['inc', 'side', 'laptop_mac', '#4a7f86', []],
  ['inc', 'sales', 'sell', '#c08a2b', []],
  ['inc', 'giftInc', 'redeem', '#a8445f', []],
  ['inc', 'interest', 'trending_up', '#3d5a80', []],
  ['inc', 'otherInc', 'payments', '#6b6f78', []],
];

// ---------- хранилище ----------
const KEY = 'kasa_items', LKEY = 'kasa_local';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const items = load(KEY, {});
const guess = navigator.language.slice(0, 2);
const local = { lang: ['ru', 'uk', 'pl', 'en'].includes(guess) ? guess : 'ru', theme: 'auto', accent: 'forest', hide: false, pin: '', notif: false, lastAcc: '', ...load(LKEY, {}) };
const saveItems = () => localStorage.setItem(KEY, JSON.stringify(items));
const saveLocal = () => localStorage.setItem(LKEY, JSON.stringify(local));
let sync = null;

const fresh = new Set(); // только что добавленные операции подсвечиваются в списке
function putMany(list) {
  const now = Date.now();
  list.forEach(o => { if (o.t === 'tx' && !o.del && !items[o.id]) fresh.add(o.id); });
  list.forEach(o => { o.u = now; items[o.id] = o; });
  saveItems();
  list.forEach(o => sync?.push?.(o));
  render();
}
const put = o => putMany([o]);
const tomb = o => ({ id: o.id, t: o.t, del: 1 });
const all = type => Object.values(items).filter(i => i.t === type && !i.del);

function seed() {
  // фиксированные id и u=1: на всех устройствах одинаковые, любая правка пользователя их перебивает
  const add = o => { if (!items[o.id] || (items[o.id].u === 1 && o.t !== 'rates')) items[o.id] = { ...o, u: 1 }; };
  add({ id: 'settings', t: 'set', cur: 'PLN', start: 1 });
  add({ id: 'rates', t: 'rates', v: { EUR: 4.25, USD: 3.65, UAH: 0.088, GBP: 4.9, CHF: 4.55, CZK: 0.17 }, d: '' });
  add({ id: 'a_card', t: 'acc', k: 'card', icon: 'credit_card', color: '#2f6f4f', cur: 'PLN', start: 0, order: 0 });
  add({ id: 'a_cash', t: 'acc', k: 'cash', icon: 'payments', color: '#c08a2b', cur: 'PLN', start: 0, order: 1 });
  SEED.forEach(([kind, k, icon, color, subs], i) => {
    add({ id: 'c_' + k, t: 'cat', kind, k, icon, color, parent: '', order: i });
    subs.forEach(([sk, si], j) => add({ id: 'c_' + sk, t: 'cat', kind, k: sk, icon: si, color, parent: 'c_' + k, order: j }));
  });
  saveItems();
}

// ---------- помощники ----------
const S = () => items.settings;
const today = () => L.iso(new Date());
const nm = o => (o ? o.name || t('k_' + o.k) : '');
const accs = () => all('acc').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
const txs = () => all('tx');
const kids = id => all('cat').filter(c => c.parent === id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
const parentOf = id => items[id]?.parent || id;
const inCat = (x, id) => x.cat === id || items[x.cat]?.parent === id;
const toMain = (amt, cur) => L.conv(amt, cur || S().cur, S().cur, items.rates.v);
const txMain = x => toMain(x.amt, items[x.acc]?.cur);
const sum = list => list.reduce((s, x) => s + txMain(x), 0);
const byDate = (a, b) => b.date.localeCompare(a.date) || (b.c || 0) - (a.c || 0);
const loc = () => LOCALES[local.lang];
const curPeriod = () => L.period(today(), S().start, st.off, st.unit);
const usage = () => { const n = {}; txs().forEach(x => { const p = parentOf(x.cat); n[p] = (n[p] || 0) + 1; }); return n; };
function parents(kind) {
  const n = usage();
  return all('cat').filter(c => c.kind === kind && !c.parent).sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0) || (a.order ?? 0) - (b.order ?? 0));
}

function fmt(v, cur = S().cur) {
  if (local.hide) return '•••';
  v = L.round2(+v || 0);
  return new Intl.NumberFormat(loc(), { style: 'currency', currency: cur, minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v);
}
const fmtDate = (d, o = { day: 'numeric', month: 'short' }) => L.parse(d).toLocaleDateString(loc(), o);
function periodLabel([s, e]) {
  if (st.unit === 'year') return s.slice(0, 4);
  if (S().start === 1) { const l = L.parse(s).toLocaleDateString(loc(), { month: 'long', year: 'numeric' }); return l[0].toUpperCase() + l.slice(1); }
  return `${fmtDate(s)} – ${fmtDate(L.iso(new Date(L.parse(e) - 864e5)))}`;
}
function dayLabel(d) {
  const n = L.daysBetween(d, today());
  return n === 0 ? t('today') : n === 1 ? t('yesterday') : fmtDate(d, { weekday: 'short', day: 'numeric', month: 'long' });
}
const empty = msg => `<div class="empty">${msg}</div>`;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200);
}

const MS = { home: 'home', list: 'receipt_long', pie: 'pie_chart', target: 'savings', more: 'more_horiz', plus: 'add', minus: 'remove', left: 'chevron_left',
  right: 'chevron_right', eye: 'visibility', eyeOff: 'visibility_off', search: 'search', wallet: 'account_balance_wallet', tag: 'sell', gear: 'settings', cloud: 'cloud', file: 'download' };
const svg = (n, s = 22) => `<span class="ms" style="font-size:${s}px" aria-hidden="true">${MS[n] || n}</span>`;
// иконка записи: имя Material Symbol или (у старых записей) эмодзи
const ic = i => (/^[a-z0-9_]+$/.test(i || '') ? `<span class="ms" aria-hidden="true">${i}</span>` : esc(i || ''));

// ---------- графики ----------
const charts = [], later = [];
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function chart(id, cfg) {
  const el = document.getElementById(id);
  if (!el || !window.Chart) return;
  Chart.defaults.color = css('--text2');
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  charts.push(new Chart(el, cfg));
}
const tip = { callbacks: { label: c => ` ${c.dataset.label || c.label}: ${fmt(c.raw)}` } };
function donut(id, groups, onPick) {
  chart(id, {
    type: 'doughnut',
    data: { labels: groups.map(g => g.label), datasets: [{ data: groups.map(g => L.round2(g.v)), backgroundColor: groups.map(g => g.color), hoverOffset: 4, borderWidth: 2, borderColor: css('--card') }] },
    options: { cutout: '72%', maintainAspectRatio: false, animation: { duration: 500 }, plugins: { legend: { display: false }, tooltip: tip }, onClick: (e, els) => els[0] && onPick?.(groups[els[0].index]) },
  });
}
// группировка операций: [{id, label, icon, color, v}] по убыванию
function groups(list, key) {
  const m = {};
  list.forEach(x => { const k = key(x); m[k] = (m[k] || 0) + txMain(x); });
  return Object.entries(m).map(([id, v]) => {
    const c = items[id];
    return { id, v, label: c ? nm(c) : t('noCat'), icon: c?.icon || 'help', color: c?.color || '#64748b' };
  }).sort((a, b) => b.v - a.v);
}

// ---------- состояние экрана ----------
const st = { view: 'home', off: 0, unit: 'month', q: '', fType: '', fAcc: '', fCat: '', sKind: 'exp', sCat: '', plan: 'bud', more: '', catKind: 'exp' };
const NAV = [['home', 'home'], ['tx', 'list'], ['stats', 'pie'], ['plans', 'target'], ['more', 'more']];

let lastKey = null, lastTotal = null;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function render() {
  charts.splice(0).forEach(c => c.destroy());
  const key = [st.view, st.more, st.plan, st.off, st.unit, st.sKind, st.sCat, st.catKind].join('|'), app = $('#app');
  if (lastKey !== null && key !== lastKey) { // анимация только при смене экрана, не при каждом сохранении
    app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
    clearTimeout(render.t); render.t = setTimeout(() => app.classList.remove('enter'), 900);
  }
  lastKey = key;
  $('#nav').innerHTML = `<div class="brand"><img class="logo" src="icon-192.png" alt="">Kasa</div>` +
    NAV.map(([v, i]) => `<button data-act="go" data-id="${v}" class="${st.view === v ? 'on' : ''}">${svg(i)}<span>${t('nav_' + v)}</span></button>`).join('');
  $('#main').innerHTML = VIEWS[st.view]();
  $('#fab').setAttribute('aria-label', t('newTx'));
  later.splice(0).forEach(f => f());
  countUp();
  if (fresh.size) setTimeout(() => fresh.clear(), 1500);
}
function countUp() {
  const el = $('.hero-big');
  if (!el || local.hide) return;
  const to = +el.dataset.v, from = lastTotal;
  lastTotal = to;
  if (from === null || Math.abs(to - from) < 0.005 || calm()) return;
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 700);
    el.textContent = fmt(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
let rt;
const renderSoon = () => { clearTimeout(rt); rt = setTimeout(render, 80); };

function header(title, extra = '') {
  const dot = sync?.on ? `<span class="sync-dot ${sync.state}" title="${t('s_' + sync.state)}"></span>` : '';
  return `<header class="top"><h1>${title}</h1><div class="top-r">${extra}${dot}<button class="icon-btn" data-act="hide" aria-label="${t('hideAmounts')}">${svg(local.hide ? 'eyeOff' : 'eye')}</button></div></header>`;
}
function periodNav() {
  const p = curPeriod();
  return `<div class="pnav"><button class="icon-btn" data-act="off" data-id="-1" aria-label="←">${svg('left')}</button>
    <div class="pnav-c"><b>${periodLabel(p)}</b><div class="seg sm">${['month', 'year'].map(u => `<button data-act="unit" data-id="${u}" class="${st.unit === u ? 'on' : ''}">${t(u)}</button>`).join('')}</div></div>
    <button class="icon-btn" data-act="off" data-id="1" aria-label="→">${svg('right')}</button></div>`;
}
function txRow(x) {
  const c = items[x.cat], a = items[x.acc], tr = x.type === 'tr';
  const title = tr ? `${nm(a)} → ${nm(items[x.to])}` : c ? nm(c) : t('noCat');
  const sub = [c?.parent && !tr ? nm(items[c.parent]) : '', tr ? '' : nm(a), x.note].filter(Boolean).map(esc).join(' · ');
  const sign = x.type === 'inc' ? '+' : x.type === 'exp' ? '−' : '';
  return `<button class="row${fresh.has(x.id) ? ' fresh' : ''}" data-act="editTx" data-id="${x.id}"><span class="ico" style="--c:${tr ? '#64748b' : c?.color || '#64748b'}">${ic(tr ? 'sync_alt' : c?.icon || 'help')}</span>
    <span class="grow"><span class="ttl">${esc(title)}</span><span class="sub">${sub}</span></span><span class="amt ${x.type}">${sign}${fmt(x.amt, a?.cur)}</span></button>`;
}
function legend(gs, total, act) {
  return gs.map(g => `<button class="leg" ${act ? `data-act="${act}" data-id="${g.id}"` : ''}><span class="ico sm" style="--c:${g.color}">${ic(g.icon)}</span>
    <span class="grow"><span class="leg-t"><span class="ttl">${esc(g.label)}</span><b>${fmt(g.v)}</b></span><span class="bar"><i style="width:${(g.v / total) * 100}%;background:${g.color}"></i></span></span>
    <span class="pct">${Math.round((g.v / total) * 100)}%</span></button>`).join('');
}

// ---------- экраны ----------
const VIEWS = {
  home() {
    const bal = L.balances(accs(), txs());
    const total = accs().filter(a => !a.hidden).reduce((s, a) => s + toMain(bal[a.id], a.cur), 0);
    const per = L.period(today(), S().start, 0);
    const pt = txs().filter(x => L.inRange(x.date, per));
    const exp = pt.filter(x => x.type === 'exp'), inc = sum(pt.filter(x => x.type === 'inc')), ex = sum(exp);
    const gs = groups(exp, x => parentOf(x.cat));
    const due = all('rem').filter(r => r.next <= today());
    const tb = all('bud').find(b => !b.cat);
    later.push(() => donut('home-donut', gs, g => { st.view = 'stats'; st.off = 0; st.unit = 'month'; st.sKind = 'exp'; st.sCat = kids(g.id).length ? g.id : ''; render(); }));
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !local.iosHint;
    return header(t('nav_home')) + (ios ? `<section class="card ios-hint"><div class="row"><span class="ico" style="--c:var(--acc)">${svg('ios_share', 20)}</span>
      <span class="grow"><span class="ttl">${t('iosTitle')}</span><span class="sub wrap">${t('iosHow')}</span></span>
      <button class="icon-btn" data-act="iosHide" aria-label="${t('cancel')}">${svg('close', 18)}</button></div></section>` : '') + `<div class="cols">
    <section class="hero">
      <div class="hero-l">${t('totalBalance')}</div><div class="hero-big" data-v="${total}">${fmt(total)}</div>
      <dl class="stats"><div><dt>${t('income')}</dt><dd class="c-inc">+${fmt(inc)}</dd></div><div><dt>${t('expense')}</dt><dd>−${fmt(ex)}</dd></div><div><dt>${t('left')}</dt><dd>${fmt(inc - ex)}</dd></div></dl>
      ${tb ? budBar(tb, per) : ''}
    </section>
    <section class="card"><div class="card-h"><h3>${t('accounts')}</h3><button class="link" data-act="editAcc">+ ${t('add')}</button></div>
      <div class="scroller">${accs().map(a => `<button class="acc-chip" data-act="editAcc" data-id="${a.id}" style="--c:${a.color}"><span class="ico sm" style="--c:${a.color}">${ic(a.icon)}</span><span class="sub">${esc(nm(a))}</span><b>${fmt(bal[a.id], a.cur)}</b></button>`).join('')}</div></section>
    ${due.length ? `<section class="card due"><h3>${t('dueNow')}</h3>${due.map(remRow).join('')}</section>` : ''}
    <section class="card"><div class="card-h"><h3>${t('expByCat')}</h3><span class="muted">${periodLabel(per)}</span></div>
      ${ex ? `<div class="donut-row"><div class="donut"><canvas id="home-donut"></canvas><div class="donut-c"><small>${t('expense')}</small>${fmt(ex)}</div></div><div class="legend">${legend(gs.slice(0, 5), ex)}</div></div>` : empty(t('noExp'))}</section>
    <section class="card"><div class="card-h"><h3>${t('recent')}</h3><button class="link" data-act="go" data-id="tx">${t('all')}</button></div>
      ${txs().sort(byDate).slice(0, 7).map(txRow).join('') || empty(t('noTxHint'))}</section></div>`;
  },

  tx() {
    return header(t('nav_tx')) + periodNav() + `
    <div class="search">${svg('search', 18)}<input id="q" type="search" placeholder="${t('search')}" value="${esc(st.q)}"></div>
    <div class="chips">${[['', 'all'], ['exp', 'exp'], ['inc', 'inc'], ['tr', 'tr']].map(([v, k]) => `<button class="chip ${st.fType === v ? 'on' : ''}" data-act="fType" data-id="${v}">${t(k)}</button>`).join('')}
      <select data-set="fAcc" class="chip-sel"><option value="">${t('allAccounts')}</option>${accs().map(a => `<option value="${a.id}" ${st.fAcc === a.id ? 'selected' : ''}>${esc(nm(a))}</option>`).join('')}</select>
      ${st.fCat ? `<button class="chip on" data-act="fCat" data-id="">${ic(items[st.fCat]?.icon)} ${esc(nm(items[st.fCat]))} ${svg('close', 16)}</button>` : ''}</div>
    <div id="tx-list">${txList()}</div>`;
  },

  stats() {
    const per = curPeriod(), kind = st.sKind, drill = st.sCat && items[st.sCat];
    const pt = txs().filter(x => L.inRange(x.date, per));
    const kt = pt.filter(x => x.type === kind);
    const inc = sum(pt.filter(x => x.type === 'inc')), exp = sum(pt.filter(x => x.type === 'exp'));
    const gs = drill ? groups(kt.filter(x => inCat(x, st.sCat)), x => x.cat) : groups(kt, x => parentOf(x.cat));
    const total = gs.reduce((s, g) => s + g.v, 0);
    const len = L.daysBetween(per[0], per[1]);
    const days = Math.max(1, Math.min(len, L.daysBetween(per[0], today()) + 1));
    later.push(() => { donut('st-donut', gs, g => pickCat(g.id, !!drill)); barsChart(); lineChart(per); });
    return header(t('nav_stats')) + periodNav() + `
    <section class="card"><dl class="stats">
      <div><dt>${t('income')}</dt><dd class="c-inc">${fmt(inc)}</dd></div>
      <div><dt>${t('expense')}</dt><dd>${fmt(exp)}</dd></div>
      <div><dt>${t('savedP')}${inc > 0 ? ` <small>${Math.round(((inc - exp) / inc) * 100)}% ${t('ofIncome')}</small>` : ''}</dt><dd>${fmt(inc - exp)}</dd></div>
      <div><dt>${t('perDay')} <small>${t('txCount', pt.length)}</small></dt><dd>${fmt(exp / days)}</dd></div>
    </dl></section><div class="cols">
    <section class="card"><div class="seg">${['exp', 'inc'].map(k => `<button data-act="sKind" data-id="${k}" class="${kind === k ? 'on' : ''}">${t(k === 'exp' ? 'expense' : 'income')}</button>`).join('')}</div>
      ${drill ? `<button class="link back" data-act="sCat" data-id="">${svg('left', 18)} ${esc(nm(drill))}</button>` : ''}
      ${total ? `<div class="donut big"><canvas id="st-donut"></canvas><div class="donut-c"><small>${t(kind === 'exp' ? 'expense' : 'income')}</small>${fmt(total)}</div></div>
      <div class="legend">${legend(gs, total, drill ? 'pickSub' : 'pickCat')}</div>` : empty(t('noData'))}</section>
    <section class="card"><h3>${t('incVsExp')}</h3><div class="chart-box"><canvas id="st-bars"></canvas></div></section>
    <section class="card"><h3>${t('balanceTrend')}</h3><div class="chart-box"><canvas id="st-line"></canvas></div></section>
    <section class="card"><h3>${t(kind === 'exp' ? 'topExp' : 'topInc')}</h3>${kt.sort((a, b) => txMain(b) - txMain(a)).slice(0, 5).map(txRow).join('') || empty(t('noData'))}</section></div>`;
  },

  plans() {
    const tabs = [['bud', 'budgets'], ['goal', 'goals'], ['rem', 'reminders']];
    const add = { bud: 'editBud', goal: 'editGoal', rem: 'editRem' }[st.plan];
    return header(t('nav_plans')) + `<div class="seg">${tabs.map(([k, l]) => `<button data-act="plan" data-id="${k}" class="${st.plan === k ? 'on' : ''}">${t(l)}</button>`).join('')}</div>
      <p class="hint">${t('hint_' + st.plan)}</p>${PLANS[st.plan]()}
      <button class="btn wide ghost" data-act="${add}">${svg('plus', 18)} ${t('add')}</button>`;
  },

  more() {
    if (st.more) return `<header class="top"><button class="link back" data-act="more" data-id="">${svg('left', 20)} ${t('m_' + st.more)}</button></header>` + MORE[st.more]();
    const menu = [['accs', 'wallet'], ['banks', 'account_balance'], ['cats', 'tag'], ['settings', 'gear'], ['sync', 'cloud'], ['data', 'file']];
    // банки и синхронизация видны, только когда они настроены
    return header(t('nav_more')) + `<section class="card">${menu.filter(([k]) => (k !== 'banks' || bankProxy) && (k !== 'sync' || sync?.on)).map(([k, i]) => `<button class="row" data-act="more" data-id="${k}"><span class="ico" style="--c:var(--acc)">${svg(i, 20)}</span>
      <span class="grow"><span class="ttl">${t('m_' + k)}</span><span class="sub">${t('md_' + k)}</span></span>${svg('right', 18)}</button>`).join('')}</section>
      <p class="hint center">Kasa · v${VERSION}</p>`;
  },
};
const VERSION = '1.0';

function txList() {
  const per = curPeriod(), q = st.q.trim().toLowerCase();
  const text = x => [x.note, nm(items[x.cat]), nm(items[items[x.cat]?.parent]), nm(items[x.acc]), x.amt].join(' ').toLowerCase();
  const list = txs().filter(x => L.inRange(x.date, per) && (!st.fType || x.type === st.fType) && (!st.fAcc || x.acc === st.fAcc || x.to === st.fAcc)
    && (!st.fCat || inCat(x, st.fCat)) && (!q || text(x).includes(q))).sort(byDate);
  if (!list.length) return empty(t('noTx'));
  const inc = sum(list.filter(x => x.type === 'inc')), exp = sum(list.filter(x => x.type === 'exp'));
  const days = {};
  list.forEach(x => (days[x.date] ||= []).push(x));
  return `<div class="tot"><span>${t('income')} <b class="c-inc">+${fmt(inc)}</b></span><span>${t('expense')} <b class="c-exp">−${fmt(exp)}</b></span></div>` +
    Object.entries(days).map(([d, xs]) => {
      const net = sum(xs.filter(x => x.type === 'inc')) - sum(xs.filter(x => x.type === 'exp'));
      return `<section class="card day"><div class="day-h"><span>${dayLabel(d)}</span><span>${net > 0 ? '+' : ''}${fmt(net)}</span></div>${xs.map(txRow).join('')}</section>`;
    }).join('');
}

function pickCat(id, isSub) {
  if (!isSub && kids(id).length) { st.sCat = id; render(); return; }
  st.fCat = id; st.view = 'tx'; render(); scrollTo(0, 0);
}

function barsChart() {
  const s = S(), pts = [];
  if (st.unit === 'year') {
    const y = +curPeriod()[0].slice(0, 4);
    for (let m = 0; m < 12; m++) pts.push([L.iso(new Date(y, m, 1)), L.iso(new Date(y, m + 1, 1))]);
  } else for (let i = 5; i >= 0; i--) pts.push(L.period(today(), s.start, st.off - i));
  const val = (p, type) => L.round2(sum(txs().filter(x => x.type === type && L.inRange(x.date, p))));
  const lbl = p => L.parse(p[0]).toLocaleDateString(loc(), { month: 'short' });
  chart('st-bars', {
    type: 'bar',
    data: { labels: pts.map(lbl), datasets: [
      { label: t('income'), data: pts.map(p => val(p, 'inc')), backgroundColor: css('--inc'), borderRadius: 2, maxBarThickness: 22 },
      { label: t('expense'), data: pts.map(p => val(p, 'exp')), backgroundColor: css('--exp'), borderRadius: 2, maxBarThickness: 22 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } }, tooltip: tip },
      scales: { x: { grid: { display: false } }, y: { grid: { color: css('--line') }, ticks: { callback: v => (local.hide ? '' : compact(v)) } } } },
  });
}
const compact = v => new Intl.NumberFormat(loc(), { notation: 'compact' }).format(v);

function lineChart([s, e]) {
  const next = d => { const x = L.parse(d); return L.iso(new Date(x.getFullYear(), x.getMonth(), x.getDate() + 1)); };
  const end = e < today() ? e : next(today()); // до сегодня включительно
  if (end <= s) return;
  const net = x => (x.type === 'inc' ? txMain(x) : x.type === 'exp' ? -txMain(x) : 0);
  let v = accs().filter(a => !a.hidden).reduce((t, a) => t + toMain(+a.start || 0, a.cur), 0);
  const hidden = new Set(accs().filter(a => a.hidden).map(a => a.id));
  const byDay = {};
  txs().filter(x => !hidden.has(x.acc)).forEach(x => { if (x.date < s) v += net(x); else if (x.date < end) byDay[x.date] = (byDay[x.date] || 0) + net(x); });
  const labels = [], data = [];
  for (let d = s; d < end; d = next(d)) {
    v += byDay[d] || 0; labels.push(fmtDate(d)); data.push(L.round2(v));
  }
  const ctx = document.getElementById('st-line')?.getContext('2d');
  if (!ctx) return;
  const g = css('--acc') + '1a';
  chart('st-line', {
    type: 'line',
    data: { labels, datasets: [{ label: t('balance'), data, borderColor: css('--acc'), backgroundColor: g, fill: true, tension: 0.35, pointRadius: 0, borderWidth: 2.5 }] },
    options: { maintainAspectRatio: false, interaction: { intersect: false, mode: 'index' }, plugins: { legend: { display: false }, tooltip: tip },
      scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } }, y: { grid: { color: css('--line') }, ticks: { callback: v => (local.hide ? '' : compact(v)) } } } },
  });
}

// ---------- планы ----------
function budSpent(b, per) {
  return sum(txs().filter(x => x.type === 'exp' && L.inRange(x.date, per) && (!b.cat || inCat(x, b.cat))));
}
function budBar(b, per) {
  const spent = budSpent(b, per), pct = b.limit ? spent / b.limit : 0;
  const left = Math.max(1, L.daysBetween(today(), per[1]));
  const color = pct > 1 ? 'var(--exp)' : pct > 0.8 ? 'var(--warn)' : 'var(--inc)';
  const note = pct > 1 ? t('over', fmt(spent - b.limit)) : t('perDayLeft', fmt((b.limit - spent) / left));
  return `<div class="bar"><i style="width:${Math.min(100, pct * 100)}%;background:${color}"></i></div><div class="sub">${fmt(spent)} / ${fmt(b.limit)} · ${note}</div>`;
}
function goalHave(g) {
  if (!g.acc || !items[g.acc] || items[g.acc].del) return g.saved || 0;
  return toMain(L.balances(accs(), txs())[g.acc], items[g.acc].cur);
}
function remRow(r) {
  const d = L.daysBetween(today(), r.next), c = items[r.cat];
  const when = d < 0 ? t('overdue') : d === 0 ? t('todayW') : t('inDays', d);
  return `<div class="rem ${d <= 0 ? 'is-due' : ''}"><button class="row" data-act="editRem" data-id="${r.id}"><span class="ico" style="--c:${c?.color || '#7c5cff'}">${ic(r.icon || c?.icon || 'notifications')}</span>
    <span class="grow"><span class="ttl">${esc(r.name || nm(c))}</span><span class="sub">${fmtDate(r.next)} · ${when} · ${t('f_' + r.freq)}${r.auto ? ' · ' + t('auto') : ''}</span></span>
    <span class="amt ${r.type}">${fmt(r.amt, items[r.acc]?.cur)}</span></button>
    ${d <= 0 ? `<div class="rem-acts"><button class="btn sm" data-act="remSkip" data-id="${r.id}">${t('skip')}</button><button class="btn sm primary" data-act="remPay" data-id="${r.id}">${t(r.type === 'inc' ? 'received' : 'paid')}</button></div>` : ''}</div>`;
}
const PLANS = {
  bud() {
    const per = L.period(today(), S().start, 0);
    const list = all('bud').sort((a, b) => (a.cat ? 1 : 0) - (b.cat ? 1 : 0));
    return `<p class="hint">${periodLabel(per)} · ${t('daysLeft', L.daysBetween(today(), per[1]))}</p>` + (list.map(b => {
      const c = items[b.cat];
      return `<section class="card"><button class="row" data-act="editBud" data-id="${b.id}"><span class="ico" style="--c:${c?.color || '#7c5cff'}">${ic(c?.icon || 'account_balance_wallet')}</span>
        <span class="grow"><span class="ttl">${b.cat ? esc(nm(c)) : t('allExp')}</span>${budBar(b, per)}</span></button></section>`;
    }).join('') || empty(t('noBudgets')));
  },
  goal() {
    return all('goal').map(g => {
      const have = goalHave(g), pct = g.target ? Math.min(1, have / g.target) : 0;
      let hint = '';
      if (have >= g.target) hint = t('goalDone');
      else if (g.deadline) hint = t('needMonthly', fmt((g.target - have) / Math.max(1, Math.ceil(L.daysBetween(today(), g.deadline) / 30.44))));
      return `<section class="card goal"><button class="ring" style="--p:${pct * 100};--c:${g.color}" data-act="editGoal" data-id="${g.id}"><span>${ic(g.icon)}</span></button>
        <button class="grow" data-act="editGoal" data-id="${g.id}"><span class="ttl">${esc(g.name)}</span><span class="goal-v">${fmt(have)} <small>/ ${fmt(g.target)}</small></span>
        <span class="sub">${Math.round(pct * 100)}%${g.deadline ? ` · ${t('until')} ${fmtDate(g.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}${hint ? ' · ' + hint : ''}</span></button>
        ${g.acc ? '' : `<div class="col"><button class="icon-btn" data-act="goalMove" data-id="${g.id}" aria-label="+">${svg('plus')}</button><button class="icon-btn" data-act="goalMove" data-id="${g.id}" data-neg="1" aria-label="−">${svg('minus')}</button></div>`}</section>`;
    }).join('') || empty(t('noGoals'));
  },
  rem() {
    return `<section class="card">${all('rem').sort((a, b) => a.next.localeCompare(b.next)).map(remRow).join('') || empty(t('noRems'))}</section>`;
  },
};

function payRem(r, skip) {
  const out = [];
  if (!skip) out.push({ id: `${r.id}_${r.next}`, t: 'tx', type: r.type, amt: r.amt, acc: r.acc, cat: r.cat, date: r.auto ? r.next : today(), note: r.name || '', c: Date.now() });
  out.push(r.freq === 'once' ? tomb(r) : { ...r, next: L.addPeriod(r.next, r.freq, r.day) });
  return out;
}
// автоплатежи: создаём пропущенные операции; id операции детерминирован — два устройства не задвоят
function processRems() {
  const out = [];
  for (const r0 of all('rem').filter(r => r.auto)) {
    let r = r0;
    for (let i = 0; i < 60 && r && !r.del && r.next <= today(); i++) {
      const [x, nr] = payRem(r);
      out.push(x); r = nr;
    }
    if (r !== r0) out.push(r);
  }
  if (out.length) putMany(out);
  const due = all('rem').filter(r => r.next <= today());
  if (due.length && local.notif && window.Notification?.permission === 'granted' && local.notified !== today()) {
    local.notified = today(); saveLocal();
    navigator.serviceWorker?.ready.then(reg => reg.showNotification('Kasa', { body: t('dueN', due.length) + ': ' + due.map(r => r.name || nm(items[r.cat])).join(', '), icon: 'icon-192.png', tag: 'due' }));
  }
}

// ---------- «Ещё» ----------
const field = (label, inner) => `<label class="fld"><span>${label}</span>${inner}</label>`;
const opts = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const MORE = {
  accs() {
    const bal = L.balances(accs(), txs());
    return `<section class="card">${accs().map(a => `<button class="row" data-act="editAcc" data-id="${a.id}"><span class="ico" style="--c:${a.color}">${ic(a.icon)}</span>
      <span class="grow"><span class="ttl">${esc(nm(a))}</span><span class="sub">${a.cur}${a.hidden ? ' · ' + t('notInTotal') : ''}</span></span><span class="amt">${fmt(bal[a.id], a.cur)}</span></button>`).join('')}</section>
      <button class="btn wide ghost" data-act="editAcc">${svg('plus', 18)} ${t('addAccount')}</button>
      <button class="btn wide ghost" data-act="transfer">${svg('sync_alt', 18)} ${t('newTransfer')}</button>`;
  },
  cats() {
    return `<div class="seg">${['exp', 'inc'].map(k => `<button data-act="catKind" data-id="${k}" class="${st.catKind === k ? 'on' : ''}">${t(k === 'exp' ? 'expense' : 'income')}</button>`).join('')}</div>
      <p class="hint">${t('catsHint')}</p>` + parents(st.catKind).map(c => `<section class="card"><div class="cat-row"><button class="row" data-act="editCat" data-id="${c.id}"><span class="ico" style="--c:${c.color}">${ic(c.icon)}</span><span class="grow"><span class="ttl">${esc(nm(c))}</span></span></button>
      <button class="icon-btn" data-act="addSub" data-id="${c.id}" aria-label="${t('addSub')}">${svg('plus', 18)}</button></div>
      ${kids(c.id).map(k => `<button class="row sub-row" data-act="editCat" data-id="${k.id}"><span class="ico sm" style="--c:${k.color}">${ic(k.icon)}</span><span class="grow"><span class="ttl">${esc(nm(k))}</span></span></button>`).join('')}</section>`).join('') +
      `<button class="btn wide ghost" data-act="editCat">${svg('plus', 18)} ${t('addCat')}</button>`;
  },
  settings() {
    const s = S(), r = items.rates;
    return `<section class="card form">
      ${field(t('language'), `<select data-set="lang">${opts([['ru', 'Русский'], ['uk', 'Українська'], ['pl', 'Polski'], ['en', 'English']], local.lang)}</select>`)}
      ${field(t('theme'), `<select data-set="theme">${opts([['auto', t('th_auto')], ['dark', t('th_dark')], ['light', t('th_light')]], local.theme)}</select>`)}
      <div class="fld"><span>${t('themeColor')}</span><div class="accents">${Object.entries(ACCENTS).map(([k, c]) => `<button class="acc-sw ${local.accent === k ? 'on' : ''}" data-act="accent" data-id="${k}"><i style="background:${c}"></i><span>${t('ac_' + k)}</span></button>`).join('')}</div></div>
      ${field(t('mainCur'), `<select data-set="cur">${opts(CURS.map(c => [c, c]), s.cur)}</select>`)}
      ${field(t('monthStart'), `<select data-set="start">${opts(Array.from({ length: 28 }, (_, i) => [i + 1, i + 1]), s.start)}</select>`)}
      <p class="hint">${t('monthStartHint')}</p></section>
    <section class="card form"><h3>${t('rates')}</h3><p class="hint">${t('ratesHint')}${r.d ? ' · ' + t('updated') + ' ' + fmtDate(r.d) : ''}</p>
      <div class="rates">${CURS.filter(c => c !== 'PLN').map(c => field(`1 ${c} =`, `<span class="with-suf"><input data-set="rate" data-cur="${c}" inputmode="decimal" value="${r.v[c] ?? ''}"><i>PLN</i></span>`)).join('')}</div>
      <button class="btn wide ghost" data-act="rates">${t('updateRates')}</button></section>
    <section class="card form"><h3>${t('privacy')}</h3>
      <label class="sw-row"><span>${t('hideAmounts')}</span><input type="checkbox" class="switch" data-set="hide" ${local.hide ? 'checked' : ''}></label>
      ${window.Notification ? '' : '<!--'}<label class="sw-row"><span>${t('notif')}<small>${t('notifHint')}</small></span><input type="checkbox" class="switch" data-set="notif" ${local.notif ? 'checked' : ''}></label>${window.Notification ? '' : '-->'}
      <button class="btn wide ghost" data-act="pin">${local.pin ? t('pinOff') : t('pinOn')}</button></section>`;
  },
  sync() {
    if (sync.user) return `<section class="card"><div class="row"><span class="ico" style="--c:var(--inc)">${svg('cloud', 20)}</span><span class="grow"><span class="ttl">${esc(sync.user.email || sync.user.displayName || '')}</span>
      <span class="sub"><span class="sync-dot ${sync.state}"></span> ${t('s_' + sync.state)}${sync.error ? ': ' + esc(sync.error) : ''}</span></span></div><p class="hint">${t('syncOnHint')}</p>
      <button class="btn wide ghost" data-act="signOut">${t('signOut')}</button></section>`;
    return `<section class="card form"><p class="hint">${t('syncHint')}</p>
      ${field('Email', '<input id="s-email" type="email" autocomplete="username">')}
      ${field(t('password'), '<input id="s-pass" type="password" autocomplete="current-password" minlength="6">')}
      <div class="actions"><button class="btn" data-act="signUp">${t('signUp')}</button><button class="btn primary" data-act="signIn">${t('signIn')}</button></div>
      ${window.KasaAndroid ? '' : `<button class="btn wide ghost" data-act="google">Google</button>`}${sync.error ? `<p class="err">${esc(sync.error)}</p>` : ''}</section>`;
  },
  banks() {
    const rules = all('rule');
    return all('bank').map(l => `<section class="card"><div class="row"><span class="ico" style="--c:var(--acc)">${svg('account_balance', 20)}</span>
      <span class="grow"><span class="ttl">${esc(l.aspsp.name)}</span><span class="sub">${l.expired ? `<b class="c-exp">${t('bankExpired')}</b>` : t('bankUntil', fmtDate(l.until || today(), { day: 'numeric', month: 'short', year: 'numeric' }))}${l.synced ? ' · ' + t('bankSynced', new Date(l.synced).toLocaleString(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : ''}</span></span></div>
      ${l.accounts.map(a => { const ac = items[a.acc]; return ac && !ac.del ? `<button class="row sub-row" data-act="editAcc" data-id="${ac.id}"><span class="grow"><span class="ttl">${esc(nm(ac))}</span><span class="sub">${esc(a.iban || '')}</span></span><span class="amt">${fmt(L.balances([ac], txs())[ac.id], ac.cur)}</span></button>` : ''; }).join('')}
      ${l.err ? `<p class="err">${esc(l.err)}</p>` : ''}
      <div class="actions"><button class="btn danger" data-act="bankDel" data-id="${l.id}">${t('bankDisconnect')}</button>${l.expired
        ? `<button class="btn primary" data-act="bankRenew" data-id="${l.id}">${t('bankRenew')}</button>`
        : `<button class="btn primary" data-act="bankSync" data-id="${l.id}">${svg('sync', 18)} ${t('bankSyncNow')}</button>`}</div></section>`).join('')
      + `<button class="btn wide primary" data-act="bankAdd">${svg('plus', 18)} ${t('bankConnect')}</button><p class="hint">${t('bankHint')}</p>`
      + (rules.length ? `<section class="card"><h3>${t('rulesTitle')}</h3><p class="hint">${t('rulesHint')}</p>${rules.map(r => `<div class="row"><span class="grow"><span class="ttl">${esc(r.match)}</span><span class="sub">${esc(nm(items[r.cat]))}</span></span><button class="icon-btn" data-act="ruleDel" data-id="${r.id}" aria-label="${t('delete')}">${svg('close', 18)}</button></div>`).join('')}</section>` : '');
  },
  data() {
    return `<section class="card form"><p class="hint">${t('dataHint')}</p>
      <button class="btn wide ghost" data-act="exportCsv">${t('exportCsv')}</button>
      <button class="btn wide ghost" data-act="exportJson">${t('exportJson')}</button>
      <label class="btn wide ghost">${t('importJson')}<input type="file" accept=".json,application/json" id="import" hidden></label></section>
      <section class="card form"><button class="btn wide danger" data-act="wipe">${t('wipe')}</button></section>`;
  },
};

// ---------- нижние листы и формы ----------
function openSheet(html, mount) {
  const w = document.createElement('div');
  w.className = 'sheet-wrap';
  w.innerHTML = `<div class="sheet-bg"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  $('#sheet-root').append(w);
  history.pushState({ sheet: 1 }, '');
  w.querySelector('.sheet-bg').onclick = closeSheet;
  mount?.(w.querySelector('.sheet'));
  requestAnimationFrame(() => w.classList.add('open'));
}
function dropSheet() {
  const w = $('#sheet-root').lastElementChild;
  if (!w) return;
  w.classList.remove('open');
  setTimeout(() => w.remove(), 260);
}
const closeSheet = () => (history.state?.sheet ? history.back() : dropSheet());
addEventListener('popstate', dropSheet);

function picker(f) {
  return `<div class="pick-row"><button type="button" class="ico big p-ico" style="--c:${f.color}" aria-label="${t('icon')}">${ic(f.icon)}</button>
    <div class="swatches">${COLORS.map(c => `<button type="button" class="sw ${c === f.color ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div></div>
    <div class="icon-grid" hidden>${ICONS.map(i => `<button type="button" data-i="${i}" aria-label="${i}">${ic(i)}</button>`).join('')}</div>`;
}
function wirePicker(root, f) {
  const ico = $('.p-ico', root), grid = $('.icon-grid', root);
  ico.onclick = () => (grid.hidden = !grid.hidden);
  grid.onclick = e => { const i = e.target.closest('[data-i]')?.dataset.i; if (i) { f.icon = i; ico.innerHTML = ic(i); grid.hidden = true; } };
  $$('.sw', root).forEach(b => (b.onclick = () => { f.color = b.dataset.c; $$('.sw', root).forEach(x => x.classList.toggle('on', x === b)); ico.style.setProperty('--c', f.color); }));
}
const actions = (del, save = t('save')) => `<div class="actions">${del ? `<button type="button" class="btn danger" data-f="del">${t('delete')}</button>` : ''}<button type="button" class="btn primary" data-f="save">${save}</button></div>`;
function catOptions(kind, sel, allLabel) {
  return (allLabel ? `<option value="">${allLabel}</option>` : '') + parents(kind).map(p =>
    `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(nm(p))}</option>` +
    kids(p.id).map(k => `<option value="${k.id}" ${k.id === sel ? 'selected' : ''}>&nbsp;&nbsp;· ${esc(nm(k))}</option>`).join('')).join('');
}
const accOptions = sel => accs().map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(nm(a))} (${a.cur})</option>`).join('');
const defAcc = () => (items[local.lastAcc] && !items[local.lastAcc].del ? local.lastAcc : accs()[0]?.id);

function txForm(x, preset = {}) {
  const f = x ? { ...x } : { id: L.uid(), t: 'tx', type: 'exp', amt: '', acc: defAcc(), to: '', cat: '', date: today(), note: '', c: Date.now(), ...preset };
  openSheet(`<div class="seg type-seg">${['exp', 'inc', 'tr'].map(k => `<button type="button" data-ty="${k}" class="${k}">${t(k)}</button>`).join('')}</div>
    <div class="amount"><input id="f-amt" inputmode="decimal" placeholder="0" autocomplete="off" value="${f.amt || ''}" aria-label="${t('amount')}"><span id="f-cur"></span></div>
    <div id="f-cats"></div>
    <div class="fld"><span id="f-acc-l">${t('account')}</span><div class="chips wrap" id="f-acc"></div></div>
    <div id="f-tr"><div class="fld"><span>${t('toAccount')}</span><div class="chips wrap" id="f-to"></div></div>
      <div id="f-toamt-w">${field(t('toAmount'), '<input id="f-toamt" inputmode="decimal">')}</div></div>
    <div class="date-row"><input type="date" id="f-date" value="${f.date}" aria-label="${t('date')}"><button type="button" class="chip" data-d="0">${t('today')}</button><button type="button" class="chip" data-d="1">${t('yesterday')}</button></div>
    <input id="f-note" placeholder="${t('note')}" value="${esc(f.note)}" maxlength="200">
    ${actions(!!x)}`, root => {
    const amt = $('#f-amt', root);
    const draw = () => {
      $$('[data-ty]', root).forEach(b => b.classList.toggle('on', b.dataset.ty === f.type));
      const tr = f.type === 'tr';
      $('#f-cur', root).textContent = items[f.acc]?.cur || '';
      $('#f-tr', root).hidden = !tr;
      $('#f-acc-l', root).textContent = t(tr ? 'fromAccount' : 'account');
      const chips = (sel, skip) => accs().filter(a => a.id !== skip).map(a => `<button type="button" class="chip ${a.id === sel ? 'on' : ''}" data-a="${a.id}">${ic(a.icon)} ${esc(nm(a))}</button>`).join('');
      $('#f-acc', root).innerHTML = chips(f.acc);
      $('#f-to', root).innerHTML = chips(f.to, f.acc);
      $('#f-toamt-w', root).hidden = !tr || !f.to || items[f.to]?.cur === items[f.acc]?.cur;
      if (tr) { $('#f-cats', root).innerHTML = ''; return; }
      const par = parentOf(f.cat), subs = par ? kids(par) : [];
      $('#f-cats', root).innerHTML = `<div class="cat-grid">${parents(f.type).map(c => `<button type="button" data-c="${c.id}" class="${c.id === par ? 'on' : ''}" style="--c:${c.color}"><span class="ico">${ic(c.icon)}</span><span>${esc(nm(c))}</span></button>`).join('')}
        <button type="button" data-newcat="1"><span class="ico" style="--c:var(--text2)">${svg('plus', 18)}</span><span>${t('new')}</span></button></div>
        ${subs.length ? `<div class="chips wrap subs">${[items[par], ...subs].map(s => `<button type="button" class="chip ${s.id === f.cat ? 'on' : ''}" data-c="${s.id}">${s.id === par ? t('general') : ic(s.icon) + ' ' + esc(nm(s))}</button>`).join('')}</div>` : ''}`;
    };
    draw();
    root.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ty) { if (f.type !== b.dataset.ty) { f.type = b.dataset.ty; f.cat = ''; } draw(); }
      else if (b.dataset.c && !b.classList.contains('sw')) { f.cat = b.dataset.c; draw(); }
      else if (b.dataset.newcat) catForm(null, { kind: f.type }, c => { f.cat = c.id; draw(); });
      else if (b.dataset.a) { if (b.closest('#f-to')) f.to = b.dataset.a; else { f.acc = b.dataset.a; if (f.to === f.acc) f.to = ''; } draw(); }
      else if (b.dataset.d) $('#f-date', root).value = L.iso(new Date(Date.now() - b.dataset.d * 864e5));
      else if (b.dataset.f === 'del') { if (confirm(t('confirmDel'))) { put(tomb(f)); closeSheet(); } }
      else if (b.dataset.f === 'save') {
        const v = L.num(amt.value);
        if (!(v > 0)) { toast(t('errAmount')); amt.focus(); return; }
        if (!f.acc) { toast(t('errAcc')); return; }
        if (f.type === 'tr' && !f.to) { toast(t('errTo')); return; }
        if (f.type !== 'tr' && !f.cat) { toast(t('errCat')); return; }
        const o = { ...f, amt: v, date: $('#f-date', root).value || today(), note: $('#f-note', root).value.trim() };
        if (o.type === 'tr') {
          const a = items[o.acc].cur, b2 = items[o.to].cur;
          o.toAmt = a === b2 ? undefined : L.num($('#f-toamt', root).value) || L.round2(L.conv(v, a, b2, items.rates.v));
          delete o.cat;
        } else { delete o.to; delete o.toAmt; }
        local.lastAcc = o.acc; saveLocal();
        delete o.autoCat;
        const learn = x?.bank && o.type !== 'tr' && x.cat !== o.cat && L.merKey(o.note);
        if (!learn) { put(o); closeSheet(); toast(t('saved')); return; }
        // правило + та же категория для остальных похожих операций, которые ты ещё не правил
        const same = txs().filter(y => y.autoCat && y.id !== o.id && y.type === o.type && L.norm(y.note).includes(learn)).map(y => ({ ...y, cat: o.cat }));
        putMany([o, ...same, { id: 'rule_' + L.hash(o.type + learn), t: 'rule', kind: o.type, match: learn, cat: o.cat }]);
        closeSheet(); toast(t('ruleLearned', same.length));
      }
    });
    amt.addEventListener('keydown', e => e.key === 'Enter' && $('[data-f=save]', root).click());
    if (!x && matchMedia('(hover:hover)').matches) setTimeout(() => amt.focus(), 300); // на телефоне клавиатура не выпрыгивает сама
  });
}

function catForm(c, preset = {}, onSaved) {
  const f = c ? { ...c } : { id: L.uid(), t: 'cat', kind: 'exp', name: '', icon: 'inventory_2', color: COLORS[0], parent: '', order: 99, ...preset };
  const parentChoices = all('cat').filter(p => p.kind === f.kind && !p.parent && p.id !== f.id);
  openSheet(`<h2>${c ? t('editCat') : t('addCat')}</h2>
    ${field(t('name'), `<input id="c-name" value="${esc(c ? nm(c) : '')}" maxlength="40">`)}
    ${picker(f)}
    ${kids(f.id).length ? '' : field(t('parentCat'), `<select id="c-par"><option value="">${t('noParent')}</option>${opts(parentChoices.map(p => [p.id, nm(p)]), f.parent)}</select>`)}
    ${actions(!!c)}`, root => {
    wirePicker(root, f);
    root.addEventListener('click', e => {
      const a = e.target.closest('[data-f]')?.dataset.f;
      if (a === 'del') {
        if (!confirm(t('confirmDelCat'))) return;
        putMany([tomb(f), ...kids(f.id).map(tomb), ...all('bud').filter(b => b.cat === f.id).map(tomb)]); closeSheet();
      } else if (a === 'save') {
        const name = $('#c-name', root).value.trim();
        if (!name) { toast(t('errName')); return; }
        const o = { ...f, name: c && name === t('k_' + c.k) ? c.name : name, parent: $('#c-par', root)?.value ?? f.parent };
        put(o); closeSheet(); onSaved?.(o);
      }
    });
  });
}

function accForm(a) {
  const f = a ? { ...a } : { id: L.uid(), t: 'acc', name: '', icon: 'credit_card', color: COLORS[1], cur: S().cur, start: 0, order: accs().length };
  openSheet(`<h2>${a ? t('editAccount') : t('addAccount')}</h2>
    ${field(t('name'), `<input id="a-name" value="${esc(a ? nm(a) : '')}" maxlength="40">`)}
    ${picker(f)}
    <div class="two">${field(t('currency'), `<select id="a-cur">${opts(CURS.map(c => [c, c]), f.cur)}</select>`)}
    ${field(t('startBalance'), `<input id="a-start" inputmode="decimal" value="${f.start || ''}" placeholder="0">`)}</div>
    <label class="sw-row"><span>${t('notInTotal')}<small>${t('notInTotalHint')}</small></span><input type="checkbox" class="switch" id="a-hid" ${f.hidden ? 'checked' : ''}></label>
    ${actions(!!a)}`, root => {
    wirePicker(root, f);
    root.addEventListener('click', e => {
      const x = e.target.closest('[data-f]')?.dataset.f;
      if (x === 'del') {
        const n = txs().filter(t2 => t2.acc === f.id || t2.to === f.id).length;
        if (accs().length < 2) { toast(t('errLastAcc')); return; }
        if (confirm(n ? t('confirmDelAcc', n) : t('confirmDel'))) { put(tomb(f)); closeSheet(); }
      } else if (x === 'save') {
        const name = $('#a-name', root).value.trim();
        if (!name) { toast(t('errName')); return; }
        const start = L.num($('#a-start', root).value || '0');
        put({ ...f, name: a && name === t('k_' + a.k) ? a.name : name, cur: $('#a-cur', root).value, start: Number.isNaN(start) ? 0 : start, hidden: $('#a-hid', root).checked });
        closeSheet();
      }
    });
  });
}

function budForm(b) {
  const f = b ? { ...b } : { id: L.uid(), t: 'bud', cat: '', limit: '' };
  openSheet(`<h2>${b ? t('editBudget') : t('newBudget')}</h2>
    ${field(t('category'), `<select id="b-cat">${catOptions('exp', f.cat, t('allExp'))}</select>`)}
    ${field(`${t('limit')} (${S().cur}) / ${t('month')}`, `<input id="b-lim" inputmode="decimal" value="${f.limit}">`)}
    ${actions(!!b)}`, root => root.addEventListener('click', e => {
    const x = e.target.closest('[data-f]')?.dataset.f;
    if (x === 'del') { put(tomb(f)); closeSheet(); }
    else if (x === 'save') {
      const limit = L.num($('#b-lim', root).value), cat = $('#b-cat', root).value;
      if (!(limit > 0)) { toast(t('errAmount')); return; }
      if (all('bud').some(o => o.cat === cat && o.id !== f.id)) { toast(t('errBudExists')); return; }
      put({ ...f, cat, limit }); closeSheet();
    }
  }));
}

function goalForm(g) {
  const f = g ? { ...g } : { id: L.uid(), t: 'goal', name: '', icon: 'savings', color: COLORS[0], target: '', saved: 0, deadline: '', acc: '', log: [] };
  openSheet(`<h2>${g ? t('editGoal') : t('newGoal')}</h2>
    ${field(t('name'), `<input id="g-name" value="${esc(f.name)}" maxlength="40" placeholder="${t('goalPh')}">`)}
    ${picker(f)}
    <div class="two">${field(`${t('target')} (${S().cur})`, `<input id="g-target" inputmode="decimal" value="${f.target}">`)}
    ${field(t('deadline'), `<input id="g-dl" type="date" value="${f.deadline}">`)}</div>
    ${field(t('goalAcc'), `<select id="g-acc"><option value="">${t('goalManual')}</option>${accOptions(f.acc)}</select>`)}
    ${f.log?.length ? `<div class="fld"><span>${t('history')}</span>${f.log.slice(-8).reverse().map(l => `<div class="log"><span>${fmtDate(l.d)}</span><b class="${l.a > 0 ? 'c-inc' : 'c-exp'}">${l.a > 0 ? '+' : ''}${fmt(l.a)}</b></div>`).join('')}</div>` : ''}
    ${actions(!!g)}`, root => {
    wirePicker(root, f);
    root.addEventListener('click', e => {
      const x = e.target.closest('[data-f]')?.dataset.f;
      if (x === 'del') { if (confirm(t('confirmDel'))) { put(tomb(f)); closeSheet(); } }
      else if (x === 'save') {
        const name = $('#g-name', root).value.trim(), target = L.num($('#g-target', root).value);
        if (!name) { toast(t('errName')); return; }
        if (!(target > 0)) { toast(t('errAmount')); return; }
        put({ ...f, name, target, deadline: $('#g-dl', root).value, acc: $('#g-acc', root).value }); closeSheet();
      }
    });
  });
}

function goalMove(g, neg) {
  openSheet(`<h2>${esc(g.name)}</h2><p class="hint">${t(neg ? 'goalTake' : 'goalPut')}</p>
    <div class="amount"><input id="m-amt" inputmode="decimal" placeholder="0"><span>${S().cur}</span></div>${actions(false, t(neg ? 'take' : 'putIn'))}`, root => {
    const inp = $('#m-amt', root);
    setTimeout(() => inp.focus(), 300);
    root.addEventListener('click', e => {
      if (e.target.closest('[data-f]')?.dataset.f !== 'save') return;
      const v = L.num(inp.value);
      if (!(v > 0)) { toast(t('errAmount')); return; }
      const a = neg ? -v : v;
      put({ ...g, saved: L.round2((g.saved || 0) + a), log: [...(g.log || []), { d: today(), a }].slice(-100) }); closeSheet();
      if (!neg && (g.saved || 0) + a >= g.target) toast(t('goalDone'));
    });
  });
}

function remForm(r) {
  const f = r ? { ...r } : { id: L.uid(), t: 'rem', name: '', icon: 'notifications', color: COLORS[0], type: 'exp', amt: '', acc: defAcc(), cat: '', freq: 'month', next: today(), auto: false };
  const catSel = () => `<select id="r-cat">${catOptions(f.type, f.cat)}</select>`;
  openSheet(`<h2>${r ? t('editRem') : t('newRem')}</h2>
    <div class="seg"><button type="button" data-ty="exp">${t('expense')}</button><button type="button" data-ty="inc">${t('income')}</button></div>
    ${field(t('name'), `<input id="r-name" value="${esc(f.name)}" maxlength="40" placeholder="${t('remPh')}">`)}
    ${picker(f)}
    <div class="two">${field(t('amount'), `<input id="r-amt" inputmode="decimal" value="${f.amt}">`)}
    ${field(t('account'), `<select id="r-acc">${accOptions(f.acc)}</select>`)}</div>
    ${field(t('category'), `<span id="r-cat-w">${catSel()}</span>`)}
    <div class="two">${field(t('repeat'), `<select id="r-freq">${opts(['once', 'week', 'month', 'quarter', 'year'].map(k => [k, t('f_' + k)]), f.freq)}</select>`)}
    ${field(t('nextDate'), `<input id="r-next" type="date" value="${f.next}">`)}</div>
    <label class="sw-row"><span>${t('auto')}<small>${t('autoHint')}</small></span><input type="checkbox" class="switch" id="r-auto" ${f.auto ? 'checked' : ''}></label>
    ${actions(!!r)}`, root => {
    wirePicker(root, f);
    const seg = () => $$('[data-ty]', root).forEach(b => b.classList.toggle('on', b.dataset.ty === f.type));
    seg();
    root.addEventListener('click', e => {
      const ty = e.target.closest('[data-ty]')?.dataset.ty;
      if (ty) { f.type = ty; f.cat = ''; seg(); $('#r-cat-w', root).innerHTML = catSel(); return; }
      const x = e.target.closest('[data-f]')?.dataset.f;
      if (x === 'del') { if (confirm(t('confirmDel'))) { put(tomb(f)); closeSheet(); } }
      else if (x === 'save') {
        const amt = L.num($('#r-amt', root).value), next = $('#r-next', root).value, cat = $('#r-cat', root).value;
        if (!(amt > 0)) { toast(t('errAmount')); return; }
        if (!next) { toast(t('errDate')); return; }
        if (!cat) { toast(t('errCat')); return; }
        put({ ...f, name: $('#r-name', root).value.trim(), amt, acc: $('#r-acc', root).value, cat, freq: $('#r-freq', root).value, next, day: +next.slice(8), auto: $('#r-auto', root).checked });
        closeSheet(); processRems();
      }
    });
  });
}

// ---------- PIN ----------
async function hash(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kasa:' + s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function pinPad(title, onCode, cancellable) {
  let code = '';
  const el = $('#lock');
  el.className = 'on';
  const draw = err => {
    el.innerHTML = `<div class="lock-box"><img class="logo big" src="icon-192.png" alt=""><p>${title}</p>
    <div class="pin-dots ${err ? 'err' : ''}">${[0, 1, 2, 3].map(i => `<i class="${i < code.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => `<button data-k="${k}" ${k === '' ? 'disabled' : ''} aria-label="${k === '⌫' ? 'backspace' : k}">${k}</button>`).join('')}</div>${cancellable ? `<button class="link" data-k="x">${t('cancel')}</button>` : ''}</div>`;
  };
  const close = () => { el.className = ''; el.innerHTML = ''; document.removeEventListener('keydown', kd); };
  const press = async k => {
    if (k === 'x' || (k === 'Escape' && cancellable)) return close();
    if (k === '⌫') code = code.slice(0, -1); else if (/^\d$/.test(k) && code.length < 4) code += k;
    draw();
    if (code.length === 4) { const ok = await onCode(code); if (ok) close(); else { code = ''; draw(true); } }
  };
  const kd = e => press(e.key === 'Backspace' ? '⌫' : e.key);
  el.onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) press(k); };
  document.addEventListener('keydown', kd);
  draw();
}
const lock = () => local.pin && !$('#lock').classList.contains('on') && pinPad(t('enterPin'), async c => (await hash(c)) === local.pin);
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else { if (Date.now() - hiddenAt > 60e3) lock(); processRems(); bankSyncAll(); }
});

// ---------- банки (Enable Banking через свой посредник, см. worker/) ----------
async function eb(path, body, method) {
  const r = await fetch(bankProxy + path, body || method ? { method: method || 'POST', headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message || j.detail || 'HTTP ' + r.status), { code: j.code || j.error, status: r.status });
  return j;
}
const PEND = 'kasa_bank_pending';
async function bankPick() {
  let list;
  try { list = (await eb('/aspsps?country=PL&psu_type=personal')).aspsps || []; } catch (e) { toast(t('bankErr') + ': ' + e.message); return; }
  openSheet(`<h2>${t('bankConnect')}</h2><div class="search">${svg('search', 18)}<input id="bq" type="search" placeholder="${t('bankSearch')}"></div><div id="bl"></div>`, root => {
    const draw = () => {
      const q = L.norm($('#bq', root).value);
      $('#bl', root).innerHTML = list.filter(a => L.norm(a.name).includes(q)).slice(0, 80).map(a => `<button class="row" data-n="${esc(a.name)}"><span class="ico">${svg('account_balance', 20)}</span><span class="grow"><span class="ttl">${esc(a.name)}</span></span>${svg('right', 18)}</button>`).join('') || empty(t('noData'));
    };
    draw();
    $('#bq', root).oninput = draw;
    root.addEventListener('click', e => { const n = e.target.closest('[data-n]')?.dataset.n; if (n) bankAuth(list.find(a => a.name === n)); });
  });
}
async function bankAuth(aspsp, linkId) {
  const days = Math.max(1, Math.min(180, Math.floor((aspsp.maximum_consent_validity || 90 * 86400) / 86400)));
  const state = L.uid();
  try {
    const r = await eb('/auth', { access: { valid_until: new Date(Date.now() + days * 864e5).toISOString() }, aspsp: { name: aspsp.name, country: aspsp.country || 'PL' },
      state, redirect_url: location.origin + location.pathname, psu_type: 'personal' });
    localStorage.setItem(PEND, JSON.stringify({ state, linkId, aspsp: { name: aspsp.name, country: aspsp.country || 'PL', maximum_consent_validity: aspsp.maximum_consent_validity } }));
    location.href = r.url; // дальше: вход в приложении банка, банк вернёт сюда ?code=…&state=…
  } catch (e) { toast(t('bankErr') + ': ' + e.message); }
}
async function bankReturn() {
  const p = new URLSearchParams(location.search), pend = load(PEND, null);
  if (!p.has('state')) return;
  history.replaceState(null, '', location.pathname);
  if (!pend || p.get('state') !== pend.state) return; // чужой или устаревший ответ — игнорируем
  localStorage.removeItem(PEND);
  if (!p.get('code')) { toast(t('bankErr') + ': ' + (p.get('error_description') || p.get('error') || '?')); return; }
  try {
    const s = await eb('/sessions', { code: p.get('code') });
    const old = pend.linkId && items[pend.linkId];
    const link = { id: old?.id || L.uid(), t: 'bank', aspsp: pend.aspsp, session: s.session_id, until: (s.access?.valid_until || '').slice(0, 10), accounts: [], last: old?.last || '', expired: 0, err: '' };
    const newAccs = [];
    for (const a of s.accounts || []) {
      const iban = a.account_id?.iban || '';
      const prev = old?.accounts?.find(x => (iban && x.iban === iban) || x.uid === a.uid);
      const accId = prev?.acc || 'a_' + L.hash(iban || a.uid);
      if (!items[accId] || items[accId].del) {
        newAccs.push({ id: accId, t: 'acc', name: pend.aspsp.name + (iban ? ' ·' + iban.slice(-4) : ''), icon: 'account_balance', color: COLORS[1], cur: a.currency || 'PLN', start: 0, order: accs().length + newAccs.length });
      }
      link.accounts.push({ uid: a.uid, iban, acc: accId });
    }
    putMany([...newAccs, link]);
    st.view = 'more'; st.more = 'banks'; render();
    toast(t('bankLinked'));
    await bankSync(link.id, true);
  } catch (e) { toast(t('bankErr') + ': ' + e.message); }
}
let bankBusy = false;
async function bankSync(id, loud) {
  const link = items[id];
  if (!bankProxy || !link || link.del || bankBusy) return;
  if (link.until && link.until < today()) { if (!link.expired) put({ ...link, expired: 1 }); return; }
  bankBusy = true;
  if (loud) toast(t('bankSyncing'));
  try {
    const rules = all('rule'), out = [], accOut = [];
    const from = L.iso(new Date(Date.now() - (link.last ? 7 : 90) * 864e5)); // неделя внахлёст: банки проводят операции с опозданием
    for (const a of link.accounts) {
      const acc = items[a.acc];
      if (!acc || acc.del) continue;
      let key = '', pages = 0;
      do {
        const r = await eb(`/accounts/${encodeURIComponent(a.uid)}/transactions?date_from=${from}${key ? '&continuation_key=' + encodeURIComponent(key) : ''}`);
        for (const b of r.transactions || []) {
          const x = L.bankTx(b, acc.id);
          if (!x || items[x.id] || out.some(o => o.id === x.id)) continue; // уже есть: твои правки не трогаем
          const cat = L.pickCat(x.note, x.type, rules, L.RULES) || (x.type === 'exp' ? 'c_other' : 'c_otherInc');
          out.push({ ...x, cat: items[cat] && !items[cat].del ? cat : '', autoCat: 1, c: Date.now() });
        }
        key = r.continuation_key;
      } while (key && ++pages < 30);
      const bal = L.pickBalance((await eb(`/accounts/${encodeURIComponent(a.uid)}/balances`)).balances);
      if (bal !== null) { // баланс как в банке: подгоняем начальный остаток счёта
        const net = L.balances([{ id: acc.id, start: 0 }], [...txs(), ...out])[acc.id];
        accOut.push({ ...acc, start: L.round2(bal - net) });
      }
    }
    putMany([...out, ...accOut, { ...items[id], last: today(), synced: Date.now(), expired: 0, err: '' }]);
    if (loud) toast(out.length ? t('bankAdded', out.length) : t('bankNothing'));
  } catch (e) {
    const expired = e.code === 'EXPIRED_SESSION' || /expired|consent/i.test(e.message);
    put({ ...items[id], err: e.message, expired: expired ? 1 : items[id].expired || 0 });
    if (loud) toast(t('bankErr') + ': ' + e.message);
  } finally { bankBusy = false; }
}
async function bankSyncAll() {
  for (const l of all('bank')) if (!l.synced || Date.now() - l.synced > 3600e3) await bankSync(l.id, false); // не чаще раза в час
}

// ---------- действия ----------
const ACT = {
  go: id => { st.view = id; if (id === 'more') st.more = ''; if (id === 'stats') st.sCat = ''; render(); scrollTo(0, 0); },
  hide: () => { local.hide = !local.hide; saveLocal(); render(); },
  off: id => { st.off += +id; render(); },
  unit: id => { st.unit = id; st.off = 0; render(); },
  fType: id => { st.fType = id; render(); },
  fCat: id => { st.fCat = id; render(); },
  sKind: id => { st.sKind = id; st.sCat = ''; render(); },
  sCat: id => { st.sCat = id; render(); },
  pickCat: id => pickCat(id, false),
  pickSub: id => pickCat(id, true),
  plan: id => { st.plan = id; render(); },
  more: id => { st.more = (id === 'banks' && !bankProxy) || (id === 'sync' && !sync?.on) ? '' : id; render(); scrollTo(0, 0); },
  catKind: id => { st.catKind = id; render(); },
  editTx: id => txForm(items[id]),
  editAcc: id => accForm(id && items[id]),
  editCat: id => catForm(id && items[id], { kind: st.catKind }),
  addSub: id => catForm(null, { kind: items[id].kind, parent: id, color: items[id].color }),
  editBud: id => budForm(id && items[id]),
  editGoal: id => goalForm(id && items[id]),
  goalMove: (id, el) => goalMove(items[id], !!el.dataset.neg),
  editRem: id => remForm(id && items[id]),
  remPay: id => putMany(payRem(items[id])),
  remSkip: id => putMany(payRem(items[id], true).slice(-1)),
  transfer: () => txForm(null, { type: 'tr' }),
  rates: () => updateRates(true),
  pin: async () => {
    if (local.pin) { if (confirm(t('pinOffQ'))) { local.pin = ''; saveLocal(); render(); } return; }
    pinPad(t('newPin'), async c => { local.pin = await hash(c); saveLocal(); toast(t('pinSet')); render(); return true; }, true);
  },
  signIn: () => auth('signIn'), signUp: () => auth('signUp'), google: () => auth('google'),
  signOut: () => sync.signOut(),
  exportCsv: () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = txs().sort(byDate).map(x => {
      const c = items[x.cat], p = c?.parent ? items[c.parent] : c;
      return [x.date, t(x.type), x.type === 'exp' ? -x.amt : x.amt, items[x.acc]?.cur, nm(items[x.acc]), x.type === 'tr' ? nm(items[x.to]) : nm(p), c?.parent ? nm(c) : '', x.note].map(q).join(',');
    });
    download(`kasa-${today()}.csv`, '﻿' + [[t('date'), t('type'), t('amount'), t('currency'), t('account'), t('category'), t('subcategory'), t('note')].map(q).join(','), ...rows].join('\n'), 'text/csv');
  },
  exportJson: () => download(`kasa-${today()}.json`, JSON.stringify(Object.values(items).filter(i => !i.del), null, 1), 'application/json'),
  iosHide: () => { local.iosHint = 1; saveLocal(); render(); },
  accent: id => { local.accent = id; saveLocal(); theme(); render(); },
  bankAdd: () => bankPick(),
  bankSync: id => bankSync(id, true),
  bankRenew: id => bankAuth(items[id].aspsp, id),
  bankDel: id => {
    if (!confirm(t('bankDelQ'))) return;
    eb('/sessions/' + encodeURIComponent(items[id].session), null, 'DELETE').catch(() => {});
    put(tomb(items[id]));
  },
  ruleDel: id => put(tomb(items[id])),
  wipe: () => {
    if (!confirm(t('wipeQ'))) return;
    putMany(Object.values(items).filter(i => ['tx', 'bud', 'goal', 'rem'].includes(i.t) && !i.del).map(tomb));
    toast(t('done'));
  },
};
function download(name, text, type) {
  if (window.KasaAndroid) return window.KasaAndroid.save(name, text, type); // в APK сохраняет сам Android
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function auth(kind) {
  const e = $('#s-email')?.value.trim(), p = $('#s-pass')?.value;
  if (kind !== 'google' && (!e || !p || p.length < 6)) { toast(t('errLogin')); return; }
  try { await (kind === 'google' ? sync.google() : sync[kind](e, p)); toast(t('signedIn')); }
  catch (err) { sync.error = err.code || err.message; render(); }
}
async function updateRates(force) {
  if (!force && items.rates.d === today()) return;
  try {
    const [tbl] = await (await fetch('https://api.nbp.pl/api/exchangerates/tables/A/?format=json')).json();
    const v = { ...items.rates.v };
    tbl.rates.forEach(({ code, mid }) => { if (CURS.includes(code)) v[code] = mid; });
    put({ ...items.rates, v, d: today() });
    if (force) toast(t('ratesOk'));
  } catch { if (force) toast(t('ratesErr')); }
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.closest('.sheet')) ACT[el.dataset.act]?.(el.dataset.id, el, e);
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { st.q = e.target.value; $('#tx-list').innerHTML = txList(); }
});
document.addEventListener('change', async e => {
  const el = e.target, k = el.dataset.set;
  if (el.id === 'import') return importJson(el.files[0]);
  if (!k) return;
  const v = el.value;
  if (k === 'fAcc') { st.fAcc = v; render(); }
  else if (k === 'lang') { local.lang = v; setLang(v); saveLocal(); render(); }
  else if (k === 'theme') { local.theme = v; saveLocal(); theme(); render(); }
  else if (k === 'cur') put({ ...S(), cur: v });
  else if (k === 'start') put({ ...S(), start: +v });
  else if (k === 'rate') { const n = L.num(v); if (n > 0) put({ ...items.rates, v: { ...items.rates.v, [el.dataset.cur]: n } }); }
  else if (k === 'hide') { local.hide = el.checked; saveLocal(); render(); }
  else if (k === 'notif') {
    local.notif = el.checked && (await window.Notification?.requestPermission?.()) === 'granted';
    if (el.checked && !local.notif) toast(t('notifDenied'));
    saveLocal(); render();
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sheet-root').lastElementChild) closeSheet(); });
$('#fab').onclick = () => txForm();

async function importJson(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = (Array.isArray(data) ? data : Object.values(data)).filter(i => i && typeof i.id === 'string' && typeof i.t === 'string');
    if (!list.length) throw 0;
    if (!confirm(t('importQ', list.length))) return;
    putMany(list.map(i => ({ ...i }))); toast(t('done'));
  } catch { toast(t('importErr')); }
}

const ACCENTS = { forest: '#1f6f4a', ocean: '#2c6e9b', terracotta: '#b5523b', plum: '#7a4e8a', amber: '#a86b12', graphite: '#4a4a46' };
function theme() {
  document.documentElement.dataset.accent = ACCENTS[local.accent] ? local.accent : 'forest';
  const dark = local.theme === 'dark' || (local.theme === 'auto' && !matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name=theme-color]').content = dark ? '#151513' : '#f3f1ec';
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { theme(); render(); });

// ---------- старт ----------
seed();
setLang(local.lang);
theme();
render();
bankReturn();
lock();
updateRates();
navigator.serviceWorker?.register('sw.js');
let ready = false;
const firstProcess = () => { if (!ready) { ready = true; processRems(); bankSyncAll(); } };
setTimeout(firstProcess, 8000); // без сети облако не ответит — работаем с тем, что есть
import('./sync.js').then(m => m.initSync({
  merge: list => { if (L.mergeItems(items, list)) { saveItems(); renderSoon(); } },
  all: () => Object.values(items),
  onState: s => {
    sync = s;
    if (!s.on || !s.user || s.state === 'ok') firstProcess(); // ждём облако, чтобы не создать автоплатёж по устаревшей копии
    if (st.view === 'more' || s.state === 'ok' || s.state === 'signedOut') renderSoon();
    else $$('.sync-dot').forEach(d => (d.className = 'sync-dot ' + s.state));
  },
})).catch(err => { console.warn('sync', err); firstProcess(); });
