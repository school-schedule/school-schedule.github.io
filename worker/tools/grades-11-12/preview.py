import os,json,re
# Пробник Skedy для י״א и י״ב: приложение учеников (как сейчас в index.html) + классы, группы и уроки י״א/י״ב из new.json.
# Пишет preview/index.html в корне репозитория (на сайте — school-schedule.github.io/preview/).
# С сервера пробник только читает изменения и дни без учёбы из Skedy Admin (GET /ttch); без входа редактора, уведомлений, друзей и счётчика.
# Память — своя (skedyP.*, а не sched.*), чтобы выбор в пробнике не сбил выбор в настоящем приложении на том же сайте.
SH=os.environ.get('SH','/tmp/sh');ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..'))
s=open(os.path.join(ROOT,'index.html'),encoding='utf-8').read()
i=s.index('id="app-state">')+15;j=s.index('</script>',i);st=json.loads(s[i:j])
# new.json: свежий из $SH, иначе копия рядом со скриптом
NJ=SH+'/new.json' if os.path.exists(SH+'/new.json') else os.path.join(os.path.dirname(os.path.abspath(__file__)),'new.json')
N=json.load(open(NJ,encoding='utf-8'))
for g in st['groups']:
    if not g.get('classId'): g['exceptClasses']=(g.get('exceptClasses') or [])+N['exceptOld']
for k in ('classes','subjects','groups','lessons'): st[k]+=N['add'][k]
# английский открыт для всех классов, где он есть (как миграция Worker eng-open-2026-10-28)
for x in st['subjects']:
    if x['id']=='cat_eng': x['open']=True
st['changes']=[];st['events']=[]
import datetime;st['updatedAt']=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')  # «Обновлено» в подвале = когда собран пробник
html=s[:i]+json.dumps(st,ensure_ascii=False,separators=(',',':'))+s[j:]
def rep(a,b,n=1):
    global html
    assert html.count(a)==n,(a,html.count(a));html=html.replace(a,b)
rep('<script src="move.js"></script>','<script src="../move.js"></script>')  # переезд на skedy.org — общий файл в корне
# счётчик беты: pingStats раз в день шлёт POST /hi с классом «@b11-1» (без групп).
# сервер — только чтение изменений и дней без учёбы из Skedy Admin (GET /ttch): API пустой (нет входа, уведомлений, друзей, счётчика), TTAPI — адрес из config.js
rep('<script src="config.js"></script>','<meta name="robots" content="noindex"><script src="../config.js"></script>')
rep("var API=(function(){","var API='',TTAPI=(function(){")
rep("  if(!API)return;\n  fetch(API+'/data'","  if(!TTAPI)return;\n  if(API)fetch(API+'/data'")
rep("fetch(API+'/ttch'","fetch(TTAPI+'/ttch'")
rep("if(API){loadRemote();pingStats();","if(TTAPI){pingStats();setInterval(function(){if(document.visibilityState==='visible')loadRemote();},300000);document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'){loadRemote();pingStats();}});}\nif(API){loadRemote();pingStats();")
# бета: плашка «Бета» и чат поддержки (POST /chat, /chat/get) — сообщения начинаются с «🧪 בטא · класс»
rep("var BETA=false;","var BETA=true;")
rep("function swReady(){return navigator.serviceWorker.register('sw.js')","function swReady(){return navigator.serviceWorker.register('../sw.js',{scope:'./'})")  # уведомления беты: своя подписка со scope /preview/
rep("fetch(TTAPI+'/ttch'","betaLoad(TTAPI);fetch(TTAPI+'/ttch'")  # отмены, контрольные и события שחף своего класса (GET /beta?c=…)
rep("fetch(API+'/chat",  "fetch(TTAPI+'/chat",2)
rep("if(!API||!chatOn()){ui.chat","if(!TTAPI||!chatOn()){ui.chat")
rep("if(API)h+=row('report'","if(TTAPI)h+=row('report'")
rep("API&&chatOn()","TTAPI&&chatOn()",2)
rep("body:JSON.stringify({key:k,text:text,classId:","body:JSON.stringify({key:k,text:'🧪 בטא · '+nm(byId(STATE.classes,prefs.classId)||{})+'\\n'+text,classId:")
rep("window.addEventListener('online',function(){if(ui.screen==='day')render();loadRemote();});","window.addEventListener('online',function(){if(ui.screen==='day')render();loadRemote();});\nif(TTAPI&&!API)loadRemote();")
# своя установка на экран «Домой»: preview/manifest.webmanifest (start_url и scope — /preview/, имя «Skedy β»), service worker — общий ../sw.js со scope /preview/ (работа без интернета)
rep('<meta name="apple-mobile-web-app-title" content="Skedy">','<meta name="apple-mobile-web-app-title" content="Skedy β">')
rep("if(API){loadRemote();pingStats();","if('serviceWorker' in navigator&&!API)navigator.serviceWorker.register('../sw.js',{scope:'./'}).catch(function(){});\nif(API){loadRemote();pingStats();")
rep("<title>Skedy — מערכת שעות אישית לתלמידים</title>","<title>Skedy · י״א / י״ב</title>")
rep('<link rel="canonical" href="https://skedy.org/">','')  # у пробника своего адреса в поиске нет (noindex)
rep("if(!/^(school-schedule\\.github\\.io|(www\\.)?skedy\\.org)$/.test(location.hostname))return;","return;")  # без статистики посещений
rep("location.href='teacher/'","location.href='../teacher/'")
rep("location.href='parents/'","location.href='../parents/'")
rep('<script src="map.js"></script>','<script src="../map.js"></script>')  # карта школы — общий файл в корне
a=html.index('<script id="app-js">')
js=html[a:];n=js.count("'sched.");assert n>40,n
html=html[:a]+js.replace("'sched.","'skedyP.")
os.makedirs(os.path.join(ROOT,'preview'),exist_ok=True)
open(os.path.join(ROOT,'preview','index.html'),'w',encoding='utf-8').write(html)
print('preview/index.html',len(html),'классов',len(st['classes']),'уроков',len(st['lessons']))
