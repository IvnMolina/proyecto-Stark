import {sampler,regions,intersects,handOver,teach,createCycle,difference} from './deteccion.js?v=corregir5';
import {applyHomography} from '../../aplicacion/src/calibration.js';

const colors={yellow:'#ffdc38',blue:'#39c0ff',orange:'#ff9435',green:'#57ee95',red:'#ff565a'};
const storeKey='altiven.recetas.v1',logKey='altiven.ciclos.v1';
const read=key=>{try{const list=JSON.parse(localStorage.getItem(key));return Array.isArray(list)?list:[];}catch{return [];}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
const time=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
export function setupBench({state,repaint,connected}){
  const el=id=>document.getElementById(id);
  const canvas=el('bench'),c=canvas.getContext('2d'),video=el('video'),sample=sampler();
  const saved=read(storeKey),log=read(logKey);
  let recipe,selected,drag,stage='setup',before,lesson,cycle,guide,lastFrame,calibration,lastTime=-Infinity;
  let pending=false,steadySince=0,previous,ready=false;
  const note=message=>{if(el('vision-note').textContent!==message)el('vision-note').textContent=message;};
  const instruct=message=>{if(el('instruction').textContent!==message)el('instruction').textContent=message;};
  function history(){
    el('cycles').textContent=log.filter(r=>r.id===recipe.id).length;
    el('history').replaceChildren(...log.slice(0,30).map(r=>{
      const li=document.createElement('li');
      li.textContent=r.name+' · '+new Date(r.date).toLocaleString('es-MX')+' · '+time(r.elapsed)+' · '+r.errors+' errores';
      return li;
    }));
    if(!log.length)el('history').textContent='Aún no hay ciclos completados.';
  }
  function choices(){
    el('recipes').replaceChildren(new Option('Nueva receta',''),...saved.map(r=>new Option(r.name,r.id)));
    el('recipes').value=recipe.id||'';
  }
  function valid(){
    const boxes=regions(recipe.steps);
    return !!(recipe.name.trim()&&recipe.steps.length&&recipe.steps.every(s=>s.name.trim())&&boxes.every(Boolean)&&
      recipe.steps.every(({source},i)=>!boxes.some((b,j)=>j!==i*2&&intersects(source,b))));
  }
  function controls(){
    const trained=recipe.steps.every(s=>s.ref);
    el('learn').disabled=!valid()||!ready;
    el('run').disabled=el('learn').disabled||!trained;
    el('learn-state').textContent=!ready?'Activa la cámara para aprender o iniciar.':
      !valid()?'Completa los nombres y las zonas. Cada origen debe estar separado de las demás zonas.':
      trained?'Referencias listas. Repón todas las piezas para iniciar.':'Aprende el montaje para guardar esta receta.';
    el('add-zone').disabled=recipe.steps.length>=16;
    el('tol-label').value=recipe.tolerance;
    el('project-state').textContent=!connected()?'Guía en pantalla':calibration?'Proyección calibrada':'Proyección en negro · falta calibrar';
  }
  function invalidate(){
    recipe.steps.forEach(s=>delete s.ref);
    controls();
  }
  function addButton(parent,label,action,aria,cls='op-link'){
    const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;
    b.setAttribute('aria-label',aria);b.onclick=action;parent.append(b);return b;
  }
  function zoneList(){
    const list=el('zones');list.replaceChildren();
    recipe.steps.forEach((step,i)=>{
      const row=document.createElement('li'),head=document.createElement('div'),buttons=document.createElement('div');
      const input=document.createElement('input');input.type='text';input.maxLength=32;
      input.value=step.name;input.setAttribute('aria-label','Pieza '+(i+1));
      input.oninput=()=>{step.name=input.value;controls();};
      head.append((i+1)+'. ',input);
      if(i)addButton(head,'↑',()=>{
        [recipe.steps[i-1],recipe.steps[i]]=[step,recipe.steps[i-1]];
        selected=null;invalidate();zoneList();
      },'Subir pieza '+(i+1));
      if(recipe.steps.length>1)addButton(head,'×',()=>{
        recipe.steps.splice(i,1);selected=null;invalidate();zoneList();
      },'Quitar pieza '+(i+1));
      for(const [key,title] of [['source','Origen'],['goal','Destino']]){
        const b=addButton(buttons,title+(step[key]?' ✓':''),()=>{
          selected={i,key};drag=null;zoneList();
          note('Dibuja el '+title.toLowerCase()+' de '+step.name+' en la vista superior.');
          if(!ready)note('Activa la cámara para marcar zonas sobre la imagen.');
          if(innerWidth<=820&&ready)canvas.scrollIntoView({block:'center'});
        },title+' de pieza '+(i+1),'op-btn');
        b.setAttribute('aria-pressed',String(selected?.i===i&&selected.key===key));
      }
      row.append(head,buttons);list.append(row);
    });
    controls();
  }
  function load(id){
    const stored=saved.find(r=>r.id===id);
    recipe=stored?structuredClone(stored):{name:'',steps:[{name:'Pieza 1'}],tolerance:18};
    el('recipe-name').value=recipe.name;el('tolerance').value=recipe.tolerance;
    selected=null;drag=null;note('');choices();zoneList();history();
  }
  el('recipes').onchange=e=>load(e.target.value);
  el('recipe-name').oninput=e=>{recipe.name=e.target.value;controls();};
  el('tolerance').oninput=e=>{recipe.tolerance=Number(e.target.value);controls();};
  el('tolerance').onchange=()=>{
    const stored=saved.find(r=>r.id===recipe.id);
    if(stored){stored.tolerance=recipe.tolerance;write(storeKey,saved);}
  };
  el('add-zone').onclick=()=>{
    recipe.steps.push({name:'Pieza '+(recipe.steps.length+1)});
    invalidate();zoneList();
  };
  const point=e=>{
    const b=canvas.getBoundingClientRect(),unit=n=>Math.max(0,Math.min(1,n));
    return {x:unit((e.clientX-b.left)/b.width),y:unit((e.clientY-b.top)/b.height)};
  };
  const box=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)});
  canvas.onpointerdown=e=>{
    if(!ready||stage!=='setup'||!e.isPrimary||state.calibrating)return;
    if(!selected){note('Elige Origen o Destino junto al nombre de la pieza.');return;}
    canvas.setPointerCapture(e.pointerId);drag={start:point(e),end:point(e)};
  };
  canvas.onpointermove=e=>{if(drag&&e.isPrimary)drag.end=point(e);};
  canvas.onpointercancel=()=>{drag=null;};
  canvas.onpointerup=e=>{
    if(!drag||!selected||!e.isPrimary)return;
    const b=box(drag.start,point(e));drag=null;
    if(b.w*video.videoWidth<18||b.h*video.videoHeight<18){note('Dibuja un recuadro de al menos 18 píxeles por lado.');return;}
    const {i,key}=selected;
    recipe.steps[i][key]=b;
    selected=key==='source'?{i,key:'goal'}:null;
    note(selected?'Ahora dibuja el destino sobre la placa.':'Zona guardada. Revisa los recuadros antes de aprender.');
    invalidate();zoneList();
  };
  function outline(box,color){
    if(box&&calibration&&connected()){
      const {x,y,w,h}=box,p=.012;
      const points=[[x-p,y-p],[x+w+p,y-p],[x+w+p,y+h+p],[x-p,y+h+p]].map(([u,v])=>applyHomography(calibration,u,v));
      if(points.every(a=>a.every(n=>n>=0&&n<=1)))return {points,color:colors[color]};
      else note('La zona sale de la proyección. Ajusta el encuadre o vuelve a calibrar.');
    }
    return null;
  }
  function publish(box,color,review){
    const cue=outline(box,color);
    if(cue&&review)cue.review=outline(review,'red');
    if(JSON.stringify(cue)!==JSON.stringify(state.cue)){state.cue=cue;repaint();}
  }
  function draw(){
    if(!ready||!state.real||video.readyState<2)return;
    const w=video.videoWidth,h=video.videoHeight;
    if(!w||!h)return;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    c.drawImage(video,0,0,w,h);
    const line=Math.max(2,w/300);
    function rect(b,color,label){
      if(!b)return;
      c.strokeStyle=colors[color];c.lineWidth=line;
      c.strokeRect(b.x*w,b.y*h,b.w*w,b.h*h);
      if(label){
        c.font='bold '+Math.round(line*5)+'px Arial';const width=c.measureText(label).width+line*3;
        const left=Math.min(w-width,b.x*w),top=Math.max(0,b.y*h-line*7);
        c.fillStyle=colors[color];c.fillRect(left,top,width,7*line);
        c.fillStyle='#101315';c.fillText(label,left+line,top+line*5.4);
      }
    }
    if(stage==='setup'){
      recipe.steps.forEach((s,i)=>{rect(s.source,'yellow','O'+(i+1));rect(s.goal,'blue','D'+(i+1));});
      if(drag)rect(box(drag.start,drag.end),selected.key==='source'?'yellow':'blue');
    }else if(stage==='learn'&&lesson>=0){
      const s=recipe.steps[lesson];rect(s.source,'yellow','Origen');rect(s.goal,'blue','Destino');
    }else if(guide){
      if(guide.review)rect(guide.review,'red','Revisar');
      rect(guide.box,guide.color,guide.label);
    }
  }
  function change(stageName){
    stage=stageName;guide=drag=selected=null;pending=false;before=previous=null;cycle=null;
    el('recipe-setup').hidden=stage!=='setup';el('session').hidden=stage==='setup';
    el('repeat').hidden=true;el('capture').hidden=stage!=='learn';el('capture').disabled=false;
    el('vision-state').textContent=stage==='setup'?'Preparación':stage==='learn'?'Aprendizaje':'Ciclo activo';
    el('session-mode').textContent=stage==='learn'?'APRENDIZAJE':'ENSAMBLE EN VIVO';
    publish(null);note('');zoneList();
  }
  function lessonText(){
    el('session-title').textContent=lesson<0?'Mesa inicial':'Paso '+(lesson+1)+' · '+recipe.steps[lesson].name;
    el('capture').textContent=lesson<0?'Capturar inicio':'Capturar paso '+(lesson+1);
    instruct(lesson<0?'Coloca todas las piezas en sus orígenes. Deja la placa lista y retira las manos.':
      'Mueve la pieza de la zona amarilla a la azul. Déjala bien colocada y retira las manos antes de capturar.');
  }
  let refs=[];
  el('learn').onclick=()=>{change('learn');lesson=-1;refs=[];lessonText();};
  el('capture').onclick=()=>{pending=true;steadySince=0;previous=null;el('capture').disabled=true;note('Retira las manos y espera una imagen estable.');};
  function capture(t,samples,blocked){
    if(blocked.some(Boolean)||!previous||samples.some((a,i)=>difference(a,previous[i])>5))steadySince=t;
    previous=samples;
    if(t-steadySince<550)return;
    pending=false;el('capture').disabled=false;note('');
    if(lesson>=0){
      try{refs.push(teach(before,samples,lesson));}
      catch(e){note(e.message);return;}
    }
    before=samples;lesson++;
    if(lesson<recipe.steps.length){lessonText();return;}
    recipe.steps.forEach((s,i)=>s.ref=refs[i]);
    if(!recipe.id||saved.find(r=>r.id===recipe.id)?.name!==recipe.name)recipe.id=crypto.randomUUID();
    const index=saved.findIndex(r=>r.id===recipe.id);
    if(index!==-1)saved[index]=structuredClone(recipe);else saved.push(structuredClone(recipe));
    const persisted=write(storeKey,saved);
    change('setup');choices();history();
    note((persisted?'Receta guardada en este navegador.':'Receta disponible solo en esta sesión.')+' Repón las piezas y pulsa Iniciar ciclo.');
  }
  function start(){
    if(!ready||!valid()||!recipe.steps.every(s=>s.ref))return;
    change('run');cycle=createCycle(recipe);el('duration').textContent='00:00';el('faults').textContent='0';
    el('session-title').textContent=recipe.name;instruct('Comprobando la mesa inicial…');
  }
  el('run').onclick=start;el('repeat').onclick=start;el('stop').onclick=()=>change('setup');
  function frame(data,H){
    if(!state.real)return;
    if(!ready){ready=true;el('no-feed').hidden=true;note('');controls();}
    if(calibration!==H){calibration=H;controls();}
    if(data.t-lastFrame>550)previous=null;
    lastFrame=data.t;
    if(data.t-lastTime<65)return;
    lastTime=data.t;
    if(pending||stage==='run'){
      const boxes=regions(recipe.steps);
      const samples=sample(video,boxes);
      const blocked=boxes.map(b=>data.hands.some(hand=>handOver(b,hand.landmarks)));
      if(pending)capture(data.t,samples,blocked);
      else{
        const r=cycle.update(data.t,samples,blocked);
        const label=recipe.steps[r.index].name;
        const title='Paso '+(r.index+1)+' de '+recipe.steps.length+' · '+label;
        if(el('session-title').textContent!==title)el('session-title').textContent=title;
        instruct(r.message);
        el('duration').textContent=time(r.elapsed);el('faults').textContent=r.errors;
        guide=r.zone==null?null:{box:boxes[r.zone],review:boxes[r.review],color:r.color,label:r.color==='red'?'Revisar':label};
        publish(guide?.box,guide?.color,guide?.review);
        if(r.phase==='done'){
          stage='done';el('vision-state').textContent='Ciclo completo';el('repeat').hidden=false;
          log.unshift({id:recipe.id,name:recipe.name,date:Date.now(),elapsed:r.elapsed,errors:r.errors});
          log.length=Math.min(log.length,100);
          if(!write(logKey,log))note('Historial disponible solo en esta sesión.');
          history();
        }
      }
    }
    draw();
  }
  function reset(){
    ready=false;calibration=null;lastFrame=0;lastTime=-Infinity;
    el('no-feed').hidden=false;canvas.width=960;canvas.height=540;
    change('setup');repaint();
  }
  el('start-camera').onclick=()=>el('camera-toggle').click();
  setInterval(()=>{
    if(state.real&&ready&&!state.calibrating&&performance.now()-lastFrame>2000){
      reset();note('Seguimiento interrumpido. Revisa la cámara antes de reiniciar el ciclo.');
    }
    if(state.real&&!ready&&!state.calibrating){
      if(el('start-camera').textContent!==el('camera-toggle').textContent)el('start-camera').textContent=el('camera-toggle').textContent;
      if(el('camera-status').textContent!=='La cámara está apagada.')note(el('camera-status').textContent);
    }
  },500);
  load('');
  return {frame,reset};
}
