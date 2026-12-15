import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.8";
const headers={"Access-Control-Allow-Origin":"https://skippernow.fr","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"method"},405);
 try{
 const token=req.headers.get("Authorization"),url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 if(!token?.startsWith("Bearer "))return reply({error:"auth"},401);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await db.auth.getUser(token.slice(7));
 if(authError||!user||!user.email_confirmed_at||user.is_anonymous)return reply({error:"auth"},401);
 const raw=await req.text();if(raw.length>1500)return reply({error:"invalid"},400);
 const body=JSON.parse(raw),id=body.id,action=body.action;
 if(typeof id!=="string"||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(id))return reply({error:"invalid"},400);
 const {data:profile}=await db.from("profiles").select("role,suspended").eq("id",user.id).maybeSingle();
 if(!profile||profile.suspended)return reply({error:"auth"},403);
 const {data:r}=await db.from("business_verification_requests").select("id,owner_id,kind,country,registration_number,business_email,status").eq("id",id).maybeSingle();
 const isAdmin=profile.role==="admin";
 if(!r||(!isAdmin&&r.owner_id!==user.id)||r.status!=="pending")return reply({error:"not_allowed"},403);
 const saveRegistry=async(result:unknown)=>{const {error}=await db.from("business_verification_checks").upsert({request_id:id,registry_result:result,registry_checked_at:new Date().toISOString()},{onConflict:"request_id"});if(error)throw error;return reply({registry:result});};
 if(action==="registry"&&isAdmin){
  if(r.kind!=="company"||!/^(france|fr)$/i.test(r.country.trim()))return saveRegistry({status:"manual"});
  const n=String(r.registration_number||"").replace(/\s/g,"");if(!/^\d{9}(\d{5})?$/.test(n))return saveRegistry({status:"invalid"});
  const {data:prior}=await db.from("business_verification_checks").select("registry_checked_at,registry_result").eq("request_id",id).maybeSingle();
  if(prior?.registry_checked_at&&Date.now()-Date.parse(prior.registry_checked_at)<60000)return reply({registry:prior.registry_result});
  const response=await fetch("https://recherche-entreprises.api.gouv.fr/search?q="+encodeURIComponent(n)+"&per_page=5",{signal:AbortSignal.timeout(10000),headers:{"Accept":"application/json"}});
  if(!response.ok)return reply({error:"registry_unavailable"},503);
  const j=await response.json();
  const matches=Array.isArray(j.results)?j.results:[];
  const found=matches.find((x:any)=>x.siren===n.slice(0,9));
  if(!found)return saveRegistry({status:"not_found"});
  const establishment=n.length===14?[found.siege,...(found.matching_etablissements||[])].find((x:any)=>x?.siret===n):null;
  if(n.length===14&&!establishment)return saveRegistry({status:"establishment_not_found",siren:found.siren});
  const active=found.etat_administratif==="A"&&(n.length===9||establishment.etat_administratif==="A");
  return saveRegistry({status:active?"active":(found.etat_administratif==="C"||establishment?.etat_administratif==="F"?"inactive":"unknown"),siren:found.siren,siret:establishment?.siret||null,legal_name:found.nom_complet||found.nom_raison_sociale||null});
 }
 const digest=async(code:string)=>{const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const b=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(id+":"+code));return Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");};
 if(action==="send"&&isAdmin&&body.confirmedContact===true){
  const {data:s}=await db.from("app_secrets").select("value").eq("key","RESEND_API_KEY").maybeSingle();if(!s?.value)return reply({error:"mail_unavailable"},503);
  const rand=new Uint32Array(1);do{crypto.getRandomValues(rand);}while(rand[0]>=4294000000);
  const code=String(rand[0]%1000000).padStart(6,"0");
  const {data:reserved,error}=await db.rpc("reserve_business_email_code",{p_request:id,p_digest:await digest(code)});
  if(error)throw error;if(!reserved)return reply({error:"limit_or_confirmed"},429);
  const res=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+s.value,"Content-Type":"application/json"},body:JSON.stringify({from:"SkipperNow <notifications@skippernow.fr>",to:[r.business_email],subject:"SkipperNow — code de vérification / verification code",text:"Code SkipperNow: "+code+"\nValable 10 minutes / Valid for 10 minutes / Válido 10 minutos.\nSaisissez ce code uniquement dans votre espace SkipperNow. Si vous n'avez rien demandé, ignorez ce message."}),signal:AbortSignal.timeout(12000)});
  if(!res.ok)return reply({error:"mail_unavailable"},502);
  return reply({sent:true});
 }
 if(action==="confirm"&&r.owner_id===user.id&&typeof body.code==="string"&&/^\d{6}$/.test(body.code)){
  const {data:ok,error}=await db.rpc("confirm_business_email_code",{p_request:id,p_digest:await digest(body.code)});
  if(error)throw error;return ok?reply({verified:true}):reply({error:"invalid_or_expired"},400);
 }
 return reply({error:"not_allowed"},403);
 }catch(e){console.error("business check failed",e instanceof Error?e.name:"unknown");return reply({error:"unavailable"},500);}
});