import {setupBench} from './fisica.js?v=corregir6';
import {createSurface, bindPointer, home, hit, clamp} from './escena.js?v=corregir6';
import {steps as supportSteps,plateSteps,plateHoles,holeAt,loosePart,target,alignment,atOrigin,tray} from './ensamble.js?v=corregir6';
import {manipulator,normalize} from './gestos.js?v=corregir6';
import * as library from './biblioteca.js?v=corregir6';
import {setupCamera} from './camara.js?v=corregir6';
import {prepareImage, sortFiles} from '../../aplicacion/carga-imagenes/imagenes.js';

const byId=id=>document.getElementById(id);
const canvas=byId('surface'),surface=createSurface(canvas);
const state={objects:home(),modelVisible:false,cursors:[],calibrating:false,marker:null,
  plateMode:false,reject:null,real:false,cue:null,holding:false,wrong:-1,verified:false,assembly:true,step:0,part:loosePart(0),light:true};
let steps=supportSteps;
const progress=new Map();
const newPart=()=>loosePart(state.step,state.plateMode);
const session=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const picked={image:null,model:null},revision={image:0,model:0};
const embedded=window.self!==window.top;
const HOSTS=['https://www.altiven.mx','https://altiven.mx','https://altiven.odoo.com'];
const hostOrigin=(()=>{if(!embedded)return null;
  const cands=[location.ancestorOrigins?.[0]];try{cands.push(new URL(document.referrer).origin);}catch{}
  return cands.find(o=>HOSTS.includes(o))??null;})();
const toHost=msg=>{if(hostOrigin)parent.postMessage(msg,hostOrigin);};
const channel=(()=>{if(!embedded||!('BroadcastChannel' in window))return null;try{return new BroadcastChannel('altiven-proyeccion-'+session);}catch{return null;}})();
let projection=null,connected=false,geometry=null,frame=0,assistFrame=0;
const activity=text=>{byId('action-status').textContent=text;};
const done=()=>state.step>=steps.length;
const current=()=>state.assembly?state.part:state.objects[byId('pick').value];
function tell(type,data={}){
  if(!connected||!projection||projection.closed)return;
  const msg={session,type,...data};
  if(channel)channel.postMessage(msg);
  else projection.postMessage(msg,location.origin);
}
function render(){
  surface.update(state);tell('state',{state});frame=0;
}
function repaint(){if(!frame)frame=requestAnimationFrame(render);}
function redraw(){
  const item=current();
  if(state.assembly)phase();
  byId('angle').value=Math.round(item.angle);
  byId('deg').value=byId('angle').value+'°';
  byId('zoom').value=Math.round((item.scale??1)*100);
  byId('percent').value=byId('zoom').value+' %';
  repaint();
}
function setActive(key){byId('pick').value=key;redraw();}
let flash,error;
function phase(){
  const taking=!done()&&!state.holding&&!state.reject&&atOrigin(state.part,state.step);
  const label=byId('phase');
  const status=state.reject?'CORRIGE LA POSICIÓN':done()?'COMPLETO':taking?'TOMA LA PIEZA':'COLOCA LA PIEZA';
  if(label.textContent!==status)label.textContent=status;
  label.style.setProperty('--phase',state.reject?'#e34440':done()?'#4cc582':taking?'#f6cb29':'#39baff');
  const detail=state.plateMode?
    done()?'Los cuatro tornillos están colocados en orden cruzado.':
    state.reject?'Retoma el tornillo marcado en rojo y muévelo al orificio '+(state.step+1)+' ('+plateHoles[state.step].corner+').':
    taking?'Toma el tornillo '+(state.step+1)+' de la fila superior y llévalo al orificio '+plateHoles[state.step].corner+'.':
    steps[state.step][1]:
    done()?'El rodamiento, el eje, la tapa y los tornillos están en su lugar.':
    taking?'Toma la pieza señalada en la bandeja superior y arrástrala hacia la base.':steps[state.step][1].replace('iluminado','azul');
  const assistText=done()?'Volver a armar':state.reject?'Resaltar destino':'Mostrar encaje';
  if(byId('assist').textContent!==assistText)byId('assist').textContent=assistText;
  if(byId('task').textContent!==detail)byId('task').textContent=detail;
}
function refresh(){
  const guided=state.assembly;
  byId('physical').hidden=!state.real;byId('virtual').hidden=state.real;
  byId('real').setAttribute('aria-pressed',String(state.real));
  byId('gestures').hidden=state.real;
  byId('camera-tip').textContent=state.real?'Fija la cámara sobre la mesa. El video se procesa en este navegador.':'Junta pulgar e índice para tomar la pieza. Gira la muñeca o usa las dos manos para cambiar el tamaño.';
  if(state.real){
    byId('guided').setAttribute('aria-pressed','false');byId('free').setAttribute('aria-pressed','false');
    byId('heading').textContent='Mesa física';
    byId('subhead').textContent='Enseña el montaje con tus piezas y sigue las guías de luz paso a paso.';
    repaint();return;
  }
  for(const id of ['files','object-title','object-picker'])byId(id).hidden=guided;
  byId('sequence').hidden=!guided;
  byId('assembly-selector').hidden=!guided;
  byId('surface-title').hidden=guided;
  byId('bearing').setAttribute('aria-pressed',String(!state.plateMode));
  byId('bolts').setAttribute('aria-pressed',String(state.plateMode));
  byId('transform').hidden=guided&&done();
  byId('light').hidden=!guided||done();
  byId('heading').textContent=guided?'Ensamble guiado':'Mesa de proyección';
  byId('subhead').textContent=guided&&state.plateMode?'Coloca los cuatro tornillos en cruz siguiendo las guías de luz.':guided?'Arma un soporte de rodamiento siguiendo las guías de luz.':'Carga un plano o un modelo 3D y manipúlalo sobre la mesa.';
  byId('surface-title').textContent=guided?'Mesa de ensamble':'Mesa libre';
  byId('guided').setAttribute('aria-pressed',String(guided));
  byId('free').setAttribute('aria-pressed',String(!guided));
  byId('progress').textContent=done()?'4 de 4 pasos completos':'Paso '+(state.step+1)+' de 4';
  byId('undo').disabled=state.step===0;
  byId('track').replaceChildren(...steps.map(([name],index)=>{
    const li=document.createElement('li');
    li.className=index<state.step?'fitted':index===state.step?'active':'';
    li.setAttribute('aria-label',name+(index<state.step?' · listo':''));
    return li;
  }));
  const name=steps[state.step]?.[0]??'Ensamble completo';
  byId('step-title').textContent=name;
  byId('center').hidden=guided&&state.plateMode;
  redraw();
}
function pick(x,y){
  if(state.assembly){
    if(done())return;
    const inTray=atOrigin(state.part,state.step)&&!state.holding;
    const slot=Math.floor(x*4);
    if(inTray&&y<.32&&slot>state.step&&slot<steps.length){
      state.wrong=slot;activity('Esa pieza va después. Toma '+steps[state.step][0]+'.');
      clearTimeout(error);error=setTimeout(()=>{state.wrong=-1;repaint();},1150);repaint();return;
    }
    const radius=(state.plateMode ? .087 : .17)*Math.max(1,state.part.scale);
    if(inTray?(slot!==state.step||y>.32):Math.hypot(x-state.part.x,(y-state.part.y)*.625)>radius)return;
    state.reject=null;activity('');
    if(state.plateMode&&inTray)Object.assign(state.part,{x,y});
    state.holding=true;state.wrong=-1;state.verified=false;phase();repaint();
    return state.part;
  }
  const key=hit(state,x,y);
  if(key){setActive(key);return state.objects[key];}
}
function advance(){
  const fitted=steps[state.step][0];
  state.reject=null;state.holding=false;state.verified=true;
  clearTimeout(flash);flash=setTimeout(()=>{state.verified=false;repaint();},650);
  state.step++;state.part=newPart();refresh();
  activity(done()?'Secuencia terminada.':'Listo · '+fitted);
}
// Animate the guides only. The screw stays at the last released coordinates.
function highlightCorrection(){
  const mark=state.reject;
  if(!mark)return;
  if(!state.light)byId('light').click();
  const start=performance.now();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pulse(now){
    if(state.reject!==mark||mark.start!==start||!state.plateMode||!state.assembly)return;
    const t=clamp((now-start)/1300,0,1);
    mark.pulse=reduced?0:Math.sin(t*Math.PI*2)**2;
    repaint();
    if(!reduced&&t<1)requestAnimationFrame(pulse);
  }
  mark.start=start;requestAnimationFrame(pulse);
}
function rejectScrew(hole){
  state.reject={hole,pulse:0};
  state.verified=false;
  activity(hole<0?'El tornillo quedó fuera del orificio.':hole<state.step?'Ese orificio ya tiene un tornillo.':'Orificio incorrecto. El paso sigue pendiente.');
  redraw();
  if(state.light)highlightCorrection();
}
function drop(part){
  if(!state.assembly||done()||part!==state.part||state.calibrating)return;
  state.holding=false;
  if(atOrigin(part,state.step)){
    state.reject=null;Object.assign(part,tray(state.step));phase();redraw();activity('');return;
  }
  if(state.plateMode){
    const hole=holeAt(part);
    if(hole===state.step)advance();
    else rejectScrew(hole);
    return;
  }
  phase();repaint();
  const warning=alignment(part,state.step);
  if(warning)activity(warning);else advance();
}
const gesture=manipulator({pick,redraw,drop,cancel:()=>{state.holding=false;phase();repaint();}});
function release(){
  clearTimeout(flash);clearTimeout(error);state.holding=false;state.wrong=-1;state.verified=false;gesture.release();cancelAnimationFrame(assistFrame);assistFrame=0;
}
function interact(kind,point){
  if(state.real||state.calibrating||assistFrame)return;
  if(kind==='start'&&!state.reject)activity('');
  gesture.interact(kind,point);
}
function restart(){
  release();activity('');
  if(state.assembly){state.reject=null;state.step=0;state.part=newPart();}
  else state.objects=home();
  refresh();
}
function restore(){
  release();
  if(state.assembly){state.reject=null;state.part=newPart();}
  else state.objects[byId('pick').value]=home()[byId('pick').value];
  activity('Pieza en su posición inicial.');phase();redraw();
}
function mode(guided,real=false){
  if(state.calibrating){byId('cal-status').scrollIntoView({block:'center'});return;}
  if(state.real===real&&(real||state.assembly===guided))return;
  release();state.real=real;state.cursors=[];bench.reset();state.assembly=guided;activity('');refresh();
}
function selectAssembly(plateMode){
  if(state.plateMode===plateMode||state.calibrating)return;
  const moving=!!assistFrame||state.holding;
  if(state.reject)state.reject.pulse=0;
  release();down=previousTap=null;
  progress.set(state.plateMode,{step:state.step,part:moving&&!state.plateMode?newPart():state.part,reject:state.reject});
  state.plateMode=plateMode;
  steps=plateMode?plateSteps:supportSteps;
  const saved=progress.get(plateMode);
  state.step=saved?.step??0;state.part=saved?.part??newPart();state.reject=saved?.reject??null;
  activity('');refresh();
}
byId('bearing').onclick=()=>selectAssembly(false);
byId('bolts').onclick=()=>selectAssembly(true);
byId('guided').onclick=()=>mode(true);
byId('free').onclick=()=>mode(false);
byId('real').onclick=()=>mode(false,true);
byId('gestures').onclick=()=>byId('guide').showModal();
byId('undo').onclick=()=>{
  if(!state.step)return;
  release();state.reject=null;state.step--;state.part=newPart();activity('');refresh();
};
byId('center').onclick=restore;
byId('light').onclick=e=>{
  state.light=!state.light;e.currentTarget.setAttribute('aria-pressed',String(state.light));
  e.currentTarget.textContent=state.light?'Guía encendida':'Guía apagada';repaint();
};
byId('assist').onclick=()=>{
  if(assistFrame||state.calibrating)return;
  if(done()){restart();return;}
  if(state.reject){highlightCorrection();return;}
  release();activity('');state.holding=true;phase();const start=performance.now(),before={...state.part};
  const {x,y}=state.plateMode?plateHoles[state.step]:target;
  const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:1050;
  function animate(now){
    const t=clamp((now-start)/duration,0,1),s=t*t*(3-2*t);
    for(const [field,goal] of Object.entries({x,y,scale:1,angle:0}))
      state.part[field]=before[field]+s*(goal-before[field]);
    redraw();
    if(t<1)assistFrame=requestAnimationFrame(animate);
    else{assistFrame=0;drop(state.part);}
  }
  assistFrame=requestAnimationFrame(animate);
};
if(embedded){
  byId('return').onclick=e=>{
    e.preventDefault();toHost('altiven:cerrar');
  };
}
function command(action){
  if(assistFrame||state.calibrating||done()||byId('guide').open)return;
  if(action==='light')byId('light').click();
  if(action==='check')drop(state.part);
}
const bench=setupBench({state,repaint,connected:()=>connected});
const camera=setupCamera({state,bench,repaint,interact,release,command,target:()=>connected&&projection&&!projection.closed?geometry:null});
function disconnected(){
  connected=false;geometry=null;release();camera.targetChanged();byId('table-status').textContent='';
}
function receive(msg){
  if(msg?.session!==session)return;
  if(msg.type==='ready'){
    connected=true;byId('table-status').textContent='Proyección conectada';
    tell('assets',{image:picked.image?.blob??null,model:picked.model?modelPayload(picked.model):null});repaint();
  }else if(msg.type==='size'){
    if(!geometry||geometry.width!==msg.width||geometry.height!==msg.height){geometry={width:msg.width,height:msg.height};camera.targetChanged();}
  }else if(msg.type==='bye')disconnected();
  else if(msg.type==='pointer'&&msg.point)interact(msg.kind,{...msg.point,id:'projection-'+msg.point.id});
}
addEventListener('pagehide',()=>tell('closed'));
toHost('altiven:listo');
if(channel)channel.onmessage=e=>receive(e.data);
else window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===projection)receive(e.data);});
byId('open-table').addEventListener('click',()=>{
  if(projection&&!projection.closed){projection.focus();return;}
  if(embedded&&(!channel||!hostOrigin)){activity('Abre la proyección en un navegador compatible con ventanas conectadas.');return;}
  const url=new URL('index.html',import.meta.url);url.searchParams.set('sesion',session);
  const destination=embedded?hostOrigin+'/proyectos/video-mapping-industrial#proyeccion-'+session:url.href;
  projection=window.open(destination,'altiven-'+session,'popup,width=1280,height=800');
  byId('table-status').textContent=projection?'Esperando la proyección…':'Permite las ventanas emergentes para abrir la proyección.';
});
setInterval(()=>{if(connected&&(!projection||projection.closed))disconnected();},1200);
bindPointer(canvas,interact);
byId('reset').onclick=restart;
byId('pick').onchange=e=>setActive(e.target.value);
byId('angle').oninput=e=>{if(assistFrame){redraw();return;}release();current().angle=Number(e.target.value);redraw();};
byId('zoom').oninput=e=>{if(assistFrame){redraw();return;}release();current().scale=Number(e.target.value)/100;redraw();};
for(const id of ['angle','zoom'])byId(id).onchange=()=>{
  if(state.assembly&&!state.plateMode&&!done()&&!alignment(state.part,state.step))drop(state.part);
};
let previousTap,down;
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||assistFrame||state.calibrating||(state.assembly&&state.plateMode)){down=previousTap=null;return;}
  const x=e.clientX,y=e.clientY,time=performance.now();
  if(previousTap && time-previousTap.time<300 && Math.hypot(x-previousTap.x,y-previousTap.y)<18){
    const box=canvas.getBoundingClientRect();
    if(pick((x-box.left)/box.width,(y-box.top)/box.height))restore();
    down=previousTap=null;
  }else down={x,y,time};
});
canvas.addEventListener('pointercancel',()=>{down=previousTap=null;});
canvas.addEventListener('pointerup',e=>{
  previousTap=down && performance.now()-down.time<250 && Math.hypot(e.clientX-down.x,e.clientY-down.y)<8?down:null;
  down=null;
});
canvas.addEventListener('wheel',e=>{
  const delta=e.deltaY||(e.shiftKey?e.deltaX:0);
  if(state.calibrating||assistFrame||!delta||state.assembly&&done())return;
  e.preventDefault();
  const o=current(),sign=Math.sign(delta);
  if(e.shiftKey)o.angle=normalize(o.angle-sign*5);
  else o.scale=clamp((o.scale??1)-sign*.05,.45,1.65);
  redraw();
},{passive:false});
canvas.addEventListener('keydown',e=>{
  if(state.calibrating||assistFrame||state.assembly&&done())return;
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  const o=current(),key=e.key.toLowerCase();
  if(dir){if(state.assembly){state.reject=null;activity('');}o.x=clamp(o.x+dir[0]*.02,.08,.92);o.y=clamp(o.y+dir[1]*.02,.12,.88);}
  else if(key==='q'||key==='e')o.angle=normalize(o.angle+(key==='q'?-5:5));
  else if(['+','=','-'].includes(key))o.scale=clamp((o.scale??1)+(key==='-'?-.1:.1),.45,1.65);
  else if(key==='enter')drop(o);
  else return;
  e.preventDefault();redraw();
});

const selectors={image:byId('planes'),model:byId('models')};
function modelPayload(record){return {edges:record.edges,positions:record.edges.byteLength?null:record.positions};}
async function choose(kind,id){
  const version=++revision[kind],record=await library.read(kind,id);if(version!==revision[kind])return;
  picked[kind]=record??null;
  if(kind==='image'){
    await surface.image(record?.blob??null);if(version!==revision[kind])return;
    tell('assets',{image:record?.blob??null});
  }else{
    const model=record?modelPayload(record):null;state.modelVisible=!!model;
    surface.model(model);tell('assets',{model});
    const pick=byId('pick');
    if(model&&!pick.querySelector('[value=model]'))pick.add(new Option('Modelo 3D','model'));
    if(!model){if(pick.value==='model')setActive('cube');pick.querySelector('[value=model]')?.remove();}
  }
  repaint();
}
function addOption(kind,id,name){
  const select=selectors[kind];if(![...select.options].some(o=>o.value===id))select.add(new Option(name,id));
}
async function loadFiles(kind,input){
  const select=selectors[kind],files=[...input.files];input.value='';if(!files.length)return;
  input.disabled=true;const errors=[];let last=null,temporary=false;
  try{
    for(const file of files){
      activity('Preparando '+file.name+'…');
      try{
        if(kind==='model'&&!/\.(obj|stl)$/i.test(file.name))throw Error('Elige un STL u OBJ.');
        if(kind==='image'&&!sortFiles([file]).images.length)throw Error('Elige una imagen PNG, JPG, WebP, GIF o SVG.');
        if(kind==='image'&&file.size>30*1024*1024)throw Error('La imagen excede 30 MB.');
        const asset=kind==='image'?await prepareImage(file):await (await import('../../aplicacion/carga-imagenes/modelos.js')).prepareModel(file);
        if(!(await library.store(kind,asset)))temporary=true;
        addOption(kind,asset.id,asset.name);last=asset;
      }catch(e){errors.push(file.name+': '+e.message);}
    }
    if(last){select.value=last.id;await choose(kind,last.id);setActive(kind==='image'?'plan':'model');}
    activity([...(last?[last.name+' en la mesa.']:[]),...errors,...(temporary?['Disponible durante esta sesión.']:[])].join(' '));
  }catch(e){activity('No se pudo preparar el archivo: '+e.message);}
  finally{input.disabled=false;}
}
for(const kind of ['image','model']){
  library.items(kind).then(rows=>rows.forEach(row=>addOption(kind,row.id,row.name))).catch(()=>activity('La biblioteca está disponible sólo en esta sesión.'));
  selectors[kind].addEventListener('change',e=>choose(kind,e.target.value).catch(err=>activity(err.message)));
  const input=byId(kind+'-upload');input.addEventListener('change',()=>loadFiles(kind,input));
}
refresh();
