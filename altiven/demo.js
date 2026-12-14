import { createScene } from './scene.js';

const stages = [
  { name:'Alimentación', position:1/6, detail:'La proyección marca el punto donde se coloca la pieza al inicio de la banda.' },
  { name:'Inspección', position:1/2, detail:'La luz delimita la zona bajo el sensor donde se revisa la pieza antes de continuar.' },
  { name:'Salida', position:5/6, detail:'La proyección guía al operador hasta el punto donde se retira la pieza terminada.' }
];
const byId=id=>document.getElementById(id);
const svg=byId('scene');
const scene=createScene(svg);
const controls=[...document.querySelectorAll('.station')];
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let position=stages[0].position, stage=-1, lit=true, cycling=false, timer=0, frame=0, drag=null;

function draw(value) {
  position=Math.max(0,Math.min(1,value));
  const active=Math.min(2,Math.floor(position*3));
  scene.render(position,active,lit);
  svg.setAttribute('aria-valuenow',String(Math.round(position*100)));
  svg.setAttribute('aria-valuetext',stages[active].name+' · '+Math.round(position*100)+' %');
  if(stage===active)return;
  stage=active;
  controls.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===stage)));
  byId('counter').textContent='0'+(stage+1)+' / 03';
  byId('explanation').textContent=stages[stage].detail;
}
function stopPlayback(){
  clearTimeout(timer);cancelAnimationFrame(frame);cycling=false;
  byId('play-label').textContent='Reproducir ciclo';byId('play-icon').textContent='▶';
}
function moveTo(index,done){
  cancelAnimationFrame(frame);
  const start=position,end=stages[index].position;
  if(motion.matches||Math.abs(start-end)<.001){draw(end);done?.();return;}
  const duration=cycling?980:390, since=performance.now();
  function step(now){
    const t=Math.min(1,(now-since)/duration);
    const easing=t*t*(3-2*t);
    draw(start+(end-start)*easing);
    if(t<1)frame=requestAnimationFrame(step);else done?.();
  }
  frame=requestAnimationFrame(step);
}
function cycle(){
  if(!cycling)return;
  timer=setTimeout(()=>moveTo((stage+1)%3,cycle),1400);
}
controls.forEach((button,i)=>button.addEventListener('click',()=>{stopPlayback();moveTo(i);}));
byId('cycle').addEventListener('click',()=>{
  if(cycling){stopPlayback();return;}
  stopPlayback();cycling=true;
  byId('play-label').textContent='Pausar ciclo';byId('play-icon').textContent='Ⅱ';moveTo((stage+1)%3,cycle);
});
byId('toggle-light').addEventListener('click',e=>{
  lit=!lit;e.currentTarget.setAttribute('aria-checked',String(lit));draw(position);
});

svg.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  stopPlayback();drag=e.pointerId;svg.setPointerCapture(drag);svg.classList.add('dragging');
  const next=scene.positionAt(e.clientX,e.clientY);if(next!==null)draw(next);
});
svg.addEventListener('pointermove',e=>{
  if(e.pointerId!==drag)return;
  const next=scene.positionAt(e.clientX,e.clientY);if(next!==null)draw(next);
});
function endDrag(e){if(e.pointerId===drag){drag=null;svg.classList.remove('dragging');}}
svg.addEventListener('lostpointercapture',endDrag);
svg.addEventListener('pointercancel',endDrag);
svg.addEventListener('pointerup',endDrag);
svg.addEventListener('keydown',e=>{
  const targets={ArrowLeft:position-.03,ArrowDown:position-.03,ArrowRight:position+.03,ArrowUp:position+.03,Home:0,End:1};
  if(!(e.key in targets))return;
  e.preventDefault();stopPlayback();draw(targets[e.key]);
});
const viewer=document.querySelector('.viewer'),expand=byId('expand');
function setExpanded(value){
  viewer.classList.toggle('expanded',value);document.body.classList.toggle('expanded',value);
  viewer.setAttribute('role',value?'dialog':'region');
  if(value)viewer.setAttribute('aria-modal','true');else viewer.removeAttribute('aria-modal');
  const label=value?'Cerrar vista ampliada':'Ampliar la mesa';expand.setAttribute('aria-label',label);expand.title=label;
  expand.innerHTML=value?'<span aria-hidden="true">✕</span>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg>';
  expand.focus({preventScroll:true});
}
expand.addEventListener('click',()=>setExpanded(!viewer.classList.contains('expanded')));
document.addEventListener('keydown',e=>{
  if(!viewer.classList.contains('expanded'))return;
  if(e.key==='Escape'){setExpanded(false);return;}
  if(e.key!=='Tab')return;
  if(document.activeElement===expand&&!e.shiftKey){e.preventDefault();byId('toggle-light').focus();}
  else if(document.activeElement===byId('toggle-light')&&e.shiftKey){e.preventDefault();expand.focus();}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPlayback();});
draw(position);
