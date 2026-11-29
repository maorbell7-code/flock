// ניהול העדר - אפליקציה לטלפון (PWA), על אותו בסיס כמו אפליקציית מזומ"ש.
// טקסטים: t() מ-i18n.js (עברית / ערבית).
// כל הנתונים נשמרים בטלפון עצמו (localStorage), בלי שרת. גיבוי = קובץ JSON או אקסל שמורידים ומשחזרים מתפריט ⋯.
'use strict';

const KEY = 'flock-v1';
const GESTATION = 147;                     // ימי הריון ממוצעים בכבשים
const SOON_LAMB = 30, SOON_TREAT = 14;     // כמה ימים קדימה מתריעים
const BACKUP_EVERY = 14;                   // תזכורת לגיבוי אחרי כך וכך ימים

const SEX = [['נקבה', 'נקבה'], ['זכר', 'זכר']];
const STATUS = [['פעיל', 'בעדר'], ['נמכר', 'נמכר'], ['מת', 'מת'], ['נשחט', 'נשחט']];
const SOURCE = [['נולד בעדר', 'נולד בעדר'], ['נקנה', 'נקנה']];
const BREED_METHOD = [['טבעי', 'טבעי (איל)'], ['ספוג', 'ספוג + איל'], ['מלאכותית', 'הזרעה מלאכותית']];
const TREAT = ['חיסון', 'תילוע', 'טיפול', 'בדיקה', 'פרסות', 'גזיזה', 'אחר'];
const COST_CAT = ['מזון', 'קש ומרבץ', 'וטרינר ותרופות', 'ציוד', 'קניית כבשים', 'אחר'];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n, d = 0) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: d });
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const fmt = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(2, 4)}` : '';
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const byDateDesc = (a, b) => (b.date || '').localeCompare(a.date || '');

// ---------- נתונים
let DB = load();

function empty() { return { v: 1, sheep: [], breed: [], lamb: [], health: [], costs: [], backupAt: '' }; }
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return Object.assign(empty(), JSON.parse(raw));
  } catch (e) { /* פרטי / חסום: עובדים בזיכרון בלבד */ }
  return empty();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(DB)); }
  catch (e) { toast(t('⚠ השמירה בטלפון נכשלה. כדאי לייצא גיבוי עכשיו')); }
}
function put(list, rec) {
  const i = DB[list].findIndex(x => x.id === rec.id);
  if (i >= 0) DB[list][i] = rec; else DB[list].push(rec);
  save();
}
function del(list, id) { DB[list] = DB[list].filter(x => x.id !== id); save(); }

const sheep = id => DB.sheep.find(s => s.id === id);
const active = () => DB.sheep.filter(s => (s.status || 'פעיל') === 'פעיל');
const byTag = (a, b) => String(a.tag).localeCompare(String(b.tag), 'he', { numeric: true });
const label = s => s ? (s.name ? `${s.tag} · ${s.name}` : String(s.tag)) : '—';

function ageMonths(s) {
  if (!s.born) return null;
  const end = s.status && s.status !== 'פעיל' && s.exitDate ? s.exitDate : today();
  return Math.max(0, Math.floor(daysBetween(s.born, end) / 30.44));
}
function ageText(s) {
  const m = ageMonths(s);
  if (m === null) return '';
  if (m < 1) { const d = Math.max(0, daysBetween(s.born, today())); return d === 0 ? t('נולד היום') : d === 1 ? t('יום אחד') : t('{n} ימים', { n: d }); }
  if (m < 12) return m === 1 ? t('חודש') : t('{n} חודשים', { n: m });
  const y = Math.floor(m / 12), r = m % 12;
  return (y === 1 ? t('שנה') : y === 2 ? t('שנתיים') : t('{n} שנים', { n: y })) + (r ? t(' ו-{n} ח׳', { n: r }) : '');
}
function kind(s) {
  const m = ageMonths(s);
  if (m !== null && m < 12) return t(s.sex === 'זכר' ? 'טלה' : 'טלייה');
  return t(s.sex === 'זכר' ? 'איל' : 'כבשה');
}

// הריונות פתוחים: הזרעה אחרונה של כל כבשה שעוד לא הגיעה אחריה המלטה
function pregnancies() {
  const out = [];
  for (const s of active().filter(s => s.sex === 'נקבה')) {
    const b = DB.breed.filter(x => x.eweId === s.id).sort(byDateDesc)[0];
    if (!b) continue;
    if (DB.lamb.some(l => l.eweId === s.id && l.date >= b.date)) continue;
    const due = addDays(b.date, GESTATION), left = daysBetween(today(), due);
    if (left < -45) continue;               // הרבה אחרי המועד: כנראה לא נקלטה
    out.push({ ewe: s, b, due, left });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
const pregnantIds = () => new Set(pregnancies().map(p => p.ewe.id));

// טיפולים שמועד החזרה שלהם הגיע (ולא נרשם אחריהם טיפול זהה)
function dueTreatments(within = SOON_TREAT) {
  const lim = addDays(today(), within);
  return DB.health.filter(h => h.nextDue && h.nextDue <= lim
    && (!h.sheepId || (sheep(h.sheepId)?.status || 'פעיל') === 'פעיל')
    && !DB.health.some(o => o !== h && o.sheepId === h.sheepId && o.kind === h.kind
                          && (o.product || '') === (h.product || '') && o.date > h.date))
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue));
}

// כל ההוצאות, כולל עלות טיפולים וקניית כבשים
function allCosts() {
  const out = DB.costs.map(c => ({ ...c, src: 'costs' }));
  for (const h of DB.health) if (+h.cost) out.push({ id: h.id, date: h.date, cat: 'וטרינר ותרופות', item: `${t(h.kind)}${h.product ? ' · ' + h.product : ''}`, amount: +h.cost, src: 'health' });
  for (const s of DB.sheep) if (+s.buyPrice) out.push({ id: s.id, date: s.buyDate || s.born || '', cat: 'קניית כבשים', item: t('קנייה: {n}', { n: label(s) }), amount: +s.buyPrice, src: 'sheep' });
  return out.sort(byDateDesc);
}
const sales = () => DB.sheep.filter(s => +s.salePrice).map(s => ({ date: s.exitDate || '', amount: +s.salePrice, s }));

// ---------- תצוגה
const PAGES = { home, herd, sheepPage, breed, health, costs };
function route() {
  const [p, arg] = (location.hash.slice(1) || 'home').split('/');
  const page = p === 'sheep' ? 'sheepPage' : (PAGES[p] ? p : 'home');
  const tab = p === 'sheep' ? 'herd' : page;
  for (const a of $('tabs').querySelectorAll('a')) a.classList.toggle('on', a.getAttribute('href') === '#' + tab);
  $('main').innerHTML = PAGES[page](decodeURIComponent(arg || ''));
  $('title').textContent = page === 'sheepPage' && sheep(arg) ? `${kind(sheep(arg))} ${sheep(arg).tag}` : t('העדר שלי');
}
function rerender() { const y = scrollY; route(); scrollTo(0, y); }

function sheepRow(s, extra = '') {
  const sub = [s.name && kind(s), ageText(s), t(s.breed)].filter(Boolean).join(' · ');
  return `<a class="row" href="#sheep/${s.id}"><span class="tag ${s.sex === 'זכר' ? 'm' : ''}">${esc(s.tag)}</span>
    <span class="main"><b>${esc(s.name || kind(s))}</b><span class="sub">${esc(sub)}</span></span>${extra}</a>`;
}
const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
const mbCredit = () => `<div class="mb-credit"><img src="icons/maor-bell-logo${dark() ? '-on-dark' : ''}.svg" alt="" width="47" height="26">
  <span class="sep"></span> <span><b>MAOR BELL</b> <small>${t('פתרונות דיגיטליים לעסקים')}</small></span></div>`;
const list = (rows, emptyText) => rows.length ? `<div class="list">${rows.join('')}</div>` : `<div class="card empty">${emptyText}</div>`;
const add = (act, text) => `<button type="button" class="add" data-act="${act}">+ ${text}</button>`;

function home() {
  const a = active(), m = a.map(ageMonths);
  const lambs = a.filter((s, i) => m[i] !== null && m[i] < 12).length;
  const ewes = a.filter((s, i) => s.sex === 'נקבה' && !(m[i] !== null && m[i] < 12)).length;
  const rams = a.filter((s, i) => s.sex === 'זכר' && !(m[i] !== null && m[i] < 12)).length;
  let h = `<div class="stats">
    <div class="stat"><b>${a.length}</b><span>${t('בעדר')}</span></div><div class="stat"><b>${ewes}</b><span>${t('כבשות')}</span></div>
    <div class="stat"><b>${rams}</b><span>${t('אילים')}</span></div><div class="stat"><b>${lambs}</b><span>${t('טלאים')}</span></div></div>`;

  if (!DB.sheep.length) {
    return h + `<div class="card"><b>${t('ברוך הבא!')}</b><p>${t('מתחילים בהוספת הכבשים לעדר, כל אחת עם מספר התג שלה. אחר כך אפשר לרשום הזרעות, המלטות, טיפולים והוצאות.')}</p>
      <button type="button" class="btn go" data-act="new-sheep">${t('+ הוספת כבשה ראשונה')}</button></div>` + mbCredit();
  }
  const preg = pregnancies().filter(p => p.left <= SOON_LAMB);
  h += `<h2>${t('המלטות צפויות בקרוב')}</h2>` + list(preg.map(p => sheepRow(p.ewe, `<span class="end">${fmt(p.due)}<br>${dueText(p.left)}</span>`)),
    t('אין המלטות צפויות ב-{n} הימים הקרובים', { n: SOON_LAMB }));
  const due = dueTreatments();
  h += `<h2>${t('טיפולים שמגיע זמנם')}</h2>` + list(due.map(treatRow), t('אין טיפולים ב-{n} הימים הקרובים', { n: SOON_TREAT }));

  const mon = today().slice(0, 7), sum = allCosts().filter(c => c.date.startsWith(mon)).reduce((t, c) => t + +c.amount, 0);
  h += `<h2>${t('החודש')}</h2><a class="card row" href="#costs" style="border-radius:16px"><span class="main"><b>${t('הוצאות החודש')}</b>
    <span class="sub">${t('לחיצה לפירוט')}</span></span><b class="num">₪${num(sum)}</b></a>`;

  const last = DB.backupAt ? daysBetween(DB.backupAt.slice(0, 10), today()) : null;
  if (last === null || last >= BACKUP_EVERY)
    h += `<div class="card" style="background:var(--saffron-soft)"><b>💾 ${last === null ? t('עוד לא נשמר גיבוי') : t('הגיבוי האחרון לפני {n} ימים', { n: last })}</b>
      <p style="margin:4px 0 10px">${t('הנתונים שמורים רק בטלפון הזה. גיבוי שומר עותק בקובץ, למקרה שהטלפון יאבד או יתאפס.')}</p>
      <button type="button" class="btn go" data-act="export">${t('שמירת גיבוי עכשיו')}</button></div>`;
  return h + mbCredit();
}
function dueText(left) {
  if (left > 1) return t('בעוד {n} ימים', { n: left });
  if (left === 1) return t('מחר');
  if (left === 0) return `<span class="pill warn">${t('היום')}</span>`;
  return `<span class="pill warn">${t('באיחור {n} ימים', { n: -left })}</span>`;
}

let herdFilter = 'active', herdQuery = '';
function herd() {
  const F = [['active', 'בעדר'], ['ewes', 'כבשות'], ['rams', 'אילים'], ['lambs', 'טלאים'], ['preg', 'בהריון'], ['out', 'יצאו מהעדר']];
  const preg = pregnantIds();
  const isLamb = s => { const m = ageMonths(s); return m !== null && m < 12; };
  const test = {
    active: s => (s.status || 'פעיל') === 'פעיל',
    ewes: s => test.active(s) && s.sex === 'נקבה' && !isLamb(s),
    rams: s => test.active(s) && s.sex === 'זכר' && !isLamb(s),
    lambs: s => test.active(s) && isLamb(s),
    preg: s => preg.has(s.id),
    out: s => (s.status || 'פעיל') !== 'פעיל',
  }[herdFilter];
  const q = herdQuery.trim();
  const rows = DB.sheep.filter(test).filter(s => !q || String(s.tag).includes(q) || (s.name || '').includes(q) || (s.breed || '').includes(q))
    .sort(byTag).map(s => sheepRow(s, preg.has(s.id) ? `<span class="pill ok">${t('בהריון')}</span>` : s.status && s.status !== 'פעיל' ? `<span class="pill">${esc(t(s.status))}</span>` : ''));
  return `<div class="search"><input type="search" id="q" placeholder="${t('חיפוש לפי מספר תג או שם')}" value="${esc(herdQuery)}" inputmode="search">${add('new-sheep', t('כבשה'))}</div>
    <div class="chips">${F.map(([k, l]) => `<button type="button" class="chip ${k === herdFilter ? 'on' : ''}" data-filter="${k}">${t(l)}</button>`).join('')}</div>
    <div id="herd-list">${list(rows, DB.sheep.length ? t('לא נמצאו כבשים') : t('עוד אין כבשים. לחצו על "+ כבשה" כדי להוסיף'))}</div>
    <p class="sub" style="color:var(--mute);text-align:center">${t('{n} ראשים', { n: rows.length })}</p>`;
}

function sheepPage(id) {
  const s = sheep(id);
  if (!s) return `<div class="card empty">${t('הכבשה לא נמצאה.')} <a href="#herd">${t('חזרה לעדר')}</a></div>`;
  const dam = sheep(s.damId), sire = sheep(s.sireId);
  const kids = DB.sheep.filter(k => k.damId === id || k.sireId === id).sort((a, b) => (b.born || '').localeCompare(a.born || ''));
  const w = (s.weights || []).slice().sort(byDateDesc);
  const p = pregnancies().find(x => x.ewe.id === id);
  const link = x => x ? `<a href="#sheep/${x.id}">${esc(label(x))}</a>` : t('לא ידוע');
  let h = `<div class="card"><div class="hero"><span class="tag ${s.sex === 'זכר' ? 'm' : ''}">${esc(s.tag)}</span>
    <span><b>${esc(s.name || kind(s))}</b><span class="sub" style="color:var(--mute)">${esc([kind(s), ageText(s)].filter(Boolean).join(' · '))}</span></span>
    ${p ? `<span class="pill ok" style="margin-inline-start:auto">${t('בהריון · {n}', { n: fmt(p.due) })}</span>` : ''}
    ${s.status && s.status !== 'פעיל' ? `<span class="pill" style="margin-inline-start:auto">${esc(t(s.status))} ${fmt(s.exitDate)}</span>` : ''}</div>
    <dl class="kv">
      ${s.breed ? `<dt>${t('גזע')}</dt><dd>${esc(t(s.breed))}</dd>` : ''}
      <dt>${t('נולד/ה')}</dt><dd>${fmt(s.born) || t('לא ידוע')}</dd>
      <dt>${t('מקור')}</dt><dd>${esc(t(s.source || 'נולד בעדר'))}${s.source === 'נקנה' && s.buyDate ? ` · ${fmt(s.buyDate)}` : ''}${+s.buyPrice ? ` · ₪${num(s.buyPrice)}` : ''}</dd>
      <dt>${t('אם')}</dt><dd>${link(dam)}</dd><dt>${t('אב')}</dt><dd>${link(sire)}</dd>
      ${w[0] ? `<dt>${t('משקל')}</dt><dd><span class="num">${num(w[0].kg, 1)}</span> ${t('ק״ג')} (${fmt(w[0].date)})</dd>` : ''}
      ${+s.salePrice ? `<dt>${t('מחיר מכירה')}</dt><dd>₪${num(s.salePrice)}</dd>` : ''}
      ${s.notes ? `<dt>${t('הערות')}</dt><dd>${esc(s.notes)}</dd>` : ''}
    </dl>
    <div class="actions"><button type="button" class="btn" data-act="edit-sheep" data-id="${id}">${t('✎ עריכה')}</button>
      <button type="button" class="btn" data-act="weight" data-id="${id}">${t('+ משקל')}</button>
      <button type="button" class="btn" data-act="new-health" data-id="${id}">${t('+ טיפול')}</button>
      ${s.sex === 'נקבה' ? `<button type="button" class="btn" data-act="new-breed" data-id="${id}">${t('+ הזרעה')}</button>
      <button type="button" class="btn" data-act="new-lamb" data-id="${id}">${t('+ המלטה')}</button>` : ''}</div></div>`;

  const ev = [
    ...DB.breed.filter(b => b.eweId === id || b.ramId === id).map(b => ({ date: b.date, act: 'edit-breed', id: b.id,
      t: b.eweId === id ? t('הזרעה · {n}', { n: t(b.method || '') }) : t('הרבעה של {n}', { n: label(sheep(b.eweId)) }),
      sub: b.eweId === id ? `${t('איל: {n}', { n: label(sheep(b.ramId)) })} · ${t('צפי {n}', { n: fmt(addDays(b.date, GESTATION)) })}` : '' })),
    ...DB.lamb.filter(l => l.eweId === id).map(l => ({ date: l.date, act: 'edit-lamb', id: l.id,
      t: t('המלטה · {born} נולדו, {alive} חיים', { born: l.born || 0, alive: l.alive ?? l.born ?? 0 }), sub: l.notes || '' })),
  ].sort(byDateDesc);
  if (s.sex === 'נקבה' || ev.length) h += `<h2>${t('רבייה')}</h2>` + list(ev.map(evRow), t('אין רישומי רבייה'));
  if (kids.length) h += `<h2>${t('צאצאים ({n})', { n: kids.length })}</h2>` + list(kids.map(k => sheepRow(k, `<span class="end">${fmt(k.born)}</span>`)), '');
  const hl = DB.health.filter(x => x.sheepId === id || !x.sheepId && x.date >= (s.born || '')).sort(byDateDesc);
  h += `<h2>${t('בריאות')}</h2>` + list(hl.map(treatRow), t('אין טיפולים רשומים'));
  if (w.length) h += `<h2>${t('משקלים')}</h2>` + list(w.map((x, i) => `<button type="button" class="row" data-act="weight" data-id="${id}" data-i="${(s.weights || []).indexOf(x)}">
      <span class="main"><b class="num">${num(x.kg, 1)} ${t('ק״ג')}</b>${w[i + 1] ? `<span class="sub">${gain(w[i + 1], x)}</span>` : ''}</span><span class="end">${fmt(x.date)}</span></button>`), '');
  return h;
}
function gain(a, b) {
  const d = daysBetween(a.date, b.date);
  if (d <= 0) return '';
  const g = (b.kg - a.kg) * 1000 / d;
  return t('{n} גרם ליום', { n: `${g >= 0 ? '+' : ''}${num(g)}` });
}
const evRow = e => `<button type="button" class="row" data-act="${e.act}" data-id="${e.id}"><span class="main"><b>${esc(e.t)}</b>
  ${e.sub ? `<span class="sub">${esc(e.sub)}</span>` : ''}</span><span class="end">${fmt(e.date)}</span></button>`;
function treatRow(x) {
  const who = x.sheepId ? label(sheep(x.sheepId)) : t('כל העדר');
  const due = x.nextDue ? daysBetween(today(), x.nextDue) : null;
  return `<button type="button" class="row" data-act="edit-health" data-id="${x.id}"><span class="main"><b>${esc(t(x.kind))}${x.product ? ' · ' + esc(x.product) : ''}</b>
    <span class="sub">${esc(who)}${x.dose ? ' · ' + esc(x.dose) : ''}${x.nextDue ? ` · ${t('חוזר {n}', { n: fmt(x.nextDue) })}` : ''}</span></span>
    <span class="end">${fmt(x.date)}${due !== null && due <= SOON_TREAT ? '<br>' + dueText(due) : ''}</span></button>`;
}

function breed() {
  const preg = pregnancies(), y = today().slice(0, 4);
  const ly = DB.lamb.filter(l => l.date.startsWith(y));
  const born = ly.reduce((t, l) => t + (+l.born || 0), 0), alive = ly.reduce((t, l) => t + (+(l.alive ?? l.born) || 0), 0);
  let h = `<div class="stats"><div class="stat"><b>${preg.length}</b><span>${t('בהריון')}</span></div><div class="stat"><b>${ly.length}</b><span>${t('המלטות {n}', { n: y })}</span></div>
    <div class="stat"><b>${alive}</b><span>${t('טלאים חיים')}</span></div><div class="stat"><b>${ly.length ? num(alive / ly.length, 2) : '—'}</b><span>${t('טלאים להמלטה')}</span></div></div>`;
  if (born > alive) h += `<p class="sub" style="color:var(--mute);margin:0">${t('תמותה בלידה השנה: {a} מתוך {b}', { a: born - alive, b: born })}</p>`;
  h += `<h2>${t('בהריון עכשיו')} ${add('new-breed', t('הזרעה'))}</h2>` + list(preg.map(p => sheepRow(p.ewe, `<span class="end">${fmt(p.due)}<br>${dueText(p.left)}</span>`)), t('אין הריונות פתוחים'));
  h += `<h2>${t('המלטות')} ${add('new-lamb', t('המלטה'))}</h2>` + list(DB.lamb.slice().sort(byDateDesc).map(l => evRow({ act: 'edit-lamb', id: l.id, date: l.date,
    t: label(sheep(l.eweId)), sub: `${t('{born} נולדו, {alive} חיים', { born: l.born || 0, alive: l.alive ?? l.born ?? 0 })}${l.notes ? ' · ' + l.notes : ''}` })), t('עוד אין המלטות'));
  h += `<h2>${t('הזרעות')}</h2>` + list(DB.breed.slice().sort(byDateDesc).map(b => evRow({ act: 'edit-breed', id: b.id, date: b.date,
    t: label(sheep(b.eweId)), sub: `${t('איל: {n}', { n: label(sheep(b.ramId)) })}${b.method ? ' · ' + t(b.method) : ''}` })), t('עוד אין הזרעות'));
  return h;
}

function health() {
  const due = dueTreatments();
  return `<h2>${t('מגיע זמנם')} ${add('new-health', t('טיפול'))}</h2>` + list(due.map(treatRow), t('אין טיפולים ב-{n} הימים הקרובים', { n: SOON_TREAT }))
    + `<h2>${t('כל הטיפולים')}</h2>` + list(DB.health.slice().sort(byDateDesc).map(treatRow), t('עוד אין טיפולים רשומים'));
}

function costs() {
  const all = allCosts(), y = today().slice(0, 4), mon = today().slice(0, 7);
  const sum = f => all.filter(f).reduce((t, c) => t + (+c.amount || 0), 0);
  const ys = sum(c => c.date.startsWith(y)), heads = active().length;
  const inc = sales().filter(x => x.date.startsWith(y)).reduce((t, x) => t + x.amount, 0);
  let h = `<div class="stats"><div class="stat"><b class="num">₪${num(sum(c => c.date.startsWith(mon)))}</b><span>${t('החודש')}</span></div>
    <div class="stat"><b class="num">₪${num(ys)}</b><span>${t('שנת {n}', { n: y })}</span></div>
    <div class="stat"><b class="num">₪${heads ? num(ys / heads) : '—'}</b><span>${t('לראש השנה')}</span></div>
    <div class="stat"><b class="num">₪${num(inc)}</b><span>${t('מכירות {n}', { n: y })}</span></div></div>`;
  const cats = COST_CAT.map(c => [c, sum(x => x.cat === c && x.date.startsWith(y))]).filter(x => x[1]);
  const max = Math.max(1, ...cats.map(x => x[1]));
  if (cats.length) h += `<h2>${t('לפי סוג, {n}', { n: y })}</h2><div class="card bars">${cats.map(([c, v]) => `<div class="r"><span>${t(c)}</span>
    <span class="bar" style="width:${Math.max(2, v / max * 100)}%"></span><b class="num">₪${num(v)}</b></div>`).join('')}</div>`;
  h += `<h2>${t('הוצאות')} ${add('new-cost', t('הוצאה'))}</h2>` + list(all.map(c => {
    const act = c.src === 'health' ? 'edit-health' : c.src === 'sheep' ? 'edit-sheep' : 'edit-cost';
    const q = c.qty ? ` · ${num(c.qty, 1)} ${t(c.unit || '')}` : '';
    return `<button type="button" class="row" data-act="${act}" data-id="${c.id}"><span class="main"><b>${esc(c.item || t(c.cat))}</b>
      <span class="sub">${esc(t(c.cat))}${esc(q)}</span></span><span class="end"><b class="num" style="color:var(--ink)">₪${num(c.amount)}</b><br>${fmt(c.date)}</span></button>`;
  }), t('עוד אין הוצאות. מזון, קש, וטרינר, ציוד…'));
  return h;
}

// ---------- טפסים
// fields: [{k, l, t:'text'|'number'|'date'|'select'|'textarea', o:[[v,t]], req, hint}], או זוג שדות במערך לשורה אחת
function form(title, fields, val = {}, { canDelete = false, okText = t('שמירה') } = {}) {
  const one = f => {
    const v = val[f.k] ?? f.def ?? '', at = `name="${f.k}" id="f-${f.k}" ${f.req ? 'required' : ''}`;
    let input;
    if (f.t === 'select') input = `<select ${at}>${f.o.map(([ov, ot]) => `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(t(ot))}</option>`).join('')}</select>`;
    else if (f.t === 'textarea') input = `<textarea ${at}>${esc(v)}</textarea>`;
    else input = `<input ${at} type="${f.t || 'text'}" value="${esc(v)}" ${f.t === 'number' ? 'inputmode="decimal" step="any" min="0"' : ''} ${f.list ? `list="dl-${f.k}"` : ''}>`
      + (f.list ? `<datalist id="dl-${f.k}">${[...new Set(f.list.map(x => t(x)))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '');
    return `<div class="fld" data-k="${f.k}"><label for="f-${f.k}">${esc(t(f.l))}${f.req ? ' *' : ''}</label>${input}${f.hint ? `<div class="hint">${esc(t(f.hint))}</div>` : ''}</div>`;
  };
  const dlg = $('dlg'), frm = $('dlg-form');
  frm.innerHTML = `<div class="dlg-h">${esc(title)}</div><div class="dlg-b">${fields.map(f => Array.isArray(f) ? `<div class="two">${f.map(one).join('')}</div>` : one(f)).join('')}</div>
    <div class="dlg-f"><button class="btn go" value="ok">${okText}</button><button class="btn" value="cancel" formnovalidate>${t('ביטול')}</button>
    ${canDelete ? '<button class="btn bad" value="delete" formnovalidate style="margin-inline-start:auto">' + t('מחיקה') + '</button>' : ''}</div>`;
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise(res => {
    dlg.addEventListener('close', () => {
      const r = dlg.returnValue;
      if (r === 'delete') return res(confirm(t('למחוק? אי אפשר לבטל.')) ? 'delete' : null);
      if (r !== 'ok') return res(null);
      const out = {};
      for (const el of frm.elements) if (el.name) out[el.name] = el.value.trim();
      res(out);
    }, { once: true });
  });
}
const opts = (arr, blank) => (blank ? [['', blank]] : []).concat(arr.map(s => [s.id, label(s)]));
const breeds = () => [...new Set(DB.sheep.map(s => s.breed).filter(Boolean))];

async function editSheep(id, preset = {}) {
  const s = sheep(id) || { ...preset };
  const others = DB.sheep.filter(x => x.id !== id).sort(byTag);
  const v = await form(id ? t('עריכת {n}', { n: label(s) }) : t('כבשה חדשה'), [
    [{ k: 'tag', l: 'מספר תג', req: true }, { k: 'name', l: 'שם' }],
    [{ k: 'sex', l: 'מין', t: 'select', o: SEX, req: true }, { k: 'breed', l: 'גזע', list: ['אסף', 'עוואסי', 'רומנוב', 'דורפר', ...breeds()] }],
    [{ k: 'born', l: 'תאריך לידה', t: 'date' }, { k: 'source', l: 'מקור', t: 'select', o: SOURCE }],
    [{ k: 'buyDate', l: 'תאריך קנייה', t: 'date' }, { k: 'buyPrice', l: 'מחיר קנייה ₪', t: 'number' }],
    [{ k: 'damId', l: 'אם', t: 'select', o: opts(others.filter(x => x.sex === 'נקבה'), 'לא ידוע') },
     { k: 'sireId', l: 'אב', t: 'select', o: opts(others.filter(x => x.sex === 'זכר'), 'לא ידוע') }],
    [{ k: 'status', l: 'מצב', t: 'select', o: STATUS }, { k: 'exitDate', l: 'תאריך יציאה', t: 'date' }],
    { k: 'salePrice', l: 'מחיר מכירה ₪', t: 'number', hint: 'רק אם נמכר' },
    { k: 'notes', l: 'הערות', t: 'textarea' },
  ], s, { canDelete: !!id });
  if (!v) return;
  if (v === 'delete') {
    del('sheep', id);
    for (const k of DB.sheep) { if (k.damId === id) k.damId = ''; if (k.sireId === id) k.sireId = ''; }
    DB.breed = DB.breed.filter(b => b.eweId !== id); DB.lamb = DB.lamb.filter(l => l.eweId !== id);
    DB.health = DB.health.filter(h => h.sheepId !== id); save();
    location.hash = '#herd'; return toast(t('נמחק'));
  }
  if (DB.sheep.some(x => x.id !== id && String(x.tag) === v.tag && (x.status || 'פעיל') === 'פעיל'))
    if (!confirm(t('כבר יש בעדר כבשה עם תג {n}. לשמור בכל זאת?', { n: v.tag }))) return;
  const rec = { ...s, ...v, id: id || uid() };
  if (rec.status !== 'פעיל' && !rec.exitDate) rec.exitDate = today();
  put('sheep', rec);
  toast(t('נשמר'));
  if (!id) location.hash = '#sheep/' + rec.id; else rerender();
}

async function editWeight(id, i) {
  const s = sheep(id), old = i != null ? s.weights[i] : null;
  const v = await form(t('משקל · {n}', { n: label(s) }), [[{ k: 'kg', l: 'משקל (ק״ג)', t: 'number', req: true }, { k: 'date', l: 'תאריך', t: 'date', req: true, def: today() }]],
    old || {}, { canDelete: !!old });
  if (!v) return;
  s.weights = s.weights || [];
  if (v === 'delete') s.weights.splice(i, 1);
  else if (old) s.weights[i] = { date: v.date, kg: +v.kg };
  else s.weights.push({ date: v.date, kg: +v.kg });
  put('sheep', s); rerender();
}

async function editBreed(id, eweId) {
  const b = DB.breed.find(x => x.id === id) || { eweId, date: today() };
  const ewes = active().filter(s => s.sex === 'נקבה' || s.id === b.eweId).sort(byTag);
  const rams = DB.sheep.filter(s => s.sex === 'זכר' && ((s.status || 'פעיל') === 'פעיל' || s.id === b.ramId)).sort(byTag);
  if (!ewes.length) return toast(t('קודם צריך להוסיף כבשות לעדר'));
  const v = await form(id ? t('עריכת הזרעה') : t('הזרעה חדשה'), [
    { k: 'eweId', l: 'כבשה', t: 'select', o: opts(ewes), req: true },
    { k: 'ramId', l: 'איל', t: 'select', o: opts(rams, 'לא ידוע / מחוץ לעדר') },
    [{ k: 'date', l: 'תאריך', t: 'date', req: true }, { k: 'method', l: 'שיטה', t: 'select', o: BREED_METHOD }],
    { k: 'notes', l: 'הערות', t: 'textarea' },
  ], b, { canDelete: !!id });
  if (!v) return;
  if (v === 'delete') { del('breed', id); return rerender(); }
  put('breed', { ...b, ...v, id: id || uid() });
  toast(t('נשמר. המלטה צפויה ב-{n}', { n: fmt(addDays(v.date, GESTATION)) })); rerender();
}

async function editLamb(id, eweId) {
  const l = DB.lamb.find(x => x.id === id) || { eweId, date: today(), born: 1, alive: 1 };
  const ewes = DB.sheep.filter(s => s.sex === 'נקבה' && ((s.status || 'פעיל') === 'פעיל' || s.id === l.eweId)).sort(byTag);
  if (!ewes.length) return toast(t('קודם צריך להוסיף כבשות לעדר'));
  const fields = [
    { k: 'eweId', l: 'כבשה', t: 'select', o: opts(ewes), req: true },
    [{ k: 'date', l: 'תאריך המלטה', t: 'date', req: true }, { k: 'born', l: 'כמה נולדו', t: 'number', req: true }],
    [{ k: 'alive', l: 'מתוכם חיים', t: 'number', req: true }, { k: 'ease', l: 'מהלך', t: 'select', o: [['רגילה', 'רגילה'], ['עזרה', 'נדרשה עזרה'], ['וטרינר', 'וטרינר']] }],
  ];
  if (!id) fields.push([{ k: 'maleTags', l: 'תגים לזכרים', hint: 'מופרדים בפסיק. ייפתח כרטיס לכל טלה' }, { k: 'femTags', l: 'תגים לנקבות', hint: 'מופרדים בפסיק' }]);
  fields.push({ k: 'notes', l: 'הערות', t: 'textarea' });
  const v = await form(id ? t('עריכת המלטה') : t('המלטה חדשה'), fields, l, { canDelete: !!id });
  if (!v) return;
  if (v === 'delete') { del('lamb', id); return rerender(); }
  const { maleTags = '', femTags = '', ...rest } = v;
  const rec = { ...l, ...rest, born: +v.born, alive: +v.alive, id: id || uid() };
  const sire = DB.breed.filter(b => b.eweId === rec.eweId && b.date <= rec.date).sort(byDateDesc)[0]?.ramId || '';
  const ewe = sheep(rec.eweId);
  const split = t => t.split(/[,،\s]+/).map(x => x.trim()).filter(Boolean);
  const made = [];
  for (const [tags, sex] of [[maleTags, 'זכר'], [femTags, 'נקבה']])
    for (const tag of split(tags)) {
      const k = { id: uid(), tag, sex, born: rec.date, damId: rec.eweId, sireId: sire, breed: ewe?.breed || '', source: 'נולד בעדר', status: 'פעיל', weights: [] };
      DB.sheep.push(k); made.push(k.id);
    }
  rec.lambIds = [...(rec.lambIds || []), ...made];
  put('lamb', rec);
  toast(made.length ? t('נשמר, ונפתחו {n} כרטיסים לטלאים', { n: made.length }) : t('נשמר')); rerender();
}

async function editHealth(id, sheepId) {
  const h = DB.health.find(x => x.id === id) || { sheepId: sheepId || '', date: today() };
  const prods = [...new Set(DB.health.map(x => x.product).filter(Boolean))];
  const v = await form(id ? t('עריכת טיפול') : t('טיפול חדש'), [
    { k: 'sheepId', l: 'למי', t: 'select', o: opts(DB.sheep.filter(s => (s.status || 'פעיל') === 'פעיל' || s.id === h.sheepId).sort(byTag), 'כל העדר') },
    [{ k: 'kind', l: 'סוג', t: 'select', o: TREAT.map(x => [x, x]) }, { k: 'date', l: 'תאריך', t: 'date', req: true }],
    [{ k: 'product', l: 'תכשיר / מה נעשה', list: prods }, { k: 'dose', l: 'מינון' }],
    [{ k: 'nextDue', l: 'מועד חוזר', t: 'date', hint: 'תזכורת במסך הבית' }, { k: 'cost', l: 'עלות ₪', t: 'number' }],
    { k: 'notes', l: 'הערות', t: 'textarea' },
  ], h, { canDelete: !!id });
  if (!v) return;
  if (v === 'delete') { del('health', id); return rerender(); }
  put('health', { ...h, ...v, id: id || uid() });
  toast(t('נשמר')); rerender();
}

async function editCost(id) {
  const c = DB.costs.find(x => x.id === id) || { date: today(), cat: 'מזון', unit: t('ק״ג') };
  const items = [...new Set(DB.costs.map(x => x.item).filter(Boolean))];
  const v = await form(id ? t('עריכת הוצאה') : t('הוצאה חדשה'), [
    [{ k: 'cat', l: 'סוג', t: 'select', o: COST_CAT.map(x => [x, x]) }, { k: 'date', l: 'תאריך', t: 'date', req: true }],
    { k: 'item', l: 'מה נקנה', list: items, hint: 'למשל: חציר, תערובת, שעורה' },
    [{ k: 'qty', l: 'כמות', t: 'number' }, { k: 'unit', l: 'יחידה', list: ['ק״ג', 'טון', 'חבילה', 'שק', 'יחידה'] }],
    { k: 'amount', l: 'סכום ₪', t: 'number', req: true },
    { k: 'notes', l: 'הערות', t: 'textarea' },
  ], c, { canDelete: !!id });
  if (!v) return;
  if (v === 'delete') { del('costs', id); return rerender(); }
  put('costs', { ...c, ...v, id: id || uid() });
  toast(t('נשמר')); rerender();
}

// ---------- גיבוי
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function exportBackup() {
  DB.backupAt = new Date().toISOString(); save();
  const name = `${t('גיבוי-עדר')}-${today()}.json`, text = JSON.stringify(DB, null, 1);
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return rerender(); } catch (e) { if (e.name === 'AbortError') return; }
  }
  download(name, text, 'application/json');
  toast(t('הגיבוי נשמר בהורדות')); rerender();
}
function importBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.sheep)) throw 0;
      if (!confirm(t('בקובץ {a} כבשים. השחזור יחליף את כל מה שיש עכשיו בטלפון ({b} כבשים). להמשיך?', { a: d.sheep.length, b: DB.sheep.length }))) return;
      DB = Object.assign(empty(), d); save(); toast(t('שוחזר מהגיבוי')); location.hash = '#home'; route();
    } catch (e) { toast(t('הקובץ לא נראה כמו גיבוי של העדר')); }
  };
  r.readAsText(file);
}
// ---------- אקסל: כל הנתונים בקובץ אחד, גיליון לכל נושא. אותו קובץ משמש גם לשחזור בטלפון חדש.
// כבשים מופיעות בשאר הגיליונות לפי מספר התג. עמודות "מזהה" שומרות על הקשרים גם כשיש שני תגים זהים.
const D = 'date', N = 'num';
const XL = {
  sheep: { name: 'כבשים', cols: [
    ['tag', 'תג'], ['name', 'שם'], ['sex', 'מין'], ['breed', 'גזע'], ['born', 'תאריך לידה', D, ['נולד']], ['source', 'מקור'],
    ['buyDate', 'תאריך קנייה', D], ['buyPrice', 'מחיר קנייה', N], ['dam', 'אם'], ['sire', 'אב'], ['status', 'מצב'],
    ['exitDate', 'תאריך יציאה', D], ['salePrice', 'מחיר מכירה', N], ['notes', 'הערות'],
    ['id', 'מזהה'], ['damId', 'מזהה אם'], ['sireId', 'מזהה אב']] },
  weights: { name: 'משקלים', cols: [['sheep', 'תג'], ['date', 'תאריך', D], ['kg', 'משקל ק"ג', N, ['משקל']], ['sheepId', 'מזהה כבשה']] },
  breed: { name: 'הזרעות', cols: [['ewe', 'כבשה'], ['ram', 'איל'], ['date', 'תאריך', D], ['method', 'שיטה'], ['due', 'צפי המלטה', D], ['notes', 'הערות'],
    ['id', 'מזהה'], ['eweId', 'מזהה כבשה'], ['ramId', 'מזהה איל']] },
  lamb: { name: 'המלטות', cols: [['ewe', 'כבשה'], ['date', 'תאריך', D], ['born', 'נולדו', N], ['alive', 'חיים', N], ['ease', 'מהלך'], ['lambs', 'תגי טלאים'], ['notes', 'הערות'],
    ['id', 'מזהה'], ['eweId', 'מזהה כבשה'], ['lambIds', 'מזהי טלאים']] },
  health: { name: 'טיפולים', cols: [['sheep', 'למי'], ['kind', 'סוג'], ['date', 'תאריך', D], ['product', 'תכשיר'], ['dose', 'מינון'], ['nextDue', 'מועד חוזר', D],
    ['cost', 'עלות', N], ['notes', 'הערות'], ['id', 'מזהה'], ['sheepId', 'מזהה כבשה']] },
  costs: { name: 'הוצאות', cols: [['cat', 'סוג'], ['date', 'תאריך', D], ['item', 'מה נקנה'], ['qty', 'כמות', N], ['unit', 'יחידה'], ['amount', 'סכום', N], ['notes', 'הערות'], ['id', 'מזהה']] },
};
const ALL_HERD = 'כל העדר';

function exportExcel() {
  const tagOf = id => sheep(id)?.tag ?? '';
  const ENUM = new Set(['sex', 'status', 'source', 'method', 'ease', 'kind', 'cat', 'unit', 'sheep']);
  const cell = (v, ty) => v === '' || v == null ? '' : ty === D ? (/^\d{4}-\d\d-\d\d/.test(v) ? { date: String(v).slice(0, 10) } : String(v))
    : ty === N ? (isFinite(+v) && String(v).trim() !== '' ? +v : String(v)) : /^\d+$/.test(String(v)) && String(v).length < 15 && !/^0\d/.test(String(v)) ? +v : String(v);
  const sheet = (key, recs) => ({ name: t(XL[key].name), rows: [XL[key].cols.map(c => t(c[1])), ...recs.map(r => XL[key].cols.map(([k, , ty]) => k === 'id' || k.endsWith('Id') || k === 'lambIds' ? String(r[k] ?? '')
    : cell(ENUM.has(k) && typeof r[k] === 'string' ? t(r[k]) : r[k], ty)))] });
  const ss = DB.sheep.slice().sort(byTag);
  const wb = [
    sheet('sheep', ss.map(s => ({ ...s, dam: tagOf(s.damId), sire: tagOf(s.sireId), status: s.status || 'פעיל' }))),
    sheet('weights', ss.flatMap(s => (s.weights || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(w => ({ ...w, sheep: s.tag, sheepId: s.id })))),
    sheet('breed', DB.breed.slice().sort(byDateDesc).map(b => ({ ...b, ewe: tagOf(b.eweId), ram: tagOf(b.ramId), due: b.date ? addDays(b.date, GESTATION) : '' }))),
    sheet('lamb', DB.lamb.slice().sort(byDateDesc).map(l => ({ ...l, ewe: tagOf(l.eweId), lambs: (l.lambIds || []).map(tagOf).filter(x => x !== '').join(', '), lambIds: (l.lambIds || []).join(',') }))),
    sheet('health', DB.health.slice().sort(byDateDesc).map(h => ({ ...h, sheep: h.sheepId ? tagOf(h.sheepId) : ALL_HERD }))),
    sheet('costs', DB.costs.slice().sort(byDateDesc)),
  ];
  DB.backupAt = new Date().toISOString(); save();
  const url = URL.createObjectURL(XLSX_MINI.write(wb));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${t('העדר')}-${today()}.xlsx` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(t('קובץ האקסל נשמר בהורדות')); rerender();
}

// ---------- שחזור מאקסל (גם מקובץ שנערך ידנית, או מרשימת כבשים פשוטה עם עמודת "תג")
const normHead = h => String(h ?? '').replace(/[₪"'״׳()*:]/g, '').replace(/\s+/g, ' ').trim();
function toDate(v) {
  if (v === '' || v == null) return '';
  if (v.date) return v.date;
  if (typeof v === 'number') return v > 20000 && v < 80000 ? XLSX_MINI.fromSerial(v) : '';
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? (+m[3] > 50 ? '19' : '20') + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return '';
}
const toNum = v => { if (v === '' || v == null) return ''; const n = typeof v === 'number' ? v : +String(v).replace(/[^\d.\-]/g, ''); return isFinite(n) && String(v).trim() !== '' ? n : ''; };
const toText = v => v === '' || v == null ? '' : v.date ? v.date : String(v).trim();

// גיליון -> רשימת רשומות לפי העמודות שהוגדרו. מחזיר null אם הכותרות לא מתאימות.
const ENUM_IN = new Set(['sex', 'status', 'source', 'method', 'ease', 'kind', 'cat', 'unit', 'sheep']);
function parseSheet(key, rows) {
  const cols = XL[key].cols;
  const names = (l, al = []) => [l, ...al].flatMap(x => [x, AR[x]]).filter(x => typeof x === 'string').map(normHead);
  const hi = rows.slice(0, 5).findIndex(r => r.some(c => cols.some(([, l, , al]) => names(l, al).includes(normHead(c)))));
  if (hi < 0) return null;
  const head = rows[hi].map(normHead), map = [];
  for (const [k, l, ty, al] of cols) {
    const i = names(l, al).map(x => head.indexOf(x)).find(i => i >= 0);
    if (i != null) map.push([k, ty, i]);
  }
  return rows.slice(hi + 1).map(r => {
    const o = {};
    for (const [k, ty, i] of map) o[k] = ty === D ? toDate(r[i]) : ty === N ? toNum(r[i]) : ENUM_IN.has(k) ? fromAr(toText(r[i])) : toText(r[i]);
    return o;
  }).filter(o => Object.values(o).some(v => v !== ''));
}

function workbookToDb(sheets) {
  const find = key => sheets.find(s => [XL[key].name, AR[XL[key].name]].map(normHead).includes(normHead(s.name)));
  // קובץ בלי שמות גיליונות מוכרים (CSV, או רשימה פשוטה): הגיליון הראשון שיש בו עמודת "תג" הוא רשימת הכבשים
  const sheepSheet = find('sheep') || sheets.find(s => s.rows.slice(0, 5).some(r => r.some(c => ['תג', AR['תג']].map(normHead).includes(normHead(c)))));
  const sheepRows = sheepSheet && parseSheet('sheep', sheepSheet.rows);
  if (!sheepRows || !sheepRows.length) return null;
  const d = empty(), ids = new Set();
  const STATUS_IN = Object.fromEntries(STATUS.flatMap(([v, l]) => [[v, v], [l, v]]));
  for (const r of sheepRows) {
    if (r.tag === '') continue;
    const id = r.id && !ids.has(r.id) ? r.id : uid(); ids.add(id);
    const sex = /זכר|איל|טלה$|^ז$|^m|ذكر|كبش/i.test(r.sex) ? 'זכר' : 'נקבה';
    const rec = { id, tag: r.tag, name: r.name || '', sex, breed: r.breed || '', born: r.born || '', source: r.source || (r.buyDate || r.buyPrice ? 'נקנה' : 'נולד בעדר'),
      buyDate: r.buyDate || '', buyPrice: r.buyPrice === '' || r.buyPrice == null ? '' : String(r.buyPrice), status: STATUS_IN[r.status] || 'פעיל', exitDate: r.exitDate || '',
      salePrice: r.salePrice === '' || r.salePrice == null ? '' : String(r.salePrice), notes: r.notes || '', weights: [], _dam: r.dam, _sire: r.sire, damId: r.damId || '', sireId: r.sireId || '' };
    if (rec.status !== 'פעיל' && !rec.exitDate) rec.exitDate = today();
    d.sheep.push(rec);
  }
  // מציאת כבשה: קודם לפי מזהה, אחר כך לפי תג (עדיפות למי שעדיין בעדר)
  const byId = new Map(d.sheep.map(s => [s.id, s]));
  const ref = (id, tag) => {
    if (id && byId.has(id)) return id;
    if (tag === '' || tag == null || tag === ALL_HERD) return '';
    const hits = d.sheep.filter(s => String(s.tag) === String(tag));
    return (hits.find(s => s.status === 'פעיל') || hits[0])?.id || '';
  };
  for (const s of d.sheep) {
    s.damId = ref(s.damId, s._dam); s.sireId = ref(s.sireId, s._sire);
    if (s.damId === s.id) s.damId = ''; if (s.sireId === s.id) s.sireId = '';
    delete s._dam; delete s._sire;
  }
  const rows = key => { const sh = find(key); return sh ? parseSheet(key, sh.rows) || [] : []; };
  for (const w of rows('weights')) {
    const s = byId.get(ref(w.sheepId, w.sheep));
    if (s && w.kg !== '') s.weights.push({ date: w.date || today(), kg: +w.kg });
  }
  for (const b of rows('breed')) {
    const eweId = ref(b.eweId, b.ewe);
    if (!eweId || !b.date) continue;
    d.breed.push({ id: b.id || uid(), eweId, ramId: ref(b.ramId, b.ram), date: b.date, method: b.method || 'טבעי', notes: b.notes || '' });
  }
  for (const l of rows('lamb')) {
    const eweId = ref(l.eweId, l.ewe);
    if (!eweId || !l.date) continue;
    const lambIds = String(l.lambIds || '').split(',').map(x => x.trim()).filter(x => byId.has(x));
    if (!lambIds.length && l.lambs) for (const t of String(l.lambs).split(/[,،\s]+/).filter(Boolean)) { const k = ref('', t); if (k) lambIds.push(k); }
    d.lamb.push({ id: l.id || uid(), eweId, date: l.date, born: +l.born || 0, alive: l.alive === '' ? +l.born || 0 : +l.alive, ease: l.ease || 'רגילה', notes: l.notes || '', lambIds });
  }
  for (const h of rows('health')) {
    if (!h.date) continue;
    d.health.push({ id: h.id || uid(), sheepId: ref(h.sheepId, h.sheep), kind: TREAT.includes(h.kind) ? h.kind : (h.kind ? 'אחר' : 'טיפול'),
      date: h.date, product: h.product || (h.kind && !TREAT.includes(h.kind) ? h.kind : ''), dose: h.dose || '', nextDue: h.nextDue || '',
      cost: h.cost === '' || h.cost == null ? '' : String(h.cost), notes: h.notes || '' });
  }
  for (const c of rows('costs')) {
    if (c.amount === '' || c.amount == null) continue;
    d.costs.push({ id: c.id || uid(), cat: COST_CAT.includes(c.cat) ? c.cat : 'אחר', date: c.date || today(), item: c.item || (COST_CAT.includes(c.cat) ? '' : c.cat || ''),
      qty: c.qty === '' || c.qty == null ? '' : String(c.qty), unit: c.unit || '', amount: String(c.amount), notes: c.notes || '' });
  }
  return d;
}

async function importExcel(file) {
  let d;
  try {
    const sheets = /\.csv$|\.txt$/i.test(file.name) || /csv|text\/plain/.test(file.type)
      ? XLSX_MINI.readCsv(await file.text())
      : await XLSX_MINI.read(await file.arrayBuffer());
    d = workbookToDb(sheets);
  } catch (e) {
    return toast(t(/\.xls$/i.test(file.name) ? 'זה קובץ אקסל ישן (xls). צריך לשמור אותו באקסל בתור xlsx ולנסות שוב' : 'לא הצלחתי לקרוא את הקובץ'));
  }
  if (!d) return toast(t('לא נמצאה בקובץ רשימת כבשים (צריכה להיות עמודה בשם "תג")'));
  const what = t('{a} כבשים · {b} הזרעות · {c} המלטות · {d} טיפולים · {e} הוצאות', { a: d.sheep.length, b: d.breed.length, c: d.lamb.length, d: d.health.length, e: d.costs.length });
  const has = DB.sheep.length + DB.breed.length + DB.lamb.length + DB.health.length + DB.costs.length;
  if (!confirm(`${t('בקובץ: {n}.', { n: what })}\n\n${has ? t('השחזור יחליף את כל מה שיש עכשיו בטלפון ({n} כבשים). להמשיך?', { n: DB.sheep.length }) : t('לשחזר לטלפון הזה?')}`)) return;
  d.backupAt = DB.backupAt;
  DB = d; save(); toast(t('הנתונים שוחזרו מהאקסל')); location.hash = '#home'; route();
}
function importFile(file) {
  if (/\.json$/i.test(file.name) || file.type === 'application/json') return importBackup(file);
  importExcel(file);
}
async function moreMenu() {
  const last = DB.backupAt ? fmt(DB.backupAt.slice(0, 10)) : t('אף פעם');
  const frm = $('dlg-form');
  frm.innerHTML = `<div class="dlg-h">${t('גיבוי ונתונים')}</div><div class="dlg-b">
    <div class="fld"><label>${t('שפה')} · Language</label><div class="chips" style="margin:0">
      ${[['he', 'עברית'], ['ar', 'العربية']].map(([l, n]) => `<button class="chip ${l === LANG ? 'on' : ''}" value="lang-${l}" lang="${l}">${n}</button>`).join('')}</div></div>
    <p style="margin:0">${t('כל הנתונים שמורים רק בטלפון הזה. גיבוי אחרון:')} <b>${last}</b>.</p>
    <button class="btn go" value="export">${t('💾 שמירת גיבוי לקובץ')}</button>
    <button class="btn" value="xlsx">${t('📊 ייצוא כל הנתונים לאקסל')}</button>
    <button class="btn" value="import">${t('📂 שחזור מגיבוי או מאקסל')}</button>
    <p class="sub" style="margin:0;color:var(--mute)">${t('עוברים לטלפון חדש? שומרים כאן גיבוי או אקסל, ובטלפון החדש בוחרים "שחזור" ואת הקובץ.')}</p>
    <p class="sub" style="margin:0;color:var(--mute)">${t('{a} כבשים · {b} הזרעות · {c} המלטות · {d} טיפולים · {e} הוצאות', { a: DB.sheep.length, b: DB.breed.length, c: DB.lamb.length, d: DB.health.length, e: DB.costs.length })}</p>
    <p class="sub" style="margin:0;color:var(--mute)">${t('האפליקציה שולחת למפתח הודעה אנונימית כשהיא נפתחת, בלי נתוני העדר.')}</p>
    ${mbCredit()}
    </div><div class="dlg-f"><button class="btn" value="cancel">${t('סגירה')}</button></div>`;
  $('dlg').returnValue = ''; $('dlg').showModal();
  $('dlg').addEventListener('close', () => {
    const r = $('dlg').returnValue;
    if (r === 'export') exportBackup();
    else if (r === 'import') $('import-file').click();
    else if (r === 'xlsx') exportExcel();
    else if (r.startsWith('lang-')) { setLang(r.slice(5)); moreMenu(); }
  }, { once: true });
}

// ---------- שפה: מחליף את הטקסטים הקבועים בדף ומצייר מחדש את המסך
function setLang(l) {
  LANG = l;
  try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* חסום */ }
  applyLang(); rerender();
}
function applyLang() {
  document.documentElement.lang = LANG;
  document.title = t('ניהול העדר');
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  $('more-btn').setAttribute('aria-label', t('גיבוי והגדרות'));
  document.querySelector('.logo')?.setAttribute('aria-label', t('העדר שלי'));
}

let toastT;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3000); }

// ---------- אירועים
document.addEventListener('click', ev => {
  const f = ev.target.closest('[data-filter]');
  if (f) { herdFilter = f.dataset.filter; return route(); }
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const id = b.dataset.id, cur = location.hash.startsWith('#sheep/') ? location.hash.slice(7) : '';
  ({
    'new-sheep': () => editSheep(null, { sex: 'נקבה', source: 'נולד בעדר', status: 'פעיל' }),
    'edit-sheep': () => editSheep(id),
    'weight': () => editWeight(id, b.dataset.i != null ? +b.dataset.i : null),
    'new-breed': () => editBreed(null, id || cur),
    'edit-breed': () => editBreed(id),
    'new-lamb': () => editLamb(null, id || cur),
    'edit-lamb': () => editLamb(id),
    'new-health': () => editHealth(null, id || cur),
    'edit-health': () => editHealth(id),
    'new-cost': () => editCost(null),
    'edit-cost': () => editCost(id),
    'export': exportBackup,
  })[b.dataset.act]?.();
});
document.addEventListener('input', ev => {
  if (ev.target.id !== 'q') return;
  herdQuery = ev.target.value;
  $('herd-list').outerHTML = new DOMParser().parseFromString(herd(), 'text/html').getElementById('herd-list').outerHTML;
});
$('more-btn').addEventListener('click', moreMenu);
$('import-file').addEventListener('change', ev => { if (ev.target.files[0]) importFile(ev.target.files[0]); ev.target.value = ''; });
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
addEventListener('storage', ev => { if (ev.key === KEY) { DB = load(); rerender(); } });

applyLang();
route();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
