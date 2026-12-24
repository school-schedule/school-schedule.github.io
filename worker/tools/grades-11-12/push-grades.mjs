// Добавить י״א и י״ב в общее расписание Skedy на сервере (GET/POST /data) из new.json рядом со скриптом.
// Повторный запуск обновляет их: уроки, которые не поменялись, сохраняют id (и свои отмены и контрольные).
// Уроки, группы и изменения י׳ не меняются; у общих групп י׳ в exceptClasses добавляются классы י״א/י״ב.
// Прошлая версия сохраняется: редактор Skedy → «Настройки» → резервные копии.
// Запуск из корня репозитория:
//   node worker/tools/grades-11-12/push-grades.mjs          — только показать
//   CODE=… node worker/tools/grades-11-12/push-grades.mjs --save
import { readFileSync, writeFileSync } from 'node:fs';

const API = process.env.API || /"(https:[^"]+)"/.exec(readFileSync('config.js', 'utf8'))[1];
const N = JSON.parse(readFileSync(new URL('./new.json', import.meta.url), 'utf8'));
const stop = (t) => { console.error(t); process.exit(1); };
const info = await (await fetch(API + '/', { cache: 'no-store' })).json();
if (!info.grades) stop('Сервер ещё старый: сначала нужно обновить Worker. Ничего не изменено.');
const res = await fetch(API + '/data', { cache: 'no-store' });
if (!res.ok) stop('Не удалось прочитать данные: ' + res.status);
const st = await res.json(), base = st.updatedAt;

const newC = new Set(N.exceptOld), isNew = (id) => /^(c|g|cat|L)1[12]_/.test(id);
const before = { classes: st.classes.length, lessons: st.lessons.length, changes: st.changes.length };
const oldL = st.lessons.filter((l) => isNew(l.id));
const ten = st.lessons.length - oldL.length;
st.classes = st.classes.filter((c) => !newC.has(c.id)).concat(N.add.classes);
const nSub = new Set(N.add.subjects.map((x) => x.id)), nGr = new Set(N.add.groups.map((x) => x.id));
// обычные предметы: такой же id уже мог занять предмет י׳ — тогда берём предмет с тем же названием или новый id
const subMap = {};
const keepSub = st.subjects.filter((x) => !/^cat1[12]_/.test(x.id));
const addSub = [];
for (const x of N.add.subjects) {
  if (/^cat1[12]_/.test(x.id)) { addSub.push(x); continue; }
  const same = keepSub.find((y) => y.he === x.he && !y.id.startsWith('cat'));
  if (same) { subMap[x.id] = same.id; continue; }
  if (keepSub.some((y) => y.id === x.id)) { subMap[x.id] = x.id + '_n'; addSub.push({ ...x, id: x.id + '_n' }); } else addSub.push(x);
}
st.subjects = keepSub.concat(addSub);
// id урока: тот же, если совпали день, урок, предмет, кому и учитель
const key = (l) => [l.day, l.period, l.subjectId, l.aud.type, l.aud.id, l.teacher].join('|');
const was = new Map(oldL.map((l) => [key(l), l.id])), used = new Set(was.values());
let k = 0;
const lessons = N.add.lessons.map((l) => {
  l = { ...l, subjectId: subMap[l.subjectId] || l.subjectId };
  let id = was.get(key(l));
  if (id) was.delete(key(l));
  else { id = l.id; while (used.has(id)) id = l.id.split('_')[0] + '_' + (5000 + k++); }
  used.add(id);
  return { ...l, id };
});
st.groups = st.groups.filter((g) => !isNew(g.id) && !nGr.has(g.id));
for (const g of st.groups) if (!g.classId) g.exceptClasses = [...new Set([...(g.exceptClasses || []), ...newC])];
st.groups = st.groups.concat(N.add.groups);
st.lessons = st.lessons.filter((l) => !isNew(l.id)).concat(lessons);
const L = new Set(st.lessons.map((l) => l.id));
st.changes = st.changes.filter((c) => L.has(c.lessonId) || !isNew(String(c.lessonId)));

// проверка: id не повторяются, ссылки целы, у י׳ ничего не пропало
for (const f of ['classes', 'subjects', 'groups', 'lessons']) if (new Set(st[f].map((x) => x.id)).size !== st[f].length) stop('Повторяются id: ' + f);
const S = new Set(st.subjects.map((x) => x.id)), G = new Set(st.groups.map((x) => x.id)), C = new Set(st.classes.map((x) => x.id));
for (const g of st.groups) if (!S.has(g.subjectId)) stop('Нет предмета у группы ' + g.id);
for (const l of st.lessons) if (!S.has(l.subjectId) || !(l.aud.type === 'class' ? C : G).has(l.aud.id)) stop('Плохая ссылка в уроке ' + l.id);
if (st.lessons.filter((l) => !isNew(l.id)).length !== ten) stop('Поменялось число уроков י׳');

console.log('Классов:', before.classes, '→', st.classes.length, '| уроков:', before.lessons, '→', st.lessons.length, '| изменений:', before.changes, '→', st.changes.length);
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(st));
if (!process.argv.includes('--save')) { console.log('Ничего не сохранено. Сохранить: добавь --save'); process.exit(0); }
if (!process.env.CODE) stop('Нет кода редактора (переменная CODE)');
const r = await fetch(API + '/data', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Editor-Code': encodeURIComponent(process.env.CODE) }, body: JSON.stringify({ state: st, base }) });
const j = await r.json().catch(() => ({}));
if (r.ok) console.log('Готово. Отмены и контрольные י״א/י״ב появятся сами: отмены — за 5–10 минут, контрольные — в течение часа.');
else stop('Не сохранено: ' + r.status + ' ' + (j.error || '') + (r.status === 401 ? ' (неверный код)' : r.status === 409 ? ' (расписание только что поменялось — запусти ещё раз)' : ''));
