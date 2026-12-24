const express=require("express"),app=express(),http=require("http").createServer(app),io=require("socket.io")(http);
app.use(express.static(__dirname+"/public"));
const WORDS="apple,rocket,elephant,umbrella,bicycle,guitar,pizza,volcano,kite,robot,penguin,lighthouse,mango,train,spider,crown,camera,rainbow,snail,ladder,cactus,balloon,whale,candle,glasses,tiger,bridge,helmet,pumpkin,anchor,auto rickshaw,cricket bat,snowman,dragon,toothbrush,mountain".split(",");
const rooms=new Map();
const say=(r,t)=>io.to(r.code).emit("say",t);
function sync(r){const list=[...r.players].map(([id,p])=>({id,n:p.n,score:p.score,solved:p.solved,draw:id==r.drawer}));
for(const [id,p] of r.players){const show=id==r.drawer||p.solved;
io.to(id).emit("state",{state:r.state,list,host:r.players.keys().next().value,drawer:r.drawer,round:r.round,
word:r.state!="play"?"":show?r.word:r.word.replace(/[a-z]/g,"_ "),left:Math.max(0,Math.ceil((r.end-Date.now())/1000))})}}
function next(r){clearTimeout(r.timer);
let left=[...r.players.keys()].filter(i=>!r.done.has(i));
if(!left.length){r.round++;r.done.clear();left=[...r.players.keys()]}
if(r.round>3||r.players.size<2){r.state="over";r.drawer=null;return sync(r)}
r.state="play";r.drawer=left[0];r.done.add(left[0]);r.word=WORDS[Math.random()*WORDS.length|0];r.end=Date.now()+80000;
for(const p of r.players.values())p.solved=false;
r.strokes=[];io.to(r.code).emit("board",[]);
r.timer=setTimeout(()=>finish(r),80000);sync(r)}
function finish(r){say(r,"The word was "+r.word);next(r)}
const allSolved=r=>[...r.players].every(([id,p])=>id==r.drawer||p.solved);
const ok=s=>typeof s=="string"&&s.length<20000&&/^#[0-9a-f]{6},\d+(,-?\d+)+$/.test(s);
io.on("connection",sock=>{let r,me;
sock.on("join",(d,cb)=>{if(r||typeof cb!="function"||!d)return;
let code=String(d.code||"").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,8);
if(d.make){do code=Math.random().toString(36).slice(2,8);while(rooms.has(code));
rooms.set(code,{code,players:new Map(),state:"wait",done:new Set(),strokes:[],round:1,word:"",end:0})}
const room=rooms.get(code);
if(!room)return cb({error:"No room has that code. Check it, or create a room."});
if(room.players.size>=30)return cb({error:"This room is full (30 players)."});
r=room;me={n:String(d.name||"Player").slice(0,14),score:0,solved:false};
r.players.set(sock.id,me);sock.join(code);cb({code,id:sock.id});
sock.emit("board",r.strokes);say(r,me.n+" joined");sync(r)});
sock.on("start",()=>{if(!r||r.state=="play"||r.players.keys().next().value!=sock.id)return;
if(r.players.size<2)return sock.emit("say","You need at least 2 players.");
for(const p of r.players.values())p.score=0;r.done.clear();r.round=1;next(r)});
sock.on("guess",v=>{if(!r||typeof v!="string"||!(v=v.trim().slice(0,40)))return;
if(r.state=="play"){if(sock.id==r.drawer)return;
if(v.toLowerCase()==r.word){if(me.solved)return;me.solved=true;me.score+=50+Math.ceil((r.end-Date.now())/1000);
const dr=r.players.get(r.drawer);if(dr)dr.score+=20;say(r,"✅ "+me.n+" guessed it!");
return allSolved(r)?finish(r):sync(r)}}
say(r,me.n+": "+v)});
sock.on("stroke",(i,s)=>{if(!r||sock.id!=r.drawer||!Number.isInteger(i)||i<0||i>299||i>r.strokes.length||!ok(s))return;r.strokes[i]=s;sock.to(r.code).emit("stroke",i,s)});
sock.on("board",a=>{if(!r||sock.id!=r.drawer||!Array.isArray(a)||a.length>300||!a.every(ok))return;r.strokes=a;sock.to(r.code).emit("board",a)});
sock.on("disconnect",()=>{if(!r)return;r.players.delete(sock.id);
if(!r.players.size){clearTimeout(r.timer);return rooms.delete(r.code)}
say(r,me.n+" left");
if(r.state=="play"&&(sock.id==r.drawer||r.players.size<2||allSolved(r)))finish(r);else sync(r)})});
http.listen(process.env.PORT||3000,()=>console.log("Chalk Rush on http://localhost:"+(process.env.PORT||3000)));
