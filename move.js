/* Переезд Skedy на skedy.org (12.2026). Подключён первым в <head> всех приложений.
 * Память телефона (localStorage) привязана к адресу сайта, поэтому:
 * — на старом адресе (school-schedule.github.io), в обычной вкладке браузера, собираем память Skedy
 *   (без кэшей данных, подписок на уведомления и кодов редактора) и переходим на тот же путь skedy.org
 *   с #mig=…; установленное приложение (иконка «Домой») пока остаётся на старом адресе;
 * — на skedy.org берём #mig=…, записываем ключи, которых ещё нет, и возвращаем прежний #… (#pal=, #tk= …).
 * Данные идут только в адресе после «#» — на сервер они не попадают. */
(function () {
  var NEW = 'skedy.org', OLD = 'school-schedule.github.io';
  var PRE = /^(sched|skedyT|skedyPa|skedyP|skedyA|skedyMap)\./;
  // кэши данных (скачаются заново), уведомления (подписка у каждого адреса своя), коды редактора
  var SKIP = /^(sched\.(data|ttch|push|pushsig|code|editor)|skedyT\.(data|ttch|tmsg|tt|rooms|who|class|cindex|subj|push|pushsig)|skedyPa\.(data|ttch|push|pushsig)|skedyP\.(data|ttch|push|pushsig)|skedyA\.code)$/;
  var MAX = 60000; // длиннее — не переезжаем (например, большой черновик Skedy Admin): остаёмся на старом адресе
  var ls; try { ls = window.localStorage; } catch (e) { ls = null; }
  var h = location.hostname;
  if (h === OLD) {
    var standalone = false;
    try { standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (e) {}
    if (/[?&]stay\b/.test(location.search)) return;
    // установленное приложение: не перебрасываем, а показываем экран «Skedy переехал» (moveScreen); «Позже» — на 3 дня
    if (standalone) { try { if (Date.now() - (+ls.getItem('skedyMove.later') || 0) < 3 * 864e5) return; } catch (e) {} }
    var d = {};
    try {
      for (var i = 0; ls && i < ls.length; i++) {
        var k = ls.key(i);
        if (PRE.test(k) && !SKIP.test(k)) d[k] = ls.getItem(k);
      }
    } catch (e) {}
    // включённые уведомления: адрес старой подписки (у каждого приложения — своя, по scope) переезжает
    // как <приложение>.oldPush; новый сайт, когда в нём включат уведомления, отпишет старую (skedyOldPushOff) —
    // иначе на телефон приходило бы по два одинаковых уведомления
    var go = function () {
      var base = 'https://' + NEW + location.pathname + location.search;
      var pay = encodeURIComponent(JSON.stringify({ v: 1, d: d, h: location.hash.slice(1) }));
      if (standalone) return moveScreen(pay.length > MAX ? base : base + '#mig=' + pay, d);
      if (pay.length > MAX) return;
      location.replace(base + '#mig=' + pay);
    };
    var on = function (p) { return d[p + '.push'] === 'on' || (ls && ls.getItem(p + '.push') === 'on'); };
    if (!(on('sched') || on('skedyT') || on('skedyPa')) || !navigator.serviceWorker || !navigator.serviceWorker.getRegistrations) return go();
    var done = false, fin = function () { if (!done) { done = true; go(); } };
    setTimeout(fin, 1500);
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      return Promise.all(regs.map(function (r) {
        var p = /\/teacher\/$/.test(r.scope) ? 'skedyT' : /\/parents\/$/.test(r.scope) ? 'skedyPa' : /\/preview\/$/.test(r.scope) ? '' : 'sched';
        if (!p || !on(p) || !r.pushManager) return null;
        return r.pushManager.getSubscription().then(function (sub) { if (sub && sub.endpoint) d[p + '.oldPush'] = sub.endpoint; }, function () {});
      }));
    }).then(fin, fin);
    return;
  }
  var m = /^#mig=(.*)$/.exec(location.hash);
  if (!m) return;
  var o = null;
  try { o = JSON.parse(decodeURIComponent(m[1])); } catch (e) {}
  if (o && o.d && ls) {
    for (var key in o.d) {
      if (!Object.prototype.hasOwnProperty.call(o.d, key) || !PRE.test(key) || SKIP.test(key) || typeof o.d[key] !== 'string') continue;
      if (/^sched\.(streak|ach|opens)$/.test(key)) continue;
      try { if (ls.getItem(key) === null) ls.setItem(key, o.d[key]); } catch (e) {}
    }
  }
  if (o && o.d) { var pj = function (k) { try { return JSON.parse(o.d[k] || 'null'); } catch (e) { return null; } };
    skedyKeepMerge({ s: pj('sched.streak'), a: pj('sched.ach'), o: pj('sched.opens') }); }
  var hh = o && typeof o.h === 'string' && o.h ? '#' + o.h : '';
  try { history.replaceState(history.state, '', location.pathname + location.search + hh); } catch (e) { location.hash = hh; }
})();

/* Новый сайт: уведомления включены и подписка отправлена — старую подписку (со school-schedule.github.io) убираем
 * на сервере (POST /unsubscribe, как при выключении). p — 'sched' | 'skedyT' | 'skedyPa', api — адрес Worker. */
function skedyOldPushOff(p, api) {
  try {
    var k = p + '.oldPush', ep = localStorage.getItem(k);
    if (!ep || !api) return;
    fetch(api + '/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: ep }) })
      .then(function (r) { if (r.ok) localStorage.removeItem(k); }, function () {});
  } catch (e) {}
}

/* Экран «Skedy переехал» в установленном приложении на старом адресе. url — skedy.org с #mig=…, d — память. */
function moveScreen(url, d) {
  var j = function (k) { try { return JSON.parse(d[k] || 'null'); } catch (e) { return null; } };
  var p = /\/teacher\//.test(location.pathname) ? j('skedyT.prefs') : /\/parents\//.test(location.pathname) ? j('skedyPa.prefs') : j('sched.prefs');
  var lang = p && /^(he|en|ru)$/.test(p.lang) ? p.lang : 'he';
  var T = {
    he: { t: 'Skedy עבר לכתובת חדשה', b: 'מעכשיו Skedy נמצא ב־skedy.org. האפליקציה הזו תפסיק להתעדכן בקרוב — כדאי להתקין את החדשה.', go: 'פתיחת skedy.org',
      ios: 'בספארי: שיתוף ← „הוספה למסך הבית”. אחר כך פותחים את Skedy החדש ולוחצים „הדבקת נתונים” – החברים, הקוד והרצף יישארו', iosC: '.', and: 'בכרום: תפריט ⋮ ← „התקנת אפליקציה”.',
      code: 'לא הצליח? קוד ההעברה (רק כיתה וקבוצות)', kids: 'הקודים של הילדים', del: 'אחר כך מוחקים את הסמל הישן — כדי שלא יגיעו שתי התראות.', later: 'אחר כך' },
    en: { t: 'Skedy has moved', b: 'Skedy now lives at skedy.org. This app will stop updating soon — install the new one.', go: 'Open skedy.org',
      ios: 'In Safari: Share → “Add to Home Screen”. Then open the new Skedy and tap “Paste data” — your friends, code and streak stay', iosC: '.', and: 'In Chrome: menu ⋮ → “Install app”.',
      code: 'Didn’t work? Transfer code (class and groups only)', kids: 'Your children’s codes', del: 'Then delete the old icon so notifications don’t come twice.', later: 'Later' },
    ru: { t: 'Skedy переехал', b: 'Теперь Skedy живёт на skedy.org. Это приложение скоро перестанет обновляться — поставь новое.', go: 'Открыть skedy.org',
      ios: 'В Safari: «Поделиться» → «На экран „Домой“». Потом открой новый Skedy и нажми «Вставить данные» — друзья, код и огонёк останутся', iosC: '.', and: 'В Chrome: меню ⋮ → «Установить приложение».',
      code: 'Не получилось? Код переноса (только класс и группы)', kids: 'Коды детей', del: 'Потом удали старую иконку, чтобы уведомления не приходили по два раза.', later: 'Позже' }
  }[lang];
  var e = function (x) { return String(x).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var icon = /\/teacher\//.test(location.pathname) ? '/teacher/icon-192.png' : /\/parents\//.test(location.pathname) ? '/parents/icon-192.png' : '/icon-192.png';
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var codes = [], label = T.code;
  if (/\/parents\//.test(location.pathname)) {
    label = T.kids;
    ((p && p.kids) || []).forEach(function (k) { if (k && k.code && !k.gone) codes.push({ c: k.code, n: k.name }); });
  } else if (!/\/(teacher|admin)\//.test(location.pathname)) {
    var me = j('sched.palMe'); if (me && me.code) codes.push({ c: me.code });
    // огонёк и ачивки — на сервер к коду переноса (POST /pal/keep, 14 дней): у новой иконки iPhone своя память;
    // отправляем при показе экрана — к тому времени config.js уже загружен
    var keep = ios && me && me.code && j('sched.device');
  }
  var sendKeep = function () {
    var api = window.SCHEDULE_API, dev = j('sched.device');
    if (keep && api) try {
      fetch(api + '/pal/keep', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: dev, x: { s: j('sched.streak') || undefined, a: j('sched.ach') || undefined, o: j('sched.opens') || undefined } }) }).catch(function () {});
    } catch (x) {}
  };
  var css = '#skmove{position:fixed;inset:0;z-index:2147483000;background:#171717;color:#fff;font-family:Rubik,system-ui,sans-serif;overflow:auto;' +
    'padding:calc(env(safe-area-inset-top) + 32px) 20px calc(env(safe-area-inset-bottom) + 24px);display:flex;flex-direction:column;align-items:center}' +
    '#skmove .in{max-width:420px;width:100%}#skmove .lg{display:block;width:72px;height:72px;border-radius:18px;margin:0 auto 20px}#skmove h1{font-size:26px;margin:0 0 10px;text-align:center}' +
    '#skmove p{color:#bdbdbd;font-size:16px;line-height:1.45;margin:0 0 16px;text-align:center}' +
    '#skmove .go{display:block;background:#C6FF00;color:#171717;text-decoration:none;font-weight:700;font-size:17px;text-align:center;border-radius:14px;padding:15px;margin:8px 0 20px}' +
    '#skmove .box{background:#242424;border-radius:14px;padding:14px 16px;margin:0 0 12px;font-size:15px;line-height:1.45}' +
    '#skmove .c{font-size:13px;color:#9a9a9a;margin-bottom:4px}#skmove .cv{font-size:24px;font-weight:700;color:#C6FF00;letter-spacing:2px}#skmove .nm{font-size:16px;font-weight:400;color:#bdbdbd;letter-spacing:0;margin-inline-start:8px}' +
    '#skmove .skmv{background:#242424;color:#C6FF00;border:0;border-radius:14px;font:inherit;font-weight:600;font-size:16px;min-height:48px;margin:0 0 12px}#skmove .later{display:block;width:100%;background:none;border:0;color:#9a9a9a;font:inherit;font-size:16px;padding:14px;margin-top:4px;min-height:44px}';
  var h = '<style>' + css + '</style><div class="in"><img class="lg" alt="Skedy" src="' + icon + '"><h1>' + e(T.t) + '</h1><p>' + e(T.b) + '</p>' +
    '<a class="go" href="' + e(url) + '" target="_blank" rel="noopener">' + e(T.go) + '</a>' +
    '<div class="box">' + e(ios ? T.ios + (codes.length ? T.iosC : '.') : T.and) + '</div>' +
    (ios ? skedyMvHtml('copy', lang, /\/teacher\//.test(location.pathname) ? 'skedyT' : /\/parents\//.test(location.pathname) ? 'skedyPa' : 'sched') : '') +
    (ios && codes.length ? '<div class="box"><div class="c">' + e(label) + '</div>' + codes.map(function (c) { return '<div class="cv"><bdi>' + e(c.c) + '</bdi>' + (c.n ? ' <bdi class="nm">' + e(c.n) + '</bdi>' : '') + '</div>'; }).join('') + '</div>' : '') +
    '<div class="box">' + e(T.del) + '</div><button class="later" type="button">' + e(T.later) + '</button></div>';
  var show = function () {
    if (document.getElementById('skmove')) return;
    var el = document.createElement('div'); el.id = 'skmove'; el.dir = lang === 'he' ? 'rtl' : 'ltr'; el.lang = lang; el.innerHTML = h;
    el.querySelector('.later').onclick = function () { try { localStorage.setItem('skedyMove.later', String(Date.now())); } catch (x) {} el.parentNode.removeChild(el); };
    document.body.appendChild(el);
    sendKeep();
  };
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
}

/* Огонёк, ачивки и дни для итогов месяца с прежнего адреса: не затирают, а складываются с тем, что уже есть
 * (огонёк — более длинный, ачивки — все, с более ранней датой, месяц — больше дней). x = {s, a, o}. */
function skedyKeepMerge(x) {
  try {
    if (!x) return;
    var g = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    var put = function (k, v) { localStorage.setItem(k, JSON.stringify(v)); };
    var s = x.s, cur = g('sched.streak');
    if (s && s.last && s.n) {
      if (!cur || !cur.n || s.n > cur.n || (s.n === cur.n && s.last > cur.last)) put('sched.streak', { last: s.last, n: s.n, best: Math.max(s.best || 0, (cur && cur.best) || 0) });
      else if ((s.best || 0) > (cur.best || 0)) { cur.best = s.best; put('sched.streak', cur); }
    }
    if (x.a && typeof x.a === 'object') {
      var a = g('sched.ach') || {}, ch = false;
      for (var k in x.a) if (Object.prototype.hasOwnProperty.call(x.a, k) && (!a[k] || x.a[k] < a[k])) { a[k] = x.a[k]; ch = true; }
      if (ch) put('sched.ach', a);
    }
    if (x.o && typeof x.o === 'object') {
      var op = g('sched.opens') || {}, oc = false;
      for (var m in x.o) if (Object.prototype.hasOwnProperty.call(x.o, m) && x.o[m]) {
        var p = op[m] || { d: 0, b: 0 };
        if ((x.o[m].d || 0) > p.d || (x.o[m].b || 0) > p.b) { op[m] = { d: Math.max(p.d, x.o[m].d || 0), b: Math.max(p.b, x.o[m].b || 0) }; oc = true; }
      }
      if (oc) put('sched.opens', op);
    }
  } catch (e) {}
}

/* Перенос в приложение на экране «Домой» через буфер обмена (iPhone: у иконки своя память, а буфер общий с Safari).
 * Данные не уходят из телефона — поэтому так переносится всё: у родителей дети, имена и секрет устройства (записи
 * на встречи, ответы), у учителя личная ссылка, у учеников язык, друзья, огонёк. Строка «SKEDY1:…» (base64 JSON).
 * skedyMvHtml('copy'|'paste', lang, app) — кнопка; app — 'sched' | 'skedyT' | 'skedyPa' (чью память копировать).
 * Нажатие ловит общий обработчик ниже (data-skmv), приложения ничего не обрабатывают сами. */
try { var skmvCss = document.createElement('style'); skmvCss.textContent = '.skmv{display:block;width:100%;margin-top:10px;white-space:normal;line-height:1.3;padding:10px 16px}.skmv.done{color:#C6FF00}';
  (document.head || document.documentElement).appendChild(skmvCss); } catch (e) {}
var SKMV_SKIP = /^(sched\.(data|ttch|push|pushsig|code|editor|keepDay)|skedyT\.(data|ttch|tmsg|tt|rooms|who|class|cindex|subj|push|pushsig)|skedyPa\.(data|ttch|push|pushsig)|skedyA\.code)$/;
var SKMV_T = {
  he: { copy: '📋 העתקת הנתונים לאפליקציה', copied: '✓ הועתק — עכשיו פותחים את Skedy ממסך הבית ולוחצים „הדבקת נתונים”', paste: '📋 הדבקת נתונים מספארי',
    bad: 'לא נמצאו נתונים. בספארי לוחצים „העתקת הנתונים לאפליקציה” ואז חוזרים לכאן.', ask: 'הדביקו כאן את הנתונים שהועתקו בספארי:' },
  en: { copy: '📋 Copy data for the app', copied: '✓ Copied — now open Skedy from the Home Screen and tap “Paste data”', paste: '📋 Paste data from Safari',
    bad: 'No data found. In Safari tap “Copy data for the app”, then come back here.', ask: 'Paste the data you copied in Safari:' },
  ru: { copy: '📋 Скопировать данные для приложения', copied: '✓ Скопировано — теперь открой Skedy с экрана «Домой» и нажми «Вставить данные»', paste: '📋 Вставить данные из Safari',
    bad: 'Данные не найдены. В Safari нажми «Скопировать данные для приложения» и вернись сюда.', ask: 'Вставь сюда данные, скопированные в Safari:' }
};
function skedyMvHtml(kind, lang, app) {
  var T = SKMV_T[lang] || SKMV_T.he;
  return '<button type="button" class="secondary skmv" data-skmv="' + kind + '" data-app="' + (app || 'sched') + '" data-lang="' + (SKMV_T[lang] ? lang : 'he') + '">' + T[kind] + '</button>';
}
function skedyCopyOut(app) {
  var d = {}, re = new RegExp('^(' + app + '|skedyMap)\\.');
  for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (re.test(k) && !SKMV_SKIP.test(k)) d[k] = localStorage.getItem(k); }
  return 'SKEDY1:' + btoa(unescape(encodeURIComponent(JSON.stringify(d))));
}
function skedyPasteIn(text) {
  var m = /SKEDY1:([A-Za-z0-9+\/=]+)/.exec(text || ''), d = null, n = 0;
  if (m) try { d = JSON.parse(decodeURIComponent(escape(atob(m[1])))); } catch (e) {}
  if (!d || typeof d !== 'object') return 0;
  var pj = function (k) { try { return JSON.parse(d[k] || 'null'); } catch (e) { return null; } };
  for (var k in d) if (Object.prototype.hasOwnProperty.call(d, k) && typeof d[k] === 'string' &&
    /^(sched|skedyT|skedyPa|skedyMap)\./.test(k) && !SKMV_SKIP.test(k)) {
    n++;
    if (/^sched\.(streak|ach|opens)$/.test(k)) continue; // огонёк и ачивки — не меньше, чем уже есть (ниже)
    try { localStorage.setItem(k, d[k]); } catch (e) {}
  }
  skedyKeepMerge({ s: pj('sched.streak'), a: pj('sched.ach'), o: pj('sched.opens') });
  return n;
}
document.addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-skmv]') : null;
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var T = SKMV_T[b.getAttribute('data-lang')] || SKMV_T.he, app = b.getAttribute('data-app') || 'sched';
  if (b.getAttribute('data-skmv') === 'copy') {
    var s = '';
    try { s = skedyCopyOut(app); } catch (e) { return; }
    var ok = function () { b.textContent = T.copied; b.classList.add('done'); };
    var old = function () {
      var ta = document.createElement('textarea'); ta.value = s; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, s.length);
      try { if (document.execCommand('copy')) ok(); } catch (e) {} document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(ok, old); else old();
    return;
  }
  var use = function (text) {
    if (skedyPasteIn(text)) { location.reload(); return; }
    alert(T.bad);
  };
  var ask = function () { var x = prompt(T.ask, ''); if (x) use(x); };
  if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (x) { if (/SKEDY1:/.test(x || '')) use(x); else ask(); }, ask);
  else ask();
}, true);
