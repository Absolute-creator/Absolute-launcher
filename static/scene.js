// Fixed seed keeps the panorama stable when switching profiles.
function renderScene(canvas,theme=0){
 const ctx=canvas.getContext('2d')
 let seed=[127,412,814][theme]
 const rnd=()=> (seed=seed*16807%2147483647)/2147483647
 function box(x,y,w,h,v){
   ctx.fillStyle='rgb('+[v,v,v].join(',')+')'
   ctx.fillRect(Math.floor(x),Math.floor(y),w,h)
 }
 for(let y=0;y<165;y++)box(0,y,600,1,y<119?[38,85,13][theme]+y*[1.65,1.3,1.7][theme]:175-(y-119)*2)
 for(let i=0;i<190;i++)box(rnd()*600,rnd()*75,1,1,140+rnd()*110)
 for(let r=55;r>17;r--) {
   ctx.fillStyle='rgba(255,255,255,.009)'
   ctx.beginPath();ctx.arc(435,42,r,0,Math.PI*2);ctx.fill()
 }
 box(418,25,34,34,251)
 for(let i=0;i<33;i++)box(418+rnd()*28,25+rnd()*29,5,4,236+rnd()*19)
 for(let i=0;i<36;i++){
   let x=rnd()*600,y=30+rnd()*52
   for(let j=0;j<4;j++)box(x+rnd()*34,y+rnd()*5,10+Math.floor(rnd()*40),2,161+y*.65)
 }
 function pine(x,y,h,v){
   box(x,y-h,Math.ceil(h/23),h,v)
   for(let i=1;i<6;i++){
     let w=Math.ceil(h*(i+2)/48)
     for(let j=0;j<4;j++){
       let a=Math.ceil(w*(j+1)/4)
       box(x-a,y-h+i*h*.13+j*h*.046,2*a+1,Math.ceil(h*.05),v)
     }
   }
 }
 for(let layer=0;layer<4;layer++){
   let noise=0
   for(let x=0;x<600;x+=2){
     noise=noise*.91+rnd()*4-2
     let d=Math.abs(x-426)
     let y=83+layer*11-Math.min(d*.34,35)+Math.sin(x*.056+layer*4+theme*2)*11+Math.sin(x*.12)*4+noise
     let shade=151-layer*34+Math.floor(rnd()*10)
     box(x,y,2,Math.ceil(120-y),shade)
     if(layer<2 && y<63)box(x,y,2,Math.ceil((65-y)*rnd()),214)
     if(layer>1 && rnd()<.5)pine(x,y+3,4+rnd()*10,shade)
   }
 }
 // Stepped silhouettes above the shoreline.
 function tower(x,y,w){
   box(x,y,w,120-y,36)
   box(x,y,4,120-y,65)
   for(let i=0;i<w;i+=5)box(x+i,y-4,3,5,39)
   for(let i=y+6;i<110;i+=12)box(x+6,i,2,4,210)
 }
 if(theme===2){
   box(447,85,80,35,48)
   tower(446,65,14)
   tower(467,40,19)
   tower(499,56,14)
   box(476,18,1,24,44)
   box(477,18,14,7,43)
   box(484,23,11,5,43)
 }
 if(theme===1){
   for(const [x,y,w] of [[337,69,50],[468,48,44],[522,27,22]]){
     for(let i=0;i<w/3;i++){
       box(x+i,y+i*2,w-2*i,2,70-i*2)
       box(x+i,y+i*2,4,2,124-i*3)
     }
     box(x,y-2,w,3,224)
     pine(x+w/3,y-2,w*.56,50)
     pine(x+w*.6,y-2,w*.35,75)
   }
 }
 for(let i=0;i<480;i++){
   let y=120+rnd()*45,x=rnd()*600
   box(x,y,Math.ceil(rnd()*19),1,Math.abs(x-425)<rnd()*46?240:65+rnd()*110)
 }
 for(let x=0;x<600;x+=2){
   let y=160-Math.abs(x-412)*.23+Math.sin(x*.05)*5
   box(x,y,2,100,21)
   if(rnd()<.33)pine(x,y+3,8+rnd()*24,21)
 }
 for(let x=0;x<600;x+=5){
   let y=181-Math.abs(x-411)*.24
   box(x,y,5,100,9)
   if(x<338||x>500)pine(x,y+6,10+rnd()*Math.abs(x-418)*.57,9)
 }
}


// Reuse one panorama per theme even in large libraries.
const scenes=[0,1,2].map(theme=>{
 const canvas=document.createElement('canvas')
 canvas.width=600
 canvas.height=165
 renderScene(canvas,theme)
 return canvas
})
function panorama(theme){
 const canvas=document.createElement('canvas')
 canvas.width=400
 canvas.height=135
 canvas.getContext('2d').drawImage(scenes[theme],-200,-5)
 return canvas
}
