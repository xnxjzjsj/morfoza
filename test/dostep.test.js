// Obcy trener, obcy podopieczny i osoba bez konta próbują każdego adresu API z cudzymi numerami. Adresy czytamy z kodu, więc nowe sprawdzają się same.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openDb } from '../server/db.js'
import { createApp } from '../server/app.js'

test('nikt obcy nie widzi ani nie zmienia cudzych danych', async (ctx) => {
const db=openDb(':memory:'), s=createApp(db,{authLimit:1e4,writeLimit:1e5}).listen(0); await new Promise(r=>s.once('listening',r)); ctx.after(()=>{s.closeAllConnections();s.close()}); const B=`http://localhost:${s.address().port}/api`
const agent=()=>{let ck='';return async(m,p,b)=>{const r=await fetch(B+p,{method:m,headers:{'content-type':'application/json',cookie:ck},body:m==='GET'?undefined:JSON.stringify(b??{})});const c=r.headers.get('set-cookie');if(c)ck=c.split(';')[0];const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t}return {s:r.status,j,t}}}
const mk=async(k)=>{const t=agent(),c=agent();await t('POST','/register',{name:'T'+k,email:`t${k}@x.pl`,password:'haslo1234'});const id=(await t('POST','/clients',{name:'SEKRET'+k})).j.id;const inv=(await t('GET','/clients/'+id)).j.invite;await c('POST','/join',{code:inv,email:`c${k}@x.pl`,password:'haslo1234',consent:'on'});return {t,c,id}}
const A=await mk('A'),E=await mk('E'),X=agent(),jpg='data:image/jpeg;base64,/9j/',pd={note:'SEKRET',days:[{name:'d',items:[{exerciseId:1,name:'x',sets:1,reps:'1',rest:1}]}]},dd={target:{kcal:1,p:1,f:1,c:1},meals:[{name:'m',items:[]}]}
const ids={};const t=A.t,c=A.c
ids.plans=(await t('POST','/plans',{name:'SEKRET',data:pd,clientId:A.id})).j.id;ids.diets=(await t('POST','/diets',{name:'SEKRET',data:dd,clientId:A.id})).j.id
await t('POST','/exercises',{name:'SEKRET ex',muscle:'Nogi'});ids.exercises=db.get("SELECT id FROM exercises WHERE trainer_id IS NOT NULL").id;await t('POST','/products',{name:'SEKRET pr',kcal:1,p:1,f:1,c:1});ids.products=db.get("SELECT id FROM products WHERE trainer_id IS NOT NULL").id
ids.payments=(await t('POST','/payments',{clientId:A.id,title:'SEKRET',amount:5,due:'2027-01-01'})).j.id;await t('POST','/events',{clientId:A.id,title:'SEKRET',date:'2027-01-01',time:'10:00',minutes:30});ids.events=1;ids.kits=(await t('POST','/kits',{name:'SEKRET',habits:[{name:'SEKRET',target:1}],message:'SEKRET'})).j.id;if(!ids.kits)throw Error('zestaw');ids.packs=(await t('POST',`/clients/${A.id}/packs`,{total:10,start:'2026-01-01'})).j.id;if(!ids.packs)throw Error('pakiet')
ids.notes=(await t('POST',`/clients/${A.id}/notes`,{text:'SEKRET'})).j.id;ids.habits=(await t('POST',`/clients/${A.id}/habits`,{name:'SEKRET',target:1})).j.id;ids.tasks=(await t('POST',`/clients/${A.id}/tasks`,{text:'SEKRET'})).j.id
ids.reports=(await c('POST','/my/reports',{uid:'aaaaaaaa1',date:new Date().toISOString().slice(0,10),data:{weight:70,sleep:3,energy:3,stress:3,diet:3,training:3},note:'SEKRET',photos:{front:jpg}})).j.id;ids.photos=1
await c('PUT','/my/codes/4006381333931',{name:'SEKRET',kcal:1,p:1,f:1,c:1});ids.materials=(await t('POST','/materials',{title:'SEKRET',text:'SEKRET'})).j.id;await c('PUT',`/my/materials/${ids.materials}/read`,{on:true});ids.workouts=(await c('POST','/my/workouts',{uid:'bbbbbbbb1',date:new Date().toISOString().slice(0,10),day:'SEKRET',items:[{exerciseId:1,name:'x',sets:[{w:1,r:1}]}]})).j.id;ids.msg=(await c('POST',`/messages/${A.id}`,{text:'SEKRET',photo:jpg})).j.id
ids.challenges=(await t('POST','/challenges',{name:'SEKRET',kind:'own',unit:'k',start:new Date(Date.now()-864e5).toISOString().slice(0,10),end:'2099-01-01'.replace('2099',String(new Date().getFullYear()+1)).replace('01-01',new Date().toISOString().slice(5,10).replace('12-31','12-30').replace('02-29','02-28'))})).j.id;if(!ids.challenges)throw Error('wyzwanie');await c('PUT',`/my/challenges/${ids.challenges}`,{on:true,nick:'SEKRET'});await c('PUT',`/my/challenges/${ids.challenges}/log`,{date:new Date().toISOString().slice(0,10),value:5})
await t('POST','/broadcast',{ids:[A.id],text:'SEKRET',date:new Date(Date.now()+3*864e5).toISOString().slice(0,10),time:'10:00'});ids.later=db.get('SELECT id FROM later').id
await c('PUT','/my/cycle',{mode:1});await c('PUT','/my/cycle',{date:new Date().toISOString().slice(0,10),days:5});if(!db.get('SELECT 1 FROM periods'))throw Error('cykl')
ids.gone=db.insert('gone',{trainer_id:1,name:'SEKRET',at:'2026-01-01T00:00:00.000Z',paid:'[]'});await c('POST',`/messages/${A.id}/flag`,{reason:'other',note:'SEKRET'});if(!db.get('SELECT 1 FROM flags'))throw Error('zgłoszenie')
ids.slots=db.insert('slots',{trainer_id:1,title:'SEKRET',date:'2099-01-01',time:'10:00',minutes:30,seats:2,tag:'',cutoff:0,counts:1});db.insert('events',{trainer_id:1,client_id:A.id,title:'SEKRET',date:'2099-01-01',time:'10:00',minutes:30,slot:ids.slots})
ids.dishes=(await c('POST','/my/dishes',{date:new Date().toISOString().slice(0,10),photo:jpg})).j.id;if(!ids.dishes)throw Error('zdjęcie posiłku')
ids.recipes=(await c('POST','/my/recipes',{name:'SEKRET',portions:2,items:[{name:'x',grams:5,kcal:1,p:1,f:1,c:1}]})).j.id;if(!ids.recipes)throw Error('przepis')
await c('PUT',`/my/cues/${ids.exercises}`,{text:'SEKRET'});ids.cues=ids.exercises;if(!db.get('SELECT 1 FROM cues'))throw Error('karteczka')
ids.leads=db.insert('leads',{trainer_id:1,name:'SEKRET',email:'x@x.pl',phone:'',text:'SEKRET',created:new Date().toISOString()})
const snap=()=>{const T=['leads','cues','recipes','slots','gone','flags','periods','kits','packs','labels','material_reads','later','challenges','challenge_members','challenge_logs','users','plans','diets','exercises','products','payments','events','notes','habits','habit_logs','reports','photos','workouts','messages','weights','meal_logs','sizes','food_notes','supp_logs','tasks','materials'];return JSON.stringify(T.map(x=>db.all(`SELECT * FROM ${x}`+(x==='users'?` WHERE id IN (${A.id},1)`:x==='exercises'||x==='products'||x==='materials'?' WHERE trainer_id=1':['plans','diets','payments','events','challenges','packs','kits','gone','slots','leads'].includes(x)?' WHERE trainer_id=1':['material_reads','habit_logs','photos','challenge_members','challenge_logs','flags'].includes(x)?'':` WHERE client_id=${A.id}`)))) }
const src=readFileSync(new URL('../server/app.js', import.meta.url), 'utf8'); const routes=new Set()
for(const m of src.matchAll(/(api|my|boss)\.(get|post|put|patch|delete)\(['`]([^'`]+)['`]/g)) for(const x of m[3].includes('${t}')?['plans','diets','exercises','products','payments','notes','habits','tasks','materials','challenges']:['']) routes.add(m[2].toUpperCase()+' '+(m[1]==='my'?'/my':m[1]==='boss'?'/owner':'')+m[3].replace('${t}',x))
const before=snap();let n=0;const bad=[]
const body={name:'zhakowane',text:'zhakowane',title:'zhakowane',reply:'zhakowane',clientId:A.id,ids:[A.id],data:pd,muscle:'x',kcal:1,p:1,f:1,c:1,amount:1,due:'2027-01-01',date:'2027-01-01',time:'10:00',minutes:30,target:1,value:1,total:3,portions:2,items:[{name:'x',grams:5}],habits:[{name:'x',target:1}],kit:0,start:'2027-01-01',end:'2027-02-01',id:0,paid:'2027-01-01'}
for(const r of routes){const [m,p]=r.split(' '); if(/feedback|handoff|logout|register|\/me$|\/login|recover|\/join|\/push|\/privacy|pay-info|questions/.test(p)&&m!=='GET')continue
 const kind=p.match(/^\/(?:my\/)?([a-z]+)/)[1]; const u=p.replace(':client/:id',`${A.id}/${ids.msg}`).replace(':client',A.id).replace('/clients/:id',`/clients/${A.id}`).replace(':id',ids[kind]??A.id).replace(':code',p.includes('codes')?'4006381333931':'x')+(['/events','/agenda','/slots'].includes(p)?'?from=2027-01-01&to=2027-01-01':'')
 for(const [who,a] of [['obcy trener',E.t],['obcy podopieczny',E.c],['bez konta',X]]){for(const b of [body,{...body,data:dd}]){const x=await a(m,u,b);n++
  if(/SEKRETA|"SEKRET"|SEKRET (ex|pr)/.test(x.t)||(x.s<400&&/:/.test(p)&&!/ready/.test(p))||x.s>=500){bad.push(['PROBLEM',who,m,u,x.s,x.t.slice(0,150)].join(' '))}
  if(who==='bez konta'&&x.s<400&&!['/health','/status'].includes(p)){bad.push(['BEZ KONTA',m,u,x.s].join(' '))}}}}
if(snap()!==before){bad.push(['DANE A ZMIENIONE'].join(' '))}
// podopieczny A: rzeczy tylko dla trenera
for(const r of routes){const [m,p]=r.split(' ');if(p.startsWith('/my')||!/gone|^\/page|leads|owner|slots|clients|notes|habits|tasks|plans|diets|payments|packs|kits|dashboard|broadcast|privacy|pay-info|questions|reply|products|materials|challenges|later|ready/.test(p))continue;const u=p.replace('/clients/:id',`/clients/${A.id}`).replace(':id',ids[p.split('/')[1]]??1);const x=await A.c(m,u,body);n++;if(x.s!==403){bad.push(['PODOPIECZNY',m,u,x.s,x.t.slice(0,100)].join(' '))}}

  assert.ok(routes.size > 80 && n > 500, `za mało prób: ${routes.size} adresów, ${n} prób`)
  assert.deepEqual(bad, [])
})
