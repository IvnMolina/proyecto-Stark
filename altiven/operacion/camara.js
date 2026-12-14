import { heldCommand } from './gestos.js?v=corregir5';
import { applyHomography, calibrationFromPoints, MIRROR, findMarkers } from '../../aplicacion/src/calibration.js';
import { createMotion } from '../../aplicacion/src/motion.js';
import { createGesture } from '../../aplicacion/src/gesture.js';

export function setupCamera({state,bench,repaint,interact,release,target,command}){
  const get=id=>document.getElementById(id),video=get('video'),toggle=get('camera-toggle');
  const select=get('camera-choice'),status=get('camera-status'),info=get('cal-status'),stats=get('hand-stats');
  const motion=createMotion(),gesture=createGesture(),detectCommand=heldCommand();
  let toolkit,camera,detector,stopDetection,generation=0,calVersion=0,manualPoints=null,homography=MIRROR;
  let busy=false,lastStats=0;
  const enableCalibration=(active)=>{
    get('auto').disabled=get('manual').disabled=!active||!target()||state.calibrating;
    get('mirror').disabled=!active||state.calibrating;get('cancel').hidden=!state.calibrating;
  };
  function cancel(){
    if(state.real)bench.reset();
    detectCommand(null,0);calVersion++;manualPoints=null;video.classList.remove('manual');state.calibrating=false;state.marker=null;
    enableCalibration(!!camera);motion.reset();gesture.reset();release();state.cursors=[];repaint();
  }
  function key(){
    const bounds=target();return camera&&bounds?'altiven.mapping.cal.v1.'+[camera.deviceId,camera.width,camera.height,bounds.width,bounds.height].join(':'):null;
  }
  function targetChanged(){
    cancel();homography=MIRROR;
    const k=key();
    if(k){
      try{
        const h=JSON.parse(localStorage.getItem(k));
        if(Array.isArray(h)&&h.length===9&&h.every(Number.isFinite)){homography=h;info.textContent='Alineación guardada para esta cámara y pantalla.';return;}
      }catch{}
    }
    info.textContent=target()?'Modo espejo. Calibra sobre la pantalla de destino para proyectar.':'Modo espejo. Abre la proyección para alinear con un proyector.';
  }
  function clearStream(){
    stopDetection?.();stopDetection=null;detector?.landmarker.close();detector=null;
    toolkit?.closeCamera(camera);video.srcObject?.getTracks().forEach(track=>track.stop());video.srcObject=null;camera=null;
    motion.reset();gesture.reset();release();state.cursors=[];cancel();
  }
  function off(){
    generation++;busy=false;clearStream();get('camera-tools').hidden=true;get('mode-tag').textContent='Simulación';
    toggle.disabled=false;toggle.textContent='Activar cámara';status.textContent='La cámara está apagada.';
  }
  function hands(frame){
    if(state.calibrating)return;
    if(state.real){
      if(frame.t-lastStats>350){
        stats.textContent=frame.width+' × '+frame.height+' · Manos detectadas · '+frame.hands.length;lastStats=frame.t;
      }
      try{bench.frame(frame,homography===MIRROR?null:homography);}
      catch(error){off();status.textContent='Se interrumpió la lectura de la mesa. '+error.message;}
      return;
    }
    const tracks=motion.update(frame,(x,y)=>applyHomography(homography,x,y));
    const current=gesture.update(tracks);state.cursors=[];
    const solo=current.length===1&&current[0].seen&&!current[0].pinching;
    const action=detectCommand(solo&&state.assembly?tracks[0].image:null,frame.t);
    if(action)command(action);
    for(const hand of current){
      const id='hand-'+hand.id;
      if(hand.ended||hand.lost){interact(hand.lost?'cancel':'end',{id});continue;}
      if(!hand.seen||!hand.point||!hand.point.every(Number.isFinite))continue;
      const [x,y]=hand.point;
      const pointer={id,x,y,angle:hand.angle};
      if(hand.started)interact('start',pointer);
      else if(hand.pinching)interact('move',pointer);
      state.cursors.push({x,y,pinching:hand.pinching});
    }
    if(frame.t-lastStats>350){
      stats.textContent=frame.width+' × '+frame.height+' · '+frame.hands.length+' manos · '+Math.round(frame.detectMs)+' ms por cuadro';
      lastStats=frame.t;
    }
    repaint();
  }
  async function start(deviceId){
    if(busy)return;
    const token=++generation;busy=true;clearStream();toggle.textContent='Cancelar activación';status.textContent='Solicitando acceso a la cámara…';
    select.disabled=true;
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('La cámara requiere HTTPS y un navegador compatible.');
      toolkit=await import('../../aplicacion/camara-mediapipe/vision.js');
      if(token!==generation)return;
      const cam=await toolkit.openCamera(video,deviceId);
      if(token!==generation){toolkit.closeCamera(cam);return;}
      camera=cam;status.textContent='Preparando detección de manos…';
      const d=await toolkit.createHandDetector();if(token!==generation){d.landmarker.close();return;}
      detector=d;
      const devices=await navigator.mediaDevices.enumerateDevices();if(token!==generation)return;
      select.replaceChildren();
      for(const v of devices.filter(v=>v.kind==='videoinput'))select.add(new Option(v.label||'Cámara '+(select.length+1),v.deviceId));
      if(!select.length)select.add(new Option(camera.label||'Cámara actual',camera.deviceId||''));
      select.value=camera.deviceId||'';
      toggle.textContent='Apagar cámara';get('camera-tools').hidden=false;get('mode-tag').textContent='Cámara';
      targetChanged();
      stopDetection=toolkit.runDetection(video,detector.landmarker,hands);
      status.textContent=(camera.label||'Cámara conectada')+' · Seguimiento activo.';
      camera.stream.getVideoTracks()[0]?.addEventListener('ended',()=>{if(token===generation){off();status.textContent='La cámara se desconectó. Revisa el equipo y actívala de nuevo.';}},{once:true});
    }catch(error){
      if(token===generation){off();status.textContent=error instanceof DOMException&&toolkit?toolkit.cameraErrorMessage(error):'No se pudo activar la cámara: '+error.message;}
    }finally{if(token===generation){busy=false;select.disabled=false;}}
  }
  toggle.addEventListener('click',()=>{if(camera||busy)off();else start();});
  select.addEventListener('change',()=>start(select.value));
  get('mirror').addEventListener('click',()=>{
    cancel();homography=MIRROR;
    try{const k=key();if(k)localStorage.removeItem(k);}catch{}
    info.textContent='Modo espejo activo.';
  });
  function begin(){
    if(!camera||!target()||state.calibrating)return false;
    if(state.real)bench.reset();
    release();state.cursors=[];state.calibrating=true;state.marker=null;enableCalibration(true);repaint();return true;
  }
  function finish(points,mode){
    const result=calibrationFromPoints(points,mode,target());homography=result.H;
    try{const k=key();if(k)localStorage.setItem(k,JSON.stringify(homography));}catch{}
    cancel();info.textContent=state.real?'Calibración lista. Comprueba las zonas de la receta.':'Calibración lista. Prueba un pellizco sobre la mesa.';
  }
  get('auto').addEventListener('click',async()=>{
    if(!begin())return;const token=++calVersion;
    info.textContent='Buscando cuatro marcas. Deja libre la superficie.';
    try{
      const points=await findMarkers(video,i=>{
        if(token!==calVersion)throw Error('Calibración cancelada.');
        state.marker=i;repaint();
      },i=>{if(token===calVersion)info.textContent='Marca '+(i+1)+' de 4 detectada.';});
      if(token===calVersion)finish(points,'automatica');
    }catch(e){if(token===calVersion){cancel();info.textContent=e.message;}}
  });
  get('manual').addEventListener('click',()=>{
    if(!begin())return;manualPoints=[];state.marker='all';video.classList.add('manual');
    info.textContent='Toca en la imagen de la cámara la marca 1 (arriba a la izquierda).';repaint();
  });
  video.addEventListener('click',e=>{
    if(!manualPoints)return;
    const r=video.getBoundingClientRect();manualPoints.push([(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]);
    if(manualPoints.length===4){try{finish(manualPoints,'manual');}catch(err){cancel();info.textContent=err.message;}}
    else info.textContent='Toca la marca '+(manualPoints.length+1)+' en la imagen de la cámara.';
  });
  get('cancel').addEventListener('click',()=>{cancel();info.textContent='Calibración cancelada.';});
  addEventListener('pagehide',off);
  return {targetChanged};
}
