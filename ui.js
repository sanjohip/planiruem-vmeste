(() => {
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
    const dots = new Map();
    for (const e of items) {
      if (!dots.has(e.day)) dots.set(e.day,new Set());
      dots.get(e.day).add(e.who);
    }
    const grid = $('.grid');
    grid.replaceChildren();
    for (let n=1-offset;n<=count-offset;n++) {
      const current = new Date(year,month,n,12);
      const key = stamp(current);
      const button = document.createElement('button');
      button.className = 'day'+(current.getMonth()!==month?' outside':'')+(key===selected?' selected':'')+(key===today?' current':'');
      const marks = people.filter(p => dots.get(key)?.has(p));
      button.setAttribute('aria-label',[pretty(current,{day:'numeric', month:'long',weekday:'long'}), ...marks.map(p=>names[p])].join(', '));
      button.setAttribute('aria-pressed',String(key===selected));
      if(key===today) button.setAttribute('aria-current','date');
      button.innerHTML = '<span class="num">'+current.getDate()+'</span><span class="dots">'+ marks.map(p=>'<i class="'+p+'"></i>').join('')+'</span>';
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
      b.className = 'event '+item.who;
      b.innerHTML = '<span class="time"><span></span><small></small></span><span class="description"><strong></strong><small></small></span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
      b.querySelector('.time span').textContent = ideas ? '☆' : item.start;
      b.querySelector('.time small').textContent = ideas ? '' : item.end;
      b.querySelector('strong').textContent = item.title;
      b.querySelector('.description small').textContent = names[item.who];
      b.onclick = () => openEditor(item);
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
      const active = ideas===Boolean(n);
      b.classList.toggle('active',active);
      b.setAttribute('aria-pressed',String(active));
    });
    if (ideas) return events(items.filter(e=>!e.day));
    calendar();
    const list = items.filter(e=>e.day===selected).sort((a,b)=>a.start.localeCompare(b.start));
    events(list);
    free(list);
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

  function openEditor(item=null,start='18:00',end='19:00') {
    editing = item;
    isIdea = ideas;
    who = item?.who || 'both';
    $('#title').value = item?.title || '';
    $('#date').value = item?.day || selected;
    $('#start').value = item?.start || start;
    $('#end').value = item?.end || end;
    $('.delete').hidden = !item;
    fields();
    editor.showModal();
  }

  async function commit(remove) {
    if (busy) return;
    const title = $('#title').value.trim();
    const day = isIdea?'':$('#date').value;
    const start = isIdea?'':$('#start').value, end = isIdea?'':$('#end').value;
    if (!remove && !title) { $('.error').textContent = 'Напишите название'; return; }
    if (!remove && !isIdea && end<=start) { $('.error').textContent = 'Конец должен быть позже начала'; return; }
    if (remove && !confirm('Удалить «'+editing.title+'»?')) return;
    busy = true;
    $('form').inert = true;
    $('.error').textContent = remove?'Удаляем…':'Сохраняем…';
    try {
      if (remove) await window.plans.remove(editing.id);
      else {
        const payload = {title,day,start,end,who};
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
  $('.family').onclick = $('.status').onclick = () => window.plans.connect();
  $('#prev').onclick = () => move(-1);
  $('#next').onclick = () => move(1);
  $('.today').onclick = () => select(stamp(new Date()));
  $('.add').onclick = () => openEditor();
  document.querySelectorAll('.tabs button').forEach((b,n) => b.onclick = () => { ideas=Boolean(n); render(); });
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
    items = data;
    $('.status').textContent = status;
    render();
  });
  document.addEventListener('visibilitychange',()=> { if(!document.hidden) render(); });
})();
