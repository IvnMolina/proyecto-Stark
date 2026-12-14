import { drawAssembly } from './ensamble.js?v=corregir5';
import { CONFIG } from '../../aplicacion/src/config.js';

const LIME = '#d8e45b';
export const home = () => ({
  cube: { x: .28, y: .44, angle: 0 },
  plan: { x: .7, y: .42, angle: 0 },
  model: { x: .5, y: .74, angle: 0 },
});
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export function hit(state,x,y) {
  const keys = state.modelVisible ? ['model','plan','cube'] : ['plan','cube'];
  return keys.find(k => {
    const o = state.objects[k];
    const dx = x - o.x, dy = y - o.y;
    return (dx / (k === 'plan' ? .17 : .115)) ** 2 + (dy / (k === 'plan' ? .21 : .18)) ** 2 <= (o.scale??1)**2;
  });
}

function polygon(c,points,fill,stroke) {
  c.beginPath();points.forEach(([x,y],i)=>i ? c.lineTo(x,y) : c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.stroke();
}
function drawCube(c,r) {
  c.lineWidth=r*.025; c.lineJoin='round';
  polygon(c,[[0,-r], [r,-r*.48], [0,0], [-r,-r*.48]], '#c7d659', LIME);
  polygon(c,[[-r,-r*.48],[0,0],[0,r],[-r,r*.48]], '#6a771f', LIME);
  polygon(c,[[r,-r*.48],[0,0],[0,r],[r,r*.48]], '#394318', LIME);
}
function drawPlan(c,r,image) {
  c.fillStyle='#202829';c.fillRect(-r,-r*.64,r*2,r*1.28);c.strokeStyle='#9fae9c';c.lineWidth=1.5;c.strokeRect(-r,-r*.64,r*2,r*1.28);
  if (image) {
    const f=Math.min(1.86*r/image.width,1.14*r/image.height);const w=image.width*f,h=image.height*f;
    c.drawImage(image,-w/2,-h/2,w,h);return;
  }
  c.strokeStyle=LIME;c.lineWidth=Math.max(1,r*.023);c.beginPath();
  c.moveTo(-r*.7,-r*.34);c.lineTo(r*.69,-r*.34);c.lineTo(r*.69,r*.32);c.lineTo(r*.2,r*.32);c.lineTo(r*.2,r*.1);c.lineTo(-r*.18,r*.1);c.lineTo(-r*.18,r*.32);c.lineTo(-r*.7,r*.32);c.closePath();c.stroke();
  for(const x of [-.48,.48]){c.beginPath();c.arc(x*r,-.04*r,.1*r,0,Math.PI*2);c.stroke();}
  c.strokeStyle='#83978c';c.setLineDash([r*.06,r*.04]);c.beginPath();c.moveTo(-r*.84,0);c.lineTo(r*.84,0);c.stroke();c.setLineDash([]);
}

function modelDrawing(canvas, model, angle) {
  const w=canvas.width, c=canvas.getContext('2d');c.clearRect(0,0,w,w);
  const edges=new Float32Array(model.edges);
  const vertices=edges.length ? edges : new Float32Array(model.positions);
  const stride=edges.length ? 6 : 9;const skip=Math.max(1, Math.ceil(vertices.length / stride / 16000));
  const a=angle*Math.PI/180+.5, co=Math.cos(a), si=Math.sin(a);
  function vertex(i,move) {
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2],u=x*co-y*si,v=x*si+y*co;
    c[move ? 'moveTo' : 'lineTo']((.5+.46*u)*w,(.5+.46*(v*.54-z*.84))*w);
  }
  c.beginPath();for(let i=0;i+stride<=vertices.length;i+=stride*skip){vertex(i,true);vertex(i+3,false);if(stride===9){vertex(i+6,false);c.closePath();}}
  c.strokeStyle=LIME;c.lineWidth=1.65;c.stroke();
}
export function createSurface(canvas) {
  const c=canvas.getContext('2d');let state=null,image=null,imageVersion=0,model=null,modelAngle=null;
  const rendered=document.createElement('canvas');rendered.width=rendered.height=520;
  function draw(){
    if(!state)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle=state.calibrating?'#000':'#14191a';c.fillRect(0,0,w,h);
    if(state.calibrating){
      const show=state.marker;
      CONFIG.calibration.markers.forEach(([x,y],i)=>{
        if(show!==i && show!=='all')return;
        c.beginPath();c.fillStyle='#fff';c.arc(x*w,y*h,Math.min(w*.025,h*.04),0,Math.PI*2);c.fill();
        if(show==='all'){c.font='bold 17px Arial';c.textAlign='center';c.fillText(String(i+1),x*w,y*h+38);}
      });return;
    }
    if(state.real){
      c.fillStyle='#000';c.fillRect(0,0,w,h);
      for(const cue of [state.cue?.review,state.cue]){
        if(!cue)continue;
        const {points,color}=cue;
        c.save();c.lineWidth=Math.max(3,Math.min(w,h)*.006);
        c.strokeStyle=color;c.lineJoin='round';c.beginPath();
        points.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](x*w,y*h));c.closePath();c.stroke();c.restore();
      }
      return;
    }
    const size=Math.min(w,h*1.5);
    c.strokeStyle='#293132';c.lineWidth=.75;c.beginPath();
    const step=Math.max(18,size*.048);
    for(let x=w/2%step;x<w;x+=step){c.moveTo(x,0);c.lineTo(x,h);}
    for(let y=h/2%step;y<h;y+=step){c.moveTo(0,y);c.lineTo(w,y);}c.stroke();
    if (state.assembly) drawAssembly(c,w,h,state);
    else for(const k of ['cube','plan','model']){
      if(k==='model'&&(!state.modelVisible||!model))continue;
      const o=state.objects[k],r=size*(o.scale??1)*(k==='plan'?.155:k==='cube'?.077:.128);c.save();c.translate(w*o.x,h*o.y);
      if(k==='model'){if(modelAngle!==o.angle){modelDrawing(rendered,model,o.angle);modelAngle=o.angle;}c.drawImage(rendered,-r,-r,r*2,r*2);}
      else{c.save();c.rotate(o.angle*Math.PI/180);if(k==='plan')drawPlan(c,r,image);else drawCube(c,r);c.restore();}
      const label=k==='model'?'MODELO':k==='plan'?'PLANO':'CUBO';
      c.fillStyle='#c8d1c8';c.font='600 '+Math.max(11,Math.min(15,w*.017))+'px Arial';c.textAlign='center';c.fillText(label,0,r+(k==='plan'?3:13));c.restore();
    }
    for(const p of state.cursors){c.strokeStyle=p.pinching?LIME:'#fff';c.lineWidth=2;c.beginPath();c.arc(w*p.x,h*p.y,9,0,Math.PI*2);c.stroke();}
  }
  new ResizeObserver(draw).observe(canvas);
  return {update(s){state=s;draw();}, async image(blob){
    const request=++imageVersion;image?.close?.();image=null;draw();
    if(blob){const next=await createImageBitmap(blob);if(request!==imageVersion){next.close();return;}image=next;draw();}
  },model(record){model=record;modelAngle=null;draw();}};
}
export function bindPointer(canvas, onPointer){
  function point(event){
    const bounds=canvas.getBoundingClientRect();return {id:'p'+event.pointerId,x:(event.clientX-bounds.left)/bounds.width,y:(event.clientY-bounds.top)/bounds.height};
  }
  canvas.addEventListener('pointerdown',event=>{canvas.setPointerCapture(event.pointerId);onPointer('start',point(event));});
  canvas.addEventListener('pointermove',event=>{if(canvas.hasPointerCapture(event.pointerId))onPointer('move',point(event));});
  canvas.addEventListener('pointerup',event=>onPointer('end',point(event)));
  canvas.addEventListener('pointercancel',event=>onPointer('cancel',point(event)));
  canvas.addEventListener('lostpointercapture',event=>onPointer('cancel',point(event)));
}
