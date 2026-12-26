(()=>{
const prefix='pv1:', key=prefix+'family', local=prefix+'local'
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('')
const valid=k=>/^[a-f0-9]{48}$/.test(k)
const read=()=>JSON.parse(localStorage.getItem(local)||'[]')
let family=localStorage.getItem(key),notify,ref,ready=false,items=[]
const invite=location.hash.slice(1)
if(valid(invite)){
 if(!family||family===invite||confirm('Переключиться на другой календарь? Сохраните прежнюю ссылку перед сменой.')){
 localStorage.setItem(key,invite); family=invite
 }
 history.replaceState(null,'',location.pathname)
}
const load=src=>new Promise((resolve,reject)=>{
 const script=document.createElement('script')
 script.src=src;script.onload=resolve;script.onerror=reject;document.head.append(script)
})
async function cloud(){
 await load('firebase-config.js')
 for(const lib of ['app','firestore'])await load('https://www.gstatic.com/firebasejs/10.12.5/firebase-'+lib+'-compat.js')
 firebase.initializeApp(window.FIREBASE_CONFIG)
 ref=firebase.firestore().collection('plans').doc(family).collection('events')
 ref.onSnapshot({includeMetadataChanges:true},snap=>{
 ready=!snap.metadata.fromCache
 items=snap.docs.map(d=>({...d.data(),id:d.id}))
 notify(items,!ready?'Нет связи':snap.metadata.hasPendingWrites?'Отправляем…':'Синхронизировано')
 },failed)
}
function failed(){ready=false;notify(items,'Нет доступа · нажмите А И')}
function refresh(){notify(read(),'На этом устройстве')}
async function change(id,data){
 if(family){
 if(!ready)throw Error('Нет связи с календарём')
 return data?ref.doc(id).set(data):ref.doc(id).delete()
 }
 const list=read().filter(e=>e.id!==id)
 if(data)list.push({...data,id})
 localStorage.setItem(local,JSON.stringify(list));refresh()
}
function switchTo(k){if(k)localStorage.setItem(key,k);else localStorage.removeItem(key);location.reload()}
function connect(){
 const box=document.createElement('dialog')
 box.style.cssText='margin:auto;padding:24px;border:0;border-radius:24px;max-width:min(90vw,390px);background:white;color:#192342;max-height:88dvh;overflow:auto'
 box.innerHTML='<strong style="font-size:21px">Семейный календарь</strong><p style="margin:15px 0;line-height:1.45"></p>'
 box.querySelector('p').textContent=family?(ready?'Любой, у кого есть ссылка, может смотреть и менять планы. Сохраните её и передайте только друг другу.':'Нет соединения с Firestore. Проверьте интернет и права доступа. Личные записи доступны в режиме «На этом устройстве».'):'Создайте общий календарь на одном телефоне. На втором откройте приглашение. Личные записи останутся на этом устройстве.'
 function btn(name,fn){
 const b=document.createElement('button');b.textContent=name;b.style.cssText='display:block;width:100%;padding:13px 6px;margin-top:8px;background:#edf0ff;color:#343fa0;border:0;border-radius:14px;font:600 16px system-ui'
 b.onclick=async()=>{try{await fn(b)}catch(e){if(e.name!=='AbortError')alert('Не удалось выполнить действие. Проверьте подключение.')}};box.append(b)
 }
 const url=location.href.split('#')[0]+'#'+family
 if(family){
 if(ready&&navigator.share)btn('Пригласить',()=>navigator.share({title:document.title,url}))
 btn('Скопировать ссылку',async b=>{try{await navigator.clipboard.writeText(url);b.textContent='Скопировано'}catch{prompt('Семейная ссылка',url)}})
 if(ready&&read().length)btn('Добавить личные записи в общий',async b=>{
 if(!confirm('Сделать все местные записи видимыми для обоих?'))return
 for(const {id,...data} of read())if(!items.some(x=>x.id===id))await change(id,data)
 b.textContent='Добавлено'
 })
 if(!ready)btn('Повторить подключение',()=>location.reload())
 btn('На этом устройстве',()=>{if(confirm('Выйти из общего календаря? Для возврата сохраните ссылку.'))switchTo(null)})
 }else if(location.protocol==='https:')btn('Создать общий календарь',()=>switchTo(random()))
 else box.querySelector('p').textContent='Локальный просмотр. Для синхронизации откройте приложение через GitHub Pages.'
 if(location.protocol==='https:')btn('Ввести ссылку',()=>{
 const s=prompt('Вставьте приглашение');if(!s)return
 const k=s.trim().split('#').pop()
 if(!valid(k))return alert('Проверьте ссылку')
 if(!family||confirm('Сменить календарь? Сохраните старую ссылку.'))switchTo(k)
 })
 btn('Закрыть',()=>box.close());box.onclose=()=>box.remove();document.body.append(box);box.showModal()
}
window.plans={watch(fn){notify=fn;if(family){fn([],'Подключение…');cloud().catch(failed)}else{refresh();addEventListener('storage',e=>{if(e.key===local)refresh()})}},
 save({id,title,day,start,end,who}){return change(id||random(),{title,day:day||'',start:start||'',end:end||'',who})},
 remove:id=>change(id),connect}
})()
