const ORIGIN = "https://kk-gestion-pro-app.bombakikala.workers.dev";
const enc = new TextEncoder();
const out = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{
 "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",
 "Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS",
 "Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"
}});
const hex = a => [...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,"0")).join("");
const random = (n=32) => {const a=crypto.getRandomValues(new Uint8Array(n));return hex(a);};
const hash = async s => hex(await crypto.subtle.digest("SHA-256",enc.encode(s)));
async function pwHash(p,salt){
 const key=await crypto.subtle.importKey("raw",enc.encode(p),"PBKDF2",false,["deriveBits"]);
 return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:310000,hash:"SHA-256"},key,256));
}
const phoneNorm = p => String(p||"").replace(/[\s().-]/g,"");
const phoneOK = p => /^\+224[0-9]{9}$/.test(p);
const id = () => crypto.randomUUID();
async function body(req){try{return await req.json();}catch{return null;}}
async function session(req,db){
 const h=req.headers.get("Authorization")||"", token=h.startsWith("Bearer ")?h.slice(7):"";
 if(token.length<40)return null;
 const tokenHash=await hash(token);
 const row=await db.prepare("SELECT merchant_id FROM merchant_sessions WHERE token_hash=? AND expires_at>datetime('now')").bind(tokenHash).first();
 return row?{merchantId:row.merchant_id,tokenHash}:null;
}
export default {async fetch(req,env){
 const u=new URL(req.url);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{
  "Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"}});
 if(u.pathname==="/api/health"&&req.method==="GET")return out({ok:true,service:"KK GESTION PRO API"});
 if(!env.DB)return out({error:"Liaison D1 DB absente."},500);
 if(u.pathname==="/api/register"&&req.method==="POST"){
  const b=await body(req),p=phoneNorm(b?.phone),pw=b?.password,name=String(b?.shopName||"Ma boutique").trim().slice(0,80);
  if(!phoneOK(p))return out({error:"Numéro attendu : +224 suivi de 9 chiffres."},400);
  if(typeof pw!=="string"||pw.length<10||pw.length>128)return out({error:"Mot de passe : 10 caractères minimum."},400);
  if(await env.DB.prepare("SELECT id FROM merchants WHERE phone=?").bind(p).first())return out({error:"Ce numéro possède déjà un compte."},409);
  const mid=id(),salt=random(16),ph=await pwHash(pw,salt),sid=id(),token=random(),th=await hash(token);
  await env.DB.prepare("INSERT INTO merchants(id,phone,password_salt,password_hash) VALUES(?,?,?,?)").bind(mid,p,salt,ph).run();
  await env.DB.prepare("INSERT INTO shops(id,merchant_id,name) VALUES(?,?,?)").bind(sid,mid,name||"Ma boutique").run();
  await env.DB.prepare("INSERT INTO merchant_sessions(token_hash,merchant_id,expires_at) VALUES(?,?,datetime('now','+7 days'))").bind(th,mid).run();
  return out({ok:true,token,shops:[{id:sid,name:name||"Ma boutique"}]},201);
 }
 if(u.pathname==="/api/login"&&req.method==="POST"){
  const b=await body(req),p=phoneNorm(b?.phone),pw=b?.password;
  if(!phoneOK(p)||typeof pw!=="string")return out({error:"Numéro ou mot de passe incorrect."},401);
  const m=await env.DB.prepare("SELECT id,password_salt,password_hash FROM merchants WHERE phone=?").bind(p).first();
  if(!m||await pwHash(pw,m.password_salt)!==m.password_hash)return out({error:"Numéro ou mot de passe incorrect."},401);
  const token=random(),th=await hash(token);
  await env.DB.prepare("INSERT INTO merchant_sessions(token_hash,merchant_id,expires_at) VALUES(?,?,datetime('now','+7 days'))").bind(th,m.id).run();
  const shops=await env.DB.prepare("SELECT id,name FROM shops WHERE merchant_id=? ORDER BY created_at").bind(m.id).all();
  return out({ok:true,token,shops:shops.results||[]});
 }
 const s=await session(req,env.DB);
 if(u.pathname==="/api/logout"&&req.method==="POST"){
  if(s)await env.DB.prepare("DELETE FROM merchant_sessions WHERE token_hash=?").bind(s.tokenHash).run();
  return out({ok:true});
 }
 if(!s)return out({error:"Connexion requise."},401);
 if(u.pathname==="/api/shops"&&req.method==="GET"){
  const r=await env.DB.prepare("SELECT id,name,created_at FROM shops WHERE merchant_id=?").bind(s.merchantId).all();
  return out({shops:r.results||[]});
 }
 if(u.pathname==="/api/shops"&&req.method==="POST"){
  const b=await body(req),name=String(b?.name||"").trim().slice(0,80);
  if(!name)return out({error:"Nom de boutique obligatoire."},400);
  const sid=id();await env.DB.prepare("INSERT INTO shops(id,merchant_id,name) VALUES(?,?,?)").bind(sid,s.merchantId,name).run();
  return out({shop:{id:sid,name}},201);
 }
 const m=u.pathname.match(/^\/api\/shops\/([a-f0-9-]+)\/records(?:\/([a-f0-9-]+))?$/i);
 if(m){
  const sid=m[1],rid=m[2]||null;
  const shop=await env.DB.prepare("SELECT id FROM shops WHERE id=? AND merchant_id=?").bind(sid,s.merchantId).first();
  if(!shop)return out({error:"Boutique introuvable."},404);
  if(req.method==="GET"&&!rid){
   const kind=u.searchParams.get("kind");
   const sql=kind?"SELECT id,kind,data,created_at,updated_at FROM shop_records WHERE shop_id=? AND kind=? ORDER BY created_at DESC":"SELECT id,kind,data,created_at,updated_at FROM shop_records WHERE shop_id=? ORDER BY created_at DESC";
   const r=kind?await env.DB.prepare(sql).bind(sid,kind).all():await env.DB.prepare(sql).bind(sid).all();
   return out({records:(r.results||[]).map(x=>({...x,data:JSON.parse(x.data)}))});
  }
  if(req.method==="POST"&&!rid){
   const b=await body(req),allowed=["product","client","sale","expense","debt","repayment"];
   if(!allowed.includes(b?.kind)||!b?.data||typeof b.data!=="object"||Array.isArray(b.data))return out({error:"Type ou données invalides."},400);
   const data=JSON.stringify(b.data);if(data.length>50000)return out({error:"Données trop volumineuses."},413);
   const rid2=id();await env.DB.prepare("INSERT INTO shop_records(id,shop_id,kind,data) VALUES(?,?,?,?)").bind(rid2,sid,b.kind,data).run();
   return out({id:rid2,kind:b.kind,data:b.data},201);
  }
  if(rid&&req.method==="PUT"){
   const b=await body(req);if(!b?.data||typeof b.data!=="object"||Array.isArray(b.data))return out({error:"Données invalides."},400);
   const r=await env.DB.prepare("UPDATE shop_records SET data=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND shop_id=?").bind(JSON.stringify(b.data),rid,sid).run();
   return r.meta.changes?out({ok:true}):out({error:"Enregistrement introuvable."},404);
  }
  if(rid&&req.method==="DELETE"){
   const r=await env.DB.prepare("DELETE FROM shop_records WHERE id=? AND shop_id=?").bind(rid,sid).run();
   return r.meta.changes?out({ok:true}):out({error:"Enregistrement introuvable."},404);
  }
 }
 return out({error:"Route introuvable."},404);
}};
