import os,json,collections,re
# Пересборка без смены id: gen2.py нумерует предметы и группы заново, и при новом расписании שחף
# номера сдвигаются — у тех, кто уже пользуется пробником, сбросился бы выбор групп.
# remap.py берёт свежий $SH/new.json и возвращает id из прошлой сборки (new.json рядом со скриптом):
#  - обычный предмет — по названию (he);
#  - группа — по названию, учителю и урокам (день, номер урока); если уроки сдвинулись — по названию и учителю;
#    «свободный урок» — по предмету-выбору;
#  - предмет-выбор (cat…) — по тому, к какому прошлому выбору относится больше его групп;
#  - новое — новые id, не совпадающие с прошлыми.
# Пишет $SH/new.json (тот же формат) и печатает, что сопоставлено и что новое.
SH=os.environ.get('SH','/tmp/sh');HERE=os.path.dirname(os.path.abspath(__file__))
O=json.load(open(os.path.join(HERE,'new.json'),encoding='utf-8'))['add']
F=json.load(open(SH+'/new.json',encoding='utf-8'));N=F['add']
def gles(D,gid):return frozenset((l['day'],l['period']) for l in D['lessons'] if l['aud']['type']=='group' and l['aud']['id']==gid)
# 1. обычные предметы — по названию
osub={x['he']:x['id'] for x in O['subjects'] if not x['id'].startswith('cat')}
used={x['id'] for x in O['subjects']}
smap={}
n=max([int(re.sub(r'\D','',x['id']) or 0) for x in O['subjects']+N['subjects'] if x['id'].startswith('s_')]+[0])
for x in N['subjects']:
    if x['id'].startswith('cat'):continue
    if x['he'] in osub:smap[x['id']]=osub[x['he']]
    else:
        n+=1;smap[x['id']]='s_%d'%n
# 2. группы
og=[g for g in O['groups']];ogl={g['id']:gles(O,g['id']) for g in og}
gmap={};left={g['id']:g for g in og}
gr=lambda g:g['id'][:4]  # «g11_» / «g12_» — только своя параллель
def take(pred):
    for g in N['groups']:
        if g['id'] in gmap:continue
        c=[o for o in left.values() if gr(o)==gr(g) and pred(g,o)]
        if len(c)==1:gmap[g['id']]=c[0]['id'];del left[c[0]['id']]
# название без учёта порядка частей «А / Б»
hn=lambda g:' / '.join(sorted(x.strip() for x in (g.get('he') or '').split(' / ')))
key=lambda g:(hn(g),g.get('teacher'),g.get('classId'))
take(lambda g,o:not g.get('free') and not o.get('free') and key(g)==key(o) and gles(N,g['id'])==ogl[o['id']])
# несколько кандидатов с тем же названием и учителем — тот, у кого больше общих уроков
def best(same,tie=False):
    for g in N['groups']:
        if g['id'] in gmap or g.get('free'):continue
        c=[o for o in left.values() if gr(o)==gr(g) and not o.get('free') and same(g,o)]
        if not c:continue
        sc=sorted(c,key=lambda o:(-len(gles(N,g['id'])&ogl[o['id']]),o.get('classId')!=g.get('classId')))
        if tie or len(c)==1 or len(gles(N,g['id'])&ogl[sc[0]['id']])>len(gles(N,g['id'])&ogl[sc[1]['id']]) or (sc[0].get('classId')==g.get('classId'))!=(sc[1].get('classId')==g.get('classId')):
            gmap[g['id']]=sc[0]['id'];del left[sc[0]['id']]
for _ in range(3):best(lambda g,o:key(g)==key(o))
for _ in range(3):best(lambda g,o:(hn(g),g.get('teacher'))==(hn(o),o.get('teacher')))
# две прежние группы слились в одну — берём id одной из них (у кого больше общих уроков)
best(lambda g,o:(hn(g),g.get('teacher'))==(hn(o),o.get('teacher')) and len(gles(N,g['id'])&ogl[o['id']])>0,True)
# 3. предметы-выборы — по большинству групп
cmap={}
for x in N['subjects']:
    if not x['id'].startswith('cat'):continue
    votes=collections.Counter(next(o['subjectId'] for o in og if o['id']==gmap[g['id']]) for g in N['groups'] if g['subjectId']==x['id'] and g['id'] in gmap)
    best=[c for c,v in votes.most_common() if c not in cmap.values()]
    cmap[x['id']]=best[0] if best else (x['id'] if x['id'] not in used else x['id']+'_n')
# свободный урок — по предмету-выбору
for g in N['groups']:
    if g.get('free'):
        o=next((o for o in left.values() if o.get('free') and o['subjectId']==cmap[g['subjectId']]),None)
        if o:gmap[g['id']]=o['id'];del left[o['id']]
# новые группы — новые id
for g in N['groups']:
    if g['id'] in gmap:continue
    p=cmap[g['subjectId']].replace('cat','g').split('_')[0]+'_n';k=1
    while p+str(k) in {o['id'] for o in og}|set(gmap.values()):k+=1
    gmap[g['id']]=p+str(k)
smap.update(cmap)
for x in N['subjects']:x['id']=smap[x['id']]
for g in N['groups']:g['id']=gmap[g['id']];g['subjectId']=smap[g['subjectId']]
for l in N['lessons']:
    l['subjectId']=smap.get(l['subjectId'],l['subjectId'])
    if l['aud']['type']=='group':l['aud']['id']=gmap[l['aud']['id']]
assert len({x['id'] for x in N['subjects']})==len(N['subjects']) and len({g['id'] for g in N['groups']})==len(N['groups'])
json.dump(F,open(SH+'/new.json','w'),ensure_ascii=False)
same=sum(1 for a,b in gmap.items() if b in ogl)
print('групп: прежний id',same,'новых',len(gmap)-same,'пропало',len(left))
for g in N['groups']:
    if g['id'] not in ogl:print('  новая',g['id'],g['subjectId'],g.get('he'),g.get('teacher'))
for o in left.values():print('  пропала',o['id'],o['subjectId'],o.get('he'),o.get('teacher'))
for a,b in cmap.items():
    if a!=b:print('  выбор',a,'→ id',b)
