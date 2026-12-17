const $=s=>document.querySelector(s)
const paths={
 home:'M3 10L12 3 21 10V21H15V14H9V21H3Z',
 library:'M4 4V20M9 4V20M14 5L20 20',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-3 6-5 2 3-6Z',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 play:'M6 4L20 12 6 20Z',plus:'M4 12H20M12 4V20',arrow:'M3 12H21M14 5L21 12 14 19',
 settings:'M3 7H6M10 7H21M3 17H14M18 17H21M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 cube:'M12 2L22 7V17L12 22 2 17V7ZM2 7L12 12 22 7M12 12V22',
 bolt:'M14 2L4 14H11L10 22 20 9H13Z',
 eye:'M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 download:'M12 3V16M6 10L12 16 18 10M4 17V21H20V17',
 layers:'M2 7L12 2 22 7 12 12ZM2 12L12 17 22 12M2 17L12 22 22 17'
}
const icon=name=>'<svg viewBox="0 0 24 24" fill="'+(name==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[name]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i))
const pixel=[
 ['00011000','00133100','01333310','00011000','00133100','01333310','13333331','00022000'],
 ['00033000','03333330','33333333','22333311','22221111','22221111','02221110','00021000'],
 ['00003300','00033200','00332100','03321000','13210000','01210000','21001000','10000000']
]
function art(n){
 return '<svg viewBox="0 0 8 8">'+pixel[n].map((line,y)=>[...line].map((c,x)=>'<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+['none','#777','#bbb','white'][c]+'"/>').join('')).join('')+'</svg>'
}
let timer,state,current,page='home'
function toast(msg){
 clearTimeout(timer)
 $('output').textContent=msg
 $('output').hidden=false
 timer=setTimeout(()=>$('output').hidden=true,5500)
}
async function api(action,data={}){
 const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Absolute':key},body:JSON.stringify(data)})
 const result=await response.json()
 if(result.error)throw Error(result.error)
 return result
}
window.onunhandledrejection=e=>toast(e.reason.message)
function card(parent,image,name,info,end,fn){
 const b=document.createElement('button')
 b.className='card'
 b.innerHTML='<div class="art">'+image+'</div><b></b><i>'+icon(end)+'</i>'
 const sub=document.createElement('span')
 sub.textContent=info
 b.querySelector('b').textContent=name
 b.querySelector('b').append(sub)
 b.onclick=fn
 $(parent).append(b)
 return b
}
function show(next){
 page=next
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page))
 $('#hero').hidden=page!=='home'
 $('#library').hidden=page==='discover'
 $('#discover').hidden=page==='library'
 $('#all').hidden=page==='discover'
 $('#search').hidden=page!=='discover'
 $('#heading').textContent=page==='discover'?'Моды Fabric':'Популярные моды'
 $('#profiles').replaceChildren()
 for(const p of state.profiles){
   const b=card('#profiles',art(p.icon),p.name,p.loader+' • '+p.version,'play',()=>{
     localStorage.selected=p.id
     select()
     show('home')
   })
   b.classList.toggle('selected',p===current)
 }
 renderMods(['sodium','iris','fabric-api','lithium','modmenu','indium'].slice(0,page==='home'?3:6))
}
function select(){
 current=state.profiles.find(p=>p.id===localStorage.selected)||state.profiles[0]
 $('h1').textContent=current.name
 $('#meta').innerHTML=icon('cube')+' Minecraft '+current.version+' &nbsp;·&nbsp; '+icon('layers')+current.loader
}
async function refresh(){
 state=await api('state')
 $('#user span').textContent=state.user||'Войти'
 $('#count').textContent=state.profiles.length
 select()
 show(page)
 progress(state)
}
function progress(s){
 $('#status').textContent=s.status
 $('#play').disabled=s.busy
 if(s.busy)setTimeout(async()=>progress(await api('state')),1200)
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>show(b.dataset.page))
const dialog=$('dialog')
function modal(title,html,button,action){
 $('dialog h2').textContent=title
 $('#fields').innerHTML=html
 $('#submit').textContent=button
 $('#form').onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target))
   dialog.close()
   await action(data)
 }
 dialog.showModal()
}
$('#close').onclick=()=>dialog.close()
function edit(p){
 modal(p?'Настройки сборки':'Новая сборка',
 '<label>Название<input name="name" required maxlength="35"></label><label>Версия Minecraft<input name="version" required></label><label>Загрузчик<select name="loader"><option>Fabric</option><option>Vanilla</option></select></label><label>Память (ГБ)<input type="number" min="1" max="32" name="ram" required></label>',
 'Сохранить',async data=>{
   localStorage.selected=(await api('save',{...data,id:p?.id})).id
   await refresh()
 })
 for(const [k,v] of Object.entries({name:'',version:'1.21.1',loader:'Fabric',ram:4}))
   $('#form').elements[k].value=p?.[k]??v
}
$('#edit').onclick=()=>edit(current)
$('#create').onclick=()=>edit()
$('#user').onclick=async()=>{
 if(state.user)modal(state.user,'Завершить сеанс Microsoft в Absolute?','Выйти',async()=>{await api('logout');await refresh()})
 else location.href=(await api('login')).url
}
$('#play').onclick=async()=>{
 if(!state.user)return $('#user').click()
 await api('play',{id:current.id})
 await refresh()
}
function renderMods(items){
 $('#mods').replaceChildren()
 if(!items.length)$('#mods').textContent='Ничего не найдено'
 items.forEach((slug,n)=>card('#mods',icon(['bolt','eye','layers'][n%3]),({'sodium':'Sodium','iris':'Iris Shaders','fabric-api':'Fabric API'})[slug]||slug,'Modrinth • Fabric','download',()=>{
   const profiles=state.profiles.filter(p=>p.loader==='Fabric')
   if(!profiles.length)return toast('Сначала создайте сборку Fabric')
   modal(slug,'<label>Сборка<select name="id"></select></label>Моды выполняют сторонний код. Устанавливайте только проверенные моды. Зависимости устанавливаются отдельно.','Установить',async data=>{
     toast('Загрузка…')
     await api('mod',{...data,slug})
     toast('Установлено • '+slug)
     await refresh()
   })
   profiles.forEach(p=>$('select').add(new Option(p.name+' • '+p.version+(p.mods?.[slug]?' • '+p.mods[slug]:''),p.id,false,p===current)))
 }))
}
$('#search').onsubmit=async e=>{
 e.preventDefault()
 const result=await api('search',{query:e.target.elements.query.value})
 if(page==='discover')renderMods(result.items)
}
refresh()
