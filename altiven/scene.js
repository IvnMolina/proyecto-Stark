// The drawing, pointer coordinates and stage selection share the same conveyor axes.
const NS = 'http://www.w3.org/2000/svg';
const LENGTH = 550;
const BELT_Z = 85;
const zoneEdges = [0, 183, 366, LENGTH];
const project = (x, y, z) => [115 + .94 * x + .64 * y, 292 + .19 * x - .44 * y - z];
function node(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}
function points(vertices) { return vertices.map(v => project(...v).map(n => n.toFixed(2)).join(',')).join(' '); }
function face(group, vertices, fill, stroke = '#344044', width = 1) {
  const el = node('polygon', {points:points(vertices),fill,stroke,'stroke-width':width,'stroke-linejoin':'round'});
  group.append(el); return el;
}
function line(group, from, to, stroke, width = 1, dash) {
  const [x1,y1]=project(...from),[x2,y2]=project(...to);
  const el=node('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-linecap':'round'});
  if (dash) el.setAttribute('stroke-dasharray',dash);
  group.append(el); return el;
}
function block(group, x, y, z, w, d, h, colors) {
  const a=x+w,b=y+d,c=z+h;
  face(group,[[a,y,z],[a,b,z],[a,b,c],[a,y,c]],colors[2]);
  face(group,[[x,y,z],[a,y,z],[a,y,c],[x,y,c]],colors[1]);
  face(group,[[x,y,c],[a,y,c],[a,b,c],[x,b,c]],colors[0]);
}
function dot(group,x,y,z,r,color) {
  const [cx,cy]=project(x,y,z);group.append(node('circle',{cx,cy,r,fill:color}));
}
function topDisk(group,x,y,z,r,color,stroke='none') {
  const outline=Array.from({length:36},(_,i)=>[x+Math.cos(i*Math.PI/18)*r,y+Math.sin(i*Math.PI/18)*r,z]);
  face(group,outline,color,stroke,.8);
}
const steel=['#cad0cf','#919b9d','#697579'];
const alloy=['#dee3dd','#a5afae','#758083'];
const base=['#657074','#4c565b','#343e42'];
function leg(group,x,y) {
  block(group,x-6,y-6,0,27,22,5,base);
  block(group,x,y,5,13,12,61,steel);
  line(group,[x+3,y-.1,10],[x+3,y-.1,63],'#d4d8d4',1.6);
  line(group,[x+9,y-.1,10],[x+9,y-.1,63],'#687477',1.1);
}
function drawBase(g) {
  // Floor grid, extrusion frames, leveling feet and the return side of the belt.
  for(let x=-240;x<820;x+=42) line(g,[x,-280,-5],[x,340,-5],'#383e40',.65);
  for(let y=-280;y<350;y+=42) line(g,[-240,y,-5],[815,y,-5],'#383e40',.65);
  face(g,[[-7,-17,-4],[553,-17,-4],[571,119,-4],[18,132,-4]],'#121719','none').setAttribute('opacity','.68');
  for(const y of [100,2]){
    for(const x of [26,258,504]) leg(g,x,y);
    block(g,26,y,25,492,8,7,base);
    line(g,[39,y,29],[250,y,62],'#747f81',3);
    line(g,[269,y,29],[495,y,62],'#747f81',3);
  }
  block(g,-7,-4,62,565,122,19,base);
  block(g,-7,108,78,565,10,12,steel);
  block(g,0,2,80,LENGTH,104,5,['#596264','#363e42','#414a4d']);
  for(let x=4;x<LENGTH;x+=9) line(g,[x,4,BELT_Z+.1],[x,106,BELT_Z+.1],'#758083',.9);
  for(const x of [0,543]){block(g,x,2,80,7,104,5,alloy);}
  block(g,-7,-6,61,565,9,20,steel);
  for(const h of [64,74,79])line(g,[-6,-6,h],[557,-6,h],h===79?'#e0e6e3':'#636f72',1.1);
  for(let x=7;x<=550;x+=22)dot(g,x,-6.3,70,1.35,'#41494c');
  // Motor and electrical cabinet on the discharge side.
  block(g,458,-24,40,49,19,24,base);
  for(let x=462;x<502;x+=5)line(g,[x,-24,42],[x,-24,61],'#8e9a9c',1.2);
  block(g,504,-23,44,18,17,19,steel);
  block(g,342,-24,36,53,18,29,alloy);
  block(g,347,-25,42,14,2,11,base);
  dot(g,381,-25,53,3,'#b5bc50');
}
function drawGantryBack(g){
  block(g,266,100,85,21,18,111,alloy);
  block(g,260,96,85,32,25,6,base);
  line(g,[272,100,96],[272,100,191],'#728188',2);
  block(g,259,65,177,31,25,14,base);
  block(g,266,71,168,14,11,10,['#777f81','#4a5658','#313a3c']);
}
function drawGantryFront(g){
  block(g,266,-8,84,19,15,111,alloy);
  block(g,260,-11,82,31,20,6,base);
  line(g,[271,-8,96],[271,-8,188],'#6b7779',1.5);
  block(g,263,-9,191,26,127,12,steel);
  line(g,[263,-9,202],[289,-9,202],'#f0f2e8',1.5);
  block(g,264,21,181,25,33,10,base);
  block(g,271,28,174,13,13,7,['#647380','#3c494e','#253039']);
}
function drawPart(g,x){
  const y=33,z=BELT_Z+1;
  block(g,x-25,y,z,56,48,13,['#e1e6e1','#b7c2c1','#7c888b']);
  for(const dx of [-17,22])for(const dy of [8,39])topDisk(g,x+dx,y+dy,z+13,3.5,'#495455','#b6c1bc');
  const center=[x+3,y+24],r=15,h=10;
  for(let i=0;i<36;i++){
    const angle=i*Math.PI/18,next=(i+1)*Math.PI/18;
    const ax=center[0]+r*Math.cos(angle),ay=center[1]+r*Math.sin(angle);
    const bx=center[0]+r*Math.cos(next),by=center[1]+r*Math.sin(next);
    if(Math.cos(angle)*.64-Math.sin(angle)*.94>0){
      const shade=Math.round(131+31*Math.cos(angle));
      face(g,[[ax,ay,z+13],[bx,by,z+13],[bx,by,z+13+h],[ax,ay,z+13+h]],'rgb('+shade+','+(shade+8)+','+(shade+7)+')','none');
    }
  }
  topDisk(g,...center,z+23,r,'#e6eae5','#788387');
  topDisk(g,...center,z+23,7.5,'#566369','#c1c9c7');
}
function drawProjection(g,zone){
  const l=zoneEdges[zone]+6,r=zoneEdges[zone+1]-6;
  const quad=[[l,5,86],[r,5,86],[r,105,86],[l,105,86]];
  face(g,quad,'#d8e45b','#e4f266',2.1).setAttribute('fill-opacity','.25');
  const narrow=[[l+4,10,86],[r-4,10,86],[r-4,100,86],[l+4,100,86]];
  face(g,narrow,'none','#f2f7ab',.85);
  for(let x=l+16;x<r-9;x+=14)line(g,[x,9,86],[x,101,86],'#c9dc58',.9);
  // Three projected chevrons follow the actual belt plane.
  for(let i=0;i<3;i++){
    const x=(l+r)/2-30+i*24;
    line(g,[x,36,86],[x+11,54,86],'#f3f89b',3);
    line(g,[x+11,54,86],[x,72,86],'#f3f89b',3);
  }
  line(g,[l,-7,77],[r,-7,77],'#e1ed6b',3);
}
export function createScene(svg){
  const ground=node('g'),light=node('g'),gantryBack=node('g'),part=node('g'),gantryFront=node('g'),pins=node('g');
  svg.append(ground,light,gantryBack,part,gantryFront,pins);
  drawBase(ground);drawGantryBack(gantryBack);drawPart(part,0);drawGantryFront(gantryFront);
  let previous='';
  function markers(zone) {
    pins.replaceChildren();
    for(let i=0;i<3;i++){
      const x=(zoneEdges[i]+zoneEdges[i+1])/2;
      const [px,py]=project(x,-10,61);
      pins.append(node('path',{d:'M '+px+' '+py+' v 18 l -12 12 v 9',stroke:i===zone?'#d8e45b':'#8e9b9e',fill:'none','stroke-width':'1.2'}));
      pins.append(node('rect',{x:px-27,y:py+39,width:30,height:23,rx:2,fill:i===zone?'#d8e45b':'#272e31',stroke:i===zone?'#d8e45b':'#626e70'}));
      const label=node('text',{x:px-12,y:py+55,'text-anchor':'middle',fill:i===zone?'#151619':'#d5dddd','font-family':'Source Sans 3, sans-serif','font-size':14,'font-weight':600});
      label.textContent='0'+(i+1);pins.append(label);
    }
  }
  return {
    render(position,zone,on){
      const x=27+position*(LENGTH-62);
      part.setAttribute('transform','translate('+(.94*x)+' '+(.19*x)+')');
      const key=zone+'-'+on;
      if(previous!==key){light.replaceChildren();if(on)drawProjection(light,zone);markers(zone);previous=key;}
    },
    positionAt(clientX,clientY){
      const matrix=svg.getScreenCTM();
      if(!matrix)return null;
      const p=new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());
      const [ox,oy]=project(27,57,BELT_Z+10);
      const position=((p.x-ox)*.94+(p.y-oy)*.19)/((.94**2+.19**2)*(LENGTH-62));
      return Math.min(1,Math.max(0,position));
    }
  };
}
