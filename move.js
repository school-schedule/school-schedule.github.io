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
    if (standalone || /[?&]stay\b/.test(location.search)) return;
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
      var pay = encodeURIComponent(JSON.stringify({ v: 1, d: d, h: location.hash.slice(1) }));
      if (pay.length > MAX) return;
      location.replace('https://' + NEW + location.pathname + location.search + '#mig=' + pay);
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
      try { if (ls.getItem(key) === null) ls.setItem(key, o.d[key]); } catch (e) {}
    }
  }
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
