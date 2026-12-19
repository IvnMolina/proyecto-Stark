import { createSurface,bindPointer } from './escena.js?v=corregir7';
const canvas=document.querySelector('#surface'),surface=createSurface(canvas),status=document.querySelector('#connection');
const session=new URLSearchParams(location.search).get('sesion');
const HOSTS=['https://www.altiven.mx','https://altiven.mx','https://altiven.odoo.com'];
const hostOrigin=window.self===window.top?null:[location.ancestorOrigins?.[0],(()=>{try{return new URL(document.referrer).origin}catch{return null}})()].find(o=>HOSTS.includes(o))??null;
const toHost=msg=>{if(hostOrigin)parent.postMessage(msg,hostOrigin);};
const channel=(()=>{if(window.self===window.top||!session||!('BroadcastChannel' in window))return null;try{return new BroadcastChannel('altiven-proyeccion-'+session);}catch{return null;}})();
const operator=window.opener;let connected=false,simulated=false;
function tell(type,data={}){if(channel)channel.postMessage({session,type,...data});else if(operator&&!operator.closed)operator.postMessage({session,type,...data},location.origin);}
function reportSize(){tell('size',{width:innerWidth,height:innerHeight});}
(channel||window).addEventListener('message',async e=>{
  if(!session || (!channel && (e.origin!==location.origin || e.source!==operator)) || e.data?.session!==session)return;
  const msg=e.data;
  if(msg.type==='closed'){
    connected=false;status.textContent='El operador cerró la sesión.';
    if(channel)toHost('altiven:cerrar');
    else window.close();
    return;
  }
  if(msg.type==='state'){
    simulated=msg.state.assembly&&!msg.state.real;connected=true;status.textContent='Proyección conectada';surface.update(msg.state);
    document.body.classList.toggle('calibrating',msg.state.calibrating);
  }else if(msg.type==='assets'){
    try {if('image' in msg)await surface.image(msg.image);if('model' in msg)surface.model(msg.model);}
    catch{status.textContent='No se pudo dibujar este archivo.';}
  }
});
function hello(){
  if((!channel&&(!operator||operator.closed))||!session){status.textContent='Abre la proyección desde la vista del operador.';document.body.classList.remove('calibrating');return;}
  if(!connected){tell('ready');reportSize();}
}
if(channel)toHost('altiven:listo');
hello();setInterval(hello,1000);
addEventListener('resize',reportSize);
addEventListener('pagehide',()=>tell('bye'));
bindPointer(canvas,(kind,point)=>{
  if(simulated){
    const k=Math.min(innerWidth/800,innerHeight/500);
    point.x=(point.x-.5)*innerWidth/(k*800)+.5;
    point.y=(point.y-.5)*innerHeight/(k*500)+.5;
  }
  tell('pointer',{kind,point});
});
document.querySelector('#back').addEventListener('click',e=>{if(channel){e.preventDefault();toHost('altiven:cerrar');}else if(operator&&!operator.closed){e.preventDefault();operator.focus();}});
async function ownFullscreen(){
  try{if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else status.textContent='Usa pantalla completa desde el menú del navegador.';}
  catch{status.textContent='Usa la opción de pantalla completa de tu navegador.';}
}
// Dentro del diálogo de Altiven, la pantalla completa la pide el documento superior (Altiven),
// así el aviso nativo del navegador muestra el dominio de Altiven y no el del alojamiento de la demo.
let hostReply=null;
window.addEventListener('message',e=>{
  if(!hostOrigin||e.origin!==hostOrigin||e.source!==parent||typeof e.data!=='string')return;
  if(e.data==='altiven:pantalla:on'||e.data==='altiven:pantalla:off'){
    document.body.classList.toggle('host-full',e.data==='altiven:pantalla:on');
    reportSize();
  }
  if(hostReply&&(e.data==='altiven:pantalla:on'||e.data==='altiven:pantalla:error')){hostReply(e.data);hostReply=null;}
});
document.querySelector('#full').addEventListener('click',async()=>{
  if(!hostOrigin){await ownFullscreen();return;}
  const answer=await new Promise(resolve=>{hostReply=resolve;toHost('altiven:pantalla-completa');setTimeout(()=>resolve('sin-respuesta'),700);});
  hostReply=null;
  if(answer!=='altiven:pantalla:on')await ownFullscreen();
});
