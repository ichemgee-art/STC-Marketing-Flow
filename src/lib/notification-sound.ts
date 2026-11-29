export type SoundKind="assigned"|"review"|"approved";
let context:AudioContext|null=null;
const played=new Map<string,number>();
const queued=new Map<string,{kind:SoundKind;id:string;timestamp:string}>();
const counts={tasks:0,departments:0};
export function setNoticeCount(kind:keyof typeof counts,count:number){counts[kind]=count;if(typeof document!=="undefined"){const total=counts.tasks+counts.departments;document.title=(total?"("+total+") ":"")+"STC Marketing Flow";}}
export const desktopEnabled=(user:string)=>{try{return typeof Notification!=="undefined"&&Notification.permission==="granted"&&localStorage.getItem("stc:desktop:"+user)==="on";}catch{return false;}};
export async function setDesktopEnabled(user:string,on:boolean){try{if(typeof Notification==="undefined")return false;if(on&&Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")return false;localStorage.setItem("stc:desktop:"+user,on?"on":"off");return on;}catch{return false;}};
export const soundEnabled=(user:string)=>{try{return localStorage.getItem("stc:sound:"+user)!=="off";}catch{return true;}};
export function setSoundEnabled(user:string,on:boolean){try{localStorage.setItem("stc:sound:"+user,on?"on":"off");}catch{}}
export async function unlockSound(){
 try{if(!context)context=new AudioContext();if(context.state!=="running")await context.resume();if(context.state==="running"){const pending=[...queued];queued.clear();for(const [user,n] of pending)notifySound(user,n.kind,n.id,n.timestamp);}}catch{}
}
const melodies:Record<SoundKind,number[]>={assigned:[523.25,659.25],review:[587.33,523.25,659.25],approved:[523.25,659.25,783.99,1046.5]};
export function playSound(kind:SoundKind){
 if(!context||context.state!=="running")return;
 const ctx=context,now=ctx.currentTime;
 melodies[kind].forEach((freq,i)=>{
  const start=now+i*.115,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type="sine";osc.frequency.value=freq;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.075,start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+.18);
  osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.19);osc.onended=()=>{osc.disconnect();gain.disconnect();};
 });
}
export function notifySound(user:string,kind:SoundKind,id:string,timestamp:unknown){
 if(typeof timestamp!=="string")return;
 const age=Date.now()-Date.parse(timestamp);if(!Number.isFinite(age)||age>900000||age< -120000)return;
 const desktopKey="desktop:"+user+":"+id;
 if(desktopEnabled(user)&&typeof document!=="undefined"&&document.hidden&&!played.has(desktopKey)){try{new Notification("STC Marketing Flow",{body:"عندك تحديث جديد في مساحة الشغل",tag:id});played.set(desktopKey,Date.now());}catch{}}
 if(!soundEnabled(user))return;
 if(!context||context.state!=="running"){queued.set(user,{kind,id,timestamp});return;}
 const key=user+":"+kind+":"+id;if(played.has(key))return;
 played.set(key,Date.now());if(played.size>500){const first=played.keys().next().value;if(first)played.delete(first);}
 // Same account open in several tabs: best effort cross-tab deduplication.
 try{const storage="stc:last-sound:"+user;const prior=JSON.parse(localStorage.getItem(storage)||"[]") as string[];if(prior.includes(key))return;localStorage.setItem(storage,JSON.stringify([...prior.slice(-39),key]));}catch{}
 playSound(kind);
}
