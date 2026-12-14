export const steps = [
  ['Rodamiento', 'Lleva el rodamiento al alojamiento iluminado de la base.'],
  ['Eje', 'Inserta el eje en el centro del rodamiento.'],
  ['Tapa', 'Centra la tapa y gira hasta que coincidan los cuatro orificios.'],
  ['Tornillos', 'Haz coincidir los cuatro tornillos con los orificios de la tapa.']
];
export const target = {x:.5,y:.657};
export const tray=i=>({x:(i+.5)/4,y:.158});
export function loosePart(index) {
  return {...tray(index%4),angle:index===2?30:0,scale:1};
}
export function atOrigin(part,i){
  const start=tray(i);
  return Math.hypot(part.x-start.x,(part.y-start.y)*.625)<.067;
}
export function alignment(part,step){
  const distance=Math.hypot(part.x-target.x,(part.y-target.y)*.625);
  if(distance>.075)return 'Lleva la pieza al centro de la base.';
  if(step>=2 && Math.abs(part.angle-90*Math.round(part.angle/90))>12)
    return 'Gira la pieza para alinear los orificios.';
  if(Math.abs(part.scale-1)>.15)return 'Ajusta el tamaño a 100 % para encajar la pieza.';
  return '';
}

const lime='#d8e45b',tau=2*Math.PI;
const screws = [[-78,-78],[78,-78],[78,78],[-78,78]];
function metal(c,r,colors=['#5c696e','#dce1e1','#879399','#eff3f4','#606c74']){
  const gradient=c.createLinearGradient(-r,-r*.7,r,r*.6);
  colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
  return gradient;
}
function circle(c,r,fill,stroke,width=1){
  c.beginPath();c.arc(0,0,r,0,tau);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function ring(c,r,inside,thick){
  const side=metal(c,r,['#29353a','#6b777c','#28353a','#5c676c','#23292c']);
  for(let offset=thick;offset>=0;offset-=2){
    c.save();c.translate(0,offset);
    c.beginPath();c.arc(0,0,r,0,tau);c.arc(0,0,inside,0,tau,true);
    c.fillStyle=offset?side:metal(c,r);c.fill('evenodd');c.restore();
  }
  circle(c,r,null,'#d4dcdf',1.3);circle(c,r-3,null,'#5d696e');
  circle(c,inside,null,'#384447',2);circle(c,inside+3,null,'#eef3f2',1);
}
function holes(c,r,fill){
  for(const [x,y] of screws){
    c.save();c.translate(x,y);circle(c,r,fill,'#a6b0b5',2);circle(c,r-4,null,'#343e43');c.restore();
  }
}
function plate(c,r,depth,cutout=0){
  for(let i=depth;i>=0;i-=2){
    c.save();c.translate(0,i);
    c.beginPath();c.roundRect(-r,-r,2*r,2*r,22);
    if(cutout){c.moveTo(cutout,0);c.arc(0,0,cutout,0,tau,true);}
    c.fillStyle=i?metal(c,r,['#202b32','#65747d','#253139']):metal(c,r,['#9da8ac','#e3e8e9','#7e8a8f','#c9d0d2']);
    c.fill('evenodd');c.restore();
  }
  c.beginPath();c.roundRect(-r+3,-r+3,2*r-6,2*r-6,20);
  c.strokeStyle='#d9e0e1';c.lineWidth=1.4;c.stroke();
  holes(c,12,'#1a2428');
}
function bearing(c){
  ring(c,75,61,14);ring(c,44,29,14);
  for(let i=0;i<14;i++){
    c.save();c.rotate(i*tau/14);c.translate(52,0);
    const ball=c.createRadialGradient(-3,-3,1,0,0,9);
    ball.addColorStop(0,'white');ball.addColorStop(.55,'#b7c2c5');ball.addColorStop(1,'#4d5b64');
    circle(c,8,ball,'#374148');c.restore();
  }
}
function axle(c){
  ring(c,29,1,10);
  c.fillStyle=metal(c,24);c.fillRect(-24,-47,48,48);
  circle(c,24,metal(c,24),'#34444b');
  c.translate(0,-47);circle(c,24,metal(c,25),'#d7e0e1',2);
  circle(c,17,null,'#778282');circle(c,6,'#354045','#d5dbdc');c.translate(0,47);
}
function bolts(c){
  for(const [x,y] of screws){
    c.save();c.translate(x,y);ring(c,15,1,6);c.beginPath();
    for(let j=0;j<6;j++)c.lineTo(7*Math.cos(j*tau/6),7*Math.sin(j*tau/6));
    c.closePath();c.fillStyle='#242b2e';c.fill();c.restore();
  }
}
function component(c,i){
  if(i===0)bearing(c);
  if(i===1)axle(c);
  if(i===2){plate(c,101,8,54);circle(c,54,null,'#343e44',3);circle(c,60,null,'#eff3f1',2);}
  if(i===3)bolts(c);
}
const amber='#ffdb4e',blue='#53c8ff',green='#69e8a0',red='#ff7771',orange='#ffad59';
function outline(c,x,y,w,h,color,filled=false){
  c.save();c.beginPath();c.roundRect(x,y,w,h,11);
  if(filled){c.fillStyle=color+'14';c.fill();}
  c.strokeStyle=color;c.lineWidth=3;c.shadowColor=color;c.shadowBlur=10;c.stroke();c.restore();
}
function label(c,text,x,y,color,size=19){
  c.font='600 '+size+'px "Source Sans 3", Arial, sans-serif';c.textAlign='center';c.fillStyle=color;c.fillText(text,x,y);
}
function guide(c,i,color){
  c.save();c.shadowColor=color;c.shadowBlur=12;c.setLineDash([9,4]);
  if(i<2)circle(c,i===0?78:33,color+'30',color,4);
  else{
    if(i===2)outline(c,-105,-105,210,210,color);
    for(const [x,y] of screws){c.save();c.translate(x,y);circle(c,17,color+'36',color,4);c.restore();}
  }
  c.restore();
}
function drawPart(c,i,x,y,scale,angle=0){
  c.save();c.translate(x,y);c.scale(scale,scale*.84);c.rotate(angle*Math.PI/180);
  if(i===0)circle(c,68,'#182125');component(c,i);c.restore();
}
export function drawAssembly(c,w,h,state){
  c.save();
  const k=Math.min(w/800,h/500);
  c.translate((w-800*k)/2,(h-500*k)/2);c.scale(k,k);
  const {step,part,light,holding,wrong,verified}=state,finished=step===steps.length;
  const x=target.x*800,y=target.y*500;
  const inTray=!finished&&!holding&&atOrigin(part,step);
  for(let i=0;i<steps.length;i++){
    const cx=tray(i).x*800,cy=tray(i).y*500;
    const selected=i===step&&inTray&&light;
    c.fillStyle='#202829';c.beginPath();c.roundRect(cx-89,13,178,145,10);c.fill();
    const color=i===wrong?red:i<step?green:selected?amber:'#b4bec1';
    if(selected||i===wrong)outline(c,cx-89,13,178,145,color,true);
    if(i<step)label(c,'✓',cx,93,green,46);
    else if(i!==step||inTray)drawPart(c,i,cx,cy,[.73,1.02,.43,.55][i],i===step?part.angle:0);
    label(c,steps[i][0].toUpperCase(),cx,144,color,20);
  }
  c.save();c.translate(x,y);c.scale(1,.84);
  c.shadowColor='#0009';c.shadowBlur=18;c.shadowOffsetY=13;
  c.fillStyle='#20272b';c.fillRect(-119,-119,238,238);c.shadowColor='transparent';
  plate(c,127,26);circle(c,76,'#273237','#616e74',4);circle(c,65,'#151a1d','#657176',2);
  if(step>=1)bearing(c);
  if(step>=3)component(c,2);
  if(step>=2)axle(c);
  if(finished)bolts(c);
  if(finished||verified)outline(c,-136,-136,272,299,green);
  c.restore();
  const near=!finished&&Math.hypot(part.x-x/800,(part.y-y/500)*.625)<.075;
  const color=near?(alignment(part,step)?orange:green):blue;
  if(!finished&&!inTray){
    drawPart(c,step,part.x*800,part.y*500,part.scale,part.angle);
    if(light){
      c.save();c.translate(x,y);c.scale(1,.84);guide(c,step,color);c.restore();
    }
  }
  const text=finished?'ENSAMBLE COMPLETO':verified?'ENCAJE CORRECTO':inTray?'TOMA · '+steps[step][0].toUpperCase():near?(color===green?'SUELTA LA PIEZA':'AJUSTA LA PIEZA'):'COLOCA EN LA BASE';
  label(c,text,400,487,verified||finished?green:!light?'#ebf1f1':inTray?amber:color,22);
  c.restore();
}
