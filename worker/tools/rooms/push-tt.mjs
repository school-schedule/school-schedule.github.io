// Обновить расписание школы на сервере (KV tt) свежими уроками из teacher/classes/*.json (их собирает build.py).
// Меняются только уроки и список классов; нормы часов, часы учителей, ограничения, роли и отметки остаются.
// Прошлая версия сохраняется: Skedy Admin → «Прошлые версии» → «Восстановить».
// ВНИМАНИЕ: уроки, исправленные вручную в Skedy Admin, заменятся уроками из שחף.
// Запуск из корня репозитория (код редактора — в переменной CODE):
//   read -s "CODE?Код: "; export CODE
//   node worker/tools/rooms/push-tt.mjs          — только показать, что изменится
//   node worker/tools/rooms/push-tt.mjs --save   — сохранить на сервер
import { readFileSync } from 'node:fs';

const API = /"(https:[^"]+)"/.exec(readFileSync('config.js', 'utf8'))[1];
const rd = (f) => JSON.parse(readFileSync('teacher/classes/' + f + '.json', 'utf8'));
const idx = rd('index'), cls = idx.classes, S = [], R = [], T = [], by = new Map();
const ix = (l, v) => { let i = l.indexOf(v); if (i < 0) i = l.push(v) - 1; return i; };
for (const c of cls) {
  const j = rd(c.k);
  for (const [d, p, s, r, t] of j.l) {
    const v = [d, p, j.s[s] || '', j.r[r] || '', j.t[t] || ''], key = JSON.stringify(v);
    if (!by.has(key)) by.set(key, [d, p, ix(S, v[2]), ix(R, v[3]), ix(T, v[4]), []]);
    by.get(key)[5].push(c.k);
  }
}
const l = [...by.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const res = await fetch(API + '/tt', { cache: 'no-store' });
if (!res.ok) { console.error('Не удалось прочитать расписание с сервера:', res.status); process.exit(1); }
const old = await res.json();
const keys = (o) => new Set(o.l.map((x) => JSON.stringify([x[0], x[1], o.s[x[2]], o.r[x[3]], o.t[x[4]], [...x[5]].sort()])));
const tt = { cls, s: S, r: R, t: T, l, ok: old.ok || [], q: old.q || [], th: old.th || {}, co: old.co || [], ro: old.ro || [] };
const A = keys(old), B = keys(tt);
console.log('Файлы от', idx.updated + ', на сервере от', String(old.updatedAt).slice(0, 10));
console.log('Уроков:', old.l.length, '→', l.length, '| убрать:', [...A].filter((x) => !B.has(x)).length, '| добавить:', [...B].filter((x) => !A.has(x)).length);
console.log('Остаются: норм часов', tt.q.length + ', часов учителей', Object.keys(tt.th).length + ', ограничений', tt.co.length + ', ролей', tt.ro.length);
if (l.length < old.l.length * 0.8) { console.error('Новых уроков подозрительно мало — не сохраняю.'); process.exit(1); }
if (!process.argv.includes('--save')) { console.log('Ничего не сохранено. Сохранить: добавь --save'); process.exit(0); }
if (!process.env.CODE) { console.error('Нет кода редактора: read -s "CODE?Код: "; export CODE'); process.exit(1); }
const r = await fetch(API + '/tt', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Editor-Code': encodeURIComponent(process.env.CODE) }, body: JSON.stringify({ tt, base: old.updatedAt }) });
const j = await r.json().catch(() => ({}));
if (r.ok) console.log('Готово. Уроков на сервере:', j.lessons);
else { console.error('Не сохранено:', r.status, j.error || '', r.status === 401 ? '(неверный код)' : r.status === 409 ? '(кто-то сохранил раньше — запусти ещё раз)' : ''); process.exit(1); }
