function schedule(rows,day){
  const cfg=rows.find(x=>x.id==='shift4')
  if(!cfg||day<cfg.day)return null
  let cycle,until
  try{[until,cycle]=JSON.parse(cfg.title)}catch{return null}
  if(!cycle?.length||until&&day>until&&Date.parse(day)-Date.parse(until)>86400000)return null
  const days=(Date.parse(day)-Date.parse(cfg.day))/86400000
  const at=d=>cycle[d%cycle.length]
  const [kind,t,duration]=at(days),parts=[]
  const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
  const labels=['Дневная смена','Ночная смена','Отсыпной','Выходной','Смена']
  function interval(d,prev){
    const [k,s,len]=at(d);let a=s-(prev?1440:0),b=a+len
    if(k===2&&!prev&&parts.length)a=Math.max(a,Number(parts[0].end.slice(0,2))*60+Number(parts[0].end.slice(3)))
    if(len&&b>Math.max(0,a))parts.push({who:'a',shift:true,day,start:fmt(Math.max(0,a)),end:fmt(Math.min(1440,b)),title:(prev?'Окончание смены':labels[k])+(b>1440?' до '+fmt(b-1440):'')})
  }
  if(days)interval(days-1,true)
  if(until&&day>until)return parts.length?{parts,kind:2,label:"После смены"}:null
  interval(days,false)
  return {parts,kind,label:labels[kind]}
}
function agenda(rows,day){
  const events=[]
  for(const x of rows){
    if(x.id==='shift4'||!x.day)continue
    const {period,count}=x
    const n=(Date.parse(day)-Date.parse(x.day))/86400000
    if(!n||x.id.startsWith('client_')&&n>0&&n%period===0&&n/period<count)events.push(x)
  }
  const shift=schedule(rows,day)
  if(shift)events.push(...shift.parts)
  return events.sort((a,b)=>a.start.localeCompare(b.start))
}

function decodePlan(x){
  if(!x.id.startsWith('client_'))return x
  const [period,count,...title]=x.title.split('|')
  return {...x,period:Number(period),count:Number(count),title:title.join('|')}
}
const base='https://sanjohip.github.io/planiruem-vmeste/'
const storage='planiruem-vmeste-v1'
const w=new ListWidget()
w.backgroundColor=new Color('#232144')
w.setPadding(13,15,12,15)
w.url=base
w.refreshAfterDate=new Date(Date.now()+30*60000)
function line(s,n=14,c='#FFFFFF'){
 const l=w.addText(s)
 l.font=Font.semiboldSystemFont(n);l.textColor=new Color(c);l.lineLimit=1;l.minimumScaleFactor=0.75
 w.addSpacer(4)
}
async function run(){
 let key=Keychain.contains(storage)?Keychain.get(storage):''
 if(!config.runsInWidget){
   const a=new Alert()
   a.title='Планируем вместе'
   a.message=key?'Оставьте поле пустым, чтобы сохранить текущее подключение.':'Вставьте семейную ссылку из календаря.'
   a.addSecureTextField('Семейная ссылка')
   a.addAction('Подключить');a.addCancelAction('Отмена')
   if(await a.presentAlert()<0)return
   const input=a.textFieldValue(0).trim()
   if(input)key=input.split('#').pop()
 }
 const now=new Date(),pad=n=>String(n).padStart(2,'0')
 const date=now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())
 const hm=pad(now.getHours())+':'+pad(now.getMinutes())
 line('Планируем вместе   ·   '+pad(now.getDate())+'.'+pad(now.getMonth()+1),13,'#C6BFFF')
 if(!/^[a-f0-9]{48}$/.test(key)){line('Запустите скрипт и вставьте ссылку');return}
 let rows=[],token=''
 do{
   const req=new Request('https://firestore.googleapis.com/v1/projects/rezhim-fb679/databases/(default)/documents/plans/'+key+'/events?pageSize=500'+(token?'&pageToken='+encodeURIComponent(token):''))
   req.timeoutInterval=10
   const page=await req.loadJSON()
   if(page.error)throw Error()
   for(const doc of page.documents||[]){
     const x={id:doc.name.split('/').pop()}
     for(const k of ['title','day','who','start','end'])x[k]=doc.fields[k].stringValue
     rows.push(decodePlan(x))
   }
   token=page.nextPageToken
 }while(token)
 if(!config.runsInWidget)Keychain.set(storage,key)
 const shift=schedule(rows,date)
 if(shift)line(shift.label,16,'#A7D7FF')
 const events=agenda(rows,date).filter(x=>x.end>hm)
 const limit=config.widgetFamily==='large'?9:config.widgetFamily==='small'?2:3
 for(const x of events.slice(0,limit)){
   const title=x.id&&x.id.startsWith('client_')?'Запись Инны':x.title
   line(x.start+'–'+x.end+'  '+title,13,({i:'#FFB8D7',both:'#ADFFE1',a:'#CFE4FF'})[x.who])
 }
 if(!events.length)line('На сегодня всё',16)
 w.addSpacer()
 line((events.length>limit?'Ещё '+(events.length-limit)+' · ':'')+'Обновлено в '+hm,11,'#C6BFFF')
}
try{await run()}catch(e){line('Нет связи с календарём',14)}
Script.setWidget(w)
if(!config.runsInWidget)await w.presentMedium()
Script.complete()
