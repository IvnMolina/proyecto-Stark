// Las referencias son pequeñas muestras RGB. Los índices pares son orígenes
// y los impares son destinos. Varios pasos pueden compartir el mismo destino.
export const N=16;
export const regions=steps=>steps.flatMap(s=>[s.source,s.goal]);
export function intersects(a,b){
  return a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
}
export function handOver(box,landmarks){
  const points=landmarks.map(p=>[p.x,p.y]);
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const x=Math.min(...xs)-.012,y=Math.min(...ys)-.012;
  return intersects(box,{x,y,w:Math.max(...xs)-x+.012,h:Math.max(...ys)-y+.012});
}
export function sampler(){
  const image=document.createElement('canvas'),c=image.getContext('2d',{willReadFrequently:true});
  return (video,zones)=>{
    if(image.height!==N*zones.length){image.width=N;image.height=N*zones.length;}
    const w=video.videoWidth,h=video.videoHeight;
    zones.forEach(({x,y,w:dx,h:dy},i)=>c.drawImage(video,x*w,y*h,dx*w,dy*h,0,i*N,N,N));
    const pixels=c.getImageData(0,0,N,image.height).data;
    return zones.map((_,i)=>{
      const a=[];
      for(let j=i*N*N*4;j<(i+1)*N*N*4;j+=4)a.push(pixels[j],pixels[j+1],pixels[j+2]);
      return a;
    });
  };
}
export function difference(a,b){
  let sum=0;
  for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);
  return sum/a.length;
}
// Give pixels that actually changed during teaching a stronger vote.
// Both absolute similarity and separation from the opposite state are required.
export function matches(a,desired,other,tolerance){
  let d=0,opposite=0,weights=0;
  for(let i=0;i<a.length;i++){
    const weight=Math.min(5,Math.abs(desired[i]-other[i])/16);
    d+=weight*Math.abs(a[i]-desired[i]);opposite+=weight*Math.abs(a[i]-other[i]);weights+=weight;
  }
  return weights>0&&d/weights<tolerance*1.75&&d<.78*opposite&&difference(a,desired)<tolerance;
}
export function teach(before,after,i){
  const [full,base]=before.slice(2*i,2*i+2);
  const [empty,placed]=after.slice(2*i,2*i+2);
  if(difference(full,empty)<9)throw Error('No se distingue la retirada. Acerca la zona de origen a la pieza y repite la captura.');
  if(difference(base,placed)<9)throw Error('No se distingue la colocación. Ajusta la zona de destino o mejora el contraste.');
  for(let j=2*i+2;j<after.length;j+=2){
    if(difference(before[j],after[j])>14)throw Error('Otra pieza se movió. Devuélvela antes de capturar este paso.');
  }
  return {full,base,empty,placed};
}
export function createCycle(recipe){
  const {steps,tolerance}=recipe;
  let index=0,phase='prepare',errors=0,start=null,end=null;
  let touched=-Infinity,visited=-Infinity,last=-Infinity,fault='',previous,priorPhase='',wrongZone=-1,armed=false;
  const timers=new Map();
  // Compare only distinct destinations against their own pre-pick image.
  // Shared destinations are allowed for assemblies built up in layers.
  const destinations=steps.map(({goal},i)=>steps.flatMap((other,j)=>
    i!==j&&goal&&other.goal&&!intersects(goal,other.goal)?[2*j+1]:[]));
  let initial=[],misplaced=null;
  const reached=new Set();
  function holds(key,ok,t,ms){
    if(!ok){timers.delete(key);return false;}
    if(!timers.has(key))timers.set(key,t);
    return t-timers.get(key)>=ms;
  }
  function resetEvidence(){timers.clear();touched=visited=-Infinity;previous=null;}
  function update(t,samples,blocked){
    if(t-last>550){resetEvidence();armed=false;}
    last=t;
    const step=steps[index],r=step.ref,src=index*2,dst=src+1;
    const atSource=blocked[src],atDestination=blocked[dst];
    const match=(i,a,b)=>matches(samples[i],a,b,tolerance);
    const present=match(src,r.full,r.empty),absent=match(src,r.empty,r.full);
    const installed=match(dst,r.placed,r.base),base=match(dst,r.base,r.placed);
    const still=i=>previous&&difference(previous[i],samples[i])<6;
    const stableSrc=!atSource&&still(src),stableDst=!atDestination&&still(dst);
    function result(message,zone,color,code=''){
      if(code&&code!==fault)errors++;
      fault=code;previous=samples;
      return {phase,index,message,zone,color,errors,elapsed:start===null?0:(end??t)-start};
    }
    if(phase==='done')return result('Ensamble completo.',dst,'green');
    if(phase==='ok'){
      if(!holds('next',true,t,600))return result('Colocación confirmada.',dst,'green');
      if(index===steps.length-1){phase='done';end=t;return result('Ensamble completo.',dst,'green');}
      index++;phase='prepare';resetEvidence();
      return result('Comprobando la siguiente pieza.',null,'yellow');
    }
    if(phase==='prepare'){
      const ready=steps.every((s,j)=>j<index||(!blocked[2*j]&&match(j*2,s.ref.full,s.ref.empty)));
      if(!holds('ready',ready&&base&&stableDst&&stableSrc,t,450))
        return result('Coloca las piezas pendientes en sus orígenes, revisa la base y retira las manos.',null,'yellow');
      if(start===null)start=t;
      initial=samples.map((a,i)=>blocked[i]?null:a);
      reached.clear();misplaced=null;
      phase='pick';armed=true;resetEvidence();
    }
    if(phase==='pick'){
      if(stableSrc&&present)armed=true;
      if(atSource&&armed)touched=t;
      if(stableSrc&&absent&&t-touched>=3500)armed=false;
    }
    if(phase==='place'||t-touched<3500){
      if(atDestination)visited=t;
      for(const i of destinations[index])if(blocked[i])reached.add(i);
    }
    let wrong=-1;
    for(let j=index+1;j<steps.length;j++){
      const other=steps[j].ref;
      const missing=!blocked[2*j]&&still(2*j)&&!match(2*j,other.full,other.empty);
      if(holds('wrong'+j,missing,t,350))wrong=j;
    }
    if(wrong!==-1){
      if(phase!=='recover')priorPhase=phase;
      phase='recover';wrongZone=wrong;timers.delete('restored');timers.delete('fit');
      return result('Devuelve '+steps[wrong].name+' a su lugar.',wrong*2,'red','wrong'+wrong);}
    if(phase==='recover'){
      const restored=steps.every((s,j)=>j<=index||(!blocked[2*j]&&match(j*2,s.ref.full,s.ref.empty)));
      if(!holds('restored',restored,t,400))return result('Revisa las piezas pendientes y retira las manos.',wrongZone*2,'red',fault);
      phase=priorPhase;armed=present;resetEvidence();
    }
    if(phase==='pick'){
      if(!holds('take',stableSrc&&absent&&t-touched<3500,t,200)){
        if(absent&&!atSource&&t-touched>=3500)return result('No se vio el agarre. Devuelve la pieza y vuelve a tomarla.',src,'red','unseen');
        return result('Toma '+step.name+' de la zona amarilla.',src,'yellow');
      }
      phase='place';timers.clear();
    }
    if(holds('returned',stableSrc&&present,t,300)){
      reached.clear();misplaced=null;
      phase='pick';armed=true;resetEvidence();return result('Pieza devuelta. Tómala de nuevo.',src,'yellow');
    }
    // Keep the red outline until the other destination is clear again.
    // A hand covering a region is never evidence that it was corrected.
    let pending=false;
    for(const i of reached){
      if(!initial[i])continue;
      const clear=!blocked[i]&&still(i);
      const changed=difference(samples[i],initial[i])>tolerance;
      if(misplaced===i){
        if(holds('cleared',clear&&!changed,t,220)){
          misplaced=null;timers.delete('cleared');timers.delete('misplaced'+i);reached.delete(i);
        }
      }else if(misplaced===null){
        if(holds('misplaced'+i,clear&&changed&&stableSrc&&absent,t,400))misplaced=i;
        pending ||= changed||!clear;
      }
    }
    if(misplaced!==null){
      timers.delete('fit');
      const warning=result('Revisa la zona roja. Coloca '+step.name+' en la zona azul y retira las manos.',dst,'blue','position'+misplaced);
      return {...warning,review:misplaced};
    }
    const seen=t-visited<4500;
    const othersReady=steps.every((s,j)=>j<=index||(!blocked[2*j]&&match(2*j,s.ref.full,s.ref.empty)));
    if(holds('fit',!pending&&othersReady&&seen&&stableDst&&stableSrc&&installed&&absent,t,500)){
      phase='ok';timers.clear();holds('next',true,t,600);
      return result('Colocación confirmada.',dst,'green');
    }
    if(holds('adjust',stableDst&&seen&&!installed&&!base,t,550))
      return result('Ajusta la posición u orientación y retira la mano.',dst,'orange','adjust');
    if(!seen&&installed)return result('No se vio la colocación. Revisa la pieza con la mano y retírala.',dst,'orange');
    if(!atSource&&!absent&&!present)return result('Deja libre la zona de origen para continuar.',null,'orange');
    return result(atDestination?'Retira la mano para comprobar.':'Coloca '+step.name+' en la zona azul.',dst,'blue');
  }
  return {update};
}
