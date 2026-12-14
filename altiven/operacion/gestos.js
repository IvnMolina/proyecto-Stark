import { clamp } from './escena.js?v=corregir5';
export const normalize = angle => ((angle+180)%360+360)%360-180;
const degrees=angle=>angle*180/Math.PI;
const segment=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,
  distance:Math.max(.025,Math.hypot(b.x-a.x,(b.y-a.y)*.625)),
  angle:Math.atan2((b.y-a.y)*.625,b.x-a.x)});

// Re-anchor whenever the user adds or lifts a hand, avoiding jumps.
export function manipulator({pick,redraw,drop,cancel=()=>{}}){
  const points=new Map();
  let anchor,object;
  function measure(){
    const [a,b]=points.values();
    if(b)return segment(a,b);
    return {x:a.x,y:a.y,distance:1,angle:a.angle??0};
  }
  function remember(){
    anchor={...measure(),object:{...object}};
  }
  function release(){points.clear();object=null;}
  function interact(kind,p){
    if(kind==='end'||kind==='cancel'){
      if(!points.delete(p.id))return;
      if(points.size)remember();
      else{const moved=object;release();if(kind==='end')drop(moved);else cancel();}
      return;
    }
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
    if(kind==='start'){
      if(points.size>=2)return;
      if(!points.size)object=pick(p.x,p.y);
      if(!object)return;
      points.set(p.id,p);remember();return;
    }
    if(!points.has(p.id))return;
    points.set(p.id,p);
    const now=measure(),first=anchor.object;
    object.x=clamp(first.x+now.x-anchor.x,.085,.915);
    object.y=clamp(first.y+now.y-anchor.y,.13,.87);
    object.angle=normalize(first.angle+degrees(now.angle-anchor.angle));
    object.scale=clamp((first.scale??1)*now.distance/anchor.distance,.45,1.65);
    redraw();
  }
  return {interact,release};
}

// Require a deliberate hold and a neutral pose between commands.
export function heldCommand(){
  let pose='',since=0,sent=false;
  return (points,time)=>{
    let next='';
    if(points){
      const distance=i=>Math.hypot(points[i][0]-points[0][0],points[i][1]-points[0][1]);
      const [index,middle,ring,little]=[8,12,16,20].map(i=>distance(i)/distance(i-2));
      if(index>1.2 && middle>1.2 && ring<1 && little<1)next='light';
      if(Math.max(index,middle,ring,little)<1 && distance(4)>1.3*distance(3)
        && points[4][1]<points[3][1]-.2*distance(9))next='check';
    }
    if(next!==pose){pose=next;since=time;sent=false;}
    if(pose && !sent && time-since>=950){sent=true;return pose;}
  };
}
