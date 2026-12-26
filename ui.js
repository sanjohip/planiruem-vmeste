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

;(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const names = {a:'Александр', i:'Инна', both:'Вместе'};
  const people = Object.keys(names);
  const pad = n => String(n).padStart(2,'0');
  const stamp = d => [String(d.getFullYear()).padStart(4,'0'), pad(d.getMonth()+1), pad(d.getDate())].join('-');
  const asDate = key => new Date(key+'T12:00:00');
  const minutes = t => Number(t.slice(0,2))*60 + Number(t.slice(3));
  const hm = n => pad(Math.floor(n/60))+':'+pad(n%60);
  const cap = s => s[0].toUpperCase()+s.slice(1);
  const pretty = (date, options) => date.toLocaleDateString('ru-RU', options);
  const editor = $('#editor');
  let selected = stamp(new Date()), items = [], ideas = false;
  let editing, isIdea, who, busy = false;

  let work=false
  const isClient=x=>x.id?.startsWith('client_')
  const isWork=x=>x.shift||isClient(x)
  for(const [id,fallback] of [['shiftColor','#db7400'],['clientColor','#008873']]){
    const input=$('#'+id)
    input.value=localStorage.getItem('pv1:'+id)||fallback
    input.oninput=()=>document.documentElement.style.setProperty('--'+id,input.value)
    input.onchange=()=>localStorage.setItem('pv1:'+id,input.value)
    input.oninput()
  }
  function select(key) {
    if (key >= '1900-01-01' && key <= '9999-12-31') selected = key;
    render();
  }

  function move(delta) {
    const d = asDate(selected);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth()+delta);
    const last = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate();
    d.setDate(Math.min(day,last));
    select(stamp(d));
  }

  function calendar() {
    const date = asDate(selected), today = stamp(new Date());
    const month = date.getMonth(), year = date.getFullYear();
    $('.month h1').innerHTML = cap(pretty(date,{month:'long'}))+' <small>'+year+'</small>';
    const first = new Date(year, month, 1, 12);
    const offset = (first.getDay()+6)%7;
    const count = 7*Math.ceil((offset+new Date(year,month+1,0).getDate())/7);

    const grid = $('.grid');
    grid.replaceChildren();
    for (let n=1-offset;n<=count-offset;n++) {
      const current = new Date(year,month,n,12);
      const key = stamp(current);
      const button = document.createElement('button');
      button.className = 'day'+(current.getMonth()!==month?' outside':'')+(key===selected?' selected':'')+(key===today?' current':'');
      const shift=schedule(items,key)
      if(shift)button.dataset.kind=shift.kind
      const todayList=agenda(items,key)
      const marks=work?[]:people.filter(p=>todayList.some(x=>!isWork(x)&&x.who===p))
      if(todayList.some(isClient))marks.push('clientColor')
      if(shift&&shift.kind!==3)button.classList.add('onShift')
      button.setAttribute('aria-label',[pretty(current,{day:'numeric', month:'long',weekday:'long'}), ...marks.map(p=>names[p]||"Запись Инны")].join(', '));
      button.setAttribute('aria-pressed',String(key===selected));
      if(key===today) button.setAttribute('aria-current','date');
      button.innerHTML = '<span class="num">'+current.getDate()+'</span><span class="dots">'+ marks.map(p=>'<i class="'+p+'"></i>').join('')+'</span>';
      if(shift){
        button.querySelector('.dots').dataset.mark='ДНОВС'[shift.kind]
        button.setAttribute('aria-label',button.getAttribute('aria-label')+', '+shift.label)
      }
      button.onclick = () => select(key);
      grid.append(button);
    }
    $('.agenda h2').textContent = (selected===today ? 'Сегодня' : cap(pretty(date,{weekday:'long'})))+', '+pretty(date,{day:'numeric',month:'long'});
  }

  function events(list) {
    const container = $(ideas?'.ideas .events':'.agenda .events');
    container.replaceChildren();
    if (!list.length) {
      const b = document.createElement('button');
      b.className = 'empty';
      b.textContent = ideas ? 'Записать первую идею' : 'Планов пока нет. Добавить?';
      b.onclick = () => openEditor();
      container.append(b);
    }
    for (const item of list) {
      const b = document.createElement('button');
      b.className = 'event '+item.who+(item.shift?' shiftColor':isClient(item)?' clientColor':'');
      b.innerHTML = '<span class="time"><span></span><small></small></span><span class="description"><strong></strong><small></small></span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
      b.querySelector('.time span').textContent = ideas ? '☆' : item.start;
      b.querySelector('.time small').textContent = ideas ? '' : item.end;
      b.querySelector('strong').textContent = item.title;
      b.querySelector('.description small').textContent = names[item.who];
      if(item.id?.startsWith('client_'))b.querySelector('.description small').textContent='Инна · клиентка'
      b.onclick = item.shift?showShift:() => openEditor(item);
      container.append(b);
    }
  }

  function free(list) {
    const now = new Date(), today = stamp(now);
    $('.free').hidden = selected < today;
    if (selected < today) return;
    const slots = $('.slots');
    slots.replaceChildren();
    let cursor = 8*60;
    if (selected===today) cursor = Math.max(cursor,Math.ceil((now.getHours()*60+now.getMinutes())/15)*15);
    const stop = 23*60;
    function gap(start,end) {
      if (end-start < 30) return;
      const button = document.createElement('button');
      button.className = 'slot';
      button.textContent = hm(start)+'–'+hm(end);
      button.onclick = () => openEditor(null,hm(start),hm(Math.min(start+60,end)));
      slots.append(button);
    }
    for (const e of list) {
      gap(cursor,Math.min(minutes(e.start),stop));
      cursor = Math.max(cursor,minutes(e.end));
    }
    gap(cursor,stop);
    if (!slots.children.length) slots.textContent = 'До 23:00 нет свободных 30 минут';
  }

  function render() {
    $('.calendar').hidden = $('.agenda').hidden = ideas;
    $('.ideas').hidden = !ideas;
    document.querySelectorAll('.tabs button').forEach((b,n) => {
      if(n===3)return; const active=n===(ideas?2:work?1:0);
      b.classList.toggle('active',active);
      b.setAttribute('aria-pressed',String(active));
    });
    $('.tools').hidden=ideas||work;
    $('#workPanel').hidden=!work
    $('.legend').hidden=work
    $('.add span').textContent=work?'Клиентка':'Добавить'
    if (ideas) return events(items.filter(e=>!e.day));
    calendar();
    const list=agenda(items,selected),shift=schedule(items,selected)
    $('#phase').hidden=!shift
    if(shift)$('#phase').textContent='Александр · '+shift.label+' ›'
    events(work?list.filter(isWork):list);
    if(work){
      $('.free').hidden=true
      const empty=$('.agenda .empty')
      if(empty){empty.textContent='Рабочих записей нет. Добавить клиентку?';empty.onclick=()=>$('#client').click()}
    }else free(list);
  }

  function fields() {
    $('#heading').textContent = isIdea ? (editing?'Идея':'Новая идея') : (editing?'План':'Новый план');
    $('#date-label').hidden = $('.times').hidden = isIdea;
    for(const id of ['#date','#start','#end']) $(id).disabled = isIdea;
    $('.toggle').textContent = isIdea?'Выбрать дату и время':'Оставить как идею без даты';
    document.querySelectorAll('.people button').forEach((b,n) => {
      b.classList.toggle('active',people[n]===who);
      b.setAttribute('aria-pressed',String(people[n]===who));
    });
    $('.error').textContent = '';
  }

  let client=false
  function openEditor(item=null,start='18:00',end='19:00',booking=false) {
    client=booking||!!item?.id.startsWith('client_')
    $('#booking').hidden=!client
    $('.toggle').hidden=$('.people').hidden=client
    $('#period').value=item?.period||7
    $('#count').value=item?.count||1
    $('#what').textContent=client?'Услуга или псевдоним':'Название'
    $('#title').placeholder=client?'Коррекция бровей':'Например, ужин в городе'
    editing = item;
    isIdea = ideas;
    who = client?'i':item?.who || 'both';
    $('#title').value = item?.title || '';
    $('#date').value = item?.day || selected;
    $('#start').value = item?.start || start;
    $('#end').value = item?.end || end;
    $('.delete').hidden = !item;
    fields();
    if(client)$('#heading').textContent='Запись Инны'
    editor.showModal();
  }

  async function commit(remove) {
    if (busy) return;
    const title = $('#title').value.trim();
    const day = isIdea?'':$('#date').value;
    const start = isIdea?'':$('#start').value, end = isIdea?'':$('#end').value;
    if (!remove && !title) { $('.error').textContent = 'Напишите название'; return; }
    if (!remove && !isIdea && end<=start) { $('.error').textContent = 'Конец должен быть позже начала'; return; }
    const period=Number($('#period').value),count=Number($('#count').value)
    if(!remove&&day){
      for(let n=0;n<(client?count:1);n++){
        const d=asDate(day);d.setDate(d.getDate()+n*period)
        const conflict=agenda(items,stamp(d)).some(x=>x.id!==editing?.id||x.shift? (x.who===who||who==='both'||x.who==='both')&&start<x.end&&end>x.start:false)
        if(conflict){if(!confirm('Пересечение планов '+pretty(d,{day:'numeric',month:'long'})+'. Всё равно сохранить?'))return;break}
      }
    }
    if (remove && !confirm('Удалить «'+editing.title+'»?')) return;
    busy = true;
    $('form').inert = true;
    $('.error').textContent = remove?'Удаляем…':'Сохраняем…';
    try {
      if (remove) await window.plans.remove(editing.id);
      else {
        const payload = {title,day,start,end,who};
        if(client){
          payload.title=period+'|'+count+'|'+title
          payload.id='client_'+crypto.randomUUID()
        }
        if (editing) payload.id = editing.id;
        await window.plans.save(payload);
        ideas = isIdea;
        if (day) selected = day;
      }
      editor.close();
      render();
    } catch (e) {
      $('.error').textContent = 'Изменение не сохранено. Проверьте подключение и повторите.';
    } finally {
      busy = false;
      $('form').inert = false;
    }
  }
  const rota=$('#rota'),cycle=$('#cycle')
  function addDay([kind,t,len]){
    const row=document.createElement('div')
    row.className='cycleRow'
    row.innerHTML='<select aria-label="Тип дня"><option>День</option><option>Ночь</option><option>Отсыпной</option><option>Выходной</option><option>Смена</option></select><input type="time" required aria-label="Начало"><input aria-label="Часов" type="number" step="0.25" min="0.25" max="24" required inputmode="decimal"><button type="button" aria-label="Убрать день">×</button>'
    const [sel,time,hours,del]=row.children
    sel.selectedIndex=kind;time.value=hm(t);hours.value=len/60||12
    sel.onchange=()=>{
      time.disabled=hours.disabled=sel.selectedIndex===3
      if(sel.selectedIndex===2){time.value='00:00';hours.value=14}
      if(sel.selectedIndex===3){time.value='';hours.value=''}
      if(!time.disabled&&!time.value){time.value=sel.selectedIndex===1?'20:00':'08:00';hours.value=12}
    }
    if(kind===3)sel.onchange()
    time.disabled=hours.disabled=kind===3
    del.onclick=()=>row.remove()
    cycle.append(row)
  }
  function showShift(){
    const cfg=items.find(x=>x.id==='shift4')
    const [until,days]=cfg?JSON.parse(cfg.title):['',[[0,480,720],[1,1200,720],[2,0,840],[3,0,0]]]
    $('#anchor').value=cfg?.day||selected
    $('#until').value=until
    cycle.replaceChildren();days.forEach(addDay)
    $('#shiftError').textContent=''
    $('#rota .delete').hidden=!cfg
    rota.showModal()
  }
  $('#quickShift').onclick=$('#shifts').onclick=$('#phase').onclick=showShift
  $('#addDay').onclick=()=>{if(cycle.children.length<16)addDay([3,0,0]);else $('#shiftError').textContent='Максимум 16 дней в цикле'}
  $('#shiftForm').onsubmit=async e=>{
    e.preventDefault()
    const day=$('#anchor').value,until=$('#until').value
    const days=Array.from(cycle.children,row=>{
      const [sel,t,h]=row.children
      return [sel.selectedIndex,t.disabled?0:minutes(t.value),h.disabled?0:Number(h.value)*60]
    })
    if(!days.length||until&&until<day){$('#shiftError').textContent='Проверьте даты и добавьте хотя бы один день';return}
    const title=JSON.stringify([until,days])
    try{await plans.save({id:'shift4',day,title,who:'a',start:'',end:''});rota.close();select(day)}
    catch{$('#shiftError').textContent='Не удалось сохранить график'}
  }
  $('#rota .delete').onclick=async()=>{
    if(!confirm('Убрать все смены и отсыпные?'))return
    try{await plans.remove('shift4');rota.close()}catch{$('#shiftError').textContent='Нет связи'}
  }
  for(const d of [rota,$('#guide')])d.querySelector('.icon').onclick=()=>d.close()
  $('#quickClient').onclick=$('#client').onclick=()=>openEditor(null,'10:00','11:00',true)
  $('#lengths').onclick=e=>{
    if(!e.target.dataset.min)return
    const end=minutes($('#start').value)+Number(e.target.dataset.min)
    if(end>=1440||!Number.isFinite(end)){$('.error').textContent='Выберите начало пораньше';return}
    $('#end').value=hm(end);$('.error').textContent=''
  }
  let code=''
  $('#widget').onclick=()=>{
    $('#guide').showModal()
    if(!code)fetch('widget.js?v=work3').then(r=>r.ok?r.text():'').then(s=>code=s).catch(()=>{})
  }
  async function copy(b,s){
    if(!s)return alert('Откройте опубликованную версию и проверьте соединение')
    try{await navigator.clipboard.writeText(s);const old=b.textContent;b.textContent='Скопировано';setTimeout(()=>b.textContent=old,1800)}
    catch{prompt('Скопируйте текст',s)}
  }
  $('#copyScript').onclick=e=>copy(e.target,code)
  $('#copyInvite').onclick=e=>{
    const k=localStorage.getItem('pv1:family')
    if(!k)return alert('Сначала подключите общий календарь через А И')
    copy(e.target,location.href.split('#')[0]+'#'+k)
  }

  $('.family').onclick = $('.status').onclick = () => window.plans.connect();
  $('#prev').onclick = () => move(-1);
  $('#next').onclick = () => move(1);
  $('.today').onclick = () => select(stamp(new Date()));
  $('.add').onclick = () => work?$('#client').click():openEditor();
  document.querySelectorAll('.tabs button:not(#widget)').forEach((b,n) => b.onclick = () => { ideas=n===2;work=n===1;render(); });
  document.querySelectorAll('.people button').forEach((b,n) => b.onclick = () => { who=people[n]; fields(); });
  $('.toggle').onclick = () => { isIdea=!isIdea; fields(); };
  $('.dialog-head button').onclick = () => editor.close();
  editor.oncancel = e => { if (busy) e.preventDefault(); };
  $('#start').onchange = () => {
    const t = $('#start').value;
    if(t && t >= $('#end').value) $('#end').value = hm(Math.min(minutes(t)+60,1439));
  };
  $('form').onsubmit = e => { e.preventDefault(); commit(false); };
  $('.delete').onclick = () => commit(true);
  render();
  window.plans.watch((data,status) => {
    items = data.map(decodePlan);
    $('.status').textContent = status;
    render();
  });
  document.addEventListener('visibilitychange',()=> { if(!document.hidden) render(); });
})();
