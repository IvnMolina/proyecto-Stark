// Biblioteca exclusiva del panel ALTIVEN. La selección actual pertenece a cada operador.
let database;
const memory = {image:new Map(),model:new Map()};
function open(){
  return database??=new Promise(resolve=>{
    try{
      const r=indexedDB.open('altiven-video-mapping-biblioteca',1);
      r.onupgradeneeded=()=>{for(const kind of ['image','model'])r.result.createObjectStore(kind,{keyPath:'id'});};
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null);r.onblocked=()=>resolve(null);
    }catch{resolve(null);}
  });
}
export async function items(kind){
  const db=await open();if(!db)return [...memory[kind].values()].map(({id,name})=>({id,name}));
  return new Promise(resolve=>{
    const list=[],r=db.transaction(kind).objectStore(kind).openCursor();
    r.onsuccess=()=>{const cursor=r.result;if(cursor){list.push({id:cursor.key,name:cursor.value.name});cursor.continue();}else resolve(list);};
    r.onerror=()=>resolve(list);
  }).then(rows=>[...new Map([...rows,...[...memory[kind].values()].map(({id,name})=>({id,name}))].map(row=>[row.id,row])).values()]);
}
export async function store(kind,record){
  const db=await open();
  if(db){
    const saved=await new Promise(resolve=>{const tx=db.transaction(kind,'readwrite');tx.objectStore(kind).put(record);tx.oncomplete=()=>resolve(true);tx.onerror=tx.onabort=()=>resolve(false);});
    if(saved)return true;
  }
  memory[kind].set(record.id,record);return false;
}
export async function read(kind,id){
  if(!id)return null;
  if(memory[kind].has(id))return memory[kind].get(id);
  const db=await open();if(!db)return null;
  return new Promise((resolve,reject)=>{const req=db.transaction(kind).objectStore(kind).get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
}
