// Okna dialogowe na najwęższym telefonie: nic nie wystaje, da się zamknąć klawiszem Esc, axe nie zgłasza błędów
const {chromium}=require('playwright');const S=process.env.OUT,U=process.env.URL_APP,AXE=process.env.AXE
;(async()=>{const b=await chromium.launch(),errs=[]
const run=async(mail,list)=>{const c=await b.newContext({viewport:{width:320,height:600},hasTouch:true,locale:'pl-PL',bypassCSP:true}),p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>errs.push(e.message));await p.goto(U);await p.fill('[name=email]',mail);await p.fill('[name=password]','demo1234');await p.click('form .primary');await p.waitForSelector('.hello')
 for(const [name,path,open] of list){try{await p.goto(U+path);await open(p);await p.waitForSelector('dialog[open]');await p.waitForTimeout(350)
  const out=await p.evaluate(()=>{const d=document.querySelector('dialog[open]'),r=d.getBoundingClientRect(),l=[];if(r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1)l.push('okno poza ekranem');for(const e of d.querySelectorAll('button,input,select,textarea,h2,b,small,p,label')){const x=e.getBoundingClientRect();if(x.width&&(x.right>r.right+1||x.left<r.left-1)&&!e.closest('.scroll'))l.push(e.tagName+' '+(e.innerText||e.name||'').slice(0,30))}return l});if(out.length)throw Error('wystaje: '+out.slice(0,4).join('; '))
  if(AXE){await p.addScriptTag({path:AXE});const v=await p.evaluate(async()=>(await axe.run('dialog[open]',{runOnly:['wcag2a','wcag2aa','wcag21aa']})).violations.map(v=>v.id+': '+v.nodes[0].html.slice(0,90)));if(v.length)throw Error(v.join(' | '))}
  await p.screenshot({path:S+name.replace(/\W/g,'')+'.png'});await p.keyboard.press('Escape');await p.waitForSelector('dialog[open]',{state:'detached'});console.log('ok  ',name)}catch(e){console.log('FAIL',name,e.message.split('\n').slice(0,3).join(' '))}}await c.close()}
const go=(...sel)=>async(p)=>{for(const s of sel)await p.locator(s).first().click()}
await Promise.all([run('trener@demo.pl',[
 ['szablon-wiele','/plany',go('[aria-label^="Przypisz:"]')],['szablon-jeden','/podopieczni/2/trening',go('text=Przypisz z szablonu')],['wstaw','/diety/1',go('text=Wstaw posiłek z szablonu')],['gotowe','/diety',go('text=Gotowe diety')],
 ['start','/podopieczni/2/trening',async(p)=>{await p.click('text=Ułóż nowy plan');await p.click('text=Ustaw start')}],['material','/baza',async(p)=>{await p.click('.seg >> text="Materiały"');await p.click('text=Dodaj materiał')}],['pomiar','/podopieczni/2/postepy',go('text=Dodaj pomiar')],['zapis','/podopieczni/2/trening',go('text="Zapisz trening"')],['nawyk','/podopieczni/2/nawyki',go('[aria-label^="Popraw nawyk"]')],['notatka','/podopieczni/2/notatki',go('[aria-label="Popraw notatkę"]')],['sprawy','/',go('.key')],['dane','/podopieczni/2',go('.profile button')],['zapotrzebowanie','/diety/1',go('text=Policz zapotrzebowanie')],
 ['wybierak','/plany/1',go('text=Dodaj ćwiczenie')],['wielu','/wiadomosci',go('text=Napisz do wielu')],['spotkanie','/kalendarz',go('.btn.primary')],['platnosc','/podopieczni/2/platnosci',go('.btn.primary')]]),
run('klient@demo.pl',[
 ['dodaj','/trening/wlasny',go('text=Dodaj ćwiczenie')],['zamien','/trening/0',go('text=Zamień')],['historia','/trening/0',go('.hist')],['popraw','/trening',go('.wcard summary','text="Popraw"')],
 ['menu','/dieta',go('.burger')],['dzwonek','/',go('.key')],
 ['zakupy','/dieta',go('text=Lista zakupów')],['zamienniki','/dieta',go('.ing')]])])
console.log('błędy konsoli',errs);await b.close()})()
