'use strict';
// SandBox v2.0 room relay, Node.js standard library only.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {TextDecoder} = require('node:util');
const PORT = Number(process.env.PORT || 8765);
const HOST = process.env.HOST || '0.0.0.0';
const HTML = path.join(__dirname,'SandBox_v2.0.html');
const MAX_MESSAGE=8192, MAX_CLIENTS=100, MAX_ROOMS=32, MAX_ROOM=12;
const PALETTE = new Set(['#858585','#508fc6','#71bfa3','#cf767b','#cbb381','#987fca']);
const rooms = new Map(), clients = new Set();
const utf8 = new TextDecoder('utf-8',{fatal:true});
const server = http.createServer((req,res)=>{
  let pathname;try{pathname=new URL(req.url,'http://localhost').pathname;}catch{res.writeHead(400);return res.end('Bad request');}
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end('Method not allowed');}
  if(pathname==='/health'){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});return res.end(req.method==='HEAD'?undefined:'OK');}
  if(pathname==='/'||pathname==='/SandBox_v2.0.html'){
    fs.readFile(HTML,(err,data)=>{
      if(err){res.writeHead(404);return res.end('Put SandBox_v2.0.html beside the server.');}
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':data.length});
      res.end(req.method==='HEAD'?undefined:data);
    });return;
  }
  res.writeHead(404);res.end('Not found');
});
server.requestTimeout=10000;server.headersTimeout=10000;
function frame(opcode,payload=Buffer.alloc(0)){
  if(!Buffer.isBuffer(payload))payload=Buffer.from(payload);
  let header;
  if(payload.length<126){header=Buffer.from([0x80|opcode,payload.length]);}
  else if(payload.length<=65535){header=Buffer.alloc(4);header[0]=0x80|opcode;header[1]=126;header.writeUInt16BE(payload.length,2);}
  else{header=Buffer.alloc(10);header[0]=0x80|opcode;header[1]=127;header.writeBigUInt64BE(BigInt(payload.length),2);}
  return Buffer.concat([header,payload]);
}
function write(client,opcode,payload){
  if(client.closed||client.socket.destroyed)return;
  if(client.socket.writableLength>65536){close(client,1008,'Slow connection');return;}
  client.socket.write(frame(opcode,payload));
}
function send(client,msg){write(client,1,JSON.stringify(msg));}
function remove(client){
  if(client.closed)return;client.closed=true;clients.delete(client);clearTimeout(client.joinTimer);
  if(client.room){const r=rooms.get(client.room);if(r){r.delete(client);if(!r.size)rooms.delete(client.room);}}
}
function close(client,code=1000,reason=''){
  if(client.closed)return;
  const text=Buffer.from(reason).subarray(0,123);const payload=Buffer.alloc(2+text.length);
  payload.writeUInt16BE(code);text.copy(payload,2);
  remove(client);
  if(!client.socket.destroyed){client.socket.end(frame(8,payload));const t=setTimeout(()=>client.socket.destroy(),1000);t.unref();}
}
function reject(client,message){send(client,{type:'error',message});close(client,1008,message);}
function number(v,min,max){if(typeof v!=='number'||!Number.isFinite(v))throw Error('Invalid number');return Math.min(max,Math.max(min,v));}
function validState(msg,id){
  if(!Array.isArray(msg.p)||msg.p.length!==3||!Array.isArray(msg.pose)||msg.pose.length!==20)throw Error('Invalid state');
  return {id,p:[number(msg.p[0],-210,210),number(msg.p[1],-15,160),number(msg.p[2],-210,210)],
    yaw:number(msg.yaw,-7,7),color:PALETTE.has(msg.color)?msg.color:'#858585',
    pose:msg.pose.map(n=>number(n,-3.25,3.25))};
}
function textMessage(client,payload){
  let msg;try{msg=JSON.parse(utf8.decode(payload));}catch{return client.room?undefined:reject(client,'Invalid join request');}
  if(!msg||typeof msg!=='object'||Array.isArray(msg))return;
  if(!client.room){
    if(msg.type!=='join'||typeof msg.room!=='string'||!/^[a-z0-9_-]{1,24}$/.test(msg.room))return reject(client,'Invalid room code.');
    if(!rooms.has(msg.room)&&rooms.size>=MAX_ROOMS)return reject(client,'Server is full.');
    let room=rooms.get(msg.room);if(!room){room=new Set();rooms.set(msg.room,room);}
    if(room.size>=MAX_ROOM)return reject(client,'Room is full (12 players).');
    client.room=msg.room;room.add(client);clearTimeout(client.joinTimer);
    return send(client,{type:'welcome',id:client.id,count:room.size});
  }
  if(msg.type!=='state')return;
  const now=Date.now();if(now-client.lastState<35)return;client.lastState=now;
  try{client.state=validState(msg,client.id);}catch{}
}
function parse(client,chunk){
  if(client.closed)return;
  if(client.buffer.length+chunk.length>65536)return close(client,1009,'Message too large');
  client.buffer=Buffer.concat([client.buffer,chunk]);
  while(client.buffer.length>=2&&!client.closed){
    const b=client.buffer,first=b[0],second=b[1],fin=!!(first&128),op=first&15;
    if((first&112)||!(second&128))return close(client,1002,'Invalid WebSocket frame');
    let len=second&127,off=2;
    if(len===126){if(b.length<4)return;len=b.readUInt16BE(2);off=4;if(len<126)return close(client,1002,'Invalid length');}
    else if(len===127){if(b.length<10)return;const n=b.readBigUInt64BE(2);if(n>BigInt(MAX_MESSAGE))return close(client,1009,'Message too large');if(n<65536n)return close(client,1002,'Invalid length');len=Number(n);off=10;}
    if(len>MAX_MESSAGE)return close(client,1009,'Message too large');
    if(op>=8&&(!fin||len>125))return close(client,1002,'Invalid control frame');
    if(b.length<off+4+len)return;
    const mask=b.subarray(off,off+4),payload=Buffer.from(b.subarray(off+4,off+4+len));for(let i=0;i<payload.length;i++)payload[i]^=mask[i%4];
    client.buffer=b.subarray(off+4+len);
    if(op===8){if(len===1)return close(client,1002,'Invalid close');return close(client,1000);}
    if(op===9){write(client,10,payload);continue;}
    if(op===10){client.alive=true;continue;}
    if(op===2)return close(client,1003,'Text messages only');
    if(op===1){
      if(client.fragments)return close(client,1002,'Unexpected new message');
      if(fin)textMessage(client,payload);
      else{client.fragments=[payload];client.fragmentLength=len;}
    }else if(op===0){
      if(!client.fragments)return close(client,1002,'Unexpected continuation');
      client.fragmentLength+=len;if(client.fragmentLength>MAX_MESSAGE||client.fragments.length>=64)return close(client,1009,'Message too large');
      client.fragments.push(payload);
      if(fin){const all=Buffer.concat(client.fragments);client.fragments=null;client.fragmentLength=0;textMessage(client,all);}
    }else return close(client,1002,'Unknown opcode');
  }
}
server.on('upgrade',(req,socket,head)=>{
  const deny=(status,msg)=>socket.end('HTTP/1.1 '+status+' '+msg+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  let pathname;try{pathname=new URL(req.url,'http://localhost').pathname;}catch{return deny(400,'Bad Request');}
  const key=req.headers['sec-websocket-key'];
  if(pathname!=='/ws')return deny(404,'Not Found');
  if(req.method!=='GET'||req.headers.upgrade?.toLowerCase()!=='websocket'||!req.headers.connection?.toLowerCase().split(',').map(s=>s.trim()).includes('upgrade')||req.headers['sec-websocket-version']!=='13'||typeof key!=='string'||!/^[A-Za-z0-9+/]{22}==$/.test(key))return deny(400,'Bad Request');
  if(clients.size>=MAX_CLIENTS)return deny(503,'Service Unavailable');
  const accept=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
  socket.setNoDelay(true);
  const client={socket,id:crypto.randomBytes(6).toString('hex'),room:null,state:null,lastState:0,buffer:Buffer.alloc(0),fragments:null,fragmentLength:0,alive:true,closed:false};
  clients.add(client);client.joinTimer=setTimeout(()=>reject(client,'Join timed out.'),8000);
  socket.on('data',data=>{try{parse(client,data);}catch{close(client,1011,'Connection error');}});
  socket.on('error',()=>{remove(client);socket.destroy();});socket.on('close',()=>remove(client));
  if(head.length)parse(client,head);
});
const ticker=setInterval(()=>{
  for(const room of rooms.values()){
    const packet=frame(1,JSON.stringify({type:'snapshot',count:room.size,players:[...room].map(c=>c.state).filter(Boolean)}));
    for(const c of room){if(c.closed||c.socket.destroyed)continue;if(c.socket.writableLength>65536){close(c,1008,'Slow connection');continue;}c.socket.write(packet);}
  }
},1000/15);
const heartbeat=setInterval(()=>{for(const c of clients){if(!c.alive){remove(c);c.socket.destroy();continue;}c.alive=false;write(c,9,Buffer.alloc(0));}},20000);
server.on('error',err=>{console.error('Server error:',err.message);process.exitCode=1;clearInterval(ticker);clearInterval(heartbeat);});
server.listen(PORT,HOST,()=>{console.log('SandBox running at http://localhost:'+PORT);console.log('WebSocket /ws | 12 players per room | Ctrl+C to stop');});
function shutdown(){clearInterval(ticker);clearInterval(heartbeat);for(const c of [...clients])close(c,1001,'Server stopping');server.close();}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
