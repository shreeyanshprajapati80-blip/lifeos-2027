'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const day=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const add=(s,n)=>{const d=day(s);d.setDate(d.getDate()+n);return iso(d)};
const today=()=>iso(new Date());
const nice=s=>s?day(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'No date';
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const PAGES=[['home','🏠','Home'],['tasks','✅','Tasks'],['calendar','📅','Calendar'],['goals','🎯','Goals'],['vision','🌟','Vision'],['notes','📝','Notes'],['settings','⚙️','Settings']];
const blank=()=>({tasks:[],goals:[],notes:[],boards:[{id:'b1',name:'My 2027',cards:[]}],countdowns:[],set:{theme:'light',acc:'#4f46e5',hide:[]}});
let S=blank(), db=null;
const ui={filter:'open',q:'',cat:'',mode:'list',cal:'month',date:today()<'2027-01-01'?'2027-01-01':today(),board:'b1',note:null,nq:'',folder:''};

function openDB(){return new Promise(res=>{try{const r=indexedDB.open('lifeos2027',1);r.onupgradeneeded=()=>r.result.createObjectStore('s');r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)}catch(e){res(null)}})}
function load(){return new Promise(res=>{if(!db){try{res(JSON.parse(localStorage.lifeos2027||'null'))}catch(e){res(null)}return}const r=db.transaction('s').objectStore('s').get('state');r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)})}
function save(){const fail=()=>alert('Data save nahi hua. Storage full ya blocked ho sakta hai. Settings se backup le lo.');
 try{if(!db){localStorage.lifeos2027=JSON.stringify(S);return}const t=db.transaction('s','readwrite');t.objectStore('s').put(S,'state');t.onerror=t.onabort=fail}catch(e){fail()}}
const commit=()=>{save();render()};

const goalOpts=()=>[['','None'],...S.goals.map(g=>[g.id,g.title])];
const cats=()=>[...new Set(S.tasks.map(t=>t.cat).filter(Boolean))];
const late=t=>t.status!=='done'&&t.date&&t.date<today();
function progress(g){const all=[...g.miles.map(m=>m.done),...S.tasks.filter(t=>t.goal===g.id).map(t=>t.status==='done')];return all.length?Math.round(100*all.filter(Boolean).length/all.length):0}
const bar=p=>`<div class="bar"><i style="width:${p}%"></i></div>`;

function form(title,fields,done,onDelete,extra=''){
 const d=$('#dlg');
 d.innerHTML=`<form><h3>${esc(title)}</h3>${fields.map(([k,l,v,type,opts])=>`<label>${esc(l)}${
  type==='select'?`<select name="${k}">${opts.map(o=>{const[val,txt]=Array.isArray(o)?o:[o,o];return`<option value="${esc(val)}"${val===v?' selected':''}>${esc(txt)}</option>`}).join('')}</select>`
  :type==='area'?`<textarea name="${k}" rows="4">${esc(v)}</textarea>`
  :`<input name="${k}" type="${type||'text'}" value="${esc(v)}"${k==='title'||k==='name'?' required':''}>`}</label>`).join('')}
  <div class="row" style="margin-top:14px"><button class="pri">Save</button><button type="button" data-c>Cancel</button><span class="sp"></span>${extra}${onDelete?'<button type="button" data-d class="late">Delete</button>':''}</div></form>`;
 d.querySelector('form').onsubmit=e=>{e.preventDefault();done(Object.fromEntries(new FormData(e.target)));d.close();commit()};
 d.querySelector('[data-c]').onclick=()=>d.close();
 if(onDelete)d.querySelector('[data-d]').onclick=()=>{if(confirm('Delete karna hai?')){onDelete();d.close();commit()}};
 d.showModal();
}
function editTask(id,preset={}){
 const old=S.tasks.find(t=>t.id===id);
 const t=old||{id:uid(),title:'',date:today(),time:'',pri:'Medium',cat:'',repeat:'None',status:'todo',goal:'',subs:[],focus:false,...preset};
 form(old?'Edit task':'New task',[['title','Task',t.title],['date','Date',t.date,'date'],['time','Time',t.time,'time'],
  ['pri','Priority',t.pri,'select',['High','Medium','Low']],['cat','Category',t.cat],['repeat','Repeat',t.repeat,'select',['None','Daily','Weekly','Monthly']],
  ['status','Status',t.status,'select',[['todo','To do'],['doing','In progress'],['done','Done']]],['goal','Goal',t.goal,'select',goalOpts()],
  ['subs','Sub-tasks (ek line mein ek)',t.subs.map(s=>s.text).join('\n'),'area']],
 v=>{const subs=v.subs.split('\n').map(x=>x.trim()).filter(Boolean).map(text=>({text,done:t.subs.some(s=>s.text===text&&s.done)}));
  const status=v.status;delete v.status;Object.assign(t,v,{subs});if(!old)S.tasks.push(t);setStatus(t,status)},
 old&&(()=>S.tasks=S.tasks.filter(x=>x!==old)),
 old?'<button type="button" data-ics>Phone calendar</button>':'');
 const b=$('#dlg [data-ics]');if(b)b.onclick=()=>ics(old);
}
function nextDate(s,r){if(r==='Daily')return add(s,1);if(r==='Weekly')return add(s,7);const d=day(s),n=new Date(d.getFullYear(),d.getMonth()+1,1);n.setDate(Math.min(d.getDate(),new Date(n.getFullYear(),n.getMonth()+1,0).getDate()));return iso(n)}
function setStatus(t,status){
 t.status=status;t.doneOn=status==='done'?(t.doneOn||today()):'';
 if(status==='done'&&t.repeat!=='None'&&!t.spawned){t.spawned=true;S.tasks.push({...t,id:uid(),date:nextDate(t.date||today(),t.repeat),status:'todo',doneOn:'',spawned:false,focus:false,subs:t.subs.map(s=>({...s,done:false}))})}
}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function ics(t){
 if(!t.date){alert('Pehle date daalo.');return}
 const c=s=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,' ').replace(/([,;])/g,'\\$1');
 const d=t.date.replace(/-/g,''),time=t.time||'09:00';
 const rule=t.repeat!=='None'?`RRULE:FREQ=${t.repeat.toUpperCase()}\r\n`:'';
 download('task.ics',`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//LifeOS2027//EN\r\nBEGIN:VEVENT\r\nUID:${t.id}@lifeos\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g,'')}\r\nDTSTART:${d}T${time.replace(':','')}00\r\nDURATION:PT30M\r\n${rule}SUMMARY:${c(t.title)}\r\nBEGIN:VALARM\r\nTRIGGER:-PT15M\r\nACTION:DISPLAY\r\nDESCRIPTION:${c(t.title)}\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`,'text/calendar');
}
function taskRow(t){
 const sub=t.subs.length?` · ${t.subs.filter(s=>s.done).length}/${t.subs.length} sub-tasks`:'';
 return`<div class="item ${t.status==='done'?'done':''}" draggable="true" data-drag="${t.id}">
 <input type="checkbox" aria-label="Done" data-a="toggle" data-id="${t.id}" ${t.status==='done'?'checked':''}>
 <div class="sp"><div class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}</div>
 <div class="mut ${late(t)?'late':''}">${nice(t.date)} ${esc(t.time)} <span class="chip p-${t.pri}">${t.pri}</span> ${t.cat?`<span class="chip">${esc(t.cat)}</span>`:''}${sub}</div>
 ${t.subs.map((s,i)=>`<label class="row mut"><input type="checkbox" data-a="sub" data-id="${t.id}" data-i="${i}" ${s.done?'checked':''}>${esc(s.text)}</label>`).join('')}</div>
 <button class="x" data-a="focus" data-id="${t.id}" aria-label="Focus" aria-pressed="${t.focus}">${t.focus?'★':'☆'}</button></div>`;
}
const rows=(list,empty)=>list.length?list.map(taskRow).join(''):`<div class="mut">${empty}</div>`;
const byDate=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'').localeCompare(b.time||'');

const V={};
V.home=()=>{
 const t=today(),due=S.tasks.filter(x=>x.date===t||x.doneOn===t||late(x));
 const score=due.length?Math.round(100*due.filter(x=>x.status==='done').length/due.length):0;
 const sec={
  score:['Din ka score',`<div class="big">${score}%</div>${bar(score)}<div class="mut">${due.filter(x=>x.status==='done').length} / ${due.length} kaam ho gaye</div>`],
  focus:['Top 3 focus',rows(S.tasks.filter(x=>x.focus&&x.status!=='done').sort(byDate).slice(0,3),'Kisi task par ☆ dabao.')],
  today:['Aaj ke kaam',rows(S.tasks.filter(x=>x.date===t).sort(byDate),'Aaj ke liye kuch nahi. + Task dabao.')],
  overdue:['Late kaam',rows(S.tasks.filter(late).sort(byDate),'Koi kaam late nahi.')],
  count:['Countdowns',[{id:'ny',name:'New Year 2027',date:'2027-01-01'},...S.countdowns].map(c=>{const n=Math.round((day(c.date)-day(t))/864e5);return n<0&&c.id==='ny'?'':`<div class="item"><span class="sp">${esc(c.name)}</span><b>${n>0?n+' din':n===0?'Aaj':'Ho gaya'}</b>${c.id==='ny'?'':`<button class="x" data-a="delcount" data-id="${c.id}" aria-label="Delete">✕</button>`}</div>`}).join('')+'<button data-a="newcount">+ Countdown</button>'],
  goals:['Goal progress',S.goals.length?S.goals.map(g=>`<div>${esc(g.title)} <span class="mut">${progress(g)}%</span></div>${bar(progress(g))}`).join(''):'<div class="mut">Goals page par pehla goal banao.</div>']
 };
 return`<h2>${new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</h2><div class="grid">${Object.entries(sec).filter(([k])=>!S.set.hide.includes(k)).map(([,[h,b]])=>`<section class="card"><h3>${h}</h3>${b}</section>`).join('')}</div>`;
};
function filtered(){const q=ui.q.toLowerCase();return S.tasks.filter(t=>(ui.mode==='board'||ui.filter==='all'||(ui.filter==='done')===(t.status==='done'))&&(!ui.cat||t.cat===ui.cat)&&(t.title+' '+t.cat).toLowerCase().includes(q)).sort(byDate)}
function taskList(){
 if(ui.mode==='list')return`<div class="card">${rows(filtered(),'Koi task nahi mila.')}</div>`;
 return`<div class="kan">${[['todo','To do'],['doing','In progress'],['done','Done']].map(([k,l])=>`<div class="card col" data-drop-status="${k}"><h3>${l}</h3>${filtered().filter(t=>t.status===k).map(taskRow).join('')}</div>`).join('')}</div>`;
}
V.tasks=()=>`<h2>Tasks</h2><div class="row card"><input id="q" class="sp" placeholder="Search" value="${esc(ui.q)}">
 <select id="filter">${[['open','Pending'],['done','Done'],['all','All']].map(([v,l])=>`<option value="${v}" ${ui.filter===v?'selected':''}>${l}</option>`).join('')}</select>
 <select id="cat"><option value="">All categories</option>${cats().map(c=>`<option ${ui.cat===c?'selected':''}>${esc(c)}</option>`).join('')}</select>
 <button data-a="mode" data-v="list" class="${ui.mode==='list'?'on':''}">List</button><button data-a="mode" data-v="board" class="${ui.mode==='board'?'on':''}">Kanban</button></div><div id="list">${taskList()}</div>`;

function cell(s,month){const list=S.tasks.filter(t=>t.date===s).sort(byDate);return`<div class="day ${month!=null&&day(s).getMonth()!==month?'out':''} ${s===today()?'now':''}" data-a="pickday" data-v="${s}" data-drop-date="${s}" role="button" tabindex="0">${day(s).getDate()}${list.slice(0,3).map(t=>`<div class="ev ${t.status==='done'?'d':''}" draggable="true" data-drag="${t.id}">${esc(t.title)}</div>`).join('')}${list.length>3?`<div>+${list.length-3}</div>`:''}</div>`}
V.calendar=()=>{
 const d=day(ui.date),y=d.getFullYear(),m=d.getMonth();let title,body;
 const heads=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<div class="mut">${x}</div>`).join('');
 const mon=s=>add(s,-((day(s).getDay()+6)%7));
 if(ui.cal==='day'){title=nice(ui.date);body=`<div class="card">${rows(S.tasks.filter(t=>t.date===ui.date).sort(byDate),'Is din koi kaam nahi.')}<p><button class="pri" data-a="newon" data-v="${ui.date}">+ Is din task</button></p></div>`}
 else if(ui.cal==='week'){const s=mon(ui.date);title=`${nice(s)} – ${nice(add(s,6))}`;body=`<div class="cal">${heads}${[...Array(7)].map((_,i)=>cell(add(s,i))).join('')}</div>`}
 else if(ui.cal==='month'){const first=iso(new Date(y,m,1)),s=mon(first),n=Math.ceil(((day(first).getDay()+6)%7+new Date(y,m+1,0).getDate())/7)*7;title=`${MONTHS[m]} ${y}`;body=`<div class="cal">${heads}${[...Array(n)].map((_,i)=>cell(add(s,i),m)).join('')}</div>`}
 else{title=String(y);const busy=new Set(S.tasks.map(t=>t.date));body=`<div class="year">${MONTHS.map((n,i)=>`<div class="card" style="margin:0"><button class="x" data-a="pickmonth" data-v="${iso(new Date(y,i,1))}"><b>${n}</b></button><div class="mini">${'<span></span>'.repeat((new Date(y,i,1).getDay()+6)%7)}${[...Array(new Date(y,i+1,0).getDate())].map((_,k)=>{const x=k+1;return busy.has(iso(new Date(y,i,x)))?`<b>${x}</b>`:`<span>${x}</span>`}).join('')}</div></div>`).join('')}</div>`}
 return`<h2>${title}</h2><div class="row card">${['day','week','month','year'].map(c=>`<button data-a="cal" data-v="${c}" class="${ui.cal===c?'on':''}">${c[0].toUpperCase()+c.slice(1)}</button>`).join('')}<span class="sp"></span><button data-a="move" data-v="-1" aria-label="Previous">‹</button><button data-a="now">Today</button><button data-a="move" data-v="1" aria-label="Next">›</button></div>${body}`;
};
V.goals=()=>`<h2>Goals</h2><p><button class="pri" data-a="newgoal">+ Yearly goal</button></p><div class="grid">${S.goals.map(g=>`<section class="card"><div class="row"><h3 class="sp t" data-a="editgoal" data-id="${g.id}">${esc(g.title)} ✎</h3><b>${progress(g)}%</b></div><div class="mut">${esc(g.why)}</div>${bar(progress(g))}
 <b class="mut">Monthly milestones</b>${[...g.miles].sort((a,b)=>a.month-b.month).map(x=>`<div class="item ${x.done?'done':''}"><input type="checkbox" aria-label="Done" data-a="mile" data-id="${g.id}" data-m="${x.id}" ${x.done?'checked':''}><span class="sp t">${MONTHS[x.month]}: ${esc(x.text)}</span><button class="x" data-a="delmile" data-id="${g.id}" data-m="${x.id}" aria-label="Delete">✕</button></div>`).join('')}
 <button data-a="newmile" data-id="${g.id}">+ Milestone</button><p><b class="mut">Linked tasks</b></p>${rows(S.tasks.filter(t=>t.goal===g.id).sort(byDate),'Abhi koi task nahi.')}<button data-a="goaltask" data-id="${g.id}">+ Task</button></section>`).join('')||'<div class="card mut">Apna pehla 2027 goal banao.</div>'}</div>`;
function editGoal(id){const old=S.goals.find(g=>g.id===id),g=old||{id:uid(),title:'',why:'',miles:[]};
 form(old?'Edit goal':'New goal',[['title','Goal',g.title],['why','Ye kyun zaroori hai?',g.why,'area']],v=>{Object.assign(g,v);if(!old)S.goals.push(g)},old&&(()=>{S.goals=S.goals.filter(x=>x!==old);S.tasks.forEach(t=>{if(t.goal===id)t.goal=''})}))}

const board=()=>S.boards.find(b=>b.id===ui.board)||(ui.board=S.boards[0].id,S.boards[0]);
V.vision=()=>{const b=board();return`<h2>Vision board</h2><div class="row card"><select id="boardsel">${S.boards.map(x=>`<option value="${x.id}" ${x===b?'selected':''}>${esc(x.name)}</option>`).join('')}</select><button data-a="newboard">+ Board</button><button data-a="renboard">Rename</button>${S.boards.length>1?'<button data-a="delboard">Delete board</button>':''}<span class="sp"></span><label class="row"><input id="photo" type="file" accept="image/*" aria-label="Add photo"></label><button data-a="newcard" data-v="quote">+ Quote</button><button data-a="newcard" data-v="dream">+ Dream card</button></div>
 <div id="board">${b.cards.map(c=>{const g=S.goals.find(x=>x.id===c.goal);return`<div class="pin" data-card="${c.id}" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px">${c.img?`<img src="${esc(c.img)}" alt="">`:`<p>${c.kind==='quote'?`<i>“${esc(c.text)}”</i>`:`🌟 <b>${esc(c.text)}</b>`}</p>`}${g?`<div class="cap">🎯 ${esc(g.title)}</div>`:''}<button class="del" data-a="delcard" data-id="${c.id}" aria-label="Delete">✕</button><button class="del" style="right:auto;left:2px" data-a="editcard" data-id="${c.id}" aria-label="Edit">✎</button><div class="rs"></div></div>`}).join('')}</div><p class="mut">Card ko kheench kar jagah badlo. Neeche ke rangeen kone se size badlo.</p>`};
function newCardPos(){const n=board().cards.length;return{x:10+(n%2)*165,y:10+Math.floor(n/2)*165,w:150,h:150}}
function addPhoto(file){const url=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);board().cards.push({id:uid(),kind:'photo',text:'',goal:'',img:c.toDataURL('image/jpeg',.82),...newCardPos()});commit()};im.onerror=()=>alert('Ye photo nahi khuli. JPG ya PNG try karo.');im.src=url}
function dragCards(){const el=$('#board');if(!el)return;el.onpointerdown=e=>{const p=e.target.closest('.pin');if(!p||e.target.closest('button'))return;const c=board().cards.find(x=>x.id===p.dataset.card),size=e.target.classList.contains('rs'),sx=e.clientX,sy=e.clientY,o={...c};e.preventDefault();p.style.zIndex=2;p.setPointerCapture(e.pointerId);
 p.onpointermove=m=>{const dx=m.clientX-sx,dy=m.clientY-sy;if(size){c.w=Math.max(90,o.w+dx);c.h=Math.max(70,o.h+dy);p.style.width=c.w+'px';p.style.height=c.h+'px'}else{c.x=Math.max(0,o.x+dx);c.y=Math.max(0,o.y+dy);p.style.left=c.x+'px';p.style.top=c.y+'px'}};
 p.onpointerup=p.onpointercancel=()=>{p.onpointermove=null;p.style.zIndex='';el.append(p);const list=board().cards;list.splice(list.indexOf(c),1);list.push(c);save()}}}

function noteList(){const q=ui.nq.toLowerCase();return S.notes.filter(n=>(!ui.folder||n.folder===ui.folder)&&(n.title+' '+n.body+' '+n.tags).toLowerCase().includes(q)).sort((a,b)=>b.pin-a.pin||b.at-a.at).map(n=>`<div class="item"><div class="sp t" data-a="opennote" data-id="${n.id}">${n.pin?'📌 ':''}<b>${esc(n.title||'Untitled')}</b><div class="mut">${esc(n.folder)} ${esc(n.tags)}</div></div></div>`).join('')||'<div class="mut">Koi note nahi.</div>'}
V.notes=()=>{const n=S.notes.find(x=>x.id===ui.note);
 if(n)return`<div class="row"><button data-a="closenote">‹ Back</button><span class="sp"></span><button data-a="pinnote">${n.pin?'Unpin':'Pin'}</button><button data-a="delnote" class="late">Delete</button></div>
 <div class="card"><input data-n="title" placeholder="Title" value="${esc(n.title)}" style="width:100%;font-weight:600"><div class="row" style="margin:8px 0"><input data-n="folder" placeholder="Folder" value="${esc(n.folder)}" class="sp"><input data-n="tags" placeholder="#tags" value="${esc(n.tags)}" class="sp"></div>
 <div class="row"><select data-n="link" class="sp"><option value="">Kisi task ya goal se link nahi</option>${[...S.goals.map(g=>['g:'+g.id,'Goal: '+g.title]),...S.tasks.map(t=>['t:'+t.id,'Task: '+t.title])].map(([v,l])=>`<option value="${v}" ${n.link===v?'selected':''}>${esc(l)}</option>`).join('')}</select></div>
 <textarea data-n="body" rows="12" placeholder="Likhna shuru karo, apne aap save hoga" style="width:100%;margin-top:8px">${esc(n.body)}</textarea>
 <h3>Checklist</h3>${n.checks.map((c,i)=>`<div class="item ${c.done?'done':''}"><input type="checkbox" aria-label="Done" data-a="check" data-i="${i}" ${c.done?'checked':''}><span class="sp t">${esc(c.text)}</span><button class="x" data-a="delcheck" data-i="${i}" aria-label="Delete">✕</button></div>`).join('')}<form id="addcheck" class="row"><input name="x" class="sp" placeholder="Naya item"><button>Add</button></form></div>`;
 const folders=[...new Set(S.notes.map(x=>x.folder).filter(Boolean))];
 return`<h2>Notes</h2><div class="row card"><input id="nq" class="sp" placeholder="Search" value="${esc(ui.nq)}"><select id="folder"><option value="">All folders</option>${folders.map(f=>`<option ${ui.folder===f?'selected':''}>${esc(f)}</option>`).join('')}</select><button class="pri" data-a="newnote">+ Note</button></div><div class="card" id="nlist">${noteList()}</div>`};

const SECTIONS=[['score','Din ka score'],['focus','Top 3 focus'],['today','Aaj ke kaam'],['overdue','Late kaam'],['count','Countdowns'],['goals','Goal progress']];
V.settings=()=>`<h2>Settings</h2><div class="card"><div class="row"><button data-a="theme">${S.set.theme==='dark'?'Light mode':'Dark mode'}</button><label class="row">Accent colour <input id="acc" type="color" value="${esc(S.set.acc)}"></label></div></div>
 <div class="card"><h3>Dashboard sections</h3>${SECTIONS.map(([k,l])=>`<label class="row"><input type="checkbox" data-a="section" data-v="${k}" ${S.set.hide.includes(k)?'':'checked'}>${l}</label>`).join('')}</div>
 <div class="card"><h3>Backup</h3><p class="mut">Data sirf isi browser mein save hota hai. Har hafte backup le lo.</p><div class="row"><button data-a="export">Backup download</button><label>Restore: <input id="import" type="file" accept=".json"></label><button data-a="reset" class="late">Sab data mitao</button></div></div>`;

function page(){const p=location.hash.slice(1);return V[p]?p:'home'}
function render(){
 const p=page(),r=document.documentElement;r.dataset.theme=S.set.theme;r.style.setProperty('--acc',S.set.acc);
 $('#nav').innerHTML=PAGES.map(([k,i,l])=>`<a href="#${k}" class="${k===p?'on':''}"><span>${i}</span>${l}</a>`).join('');
 $('#view').innerHTML=V[p]();if(p==='vision')dragCards();
}
const note=()=>S.notes.find(n=>n.id===ui.note);
const A={
 toggle:(e,d)=>setStatus(S.tasks.find(t=>t.id===d.id),e.checked?'done':'todo'),
 sub:(e,d)=>S.tasks.find(t=>t.id===d.id).subs[d.i].done=e.checked,
 focus:(e,d)=>{const t=S.tasks.find(t=>t.id===d.id);if(!t.focus&&S.tasks.filter(x=>x.focus&&x.status!=='done').length>=3){alert('Focus mein 3 kaam hi. Pehle ek hatao.');return false}t.focus=!t.focus},
 mile:(e,d)=>S.goals.find(g=>g.id===d.id).miles.find(m=>m.id===d.m).done=e.checked,
 delmile:(e,d)=>{const g=S.goals.find(g=>g.id===d.id);g.miles=g.miles.filter(m=>m.id!==d.m)},
 delcount:(e,d)=>{S.countdowns=S.countdowns.filter(c=>c.id!==d.id)},
 check:(e,d)=>{note().checks[d.i].done=e.checked},
 delcheck:(e,d)=>{note().checks.splice(d.i,1)},
 pinnote:()=>{note().pin=!note().pin},
 delnote:()=>{if(!confirm('Note delete karein?'))return false;S.notes=S.notes.filter(n=>n.id!==ui.note);ui.note=null},
 newnote:()=>{const n={id:uid(),title:'',body:'',folder:ui.folder,tags:'',link:'',pin:false,checks:[],at:Date.now()};S.notes.push(n);ui.note=n.id},
 delcard:(e,d)=>{if(!confirm('Card delete karein?'))return false;board().cards=board().cards.filter(c=>c.id!==d.id)},
 delboard:()=>{if(!confirm('Poora board delete karein?'))return false;S.boards=S.boards.filter(b=>b.id!==ui.board);ui.board=S.boards[0].id},
 theme:()=>{S.set.theme=S.set.theme==='dark'?'light':'dark'},
 section:(e,d)=>{S.set.hide=e.checked?S.set.hide.filter(x=>x!==d.v):[...S.set.hide,d.v]}
};
// UI-only actions: no data change
const U={
 edit:(e,d)=>editTask(d.id),
 mode:(e,d)=>{ui.mode=d.v;render()},
 cal:(e,d)=>{ui.cal=d.v;render()},
 now:()=>{ui.date=today();render()},
 move:(e,d)=>{const n=+d.v,x=day(ui.date);if(ui.cal==='day')ui.date=add(ui.date,n);else if(ui.cal==='week')ui.date=add(ui.date,7*n);else if(ui.cal==='month')ui.date=iso(new Date(x.getFullYear(),x.getMonth()+n,1));else ui.date=iso(new Date(x.getFullYear()+n,0,1));render()},
 pickday:(e,d)=>{ui.date=d.v;ui.cal='day';render()},
 pickmonth:(e,d)=>{ui.date=d.v;ui.cal='month';render()},
 newon:(e,d)=>editTask(null,{date:d.v}),
 goaltask:(e,d)=>editTask(null,{goal:d.id}),
 newgoal:()=>editGoal(),
 editgoal:(e,d)=>editGoal(d.id),
 newmile:(e,d)=>form('New milestone',[['title','Milestone',''],['month','Month','0','select',MONTHS.map((m,i)=>[String(i),m])]],v=>S.goals.find(g=>g.id===d.id).miles.push({id:uid(),text:v.title,month:+v.month,done:false})),
 newcount:()=>form('New countdown',[['name','Kis cheez ka?',''],['date','Date',today(),'date']],v=>{if(v.date)S.countdowns.push({id:uid(),...v})}),
 newboard:()=>form('New board',[['name','Board name','']],v=>{const b={id:uid(),name:v.name,cards:[]};S.boards.push(b);ui.board=b.id}),
 renboard:()=>form('Rename board',[['name','Board name',board().name]],v=>board().name=v.name),
 newcard:(e,d)=>form('New card',[['title',d.v==='quote'?'Quote':'Sapna',''],['goal','Goal','','select',goalOpts()]],v=>board().cards.push({id:uid(),kind:d.v,text:v.title,goal:v.goal,img:'',...newCardPos()})),
 editcard:(e,d)=>{const c=board().cards.find(c=>c.id===d.id);form('Edit card',[...(c.img?[]:[['text','Text',c.text,'area']]),['goal','Goal',c.goal,'select',goalOpts()]],v=>Object.assign(c,v))},
 opennote:(e,d)=>{ui.note=d.id;render()},
 closenote:()=>{ui.note=null;render()},
 export:()=>download(`lifeos-backup-${today()}.json`,JSON.stringify(S),'application/json'),
 reset:()=>{if(confirm('Sara data hamesha ke liye mit jayega. Pakka?')){S=blank();ui.note=null;commit()}}
};
document.addEventListener('click',e=>{
 if(e.target.id==='quick'){editTask();return}
 const el=e.target.closest('[data-a]');if(!el)return;const a=el.dataset.a;
 if(A[a]){if(A[a](el,el.dataset)===false)render();else commit()}else if(U[a])U[a](el,el.dataset);
});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.day')){e.preventDefault();e.target.click()}});
document.addEventListener('input',e=>{const t=e.target;
 if(t.id==='q'){ui.q=t.value;$('#list').innerHTML=taskList()}
 else if(t.id==='nq'){ui.nq=t.value;$('#nlist').innerHTML=noteList()}
 else if(t.dataset.n&&note()){note()[t.dataset.n]=t.value;note().at=Date.now();save()}
});
document.addEventListener('change',e=>{const t=e.target;
 if(t.id==='filter'){ui.filter=t.value;render()}
 else if(t.id==='cat'){ui.cat=t.value;render()}
 else if(t.id==='folder'){ui.folder=t.value;render()}
 else if(t.id==='boardsel'){ui.board=t.value;render()}
 else if(t.id==='acc'){S.set.acc=t.value;commit()}
 else if(t.id==='photo'&&t.files[0])addPhoto(t.files[0]);
 else if(t.id==='import'&&t.files[0])t.files[0].text().then(x=>{const d=JSON.parse(x);if(!valid(d))throw 0;if(confirm('Abhi ka data backup se badal jayega. Theek hai?')){S={...blank(),...d};commit()}}).catch(()=>alert('Ye sahi backup file nahi hai.'));
});
// Backup files are untrusted: ids and enum fields must be plain tokens
function valid(d){
 const ok=v=>v===undefined||/^[\w:#-]*$/.test(String(v));
 const walk=o=>!o||typeof o!=='object'||Object.entries(o).every(([k,v])=>(['id','pri','status','goal','link','x','y','w','h','month'].includes(k)?ok(v):true)&&walk(v));
 return d&&Array.isArray(d.tasks)&&Array.isArray(d.goals)&&Array.isArray(d.notes)&&Array.isArray(d.boards)&&d.boards.length>0&&walk(d);
}
document.addEventListener('submit',e=>{if(e.target.id!=='addcheck')return;e.preventDefault();const v=e.target.x.value.trim();if(v){note().checks.push({text:v,done:false});commit();$('#addcheck input').focus()}});
document.addEventListener('dragstart',e=>{const el=e.target.closest&&e.target.closest('[data-drag]');if(el)e.dataTransfer.setData('text/plain',el.dataset.drag)});
document.addEventListener('dragover',e=>{if(e.target.closest('[data-drop-date],[data-drop-status]'))e.preventDefault()});
document.addEventListener('drop',e=>{const el=e.target.closest('[data-drop-date],[data-drop-status]');if(!el)return;e.preventDefault();const t=S.tasks.find(t=>t.id===e.dataTransfer.getData('text/plain'));if(!t)return;if(el.dataset.dropDate)t.date=el.dataset.dropDate;else setStatus(t,el.dataset.dropStatus);commit()});
window.addEventListener('hashchange',()=>{ui.note=null;render()});
(async()=>{db=await openDB();const d=await load();if(d)S={...blank(),...d};render();if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})})();
