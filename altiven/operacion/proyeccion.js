import { createSurface,bindPointer } from './escena.js';
const canvas=document.querySelector('#surface'),surface=createSurface(canvas),status=document.querySelector('#connection');
const session=new URLSearchParams(location.search).get('sesion');
const operator=window.opener;let connected=false;
function tell(type,data={}){if(operator&&!operator.closed)operator.postMessage({session,type,...data},location.origin);}
function reportSize(){tell('size',{width:innerWidth,height:innerHeight});}
window.addEventListener('message',async e=>{
  if(!session || e.origin!==location.origin || e.source!==operator || e.data?.session!==session)return;
  const msg=e.data;
  if(msg.type==='state'){
    connected=true;status.textContent='Proyección conectada';surface.update(msg.state);
    document.body.classList.toggle('calibrating',msg.state.calibrating);
  }else if(msg.type==='assets'){
    try {if('image' in msg)await surface.image(msg.image);if('model' in msg)surface.model(msg.model);}
    catch{status.textContent='No se pudo dibujar este archivo.';}
  }
});
function hello(){
  if(!operator||operator.closed||!session){status.textContent='Abre la proyección desde la vista del operador.';document.body.classList.remove('calibrating');return;}
  if(!connected){tell('ready');reportSize();}
}
hello();setInterval(hello,1000);
addEventListener('resize',reportSize);
addEventListener('pagehide',()=>tell('bye'));
bindPointer(canvas,(kind,point)=>tell('pointer',{kind,point}));
document.querySelector('#back').addEventListener('click',e=>{if(operator&&!operator.closed){e.preventDefault();operator.focus();}});
document.querySelector('#full').addEventListener('click',async()=>{
  try{if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else status.textContent='Usa pantalla completa desde el menú del navegador.';}
  catch{status.textContent='Usa la opción de pantalla completa de tu navegador.';}
});
