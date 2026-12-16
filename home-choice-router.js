(function(){
"use strict";
const labels={
 fr:{title:"Quel service recherchez-vous ?",intro:"Choisissez la prestation dont vous avez besoin.",method:"Comment souhaitez-vous trouver votre professionnel ?",request:"Déposer ma demande",requestDesc:"Décrivez votre besoin pour recevoir des propositions, sans payer à l’avance.",profiles:"Voir les prestataires",profilesDesc:"Consultez les profils et choisissez un professionnel.",back:"Changer de prestation",close:"Fermer",error:"Le service est momentanément indisponible.",openTitle:"Demande ouverte",port:"Port",choices:["Nettoyage de bateau","Services à quai","Entretien et réparations","Marin à la journée","Avitaillement"]},
 en:{title:"What service do you need?",intro:"Choose the service you are looking for.",method:"How would you like to find a professional?",request:"Post a request",requestDesc:"Describe your needs to receive quotes, with no upfront payment.",profiles:"Browse professionals",profilesDesc:"Compare profiles and choose a professional.",back:"Change service",close:"Close",error:"The service is temporarily unavailable.",openTitle:"Open request",port:"Port",choices:["Boat cleaning","Dockside services","Maintenance and repairs","Day crew","Provisioning"]},
 es:{title:"¿Qué servicio necesitas?",intro:"Elige el servicio que buscas.",method:"¿Cómo quieres encontrar a un profesional?",request:"Publicar mi solicitud",requestDesc:"Describe lo que necesitas para recibir presupuestos sin pagar por adelantado.",profiles:"Ver profesionales",profilesDesc:"Compara perfiles y elige un profesional.",back:"Cambiar de servicio",close:"Cerrar",error:"El servicio no está disponible temporalmente.",openTitle:"Solicitud abierta",port:"Puerto",choices:["Limpieza de barcos","Servicios en puerto","Mantenimiento y reparaciones","Marinero por día","Avituallamiento"]}
};
const codes=["cleaning","dock_service","shipyard","day_sailor","provisioning"];
function open(selected){
 if(document.getElementById("snServiceChooser"))return;
 const L=labels[document.getElementById("languageSelect")?.value]||labels.fr;
 const portField=document.getElementById("portInput");
 const port=portField.value.trim();
 const layer=document.createElement("dialog");
 layer.id="snServiceChooser";
 layer.setAttribute("aria-labelledby","snServiceChooserTitle");
 layer.style.cssText="width:min(650px,calc(100% - 32px));max-height:calc(100dvh - 32px);overflow:auto;border:1px solid #dce8eb;border-radius:20px;padding:24px;color:#102f40;background:#fff;box-shadow:0 20px 55px #0004";
 layer.innerHTML='<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px"><h2 id="snServiceChooserTitle" style="margin:0;font-size:clamp(20px,4vw,27px);line-height:1.2"></h2><button type="button" class="ghost" data-close-chooser style="min-width:44px;min-height:44px">×</button></div><p data-place style="margin:8px 0;color:#526773;font-weight:600"></p><p data-intro style="margin:8px 0 18px;font-size:16px"></p><div data-options style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px"></div><button type="button" class="link" data-back-chooser style="margin-top:16px;min-height:44px"></button>';
 const head=layer.querySelector("h2"),intro=layer.querySelector("[data-intro]"),grid=layer.querySelector("[data-options]"),back=layer.querySelector("[data-back-chooser]"),closeBtn=layer.querySelector("[data-close-chooser]");
 layer.querySelector("[data-place]").textContent=port?L.port+" : "+port:"";
 closeBtn.setAttribute("aria-label",L.close);back.textContent=L.back;
 function remove(){if(layer.open)layer.close();layer.remove();}
 closeBtn.addEventListener("click",remove);
 layer.addEventListener("close",()=>layer.remove());
 function button(title,desc,action,primary){
  const b=document.createElement("button");b.type="button";b.className="ghost";b.style.cssText="display:block;width:100%;min-height:54px;text-align:left;padding:15px;border:1px solid #dce8eb;border-radius:12px;background:"+(primary?"#dff6f1":"#f7faf9")+";color:#102f40;white-space:normal";
  const strong=document.createElement("strong");strong.textContent=title;b.append(strong);
  if(desc){const p=document.createElement("span");p.style.cssText="display:block;margin-top:6px;line-height:1.45;font-size:14px;font-weight:400";p.textContent=desc;b.append(p);}
  b.addEventListener("click",action);grid.append(b);
 }
 function categories(){head.textContent=L.title;intro.textContent=L.intro;grid.replaceChildren();back.hidden=true;codes.forEach((code,i)=>button(L.choices[i],"",()=>choose(code)));grid.firstElementChild?.focus();}
 function choose(code){
  const label=L.choices[codes.indexOf(code)];if(!label){categories();return;}
  head.textContent=label;intro.textContent=L.method;grid.replaceChildren();back.hidden=false;
  button(L.request,L.requestDesc,()=>{if(typeof window.openBookingFor!=="function"){intro.textContent=L.error;return;}remove();window.openBookingFor(null,L.openTitle+" — "+label,portField.value.trim(),code,"","provider");},true);
  button(L.profiles,L.profilesDesc,()=>{if(typeof showProviderResults!=="function"||typeof openModal!=="function"){intro.textContent=L.error;return;}remove();showProviderResults(code);openModal("providerModal");});
  grid.firstElementChild?.focus();
 }
 back.addEventListener("click",categories);
 document.body.appendChild(layer);layer.showModal();
 if(codes.includes(selected))choose(selected);else categories();
}
window.openSkipperNowServiceChooser=()=>open();
window.snServiceChoiceBack=selected=>open(selected);
function init(){
 const url=new URL(location.href);
 if(url.searchParams.get("activity")!=="service")return;
 // The main app has already restored the port from this landing-page URL.
 url.searchParams.delete("activity");url.searchParams.delete("source");history.replaceState(null,"",url.pathname+url.search+url.hash);
 open();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
