import { createSurface, bindPointer, home, hit, clamp } from './escena.js';
import * as library from './biblioteca.js';
import { setupCamera } from './camara.js';
import { prepareImage,sortFiles } from '../../aplicacion/carga-imagenes/imagenes.js';

const byId=id=>document.getElementById(id);
const surface=createSurface(byId('surface'));
const state={objects:home(),modelVisible:false,cursors:[],calibrating:false,marker:null};
const session=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const picked={image:null,model:null},revision={image:0,model:0},hands=new Map();
let projection=null,connected=false,geometry=null,frame=0;
const activity=text=>{byId('action-status').textContent=text;};
function tell(type,data={}){
  if(connected&&projection&&!projection.closed)projection.postMessage({session,type,...data},location.origin);
}
function render(){
  surface.update(state);tell('state',{state});frame=0;
}
function repaint(){if(!frame)frame=requestAnimationFrame(render);}
function setActive(key){
  byId('pick').value=key;byId('angle').value=state.objects[key].angle;
  byId('deg').value=state.objects[key].angle+'°';
}
function interact(kind,{id,x,y}){
  if(kind==='end'){hands.delete(id);return;}
  if(state.calibrating || !Number.isFinite(x)||!Number.isFinite(y))return;
  if(kind==='start'){
    const key=hit(state,x,y);
    if(!key||[...hands.values()].some(g=>g.key===key))return;
    const o=state.objects[key];hands.set(id,{key,dx:o.x-x,dy:o.y-y});setActive(key);
  }
  const hold=hands.get(id);if(!hold)return;
  state.objects[hold.key].x=clamp(x+hold.dx,.1,.9);state.objects[hold.key].y=clamp(y+hold.dy,.13,.85);
  repaint();
}
function release(){hands.clear();}
const camera=setupCamera({state, repaint, interact, release, target:()=>connected&&projection&&!projection.closed?geometry:null});
function disconnected(){
  connected=false;geometry=null;release();camera.targetChanged();byId('table-status').textContent='Vista local';
}
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==projection||e.data?.session!==session)return;
  const msg=e.data;
  if(msg.type==='ready'){
    connected=true;byId('table-status').textContent='Proyección conectada';
    tell('assets',{image:picked.image?.blob??null,model:picked.model?modelPayload(picked.model):null});repaint();
  }else if(msg.type==='size'){
    if(!geometry||geometry.width!==msg.width||geometry.height!==msg.height){geometry={width:msg.width,height:msg.height};camera.targetChanged();}
  }else if(msg.type==='bye')disconnected();
  else if(msg.type==='pointer'&&msg.point)interact(msg.kind,{...msg.point,id:'projection-'+msg.point.id});
});
byId('open-table').addEventListener('click',()=>{
  if(projection&&!projection.closed){projection.focus();return;}
  const url=new URL('index.html',location.href);url.searchParams.set('sesion',session);
  projection=window.open(url.href,'altiven-'+session,'popup,width=1280,height=800');
  byId('table-status').textContent=projection?'Esperando la proyección…':'El navegador bloqueó la ventana. Permite las ventanas emergentes para abrirla.';
});
setInterval(()=>{if(connected&&(!projection||projection.closed))disconnected();},1200);
bindPointer(byId('surface'),interact);
byId('reset').addEventListener('click',()=>{release();state.objects=home();setActive(byId('pick').value);repaint();activity('Posiciones restablecidas.');});
byId('pick').addEventListener('change',e=>setActive(e.target.value));
byId('angle').addEventListener('input',e=>{state.objects[byId('pick').value].angle=Number(e.target.value);byId('deg').value=e.target.value+'°';repaint();});
byId('surface').addEventListener('keydown',e=>{
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir||state.calibrating)return;
  e.preventDefault();const o=state.objects[byId('pick').value];o.x=clamp(o.x+dir[0]*.02,.1,.9);o.y=clamp(o.y+dir[1]*.02,.13,.85);repaint();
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
render();
