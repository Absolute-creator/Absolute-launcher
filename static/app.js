const $=s=>document.querySelector(s)
const paths={
 tiles:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
 rows:'M3 5H5M9 5H21M3 12H5M9 12H21M3 19H5M9 19H21',
 folder:'M2 6Q2 4 4 4H9L12 7H20Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18Z',
 tick:'M5 12L10 17 20 6',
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
 const upload=data instanceof FormData
 const headers={'X-Absolute':key}
 if(!upload)headers['Content-Type']='application/json'
 const response=await fetch('/api/'+action,{method:'POST',headers,body:upload?data:JSON.stringify(data)})
 if(response.status===413)throw Error('Размер файла превышает 256 МБ')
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
 $('#hero').classList.toggle('intro',!current)
 $('#library').hidden=page!=='home'||!current
 $('#starter').hidden=page!=='home'||!!current
 $('#discover').hidden=page!=='discover'
 $('#fabric').hidden=state.profiles.some(p=>p.loader==='Fabric')
 if(page==='discover')search()
 else drawProfiles()
}
function layout(mode){
 $('#profiles').classList.toggle('list',mode==='rows')
 for(const id of ['tiles','rows'])$('#'+id).setAttribute('aria-pressed',String(id===mode))
}
for(const id of ['tiles','rows'])$('#'+id).onclick=()=>{
 localStorage.layout=id
 layout(id)
}
layout(localStorage.layout||'tiles')
function drawProfiles(){
 const query=$('#filter').value.trim().toLowerCase()
 $('#profiles').replaceChildren()
 for(const p of state.profiles){
   if(![p.name,p.version,p.loader].join(' ').toLowerCase().includes(query))continue
   const b=card('#profiles',art(p.icon),p.name,p.loader+'  ·  '+p.version+'  ·  '+(p.ram||4)+' ГБ',p===current?'tick':'arrow',()=>{
     localStorage.selected=p.id
     select()
     show('home')
   })
   const cover=document.createElement('div')
   cover.className='cover'
   const badge=document.createElement('span')
   badge.textContent=p.installed?'Установлено':'Не скачано'
   cover.append(panorama(p.icon),badge)
   b.prepend(cover)
   b.classList.toggle('selected',p===current)
   b.setAttribute('aria-pressed',String(p===current))
 }
 if(!$('#profiles').children.length){
   const reset=document.createElement('button')
   reset.className='reset'
   reset.textContent='Ничего не найдено · Сбросить поиск'
   reset.onclick=()=>{$('#filter').value='';drawProfiles()}
   $('#profiles').append(reset)
 }
}
$('#filter').oninput=drawProfiles
$('#folder').onclick=()=>api('folder',{id:current.id})
$('#first').onclick=()=>edit()
$('#fabric').onclick=()=>edit(null,'Fabric')
card('#templates',art(1),'Vanilla','Классическая игра без модов','arrow',()=>edit(null,'Vanilla'))
card('#templates',art(0),'Fabric','Сборка с поддержкой модов','arrow',()=>edit(null,'Fabric'))
function select(){
 current=state.profiles.find(p=>p.id===localStorage.selected)||state.profiles[0]
 $('#hero canvas').getContext('2d').drawImage(scenes[current?.icon??0],0,0)
 $('.actions').hidden=!current
 $('#first').hidden=!!current
 $('#eyebrow').textContent=current?'ВЫБРАННАЯ СБОРКА':'MINECRAFT  /  JAVA EDITION'
 if(!current){
   $('h1').textContent='Начать игру'
   $('#meta').textContent='Создайте первую сборку и выберите версию Minecraft.'
   return
 }
 $('#install').hidden=current.installed
 $('#play').hidden=!current.installed
 $('#manage').hidden=current.loader!=='Fabric'
 $('#manage').lastChild.textContent='Моды · '+Object.keys(current.mods||{}).length
 $('h1').textContent=current.name
 $('#meta').innerHTML=icon('cube')+' Minecraft '+current.version+' &nbsp;·&nbsp; '+icon('layers')+current.loader+' &nbsp;·&nbsp; '+(current.ram||4)+' ГБ'
}
async function refresh(){
 state=await api('state')
 $('#user span').textContent=state.user||'Войти'
 $('#count').textContent=state.profiles.length
 select()
 show(page)
 progress(state)
}
let poll
function progress(s){
 clearTimeout(poll)
 $('#status').textContent=s.status
 $('#play').disabled=$('#install').disabled=s.busy
 if(s.busy)poll=setTimeout(async()=>{
   const next=await api('state')
   if(next.busy)progress(next)
   else await refresh()
 },800)
}
$('#install').onclick=async()=>{
 await api('install',{id:current.id})
 await refresh()
}
$('#manage').onclick=()=>{
 const id=current.id
 modal('Моды · '+current.name,
   '<div id="installed"></div><button type="button" id="browse">Открыть каталог Modrinth</button><label>Локальный мод Fabric (.jar)<input type="file" name="file" accept=".jar" required></label>Устанавливайте только доверенные файлы для выбранной версии игры.','Установить файл',async data=>{
    const body=new FormData()
    body.append('file',data.file)
    body.append('id',id)
    await api('import',body)
    await refresh()
    toast('Мод установлен')
   })
 $('#browse').onclick=()=>{dialog.close();show('discover')}
 const mods=Object.entries(current.mods||{})
 if(!mods.length)$('#installed').textContent='В сборке пока нет модов'
 for(const [slug,version] of mods){
   const row=document.createElement('div')
   row.className='row'
   row.textContent=slug+' · '+version
   const remove=document.createElement('button')
   remove.type='button'
   remove.textContent='Удалить'
   remove.onclick=()=>{
     modal('Удалить '+slug+'?', 'Файл мода будет удалён из этой сборки.', 'Удалить',async()=>{
       await api('remove',{id,slug})
       await refresh()
       $('#manage').click()
     })
   }
   row.append(remove)
   $('#installed').append(row)
 }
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
function edit(p,loader='Fabric'){
 modal(p?'Настройки сборки':'Новая сборка',
 '<label>Название<input name="name" required maxlength="35"></label><label>Версия Minecraft<select name="version" required></select><small id="source"></small></label><label>Загрузчик<select name="loader"><option>Fabric</option><option>Vanilla</option></select></label><label>Память (ГБ)<input type="number" min="1" max="32" name="ram" required></label>',
 'Сохранить',async data=>{
   localStorage.selected=(await api('save',{...data,id:p?.id,version:versions.value,loader:$('#form').elements.loader.value})).id
   page='home'
   $('#filter').value=''
   await refresh()
 })
 const icons=document.createElement('fieldset')
 icons.innerHTML='<legend>Значок сборки</legend>'
 for(let i=0;i<3;i++){
   const option=document.createElement('label')
   option.innerHTML='<input type="radio" name="icon" value="'+i+'" aria-label="'+['Ель','Блок','Меч'][i]+'">'+art(i)
   option.firstChild.checked=i===(p?.icon??(loader==='Fabric'?0:1))
   icons.append(option)
 }
 $('#fields').prepend(icons)
 const versions=$('#form').elements.version
 const source=$('#source')
 function options(items){
   const chosen=versions.value||p?.version||'1.21.1'
   versions.replaceChildren()
   for(const v of new Set([chosen,...items]))versions.add(new Option(v,v))
   versions.value=chosen
 }
 options(['1.21.4','1.21.1','1.20.6','1.20.4','1.20.1','1.19.4','1.18.2','1.16.5'])
 if(p){
   versions.disabled=$('#form').elements.loader.disabled=true
   source.textContent='Для смены версии создайте новую сборку'
 }else{
   source.textContent='Загрузка списка Mojang…'
   api('versions').then(result=>{options(result.items);source.textContent='Релизы Minecraft Java'})
     .catch(()=>source.textContent='Нет связи с Mojang. Доступен встроенный список.')
 }
 for(const [k,v] of Object.entries({name:'',version:'1.21.1',loader,ram:4}))
   $('#form').elements[k].value=p?.[k]??v
}
$('#edit').onclick=()=>edit(current)
$('#create').onclick=()=>edit()
$('#user').onclick=async()=>{
 if(state.user)modal(state.user,'Завершить сеанс Microsoft в Absolute?','Выйти',async()=>{await api('logout');await refresh()})
 else if(!state.configured){
   modal('Вход через Microsoft','<label>Client ID приложения Microsoft<input name="client" required placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"></label>Нужен публичный идентификатор зарегистрированного приложения с доступом к Minecraft Java API. Подробности в README.','Продолжить',async data=>{
     await api('client',data)
     await refresh()
     await login()
   })
 }else await login()
}
let authPoll
async function login(){
 await api('login')
 toast('Завершите вход в браузере и вернитесь в Absolute')
 clearInterval(authPoll)
 let attempts=150
 authPoll=setInterval(async()=>{
   const s=await api('state')
   if(s.user||!--attempts){
     clearInterval(authPoll)
     await refresh()
   }
 },2000)
}
$('#play').onclick=async()=>{
 if(!state.user)return $('#user').click()
 await api('play',{id:current.id})
 await refresh()
}
function renderMods(items){
 $('#mods').replaceChildren()
 if(!items.length)$('#mods').textContent='Ничего не найдено'
 items.forEach(({slug,title,author,downloads})=>card('#mods',icon('layers'),title,author+' • '+downloads.toLocaleString('ru')+' загрузок','download',()=>{
   const profiles=state.profiles.filter(p=>p.loader==='Fabric')
   if(!profiles.length)return edit(null,'Fabric')
   modal(slug,'<label>Сборка<select name="id"></select></label>Моды выполняют сторонний код. Устанавливайте только проверенные моды. Зависимости устанавливаются отдельно.','Установить',async data=>{
     toast('Загрузка…')
     await api('mod',{...data,slug})
     toast('Установлено • '+slug)
     await refresh()
   })
   profiles.forEach(p=>$('select').add(new Option(p.name+' • '+p.version+(p.mods?.[slug]?' • '+p.mods[slug]:''),p.id,false,p===current)))
 }))
}
let searchId=0
async function search(){
 const id=++searchId
 $('#mods').textContent='Загрузка каталога…'
 try{
   const result=await api('search',{query:$('#search').elements.query.value})
   if(id===searchId)renderMods(result.items)
 }catch(error){
   if(id!==searchId)return
   $('#mods').textContent=error.message
   const retry=document.createElement('button')
   retry.textContent='Повторить'
   retry.onclick=search
   $('#mods').append(retry)
 }
}
$('#search').onsubmit=e=>{e.preventDefault();search()}
refresh()
