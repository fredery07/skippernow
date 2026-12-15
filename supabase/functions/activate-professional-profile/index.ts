import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.8";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"method"},405);
 try{
  const token=req.headers.get("Authorization");
  if(!token?.startsWith("Bearer "))return reply({error:"auth"},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return reply({error:"unavailable"},503);
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await auth.auth.getUser(token.slice(7));
  if(authError||!user||!user.email_confirmed_at||user.is_anonymous)return reply({error:"auth"},401);
  const raw=await req.text();if(raw.length>3000)return reply({error:"invalid"},400);
  let body;try{body=JSON.parse(raw);}catch{return reply({error:"invalid"},400);}
  if(!body||typeof body!=="object")return reply({error:"invalid"},400);
  const role=body.role;
  const activity=role==="skipper"?"skipper":body.activity;
  const valid=["cleaning","shipyard","day_sailor","provisioning"];
  if(role!=="skipper"&&(role!=="provider"||!valid.includes(activity)))return reply({error:"invalid"},400);
  const port=typeof body.port==="string"?body.port.trim():"";
  const phone=typeof body.phone==="string"?body.phone.trim():"";
  if(port.length<2||port.length>200||phone.length>40||!/^[+\d ().-]+$/.test(phone)||phone.replace(/\D/g,"").length<6||phone.replace(/\D/g,"").length>15)return reply({error:"invalid"},400);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await admin.from("profiles").update({role,provider_activity:activity,home_port:port,phone,verified:false,available:false,provider_status:"occasional"}).eq("id",user.id).eq("role","client").eq("suspended",false).select("id,role,verified").maybeSingle();
  if(error){console.error("activation error",error.code);return reply({error:"unavailable"},500);}
  if(!data)return reply({error:"not_eligible"},409);
  return reply({ok:true});
 }catch(e){console.error("activation failed",e instanceof Error?e.name:"unknown");return reply({error:"unavailable"},500);}
});