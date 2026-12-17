// Чистая логика денег и дат — без DOM, проверяется logic.test.js
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const round2 = n => Math.round(n * 100) / 100;

// Сумма из поля ввода: "12,5", "100+35-5", "3*19.99" → число (калькулятор прямо в поле)
export function num(s) {
  s = String(s ?? '').replace(/,/g, '.').replace(/\s/g, '');
  if (!s || !/^[\d.+\-*/()]+$/.test(s)) return NaN; // только цифры и операторы — eval безопасен
  try {
    const v = Function(`"use strict";return (${s})`)();
    return Number.isFinite(v) ? round2(v) : NaN;
  } catch { return NaN; }
}

// rates: сколько PLN стоит 1 единица валюты (как в таблице НБП)
export function conv(amt, from, to, rates) {
  if (from === to) return amt;
  const r = c => (c === 'PLN' ? 1 : +rates?.[c] || 0);
  return r(to) ? (amt * r(from)) / r(to) : 0;
}

// Период [начало, конец) в ISO. startDay — день «начала месяца» (например, день зарплаты)
export function period(todayIso, startDay = 1, offset = 0, unit = 'month') {
  const d = parse(todayIso);
  if (unit === 'year') { const y = d.getFullYear() + offset; return [`${y}-01-01`, `${y + 1}-01-01`]; }
  const m = d.getMonth() + offset - (d.getDate() < startDay ? 1 : 0);
  return [iso(new Date(d.getFullYear(), m, startDay)), iso(new Date(d.getFullYear(), m + 1, startDay))];
}
export const inRange = (date, [s, e]) => date >= s && date < e;
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

// Следующая дата напоминания; day — исходный день месяца, чтобы 31-е не «съезжало» после февраля
export function addPeriod(dateIso, freq, day) {
  const d = parse(dateIso);
  if (freq === 'week') return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7));
  const y = d.getFullYear(), m = d.getMonth() + (freq === 'year' ? 12 : freq === 'quarter' ? 3 : 1);
  const last = new Date(y, m + 1, 0).getDate();
  return iso(new Date(y, m, Math.min(day || d.getDate(), last)));
}

// Балансы счетов в их собственных валютах
export function balances(accs, txs) {
  const b = Object.fromEntries(accs.map(a => [a.id, +a.start || 0]));
  for (const x of txs) {
    if (x.acc in b) b[x.acc] += x.type === 'inc' ? x.amt : -x.amt;
    if (x.type === 'tr' && x.to in b) b[x.to] += x.toAmt ?? x.amt;
  }
  for (const k in b) b[k] = round2(b[k]);
  return b;
}

// Слияние при синхронизации: побеждает более свежая запись (поле u)
export function mergeItems(items, incoming) {
  let changed = false;
  for (const it of incoming) {
    const l = items[it.id];
    if (!l || (it.u || 0) > (l.u || 0)) { items[it.id] = it; changed = true; }
  }
  return changed;
}

// ---------- банк (формат Enable Banking) ----------
export const norm = s => String(s ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
export function hash(s) {
  let a = 5381, b = 52711;
  for (const ch of String(s)) { const k = ch.codePointAt(0); a = Math.imul(a, 33) ^ k; b = Math.imul(b, 31) ^ k; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
// служебные слова из банковских описаний, по ним магазин не узнать
const STOP = new Set('platnosc karta karty karte kartu zakup transakcja blik przelew przychodzacy wychodzacy zlecenie stale oplata nadawca odbiorca tytul adres numer nr ref data waluta kwota pln eur usd internet mobile visa mastercard sklep sp z o.o spolka www com'.split(' '));
export const merKey = s => norm(s).replace(/[^a-z ]/g, ' ').split(' ').filter(w => w.length > 2 && !STOP.has(w)).slice(0, 2).join(' ');

export function bankTx(b, accId) {
  if (b.status && b.status !== 'BOOK') return null; // только проведённые: ожидающие ещё меняются
  const amt = Math.abs(parseFloat(b.transaction_amount?.amount));
  if (!(amt > 0)) return null;
  const out = b.credit_debit_indicator === 'DBIT';
  const party = (out ? b.creditor?.name : b.debtor?.name) || '';
  const info = [].concat(b.remittance_information || []).join(' ').replace(/\s+/g, ' ').trim();
  const date = b.booking_date || b.value_date || b.transaction_date;
  if (!date) return null;
  const ref = b.entry_reference || b.transaction_id || `${date}|${b.transaction_amount.amount}|${info}`;
  return { id: 'bk_' + hash(accId + '|' + ref), t: 'tx', type: out ? 'exp' : 'inc', amt: round2(amt), acc: accId, date, note: [party, info].filter(Boolean).join(' · ').slice(0, 140), bank: 1 };
}

// Категория по тексту: сначала выученные правила пользователя, потом стандартные
export function pickCat(text, kind, learned, defaults) {
  const n = norm(text);
  for (const r of learned) if (r.kind === kind && r.match && n.includes(r.match)) return r.cat;
  for (const [m, cat, k = 'exp'] of defaults) if (k === kind && n.includes(m)) return cat;
  return null;
}
export function pickBalance(list = []) {
  for (const t of ['ITBD', 'CLBD', 'ITAV', 'CLAV']) { const b = list.find(x => x.balance_type === t); if (b) return +b.balance_amount.amount; }
  return list[0] ? +list[0].balance_amount.amount : null;
}
// Частые польские магазины и сервисы → стандартные категории
export const RULES = [
  ...'biedronka lidl zabka kaufland carrefour auchan netto dino stokrotka aldi lewiatan polomarket intermarche spolem freshmarket delikatesy'.split(' ').map(m => [m, 'c_grocery']),
  ...'orlen shell moya amic lotos stacja paliw'.split(' ').map(m => [m, 'c_fuel']), ['bp ', 'c_fuel'],
  ...'uber bolt freenow itaxi'.split(' ').map(m => [m, 'c_taxi']),
  ...'mpk ztm jakdojade koleo pkp intercity polregio skm'.split(' ').map(m => [m, 'c_public']),
  ...'glovo pyszne wolt'.split(' ').map(m => [m, 'c_delivery']), ['uber eats', 'c_delivery'],
  ...'mcdonald kfc burger pizza restauracja sushi kebab bistro'.split(' ').map(m => [m, 'c_restaurant']),
  ...'starbucks costa kawiarnia cafe'.split(' ').map(m => [m, 'c_coffee']),
  ...'apteka doz gemini ziko'.split(' ').map(m => [m, 'c_pharmacy']),
  ...'luxmed medicover'.split(' ').map(m => [m, 'c_doctor']),
  ...'netflix spotify hbo disney youtube apple.com tidal'.split(' ').map(m => [m, 'c_streaming']),
  ...'orange t-mobile tmobile heyah nju'.split(' ').map(m => [m, 'c_mobile']), ['play ', 'c_mobile'],
  ...'rossmann ikea castorama leroy obi jysk pepco action'.split(' ').map(m => [m, 'c_household']),
  ...['media markt', 'mediamarkt', 'euro rtv', 'x-kom', 'xkom', 'media expert', 'komputronik'].map(m => [m, 'c_electronics']),
  ...'reserved zara sinsay cropp mohito zalando deichmann ccc'.split(' ').map(m => [m, 'c_clothes']), ['h&m', 'c_clothes'],
  ...'hebe sephora douglas fryzjer barber'.split(' ').map(m => [m, 'c_beauty']),
  ...['cinema city', 'multikino', 'helios'].map(m => [m, 'c_cinema']),
  ...'steam playstation xbox nintendo'.split(' ').map(m => [m, 'c_games']),
  ...'pzu warta link4 allianz uniqa generali'.split(' ').map(m => [m, 'c_insurance']),
  ...'allegro amazon aliexpress temu shein'.split(' ').map(m => [m, 'c_shopping']),
  ...'czynsz najem wspolnota spoldzielnia'.split(' ').map(m => [m, 'c_rent']),
  ...'tauron pgnig energa innogy veolia wodociagi'.split(' ').map(m => [m, 'c_utilities']), ['pge', 'c_utilities'],
  ...'upc vectra inea netia'.split(' ').map(m => [m, 'c_internet']),
  ...'parking skycash mobilet'.split(' ').map(m => [m, 'c_parking']),
  ...'multisport fitness siłownia silownia'.split(' ').map(m => [m, 'c_sport']),
  ...'wynagrodzenie pensja wyplata premia salary'.split(' ').map(m => [m, 'c_salary', 'inc']),
  ...'odsetki kapitalizacja'.split(' ').map(m => [m, 'c_interest', 'inc']),
  ...'olx vinted'.split(' ').map(m => [m, 'c_sales', 'inc']),
];
