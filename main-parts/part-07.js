"use strict";
async function renderExcursionsManager(main){
  const {data: rows} = await db.from("excursions").select("*").eq("provider_id", currentUser.id).order("created_at",{ascending:false});
  const tiles = rows || [];
  const editing = editingExcId ? tiles.find(x=>String(x.id)===String(editingExcId)) : null;
  const s = editing || {};
  main.innerHTML = `
    <div class="dash-section-title">${NAV_ICONS.excursions}${esc(t("dash.navExcursions"))} (${tiles.length})</div>
    <div class="hero-admin-grid">
      ${tiles.length ? tiles.map(sl=>`
        <div class="hero-admin-card${sl.active?"":" hero-admin-card--inactive"}">
          ${Array.isArray(sl.photo_urls) && sl.photo_urls[0] ? `<div class="hero-admin-thumb" style="background-image:url('${esc(sl.photo_urls[0])}')"></div>` : ""}
          <div class="hero-admin-body">
            <div class="hero-admin-order" style="font-family:inherit;font-weight:800;color:var(--navy)">${esc(sl.title)}</div>
            <div class="hero-admin-order">${esc(sl.port)} · ${moneyC(sl.price_cents, sl.currency)} / ${esc(t("dash.guests"))} · ${esc(String(sl.duration_hours))}h${sl.active?"":` · ${esc(t("dash.heroActive"))} ✕`}</div>
            <div class="hero-admin-actions">
              <button type="button" class="link" data-edit-exc="${sl.id}">${esc(t("dash.contentEdit"))}</button>
              <button type="button" class="link" style="color:#c0392b" data-delete-exc="${sl.id}">${esc(t("dash.contentDelete"))}</button>
            </div>
          </div>
        </div>`).join("") : `<div class="empty-note">${esc(t("dash.excNoTiles"))}</div>`}
    </div>
    <h3 style="margin-top:24px">${editing ? esc(t("dash.contentEdit")) : esc(t("dash.excAddTile"))}</h3>
    <form id="excForm" style="margin-top:14px">
      <div class="field"><label>${esc(t("dash.excPort"))}</label><input id="excPortInput" required value="${esc(s.port||"")}" placeholder="Ex. Fajardo"></div>
      <div class="field"><label>${esc(t("dash.excTitle"))}</label><input id="excTitleInput" required value="${esc(s.title||"")}"></div>
      <div class="field"><label>${esc(t("dash.excDesc"))}</label><textarea id="excDescInput" rows="3" required>${esc(s.description||"")}</textarea></div>
      <div class="field"><label>${esc(t("dash.excIncluded"))}</label><textarea id="excIncludedInput" rows="2">${esc(s.included||"")}</textarea></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="field"><label>${esc(t("dash.excPrice"))}</label><input id="excPriceInput" type="number" min="1" step="0.01" required value="${s.price_cents?(s.price_cents/100):""}"></div>
        <div class="field"><label>${esc(t("dash.settingsCurrency")||"Devise")}</label>
          <select id="excCurrencyInput">
            <option value="eur" ${(s.currency||"eur")==="eur"?"selected":""}>EUR (€)</option>
            <option value="usd" ${s.currency==="usd"?"selected":""}>USD ($)</option>
          </select>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="field"><label>${esc(t("dash.excDuration"))}</label><input id="excDurationInput" type="number" min="0.5" step="0.5" required value="${s.duration_hours||""}"></div>
        <div class="field"><label>${esc(t("dash.excMaxGuests"))}</label><input id="excMaxGuestsInput" type="number" min="1" step="1" required value="${s.max_guests||""}"></div>
      </div>
      <div class="field"><label>${esc(t("dash.heroUploadLabel"))}</label>
        <input id="excFileInput" type="file" accept="image/*">
        <div id="excUploadStatus" class="muted" style="font-size:12px;margin-top:4px"></div>
      </div>
      <div id="excPreviewBox" style="margin:6px 0 14px;${(Array.isArray(s.photo_urls)&&s.photo_urls[0])?"":"display:none"}">
        <div class="hero-admin-thumb hero-admin-thumb--big" id="excPreviewImg" style="background-image:url('${esc((s.photo_urls&&s.photo_urls[0])||"")}')"></div>
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13.5px;margin-bottom:14px"><input id="excActiveInput" type="checkbox" ${editing && s.active?"checked":""}> ${esc(t("dash.heroActive"))}</label>
      <div style="display:flex;gap:10px">
        <button class="primary wide" type="submit">${esc(t("dash.contentSave"))}</button>
        ${editing ? `<button type="button" class="secondary" id="excCancelEdit">${esc(t("dash.contentCancel")||"Annuler")}</button>` : ""}
      </div>
      <div class="note-box">Publication après validation des documents obligatoires par SkipperNow. Déposez vos justificatifs dans « Documents NUC » après avoir enregistré votre excursion.</div><div id="excFormMsg" class="muted" style="margin-top:8px"></div>
    </form>`;
  bindExcursionsForm(s);
  main.querySelectorAll("[data-edit-exc]").forEach(btn=>btn.addEventListener("click", ()=>{ editingExcId = btn.dataset.editExc; renderExcursionsManager(main); }));
  main.querySelectorAll("[data-delete-exc]").forEach(btn=>btn.addEventListener("click", async ()=>{
    if(!confirm(t("dash.contentDelete")+" ?")) return;
    await db.from("excursions").delete().eq("id", btn.dataset.deleteExc).eq("provider_id", currentUser.id);
    await renderExcursionsManager(main);
  }));
}
function bindExcursionsForm(current){
  let uploadedUrl = (current.photo_urls && current.photo_urls[0]) || "";
  const fileInput = document.querySelector("#excFileInput");
  fileInput?.addEventListener("change", async ()=>{
    const file = fileInput.files[0];
    if(!file) return;
    const status = document.querySelector("#excUploadStatus");
    status.textContent = t("dash.heroUploading");
    const path = `${currentUser.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g,"_")}`;
    const {error} = await db.storage.from("mission-photos").upload(path, file);
    if(error){ status.textContent = friendlyError(error); return; }
    const {data} = db.storage.from("mission-photos").getPublicUrl(path);
    uploadedUrl = data.publicUrl;
    status.textContent = t("dash.heroUploaded");
    const box = document.querySelector("#excPreviewBox"), img = document.querySelector("#excPreviewImg");
    box.style.display = ""; img.style.backgroundImage = `url('${uploadedUrl}')`;
  });
  document.querySelector("#excCancelEdit")?.addEventListener("click", ()=>{ editingExcId = null; renderProPanel("excursions"); });
  document.querySelector("#excForm").addEventListener("submit", async e=>{
    e.preventDefault();
    const msg = document.querySelector("#excFormMsg");
    const payload = {
      provider_id: currentUser.id,
      port: document.querySelector("#excPortInput").value.trim(),
      title: document.querySelector("#excTitleInput").value.trim(),
      description: document.querySelector("#excDescInput").value.trim(),
      included: document.querySelector("#excIncludedInput").value.trim() || null,
      price_cents: Math.round(Number(document.querySelector("#excPriceInput").value)*100),
      currency: document.querySelector("#excCurrencyInput").value,
      duration_hours: Number(document.querySelector("#excDurationInput").value),
      max_guests: Number(document.querySelector("#excMaxGuestsInput").value),
      photo_urls: uploadedUrl ? [uploadedUrl] : null,
      active: document.querySelector("#excActiveInput").checked
    };
    const {error} = editingExcId
      ? await db.from("excursions").update(payload).eq("id", editingExcId).eq("provider_id", currentUser.id)
      : await db.from("excursions").insert(payload);
    if(error){ msg.style.color = "#b42318"; msg.textContent = friendlyError(error); }
    else { msg.textContent = t("dash.contentSaved"); msg.style.color = ""; editingExcId = null; await renderProPanel("excursions"); }
  });
}

async function renderAdminDashboard(initialPanel="overview"){
  const body = document.querySelector("#dashboardBody");
  const groupPilot=saleText("PILOTAGE","MANAGEMENT","DIRECCIÓN"),groupOps=saleText("OPÉRATIONS","OPERATIONS","OPERACIONES"),groupNetwork=saleText("RÉSEAU & FLOTTE","NETWORK & FLEET","RED Y FLOTA"),groupWeb=saleText("SITE & CONTENU","SITE & CONTENT","WEB Y CONTENIDO");
  const navItems=[
    {id:"overview", label:saleText("Vue d’ensemble","Overview","Resumen"), group:groupPilot},
    {id:"ceo", label:saleText("Pilotage CEO","CEO dashboard","Panel CEO"), group:groupPilot},
    {id:"alerts", label:saleText("Centre d’alertes","Alert centre","Centro de alertas"), group:groupPilot},
    {id:"market", label:saleText("Statistiques commerciales","Commercial analytics","Estadísticas comerciales"), group:groupPilot},
    {id:"commercial", label:saleText("Suivi commercial","Commercial follow-up","Seguimiento comercial"), group:groupPilot},
    {id:"traffic", label:t("dash.navTraffic"), group:groupPilot},
    {id:"forms", label:t("dash.navForms"), group:groupOps},
    {id:"missions", label:t("dash.navMissions"), group:groupOps},
    {id:"directRequests", label:saleText("Demandes aux prestataires","Provider requests","Solicitudes a profesionales"), group:groupOps},
    {id:"messages", label:t("dash.navMessages"), group:groupOps},
    {id:"payments", label:t("dash.navPayments"), group:t("dash.groupFinance")},
    {id:"rentalFinance", label:saleText("Finances locations","Rental finances","Finanzas alquileres"), group:t("dash.groupFinance")},
    {id:"payouts", label:t("dash.navPayouts"), group:t("dash.groupFinance")},
    {id:"refunds", label:t("dash.navRefunds"), group:t("dash.groupFinance")},
    {id:"disputes", label:t("dash.navDisputes"), group:t("dash.groupFinance")},
    {id:"commissions", label:t("dash.navCommissions"), group:t("dash.groupFinance")},
    {id:"users", label:t("dash.navUsers"), group:groupNetwork},
    {id:"boats", label:saleText("Bateaux et annonces","Boats and listings","Barcos y anuncios"), group:groupNetwork},
    {id:"business-reviews",label:saleText("Vérifications professionnelles","Professional verifications","Verificaciones profesionales"),group:groupNetwork},

    {id:"nucReviews", label:"⚓ Contrôle NUC",group:groupNetwork},
    {id:"content", label:t("dash.navContent"), group:groupWeb},
    {id:"hero", label:t("dash.navHero"), group:groupWeb},
    {id:"destinations", label:t("dash.navDestinations"), group:groupWeb},
    {id:"activities", label:t("dash.navActivities"), group:groupWeb}
  ];
  const panel=navItems.some(n=>n.id===initialPanel)?initialPanel:"overview";
  body.innerHTML=dashShell(navItems,panel);
  bindDashNav(renderAdminPanel);
  bindAdminDashboardInteractions();
  const main=document.getElementById("dashMain"),refresh=document.getElementById("snAdminRefresh"),nav=[...body.querySelectorAll(".dash-side button")];
  nav.forEach(b=>b.disabled=true);if(refresh)refresh.disabled=true;
  main.innerHTML='<div class="empty-note" role="status">'+esc(t("dash.loading"))+'</div>';
  try{await renderAdminPanel(panel);}
  catch(error){if(main.isConnected)main.innerHTML='<div class="empty-note" role="alert">'+esc(friendlyError(error))+'</div>';}
  finally{nav.forEach(b=>b.disabled=false);if(refresh)refresh.disabled=false;}
}
async function loadAdminData(){
  const responses = await Promise.all([
    snAdminReadAll("profiles","*").then(data=>({data:data.sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0)),error:null})),
    snAdminReadAll("missions","*").then(data=>({data:data.sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0)),error:null})),
    db.from("platform_settings").select("*").eq("id",1).maybeSingle(),
    db.from("boats").select("*").order("created_at",{ascending:false}),
    db.from("payout_details").select("*"),
    db.from("ports").select("*").order("order_index",{ascending:true}),
    db.from("hero_slides").select("*").order("order_index",{ascending:true}),
    db.from("destination_tiles").select("*").order("order_index",{ascending:true}),
    db.from("port_activities").select("*").order("order_index",{ascending:true})
  ]);
  const coreError=responses[0].error||responses[1].error||responses[3].error;
  if(coreError)throw coreError;
  const [{data:profiles},{data:missions},{data:settings},{data:boats},{data:payouts},{data:ports},{data:heroSlides},{data:destTiles},{data:activities}]=responses;
  return {
    profiles: profiles || [],
    missions: missions || [],
    settings: settings || {first_commission_percent:15, urgent_fee_cents:1900, support_email:""},
    boats: boats || [],
    payoutsById: Object.fromEntries((payouts||[]).map(p=>[String(p.profile_id), p])),
    ports: ports || [],
    heroSlides: heroSlides || [],
    destTiles: destTiles || [],
    activities: activities || []
  };
}
function profilesById(list){ return Object.fromEntries(list.map(p=>[String(p.id), p])); }

function adminUiCopy(){
  return ({
    fr:{started:"Commencés",unfinished:"Inachevés",created:"Demandes créées",inProgress:"En cours",failed:"Échec",completed:"Demande créée",anonymous:"Visiteur non connecté",lastStep:"Dernière étape",openDetail:"Ouvrir le détail",contact:"Coordonnées",service:"Service",city:"Ville / port",date:"Date demandée",duration:"Durée",boat:"Bateau",details:"Besoin indiqué",target:"Professionnel ciblé",photos:"Photos",history:"Historique",status:"Statut",createdAt:"Créée le",updatedAt:"Dernière mise à jour",payment:"Paiement",amount:"Montant",mission:"Détail de la demande",user:"Détail de l'utilisateur",form:"Détail du formulaire",all:"Tous",noForms:"Aucun formulaire enregistré pour le moment.",migration:"Le suivi détaillé démarre après l'installation de la migration Supabase.",close:"Fermer",unknown:"Non renseigné",event:{booking_opened:"Formulaire ouvert",booking_progress:"Champ renseigné",booking_abandoned:"Formulaire quitté",booking_login_required:"Connexion demandée",booking_submitted:"Envoi tenté",booking_created:"Demande créée",booking_failed:"Erreur d'envoi"}},
    en:{started:"Started",unfinished:"Unfinished",created:"Requests created",inProgress:"In progress",failed:"Failed",completed:"Request created",anonymous:"Signed-out visitor",lastStep:"Last step",openDetail:"Open details",contact:"Contact",service:"Service",city:"City / port",date:"Requested date",duration:"Duration",boat:"Boat",details:"Request details",target:"Target professional",photos:"Photos",history:"History",status:"Status",createdAt:"Created",updatedAt:"Last update",payment:"Payment",amount:"Amount",mission:"Request details",user:"User details",form:"Form details",all:"All",noForms:"No forms recorded yet.",migration:"Detailed tracking starts after the Supabase migration is installed.",close:"Close",unknown:"Not provided",event:{booking_opened:"Form opened",booking_progress:"Field completed",booking_abandoned:"Form left",booking_login_required:"Login required",booking_submitted:"Submission attempted",booking_created:"Request created",booking_failed:"Submission error"}},
    es:{started:"Iniciados",unfinished:"Incompletos",created:"Solicitudes creadas",inProgress:"En curso",failed:"Error",completed:"Solicitud creada",anonymous:"Visitante sin sesión",lastStep:"Último paso",openDetail:"Abrir detalle",contact:"Contacto",service:"Servicio",city:"Ciudad / puerto",date:"Fecha solicitada",duration:"Duración",boat:"Barco",details:"Necesidad indicada",target:"Profesional elegido",photos:"Fotos",history:"Historial",status:"Estado",createdAt:"Creado",updatedAt:"Última actualización",payment:"Pago",amount:"Importe",mission:"Detalle de la solicitud",user:"Detalle del usuario",form:"Detalle del formulario",all:"Todos",noForms:"Todavía no hay formularios registrados.",migration:"El seguimiento detallado empieza después de instalar la migración de Supabase.",close:"Cerrar",unknown:"No indicado",event:{booking_opened:"Formulario abierto",booking_progress:"Campo completado",booking_abandoned:"Formulario abandonado",booking_login_required:"Inicio de sesión solicitado",booking_submitted:"Envío intentado",booking_created:"Solicitud creada",booking_failed:"Error de envío"}}
  })[currentLang] || null;
}
function adminField(label, value, wide){
  const c = adminUiCopy();
  const display = value === null || value === undefined || value === "" ? c.unknown : value;
  return `<div class="admin-detail-field${wide?" admin-detail-field--wide":""}"><small>${esc(label)}</small><div>${esc(display)}</div></div>`;
}
function adminDate(value){ return value ? new Date(value).toLocaleString(currentLang) : ""; }
function closeAdminDetail(){ document.querySelector("#adminDetailBackdrop")?.remove(); }
function showAdminDetail(title, eyebrow, html){
  closeAdminDetail();
  const wrap = document.createElement("div");
  wrap.id = "adminDetailBackdrop";
  wrap.className = "admin-detail-backdrop";
  wrap.innerHTML = `<section class="admin-detail-card" role="dialog" aria-modal="true" aria-labelledby="adminDetailTitle"><div class="admin-detail-head"><div><small>${esc(eyebrow)}</small><h2 id="adminDetailTitle">${esc(title)}</h2></div><button class="close" type="button" data-close-admin-detail aria-label="${esc(adminUiCopy().close)}">×</button></div>${html}</section>`;
  wrap.addEventListener("click", e=>{ if(e.target===wrap || e.target.closest("[data-close-admin-detail]")) closeAdminDetail(); });
  document.body.appendChild(wrap);
  wrap.querySelector("[data-close-admin-detail]")?.focus();
}
function missionHistory(m){
  const rows = [
    [m.created_at,"Demande créée"],[m.updated_at,"Demande mise à jour"],[m.paid_at,"Paiement reçu"],
    [m.completed_at,"Prestation terminée"],[m.validated_at,"Prestation validée"],[m.transferred_at,"Virement effectué"],
    [m.dispute_opened_at,"Litige ouvert"],[m.dispute_resolved_at,"Litige résolu"]
  ].filter(x=>x[0]).sort((a,b)=>new Date(a[0])-new Date(b[0]));
  return rows;
}
function openAdminMissionDetail(id){
  const m = adminMissionsCache.find(row=>String(row.id)===String(id));
  if(!m) return;
  const byId = profilesById(adminProfilesCache), client = byId[String(m.client_id)], pro = byId[String(m.provider_id||m.skipper_id)], c=adminUiCopy();
  const total = Number(m.amount_cents||0)+Number(m.urgent_fee_cents||0);
  const photos = Array.isArray(m.photo_urls) ? m.photo_urls : [];
  const history = missionHistory(m);
  showAdminDetail(m.port||c.mission, c.mission, `<div class="admin-detail-grid">
    ${adminField(c.contact, `${client?.full_name||"—"}\n${client?.contact_email||client?.email||""}\n${client?.phone||""}`, true)}
    ${adminField(c.service, m.boat_type||m.activity||m.provider_activity)}${adminField(c.city,m.port)}
    ${adminField(c.date,m.starts_at?new Date(m.starts_at).toLocaleDateString(currentLang):"")}${adminField(c.duration,m.starts_at&&m.ends_at?`${adminDate(m.starts_at)} → ${adminDate(m.ends_at)}`:"")}
    ${adminField(c.target, `${pro?.full_name||"—"}${pro?.phone?" · "+pro.phone:""}`, true)}
    ${adminField(c.details,m.description,true)}${adminField(c.status,t("status."+(m.status||"pending")))}${adminField(c.payment,t("paymentStatus."+(m.payment_status||"unpaid")))}${adminField(c.amount,total?money(total):t("booking.priceTbd"))}
    ${photos.length?`<div class="admin-detail-field admin-detail-field--wide"><small>${esc(c.photos)}</small><div style="display:flex;gap:8px;flex-wrap:wrap">${photos.map(u=>`<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" style="width:82px;height:82px;object-fit:cover;border-radius:10px"></a>`).join("")}</div></div>`:""}
  </div><h3>${esc(c.history)}</h3><ul class="admin-history">${history.map(h=>`<li>${esc(h[1])}<time>${esc(adminDate(h[0]))}</time></li>`).join("")||`<li>${esc(c.unknown)}</li>`}</ul>`);
}
function openAdminUserDetail(id){
  const p = adminProfilesCache.find(row=>String(row.id)===String(id));
  if(!p) return;
  const c=adminUiCopy(), related=adminMissionsCache.filter(m=>[m.client_id,m.skipper_id,m.provider_id].some(x=>String(x)===String(p.id)));
  showAdminDetail(p.full_name||c.user,c.user,`<div class="admin-detail-grid">
    ${adminField(c.contact,`${p.contact_email||p.email||""}\n${p.phone||""}`,true)}${adminField(c.status,p.suspended?t("dash.suspended"):(p.verified?"✓":"—"))}${adminField("Rôle",p.role)}${adminField(c.city,p.home_port)}${adminField(c.service,p.provider_activity?activityLabel(p.provider_activity):"")}${adminField("Bio",p.bio,true)}${adminField(t("dash.missionsCount"),related.length)}${adminField(c.createdAt,adminDate(p.created_at))}${adminField(t("dash.internalNoteLabel"),p.admin_notes,true)}
  </div>`);
}
function bookingStageLabel(stage){
  const labels={
    opened:["Formulaire ouvert, aucune autre action","Form opened, no further action","Formulario abierto, sin otra acción"],
    resumed:["Brouillon repris","Draft resumed","Borrador retomado"],
    port:["Port modifié","Port edited","Puerto modificado"],date:["Date choisie","Date selected","Fecha elegida"],duration:["Durée choisie","Duration selected","Duración elegida"],days:["Nombre de jours modifié","Number of days edited","Número de días modificado"],boat_type:["Type de bateau renseigné","Boat type entered","Tipo de barco indicado"],details:["Besoin renseigné","Request details entered","Necesidad indicada"],photos:["Photos ajoutées","Photos added","Fotos añadidas"],
    validation_port:["Port manquant","Missing port","Falta el puerto"],validation_date:["Date manquante","Missing date","Falta la fecha"],validation_future_date:["Date passée","Past date","Fecha pasada"],validation_days:["Nombre de jours invalide","Invalid number of days","Número de días inválido"],validation_details:["Description manquante","Missing description","Falta la descripción"],validation_account:["Compte non autorisé","Account not authorized","Cuenta no autorizada"],validation_own_listing:["Tentative sur sa propre annonce","Own listing selected","Anuncio propio seleccionado"],
    auth_required:["Connexion ou inscription nécessaire","Sign-in or sign-up required","Inicio de sesión o registro necesario"],login_required:["Connexion nécessaire","Sign-in required","Inicio de sesión necesario"],auth_login_started:["Connexion tentée","Sign-in attempted","Inicio de sesión intentado"],auth_signup_started:["Inscription tentée","Sign-up attempted","Registro intentado"],auth_validation_email_password:["Email ou mot de passe incomplet","Incomplete email or password","Correo o contraseña incompletos"],auth_validation_name:["Nom manquant","Missing name","Falta el nombre"],auth_email_confirmation:["Confirmation de l’adresse e-mail attendue","Awaiting email confirmation","Pendiente de confirmar correo"],auth_invalid_credentials:["Identifiants refusés","Credentials rejected","Credenciales rechazadas"],auth_network_error:["Erreur réseau lors de la connexion","Sign-in network error","Error de red al iniciar sesión"],auth_error:["Erreur de connexion ou inscription","Sign-in or sign-up error","Error de inicio de sesión o registro"],auth_success:["Compte authentifié","Account authenticated","Cuenta autenticada"],closed_after_auth:["Quitté avant la fin de la connexion","Left before completing authentication","Salió antes de completar el acceso"],left_during_auth:["Page quittée pendant la connexion","Page left during authentication","Salió de la página durante el acceso"],auth_back_to_form:["Retour au formulaire","Returned to the request","Volvió a la solicitud"],
    submitted:["Envoi tenté","Submission attempted","Envío intentado"],created:["Demande créée","Request created","Solicitud creada"],photo_upload:["Échec du chargement des photos","Photo upload failed","Error al subir fotos"],mission_insert:["Échec de création de la mission","Mission creation failed","Error al crear el servicio"],open_request_insert:["Échec de création de la demande ouverte","Open request creation failed","Error al crear solicitud abierta"],unexpected:["Erreur technique inattendue","Unexpected technical error","Error técnico inesperado"]
  };
  if(labels[stage])return saleText(...labels[stage]);
  if(String(stage||"").startsWith("closed_after_"))return saleText("Quitté après : ","Left after: ","Salió después de: ")+bookingStageLabel(String(stage).slice(13));
  return stage||"—";
}
function bookingActivityLabel(activity){
  if(activity==="boat_rental")return saleText("Location de bateau","Boat rental","Alquiler de barco");
  if(activity==="excursion")return saleText("Excursion","Excursion","Excursión");
  if(activity==="dock_service")return saleText("Services à quai","Dockside services","Servicios en puerto");
  return activity?activityLabel(activity):"—";
}
function bookingSessionStage(session){const last=session.events[0];return last?.metadata?.stage||last?.event_name||"";}
function bookingSessionStatus(session){
  const c=adminUiCopy(), names=session.events.map(e=>e.event_name), last=session.events[0], stage=bookingSessionStage(session);
  if(names.includes("booking_created"))return {key:"created",kind:"created",label:c.completed,css:"ok"};
  const technical=last?.event_name==="booking_failed"||["photo_upload","mission_insert","open_request_insert","unexpected"].some(x=>stage===x||stage==="closed_after_"+x);
  if(technical)return {key:"unfinished",kind:"failed",label:saleText("Erreur technique","Technical error","Error técnico"),css:"danger"};
  if(String(stage).includes("validation_")&&!String(stage).includes("auth_validation_"))return {key:"unfinished",kind:"validation",label:saleText("À corriger","Needs correction","Por corregir"),css:"danger"};
  if(stage==="auth_required"||stage==="login_required"||stage==="closed_after_auth"||stage==="left_during_auth"||(/^auth_(?!success|back_to_form)/).test(stage))return {key:"unfinished",kind:"auth",label:saleText("Compte à finaliser","Account pending","Cuenta pendiente"),css:""};
  const fresh=last&&Date.now()-new Date(last.created_at).getTime()<30*60*1000&&last.event_name!=="booking_abandoned";
  return {key:"unfinished",kind:fresh?"active":"abandoned",label:fresh?c.inProgress:c.unfinished,css:fresh?"":"danger"};
}
function groupBookingSessions(events, profiles){
  const map=new Map(), byId=profilesById(profiles);
  (events||[]).forEach(e=>{
    const key=e.form_session_id || e.metadata?.session_id || `legacy-${e.visitor_id}`;
    if(!map.has(key)) map.set(key,{id:key,events:[],profile:null,metadata:{}});
    const s=map.get(key); s.events.push(e); if(e.profile_id) s.profile=byId[String(e.profile_id)]||s.profile;
  });
  return [...map.values()].map(s=>{
    s.events.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    s.metadata=s.events.find(e=>e.metadata && Object.values(e.metadata).some(Boolean))?.metadata||{};
    s.status=bookingSessionStatus(s); return s;
  }).sort((a,b)=>{
    if(a.status.key!==b.status.key) return a.status.key==="unfinished"?-1:b.status.key==="unfinished"?1:0;
    return new Date(b.events[0]?.created_at||0)-new Date(a.events[0]?.created_at||0);
  });
}
function openAdminFormDetail(id){
  const s=adminFormSessionsCache.find(row=>row.id===id); if(!s) return;
  const c=adminUiCopy(), m=s.metadata||{}, contact=s.profile?`${s.profile.full_name||"—"}\n${s.profile.contact_email||s.profile.email||""}\n${s.profile.phone||""}`:c.anonymous;
  const last=s.events[0], stage=last?.metadata?.stage||last?.event_name||"";
  const linkedMission = m.mission_id && adminMissionsCache.some(row=>String(row.id)===String(m.mission_id));
  showAdminDetail(m.port||m.activity||c.form,c.form,`<div class="admin-detail-grid">
    ${adminField(c.contact,contact,true)}${adminField(c.status,s.status.label)}${adminField(c.lastStep,bookingStageLabel(stage))}${adminField(c.service,m.activity?bookingActivityLabel(m.activity):"")}${adminField("Sous-catégorie",m.subcategory)}${adminField(c.city,m.port)}${adminField(c.date,m.date)}${adminField(c.duration,(m.duration?t("duration."+m.duration):"")+(m.days?` · ${m.days} ${saleText("jours","days","días")}`:""))}${adminField(c.boat,m.boat_type)}${adminField(c.target,m.target_name||m.target_id,true)}${adminField(c.details,m.details,true)}${adminField(c.photos,m.photo_count||0)}${adminField(c.updatedAt,adminDate(last?.created_at))}
  </div>${linkedMission?`<button class="primary wide" type="button" data-open-linked-mission="${esc(m.mission_id)}">${esc(c.mission)}</button>`:""}<h3>${esc(c.history)}</h3><ul class="admin-history">${[...s.events].reverse().map(e=>`<li>${esc(c.event[e.event_name]||e.event_name)}${e.metadata?.stage?` · ${esc(bookingStageLabel(e.metadata.stage))}`:""}<time>${esc(adminDate(e.created_at))}</time></li>`).join("")}</ul>`);
  document.querySelector("[data-open-linked-mission]")?.addEventListener("click", e=>openAdminMissionDetail(e.currentTarget.dataset.openLinkedMission));
}
async function loadAdminFormSessions(profiles){
  const since=new Date(Date.now()-30*24*60*60*1000).toISOString();
  const bookingEventNames=["booking_opened","booking_progress","booking_abandoned","booking_login_required","booking_submitted","booking_created","booking_failed"];
  const {data,error}=await db.from("booking_events").select("id,visitor_id,profile_id,form_session_id,event_name,path,metadata,created_at").in("event_name",bookingEventNames).gte("created_at",since).order("created_at",{ascending:false}).limit(1500);
  if(error) throw error;
  adminFormSessionsCache=groupBookingSessions(data||[],profiles);
  return adminFormSessionsCache;
}
function renderAdminFormsList(main, sessions, filter="all"){
  const c=adminUiCopy();
  const matches=s=>filter==="all"|| (filter.startsWith("booking_")?s.events.some(e=>e.event_name===filter):filter.startsWith("kind:")?s.status.kind===filter.slice(5):s.status.key===filter);
  const filtered=sessions.filter(matches),visitors=new Set(sessions.flatMap(s=>s.events.map(e=>e.visitor_id).filter(Boolean))).size;
  const count=kind=>sessions.filter(s=>s.status.kind===kind).length;
  const buttons=[
    ["all",saleText("Tous","All","Todos"),sessions.length],
    ["kind:active",c.inProgress,count("active")],
    ["kind:abandoned",saleText("Sans suite","No further action","Sin continuación"),count("abandoned")],
    ["kind:validation",saleText("Validation à corriger","Validation issue","Validación por corregir"),count("validation")],
    ["kind:auth",saleText("Compte à finaliser","Account pending","Cuenta pendiente"),count("auth")],
    ["kind:failed",saleText("Erreur technique","Technical error","Error técnico"),count("failed")],
    ["created",c.created,count("created")]
  ];
  main.innerHTML=`<div class="kpi-grid"><div class="kpi" tabindex="0" role="button" data-form-filter="all"><div class="kpi-top"><span>${esc(c.started)}</span></div><strong>${sessions.length}</strong></div><div class="kpi kpi--danger" tabindex="0" role="button" data-form-filter="unfinished"><div class="kpi-top"><span>${esc(saleText("Non finalisés","Not completed","No finalizados"))}</span></div><strong>${sessions.filter(s=>s.status.key==="unfinished").length}</strong></div><div class="kpi kpi--good" tabindex="0" role="button" data-form-filter="created"><div class="kpi-top"><span>${esc(c.created)}</span></div><strong>${count("created")}</strong></div></div>
    <p class="sn-form-funnel-summary">${esc(saleText("30 derniers jours · ","Last 30 days · ","Últimos 30 días · "))}<strong>${visitors}</strong> ${esc(saleText("identifiants visiteurs distincts · Le dernier événement indique une étape, pas la raison personnelle de l’abandon.","distinct visitor IDs · The last event shows a step, not the visitor’s personal reason for leaving.","identificadores de visitantes distintos · El último evento indica un paso, no el motivo personal del abandono."))}</p>
    <div class="sn-form-funnel-filters">${buttons.map(([key,label,n])=>`<button class="small-btn" type="button" aria-pressed="${filter===key}" data-form-filter="${key}">${esc(label)} (${n})</button>`).join("")}</div>
    ${filtered.length?`<div class="form-session-list">${filtered.map(s=>{const m=s.metadata||{},p=s.profile,last=s.events[0];return `<article class="form-session-row" tabindex="0" role="button" data-admin-detail="form" data-admin-id="${esc(s.id)}"><div class="form-session-main"><strong>${esc(p?.full_name||c.anonymous)}</strong><span>${esc(p?.contact_email||p?.email||p?.phone||adminDate(last?.created_at))}</span></div><div class="form-session-meta">${esc(bookingActivityLabel(m.activity))} · ${esc(m.port||"—")}<span>${esc(m.date?saleText("Date : ","Date: ","Fecha: ")+m.date:"")}</span></div><div class="form-session-step">${esc(c.lastStep)} : ${esc(bookingStageLabel(bookingSessionStage(s)))}</div><span class="status-pill ${s.status.css}">${esc(s.status.label)}</span></article>`;}).join("")}</div>`:`<div class="empty-note">${esc(c.noForms)}</div>`}`;
  main.querySelectorAll("[data-form-filter]").forEach(btn=>{
    const apply=()=>renderAdminFormsList(main,sessions,btn.dataset.formFilter);
    btn.addEventListener("click",apply); btn.addEventListener("keydown",e=>{if(btn.tagName!=="BUTTON"&&["Enter"," "].includes(e.key)){e.preventDefault();apply();}});
  });
}

// Read-only list tools: keep the original action cards and their handlers intact.
// Search and pagination operate exclusively on the already-loaded admin records.
let snAdminListOwner=null;
const snAdminListStates=new Map();
function snAdminListState(key,defaults={}){
  const owner=currentUser?.id||null;
  if(owner!==snAdminListOwner){snAdminListStates.clear();snAdminListOwner=owner;}
  if(!snAdminListStates.has(key))snAdminListStates.set(key,{q:"",sort:"recent",page:1,...defaults});
  return snAdminListStates.get(key);
}
function snAdminNormalize(value){
  return String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}
function snAdminTextMatch(query,fields){
  const terms=snAdminNormalize(query).split(/\s+/).filter(Boolean);
  const text=snAdminNormalize(fields.filter(v=>v!=null).join(" "));
  return terms.every(term=>text.includes(term));
}
function snAdminPendingProfile(p){return ["skipper","provider"].includes(p.role)&&!p.verified&&!p.suspended;}
function snAdminProfileFilters(){
  const L=saleText;
  return [
    {key:"role",label:L("Rôle","Role","Rol"),options:[["",L("Tous les rôles","All roles","Todos los roles")],["client",L("Clients","Clients","Clientes")],["skipper",L("Skippers","Skippers","Patrones")],["provider",L("Prestataires","Providers","Profesionales")],["admin",L("Administrateurs","Administrators","Administradores")]],test:(p,v)=>p.role===v},
    {key:"verification",label:L("Validation","Verification","Verificación"),options:[["",L("Tous les statuts","All statuses","Todos los estados")],["pending",L("Professionnels à valider","Professionals awaiting approval","Profesionales pendientes")],["verified",L("Vérifiés","Verified","Verificados")],["suspended",L("Suspendus","Suspended","Suspendidos")]],test:(p,v)=>v==="pending"?snAdminPendingProfile(p):v==="verified"?p.verified&&!p.suspended:!!p.suspended}
  ];
}
function snAdminMissionFilters(){
  const L=saleText;
  return [
    {key:"status",label:L("Statut de la mission","Mission status","Estado del servicio"),options:[["",L("Tous les statuts","All statuses","Todos los estados")],...["pending","quoted","accepted","rejected","in_progress","awaiting_validation","completed","cancelled"].map(v=>[v,t("status."+v)])],test:(m,v)=>(m.status||"pending")===v},
    {key:"payment",label:L("Paiement","Payment","Pago"),options:[["",L("Tous les paiements","All payments","Todos los pagos")],...["unpaid","paid","payout_ready","transferred","refund_requested","refunded","refund_rejected"].map(v=>[v,t("paymentStatus."+v)])],test:(m,v)=>(m.payment_status||"unpaid")===v}
  ];
}
function snAdminMissionFields(m,byId){
  const c=byId[String(m.client_id)]||{},p=byId[String(m.provider_id||m.skipper_id)]||{};
  return [m.id,m.port,m.boat_type,m.description,m.activity,c.full_name,c.contact_email,c.email,c.phone,p.full_name,p.contact_email,p.email,p.phone];
}
function snAdminList(main,{key,rows,render,fields,filters=[],placeholder,intro="",outro="",defaults={},empty,prioritySort=false}){
  const L=saleText,state=snAdminListState(key,defaults),pageSize=20;
  const filterHtml=filters.map(f=>`<label class="sn-admin-filter-field"><span>${esc(f.label)}</span><select data-list-filter="${esc(f.key)}">${f.options.map(([v,label])=>`<option value="${esc(v)}">${esc(label)}</option>`).join("")}</select></label>`).join("");
  main.innerHTML=intro+`<section class="sn-admin-listtools" aria-label="${esc(L("Recherche et filtres","Search and filters","Búsqueda y filtros"))}">
      <div class="sn-admin-filters">
        <label class="sn-admin-filter-field sn-admin-filter-search"><span>${esc(L("Rechercher","Search","Buscar"))}</span><input type="search" data-list-search autocomplete="off" placeholder="${esc(placeholder)}"></label>
        ${filterHtml}
        <label class="sn-admin-filter-field"><span>${esc(L("Trier","Sort","Ordenar"))}</span><select data-list-sort>${prioritySort?`<option value="priority">${esc(L("Priorité","Priority","Prioridad"))}</option>`:""}<option value="recent">${esc(L("Plus récents","Newest first","Más recientes"))}</option><option value="old">${esc(L("Plus anciens","Oldest first","Más antiguos"))}</option></select></label>
        <button type="button" class="sn-admin-clear" data-list-reset>${esc(L("Réinitialiser","Reset","Restablecer"))}</button>
      </div>
      <p class="sn-admin-listcount" data-list-count aria-live="polite"></p>
    </section>
    <div data-list-empty class="empty-note" hidden>${esc(empty||L("Aucun résultat pour ces filtres.","No matching results.","No hay resultados."))}</div>
    <div class="sn-admin-listrows">${rows.map((r,i)=>`<div data-list-row="${i}">${render(r)}</div>`).join("")}</div>
    <div class="sn-admin-pagination" data-list-pages hidden><button type="button" class="small-btn" data-list-prev>${esc(L("Précédent","Previous","Anterior"))}</button><span data-list-page></span><button type="button" class="small-btn" data-list-next>${esc(L("Suivant","Next","Siguiente"))}</button></div>`+outro;
  const search=main.querySelector("[data-list-search]"),sort=main.querySelector("[data-list-sort]"),count=main.querySelector("[data-list-count]"),emptyBox=main.querySelector("[data-list-empty]");
  const list=main.querySelector(".sn-admin-listrows"),nodes=[...list.children],pages=main.querySelector("[data-list-pages]"),prev=main.querySelector("[data-list-prev]"),next=main.querySelector("[data-list-next]"),pageLabel=main.querySelector("[data-list-page]");
  const selects=[...main.querySelectorAll("[data-list-filter]")];
  function syncControls(){search.value=state.q||"";sort.value=state.sort||"recent";selects.forEach(el=>{el.value=state[el.dataset.listFilter]||"";});}
  function apply(){
    const indexes=rows.map((r,i)=>({r,i})).filter(({r})=>snAdminTextMatch(state.q,fields(r))&&filters.every(f=>!state[f.key]||f.test(r,state[f.key])));
    indexes.sort((a,b)=>{const aTime=Date.parse(a.r.created_at)||0,bTime=Date.parse(b.r.created_at)||0;return (state.sort==="priority"?(a.r.priority-b.r.priority||aTime-bTime):state.sort==="old"?aTime-bTime:bTime-aTime)||a.i-b.i;});
    const total=indexes.length,last=Math.max(1,Math.ceil(total/pageSize));state.page=Math.max(1,Math.min(last,state.page||1));
    const offset=(state.page-1)*pageSize,visible=indexes.slice(offset,offset+pageSize);
    nodes.forEach(el=>el.hidden=true);
    visible.forEach(({i})=>{nodes[i].hidden=false;list.append(nodes[i]);});
    emptyBox.hidden=total>0;
    count.textContent=L(`${total} résultat(s) sur ${rows.length}`,`${total} of ${rows.length} results`,`${total} de ${rows.length} resultados`);
    pages.hidden=last<=1;prev.disabled=state.page===1;next.disabled=state.page===last;
    pageLabel.textContent=L(`Page ${state.page} sur ${last}`,`Page ${state.page} of ${last}`,`Página ${state.page} de ${last}`);
  }
  search.addEventListener("input",()=>{state.q=search.value;state.page=1;apply();});
  sort.addEventListener("change",()=>{state.sort=sort.value;state.page=1;apply();});
  selects.forEach(el=>el.addEventListener("change",()=>{state[el.dataset.listFilter]=el.value;state.page=1;apply();}));
  main.querySelector("[data-list-reset]").addEventListener("click",()=>{state.q="";state.sort=defaults.sort||"recent";state.page=1;filters.forEach(f=>state[f.key]="");syncControls();apply();});
  prev.addEventListener("click",()=>{state.page--;apply();search.focus();});next.addEventListener("click",()=>{state.page++;apply();search.focus();});
  syncControls();apply();
}
function snAdminMissionList(main,rows,byId,key,finance=false,intro=""){
  snAdminList(main,{key,rows,render:m=>adminMissionCard(m,byId,finance),fields:m=>snAdminMissionFields(m,byId),filters:snAdminMissionFilters(),placeholder:saleText("Nom, port, téléphone, référence…","Name, port, phone, reference…","Nombre, puerto, teléfono, referencia…"),intro});
  bindAdminMissionActions(key);
}

function goToAdminPanel(panel){
  const btn=[...document.querySelectorAll(".dash-side [data-panel]")].find(b=>b.dataset.panel===panel);
  if(btn) btn.click();
}
function bindAdminDashboardInteractions(){
  const body=document.querySelector("#dashboardBody");
  if(!body || body.dataset.adminClickBound) return;
  body.dataset.adminClickBound="1";
  const activate=e=>{
    const target=e.target.closest("[data-admin-panel],[data-admin-detail],[data-open-path]");
    if(!target || (e.type==="keydown" && !["Enter"," "].includes(e.key))) return;
    const nestedControl=e.target.closest("button,select,input,textarea,a");
    if(nestedControl && nestedControl!==target && target.contains(nestedControl)) return;
    if(e.type==="keydown") e.preventDefault();
    if(target.dataset.adminPanel){
      if(target.dataset.adminPanel==="forms") adminFormsInitialFilter=target.dataset.adminFormFilter||"all";
      if(target.dataset.adminQuery){const s=snAdminListState(target.dataset.adminPanel);s.q=target.dataset.adminQuery;s.page=1;s.role="";s.verification="";s.status="";s.payment="";}
      if(target.dataset.adminUserFilter){const s=snAdminListState("users");s.q="";s.role="";s.verification=target.dataset.adminUserFilter;s.page=1;}
      goToAdminPanel(target.dataset.adminPanel);
    }
    else if(target.dataset.openPath) window.open(target.dataset.openPath,"_blank","noopener");
    else if(target.dataset.adminDetail==="mission") openAdminMissionDetail(target.dataset.adminId);
    else if(target.dataset.adminDetail==="user") openAdminUserDetail(target.dataset.adminId);
    else if(target.dataset.adminDetail==="form") openAdminFormDetail(target.dataset.adminId);
  };
  body.addEventListener("click",activate); body.addEventListener("keydown",activate);
}

function renderAdminDirectRequests(main, missions, byId, filter="pending"){
  const rows=missions.filter(m=>m.client_id&&(m.provider_id||m.skipper_id));
  const unanswered=rows.filter(m=>m.status==="pending");
  const shown=filter==="pending"?unanswered:rows;
  const age=m=>{const hours=Math.max(0,Math.floor((Date.now()-new Date(m.created_at).getTime())/3600000));return Number.isFinite(hours)?hours<24?`${hours} h`:`${Math.floor(hours/24)} j`:"—";};
  const intro=`<div class="panel-head"><div><h3>Demandes adressées aux prestataires</h3><p class="muted">Suivez les réponses et relancez les professionnels en attente.</p></div></div>
    <div class="kpi-grid"><button class="kpi ${filter==="pending"?"kpi--warn":""}" type="button" data-direct-filter="pending"><div class="kpi-top">Sans devis</div><strong>${unanswered.length}</strong></button><button class="kpi" type="button" data-direct-filter="all"><div class="kpi-top">Toutes les demandes</div><strong>${rows.length}</strong></button></div>`;
  snAdminList(main,{key:"directRequests",rows:shown,render:m=>{const client=byId[String(m.client_id)]||{},pro=byId[String(m.provider_id||m.skipper_id)]||{};const email=pro.contact_email||pro.email||"";const subject=`Relance SkipperNow — demande ${m.port||"nautique"}`;const message=`Bonjour ${pro.full_name||""}, une demande client du ${new Date(m.created_at).toLocaleDateString("fr-FR")} attend votre devis sur SkipperNow. Pouvez-vous la consulter depuis votre espace prestataire ? Merci, Fredery`;const href=email?`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`:"";return `<article class="request-card"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><strong>${esc(m.boat_type||"Prestation nautique")} · ${esc(m.port||"—")}</strong><div class="muted">Client : ${esc(client.full_name||"—")} · Prestataire : ${esc(pro.full_name||"—")}</div><div class="muted">Créée le ${esc(adminDate(m.created_at))} · Il y a ${esc(age(m))}</div></div><span class="status-pill ${statusPillClass(m.status)}">${esc(t("status."+(m.status||"pending")))}</span></div><p>${esc(m.description||"")}</p><div class="request-actions"><button class="small-btn" type="button" data-admin-detail="mission" data-admin-id="${esc(m.id)}">Voir la demande</button>${m.status==="pending"&&href?`<a class="small-btn fill" href="${esc(href)}">Relancer par e-mail</a>`:""}${m.status==="pending"&&pro.phone?`<a class="small-btn" href="tel:${esc(pro.phone)}">Appeler</a>`:""}${m.status==="pending"&&!href&&!pro.phone?'<span class="muted">Coordonnées à compléter sur le profil prestataire.</span>':""}</div></article>`;},fields:m=>snAdminMissionFields(m,byId),placeholder:saleText("Client, prestataire, port, téléphone…","Client, provider, port, phone…","Cliente, profesional, puerto, teléfono…"),defaults:{sort:filter==="pending"?"old":"recent"},intro});
  main.querySelectorAll("[data-direct-filter]").forEach(btn=>btn.addEventListener("click",()=>{const state=snAdminListState("directRequests");state.page=1;state.sort=btn.dataset.directFilter==="pending"?"old":"recent";renderAdminDirectRequests(main,missions,byId,btn.dataset.directFilter);}));
}


// CEO reporting: read-only mission ledger, never a Stripe balance or accounting P&L.
async function snCeoLoadMissions(){
  const columns="id,created_at,paid_at,transferred_at,status,payment_status,amount_cents,urgent_fee_cents,platform_fee_cents,currency,dispute_status";
  const rows=[];let last=null;
  for(;;){
    let query=db.from("missions").select(columns).order("id",{ascending:true}).limit(250);
    if(last!==null)query=query.gt("id",last);
    const {data,error}=await query;
    if(error)throw error;
    if(!data?.length)break;
    rows.push(...data);const next=data[data.length-1].id;
    if(next===last)throw new Error("Pagination error");
    last=next;
  }
  return rows;
}
function snCeoMonthKey(date){
  if(!date)return "";
  const d=new Date(date);if(!Number.isFinite(d.getTime()))return "";
  const parts=new Intl.DateTimeFormat("en",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit"}).formatToParts(d);
  return parts.find(p=>p.type==="year").value+"-"+parts.find(p=>p.type==="month").value;
}
function snCeoReport(rows,months,now=new Date()){
  const [year,month]=snCeoMonthKey(now).split("-").map(Number);
  const buckets=Array.from({length:months},(_,i)=>{
    const date=new Date(Date.UTC(year,month-months+i,1));
    return {key:date.toISOString().slice(0,7),requests:0,paid:0,gross:0,fees:0,refunds:0,refundPending:0,transfers:0};
  });
  const byMonth=new Map(buckets.map(b=>[b.key,b]));
  const validPaid=new Set(["paid","payout_ready","transferred","refund_requested","refunded","refund_rejected"]);
  const feeEligible=new Set(["paid","payout_ready","transferred","refund_rejected"]);
  const amount=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
  let waiting=0,waitingCount=0,held=0,heldCount=0,blocked=0,blockedCount=0,otherCurrency=0,undated=0,undatedTransfer=0;
  for(const m of rows){
    const req=byMonth.get(snCeoMonthKey(m.created_at));if(req)req.requests++;
    if(String(m.currency||"eur").toLowerCase()!=="eur"){otherCurrency++;continue;}
    const total=amount(m.amount_cents)+amount(m.urgent_fee_cents),fee=Math.min(total,amount(m.platform_fee_cents)),net=total-fee;
    if(validPaid.has(m.payment_status)){
      const key=snCeoMonthKey(m.paid_at),b=byMonth.get(key);
      if(!key)undated++;
      if(b){
        b.paid++;b.gross+=total;
        if(feeEligible.has(m.payment_status))b.fees+=fee;
        if(m.payment_status==="refunded")b.refunds+=total;
        if(m.payment_status==="refund_requested")b.refundPending+=total;
      }
    }
    if(m.payment_status==="transferred"){
      const key=snCeoMonthKey(m.transferred_at),b=byMonth.get(key);
      if(!key)undatedTransfer++;if(b)b.transfers+=net;
    }
    if(["paid","payout_ready","refund_rejected","refund_requested"].includes(m.payment_status)){
      if(m.dispute_status==="open"||m.payment_status==="refund_requested"){blocked+=net;blockedCount++;}
      else if(m.payment_status==="payout_ready"){waiting+=net;waitingCount++;}
      else{held+=net;heldCount++;}
    }
  }
  const totals=buckets.reduce((acc,b)=>{for(const k of ["requests","paid","gross","fees","refunds","refundPending","transfers"])acc[k]+=b[k];return acc;},{requests:0,paid:0,gross:0,fees:0,refunds:0,refundPending:0,transfers:0});
  return {buckets,totals,waiting,waitingCount,held,heldCount,blocked,blockedCount,otherCurrency,undated,undatedTransfer};
}
function snRenderCeo(main,rows){
  const L=saleText,state=snAdminListState("ceo",{months:6}),n=[3,6,12].includes(state.months)?state.months:6;
  const r=snCeoReport(rows,n),a=r.totals;
  const monthLabel=key=>new Intl.DateTimeFormat(currentLang||"fr",{month:"short",year:"2-digit",timeZone:"UTC"}).format(new Date(key+"-01T00:00:00Z"));
  const fmt=v=>money(v);
  const card=(label,value,detail,kind="")=>`<article class="sn-ceo-kpi ${kind}"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(detail)}</small></article>`;
  const max=Math.max(1,...r.buckets.map(b=>b.gross));
  const bar=(value,kind)=>`<div class="sn-ceo-track" aria-hidden="true"><div class="sn-ceo-bar ${kind}" style="width:${Math.min(100,value/max*100)}%"></div></div>`;
  const notes=[];
  if(r.undated||r.undatedTransfer)notes.push(L(`${r.undated} paiement(s) et ${r.undatedTransfer} virement(s) sans date : exclus des totaux par mois.`,`${r.undated} payment(s) and ${r.undatedTransfer} transfer(s) without dates: excluded from monthly totals.`,`${r.undated} pago(s) y ${r.undatedTransfer} transferencia(s) sin fecha: excluidos de los totales mensuales.`));
  if(r.otherCurrency)notes.push(L(`${r.otherCurrency} mission(s) en devise autre que EUR : exclues des montants.`,`${r.otherCurrency} job(s) in currencies other than EUR: excluded from amounts.`,`${r.otherCurrency} servicio(s) en moneda distinta del EUR: excluidos de los importes.`));
  main.innerHTML=`<section class="sn-ceo">
    <div class="sn-ceo-heading"><div><h3>${esc(L("Pilotage financier","Financial performance","Control financiero"))}</h3><p>${esc(L("Missions de services · EUR · mois en cours inclus","Service jobs · EUR · current month included","Servicios · EUR · mes actual incluido"))}</p></div>
      <label class="sn-ceo-period"><span>${esc(L("Période","Period","Periodo"))}</span><select data-ceo-period>${[3,6,12].map(v=>`<option value="${v}" ${v===n?"selected":""}>${esc(L(v+" mois",v+" months",v+" meses"))}</option>`).join("")}</select></label></div>
    <div class="sn-ceo-grid">
      ${card(L("Encaissements bruts enregistrés","Recorded gross payments","Cobros brutos registrados"),fmt(a.gross),L(a.paid+" paiements (avant remboursements)",a.paid+" payments (before refunds)",a.paid+" pagos (antes de reembolsos)"))}
      ${card(L("Commissions enregistrées","Recorded commissions","Comisiones registradas"),fmt(a.fees),L("Hors remboursements demandés ou effectués","Excludes requested or completed refunds","Sin reembolsos solicitados o realizados"),"good")}
      ${card(L("Virements effectués","Transfers made","Transferencias realizadas"),fmt(a.transfers),L("Selon la date de virement","By transfer date","Según fecha de transferencia"))}
      ${card(L("Remboursements enregistrés","Recorded refunds","Reembolsos registrados"),fmt(a.refunds),L("Montant initial des missions remboursées","Original amount of refunded jobs","Importe inicial de servicios reembolsados"))}
    </div>
    <section class="sn-ceo-section"><div class="sn-ceo-section-head"><div><h4>${esc(L("Évolution mensuelle","Monthly evolution","Evolución mensual"))}</h4><p>${esc(L("Par date de paiement · même échelle en euros","By payment date · same euro scale","Por fecha de pago · misma escala en euros"))}</p></div></div>
      <div class="sn-ceo-legend"><span><i></i>${esc(L("Encaissements bruts","Gross payments","Cobros brutos"))}</span><span><i class="fee"></i>${esc(L("Commissions","Commissions","Comisiones"))}</span></div>
      <div class="sn-ceo-chart">${r.buckets.map(b=>`<div class="sn-ceo-month"><time datetime="${b.key}">${esc(monthLabel(b.key))}</time><div class="sn-ceo-pair"><div>${bar(b.gross,"gross")}<span>${esc(fmt(b.gross))}</span></div><div>${bar(b.fees,"fee")}<span>${esc(fmt(b.fees))}</span></div></div></div>`).join("")}</div>
    </section>
    <section class="sn-ceo-section"><div class="sn-ceo-section-head"><div><h4>${esc(L("Prestataires : sommes à suivre","Professional payouts to monitor","Importes pendientes de profesionales"))}</h4><p>${esc(L("Situation actuelle, toutes dates confondues · montants hors commission","Current snapshot, all dates · amounts after commission","Situación actual, todas las fechas · importes sin comisión"))}</p></div></div>
      <div class="sn-ceo-grid sn-ceo-grid3">
        ${card(L("Virements à traiter","Payouts to process","Transferencias por tramitar"),fmt(r.waiting),L(r.waitingCount+" mission(s) prête(s)",r.waitingCount+" ready job(s)",r.waitingCount+" servicio(s) listo(s)"),"warn")}
        ${card(L("Pas encore prêts au virement","Not yet ready for payout","Aún no listos para transferir"),fmt(r.held),L(r.heldCount+" mission(s) payée(s)",r.heldCount+" paid job(s)",r.heldCount+" servicio(s) pagado(s)"))}
        ${card(L("À contrôler : litiges / remboursements","Review: disputes / refunds","Revisar: disputas / reembolsos"),fmt(r.blocked),L(r.blockedCount+" mission(s)",r.blockedCount+" job(s)",r.blockedCount+" servicio(s)"),"warn")}
      </div>
      <div class="sn-ceo-actions"><button type="button" class="small-btn" data-admin-panel="payouts">${esc(L("Ouvrir les virements","Open payouts","Abrir transferencias"))}</button><button type="button" class="small-btn" data-admin-panel="refunds">${esc(L("Ouvrir les remboursements","Open refunds","Abrir reembolsos"))}</button><button type="button" class="small-btn" data-admin-panel="payments">${esc(L("Ouvrir les paiements","Open payments","Abrir pagos"))}</button></div>
    </section>
    <section class="sn-ceo-section"><div class="sn-ceo-section-head"><div><h4>${esc(L("Activité et détail mensuel","Activity and monthly breakdown","Actividad y detalle mensual"))}</h4><p>${esc(L(a.requests+" demandes créées sur la période",a.requests+" requests created in the period",a.requests+" solicitudes creadas en el periodo"))}</p></div></div>
      <div class="sn-ceo-tablewrap"><table class="sn-ceo-table"><thead><tr>${[L("Mois","Month","Mes"),L("Demandes","Requests","Solicitudes"),L("Payées","Paid","Pagadas"),L("Brut","Gross","Bruto"),L("Commissions","Commissions","Comisiones"),L("Remboursées*","Refunded*","Reembolsadas*"),L("Remboursement demandé*","Refund requested*","Reembolso solicitado*"),L("Virements","Transfers","Transferencias")].map(v=>`<th scope="col">${esc(v)}</th>`).join("")}</tr></thead><tbody>${r.buckets.map(b=>`<tr><th scope="row">${esc(monthLabel(b.key))}</th><td>${b.requests}</td><td>${b.paid}</td><td>${esc(fmt(b.gross))}</td><td>${esc(fmt(b.fees))}</td><td>${esc(fmt(b.refunds))}</td><td>${esc(fmt(b.refundPending))}</td><td>${esc(fmt(b.transfers))}</td></tr>`).join("")}</tbody></table></div>
      <p class="sn-ceo-note">${esc(L("* Montant initial, classé au mois du paiement. Les demandes sont classées par date de création, les virements par date de transfert.","* Original amount, grouped by payment month. Requests use creation date; transfers use transfer date.","* Importe inicial, agrupado por mes de pago. Las solicitudes usan fecha de creación; las transferencias, fecha de envío."))}</p>
    </section>
    <div class="sn-ceo-note sn-ceo-notice">${esc(L("Indicateurs fondés sur les missions enregistrées, pas sur le solde Stripe ni sur une comptabilité certifiée. Les locations de bateaux gérées séparément, les frais Stripe, les taxes et les charges ne sont pas inclus.","Indicators use recorded jobs, not the Stripe balance or audited accounts. Separately managed boat rentals, Stripe fees, taxes and expenses are not included.","Indicadores basados en servicios registrados, no en el saldo Stripe ni en contabilidad auditada. No incluyen alquileres gestionados aparte, comisiones Stripe, impuestos ni gastos."))}${notes.map(s=>`<p>${esc(s)}</p>`).join("")}</div>
  </section>`;
  main.querySelector("[data-ceo-period]").addEventListener("change",e=>{state.months=Number(e.target.value);snRenderCeo(main,rows);main.querySelector("[data-ceo-period]")?.focus();});
}


// Admin monitoring uses existing authorized records only; no automatic messages or payments.
async function snAdminReadAll(table,columns){
  const rows=[];let last=null;
  for(;;){
    let query=db.from(table).select(columns).order("id",{ascending:true}).limit(250);
    if(last!==null)query=query.gt("id",last);
    const {data,error}=await query;if(error)throw error;
    if(!data?.length)break;rows.push(...data);const next=data[data.length-1].id;
    if(next===last)throw new Error("Pagination error");last=next;
  }return rows;
}
function snAdminHours(date,now=Date.now()){
  const time=Date.parse(date);return Number.isFinite(time)?Math.max(0,Math.floor((now-time)/3600000)):null;
}
function snAdminAlerts(missions,profiles,now=Date.now()){
  const alerts=[],add=(kind,title,sub,id,panel,date,priority)=>alerts.push({kind,title,sub,id,panel,date,priority});
  const byId=profilesById(profiles),name=id=>byId[String(id)]?.full_name||"—";
  for(const m of missions){
    const age=snAdminHours(m.created_at,now),label=(m.port||"—")+" · "+name(m.client_id);
    if(m.dispute_status==="open")add("dispute",saleText("Litige ouvert","Open dispute","Disputa abierta"),label,m.id,"disputes",m.dispute_opened_at||m.created_at,0);
    if(m.payment_status==="refund_requested")add("refund",saleText("Remboursement demandé","Refund requested","Reembolso solicitado"),label,m.id,"refunds",m.created_at,0);
    if(m.payment_status==="payout_ready"&&m.dispute_status!=="open")add("payout",saleText("Virement à traiter","Payout to process","Transferencia pendiente"),label,m.id,"payouts",m.validated_at||m.created_at,1);
    if(["pending","searching"].includes(m.status)&&age!==null&&age>=24){
      const target=m.provider_id||m.skipper_id;
      add(target?"quote":"unassigned",target?saleText("Demande sans réponse","Request without reply","Solicitud sin respuesta"):saleText("Demande sans professionnel","Unassigned request","Solicitud sin profesional"),label+(target?" · "+name(target):""),m.id,"missions",m.created_at,age>=48?0:1);
    }
    if(["quoted","accepted"].includes(m.status)&&(!m.payment_status||m.payment_status==="unpaid"||m.payment_status==="failed")&&age!==null&&age>=48)
      add("payment",saleText("Paiement non enregistré","Payment not recorded","Pago no registrado"),label,m.id,"missions",m.created_at,2);
  }
  for(const p of profiles)if(snAdminPendingProfile(p))add("profile",saleText("Professionnel à valider","Professional awaiting verification","Profesional pendiente de validar"),p.full_name||"—",p.id,"users",p.created_at,1);
  return alerts.sort((a,b)=>a.priority-b.priority||(Date.parse(a.date)||0)-(Date.parse(b.date)||0));
}
function snAdminAlertPanel(main,missions,profiles){
  const L=saleText,rows=snAdminAlerts(missions,profiles),priority=rows.filter(a=>a.priority===0).length;
  const intro=`<div class="sn-monitor-summary"><div><h3>${esc(L("Centre d’alertes","Alert centre","Centro de alertas"))}</h3><p>${esc(L("Alertes calculées à l’ouverture · aucune relance automatique","Alerts calculated on opening · no automatic reminders","Alertas calculadas al abrir · sin recordatorios automáticos"))}</p></div><strong>${rows.length}</strong><span>${esc(L(priority+" prioritaires",priority+" high priority",priority+" prioritarias"))}</span></div>`;
  snAdminList(main,{key:"alerts",rows:rows.map(a=>({...a,created_at:a.date})),defaults:{sort:"priority"},prioritySort:true,intro,placeholder:L("Nom, port ou type d’alerte…","Name, port or alert type…","Nombre, puerto o tipo de alerta…"),fields:a=>[a.title,a.sub,a.kind],filters:[{key:"priority",label:L("Priorité","Priority","Prioridad"),options:[["",L("Toutes","All","Todas")],["0",L("Prioritaires","High","Altas")],["1",L("À traiter","To process","Por tramitar")],["2",L("À suivre","To monitor","Por seguir")]],test:(a,v)=>String(a.priority)===v},{key:"type",label:L("Type","Type","Tipo"),options:[["",L("Tous","All","Todos")],...Array.from(new Map(rows.map(a=>[a.kind,a.title])))],test:(a,v)=>a.kind===v}],render:a=>{
    const age=snAdminHours(a.date),when=age===null?"—":age<24?age+" h":Math.floor(age/24)+" j";
    const detail=a.panel==="users"?"user":"mission";
    return `<article class="sn-monitor-row"><span class="sn-monitor-dot p${a.priority}"></span><div><strong>${esc(a.title)}</strong><small>${esc(a.sub)} · ${esc(when)}</small></div><button type="button" class="small-btn" data-admin-panel="${esc(a.panel)}" ${["users","missions","refunds"].includes(a.panel)?'data-admin-query="'+esc(a.id)+'"':""}>${esc(L("Ouvrir","Open","Abrir"))}</button><button type="button" class="small-btn" data-admin-detail="${detail}" data-admin-id="${esc(a.id)}">${esc(L("Détail","Details","Detalle"))}</button></article>`;
  },empty:L("Aucune alerte à traiter.","No alerts to process.","No hay alertas pendientes.")});
}
function snAdminServiceType(m,byId){
  const p=byId[String(m.provider_id||m.skipper_id)];
  if(m.excursion_id)return saleText("Excursions","Excursions","Excursiones");
  if(m.skipper_id||p?.role==="skipper")return saleText("Skippers","Skippers","Patrones");
  if(p?.provider_activity)return activityLabel(p.provider_activity);
  if(m.provider_id)return saleText("Services à quai","Dockside services","Servicios en puerto");
  return saleText("Non catégorisé","Uncategorized","Sin categoría");
}
function snAdminMarketStats(missions,profiles,days,now=Date.now()){
  const byId=profilesById(profiles),cutoff=now-days*86400000;
  const paid=new Set(["paid","payout_ready","transferred","refund_rejected"]);
  const selected=missions.filter(m=>{const time=Date.parse(m.created_at);return time>=cutoff&&time<=now;});
  function group(keyFn){
    const map=new Map();
    for(const m of selected){
      const label=String(keyFn(m)||"—").trim()||"—",key=snAdminNormalize(label);
      if(!map.has(key))map.set(key,{label,requests:0,paid:0,completed:0});
      const g=map.get(key);g.requests++;if(paid.has(m.payment_status))g.paid++;if(m.status==="completed")g.completed++;
    }return [...map.values()].sort((a,b)=>b.requests-a.requests||a.label.localeCompare(b.label));
  }
  return {count:selected.length,paid:selected.filter(m=>paid.has(m.payment_status)).length,completed:selected.filter(m=>m.status==="completed").length,ports:group(m=>m.port),services:group(m=>snAdminServiceType(m,byId))};
}
function snAdminMarketPanel(main,missions,profiles){
  const L=saleText,state=snAdminListState("market",{days:90}),days=state.days,stats=snAdminMarketStats(missions,profiles,days);
  const card=(label,v)=>`<article class="sn-ceo-kpi"><span>${esc(label)}</span><strong>${esc(v)}</strong></article>`;
  function section(title,rows){
    const max=Math.max(1,...rows.map(r=>r.requests));
    return `<section class="sn-ceo-section"><h4>${esc(title)}</h4><div class="sn-ceo-tablewrap"><table class="sn-ceo-table sn-market-table"><thead><tr><th>${esc(L("Zone / activité","Area / activity","Zona / actividad"))}</th><th>${esc(L("Demandes","Requests","Solicitudes"))}</th><th>${esc(L("Payées","Paid","Pagadas"))}</th><th>${esc(L("Terminées","Completed","Finalizadas"))}</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(r.label)}<div class="sn-ceo-track"><div class="sn-ceo-bar" style="width:${100*r.requests/max}%"></div></div></th><td>${r.requests}</td><td>${r.paid}</td><td>${r.completed}</td></tr>`).join("")||`<tr><td colspan="4">${esc(L("Aucune demande","No requests","Sin solicitudes"))}</td></tr>`}</tbody></table></div></section>`;
  }
  main.innerHTML=`<section class="sn-ceo"><div class="sn-ceo-heading"><div><h3>${esc(L("Performance commerciale","Commercial performance","Rendimiento comercial"))}</h3><p>${esc(L("Missions créées pendant la période · situation actuelle","Jobs created in period · current status","Servicios creados en el periodo · estado actual"))}</p></div><label class="sn-ceo-period"><span>${esc(L("Période","Period","Periodo"))}</span><select data-market-period>${[30,90,365].map(v=>`<option value="${v}" ${v===days?"selected":""}>${v} ${esc(L("jours","days","días"))}</option>`).join("")}</select></label></div><div class="sn-ceo-grid sn-ceo-grid3">${card(L("Demandes","Requests","Solicitudes"),stats.count)}${card(L("Missions payées","Paid jobs","Servicios pagados"),stats.paid)}${card(L("Taux de demandes payées","Request payment rate","Tasa de solicitudes pagadas"),stats.count?Math.round(100*stats.paid/stats.count)+" %":"—")}</div>${section(L("Demandes par ville / port","Requests by city / port","Solicitudes por ciudad / puerto"),stats.ports)}${section(L("Demandes par type de prestation","Requests by service type","Solicitudes por servicio"),stats.services)}<p class="sn-ceo-note">${esc(L("Catégorie déduite du professionnel associé ou de l’excursion. Les demandes non attribuées restent non catégorisées. Locations séparées non incluses.","Category inferred from assigned professional or excursion. Unassigned requests remain uncategorized. Separate rentals excluded.","Categoría deducida del profesional asignado o excursión. Solicitudes sin asignar quedan sin categoría. Alquileres separados excluidos."))}</p></section>`;
  main.querySelector("[data-market-period]").addEventListener("change",e=>{state.days=Number(e.target.value);snAdminMarketPanel(main,missions,profiles);main.querySelector("[data-market-period]")?.focus();});
}
function snAdminCommercialPanel(main,missions,profiles){
  const L=saleText,map=new Map();
  for(const p of profiles)if(["client","skipper","provider"].includes(p.role))map.set(String(p.id),{p,total:0,paid:0,pending:0,last:null});
  const paid=new Set(["paid","payout_ready","transferred","refund_rejected"]);
  for(const m of missions)for(const id of new Set([m.client_id,m.provider_id,m.skipper_id].filter(Boolean).map(String))){
    const a=map.get(id);if(!a)continue;a.total++;if(paid.has(m.payment_status))a.paid++;if(["pending","searching","quoted","accepted"].includes(m.status))a.pending++;if(m.created_at&&(!a.last||Date.parse(m.created_at)>Date.parse(a.last)))a.last=m.created_at;
  }
  const rows=[...map.values()].map(a=>({...a,created_at:a.last||a.p.created_at}));
  const intro=`<div class="sn-monitor-summary"><div><h3>${esc(L("Suivi clients et professionnels","Client and professional follow-up","Seguimiento de clientes y profesionales"))}</h3><p>${esc(L("Activité connue sur la plateforme · aucun message envoyé automatiquement","Known platform activity · no messages sent automatically","Actividad registrada · sin mensajes automáticos"))}</p></div><strong>${rows.length}</strong></div>`;
  snAdminList(main,{key:"commercial",rows,intro,placeholder:L("Nom, e-mail, téléphone ou port…","Name, email, phone or port…","Nombre, correo, teléfono o puerto…"),fields:a=>[a.p.full_name,a.p.email,a.p.contact_email,a.p.phone,a.p.home_port,a.p.role],filters:[{key:"role",label:L("Profil","Profile","Perfil"),options:[["",L("Tous","All","Todos")],["client",L("Clients","Clients","Clientes")],["pro",L("Professionnels","Professionals","Profesionales")]],test:(a,v)=>v==="client"?a.p.role==="client":a.p.role!=="client"},{key:"activity",label:L("Activité","Activity","Actividad"),options:[["",L("Toutes","All","Todas")],["none",L("Aucune mission","No jobs","Sin servicios")],["pending",L("Demandes en cours","Open requests","Solicitudes abiertas")],["repeat",L("Au moins 2 missions payées","At least 2 paid jobs","Al menos 2 servicios pagados")]],test:(a,v)=>v==="none"?a.total===0:v==="pending"?a.pending>0:a.paid>=2}],render:a=>{
    const p=a.p,email=p.contact_email||p.email,role=p.role==="client"?L("Client","Client","Cliente"):p.role==="skipper"?L("Skipper","Skipper","Patrón"):L("Prestataire","Provider","Profesional");
    return `<article class="sn-monitor-row sn-commercial-row"><div><strong>${esc(p.full_name||"—")}</strong><small>${esc(role)} · ${esc(p.home_port||"—")}</small><small>${esc(email||p.phone||"—")}</small></div><div class="sn-commercial-stats"><span>${a.total} ${esc(L("missions","jobs","servicios"))}</span><span>${a.paid} ${esc(L("payées","paid","pagados"))}</span><span>${a.pending} ${esc(L("en cours","open","abiertos"))}</span></div><div class="sn-ceo-actions"><button type="button" class="small-btn" data-admin-detail="user" data-admin-id="${esc(p.id)}">${esc(L("Profil","Profile","Perfil"))}</button>${email?`<a class="small-btn" href="mailto:${esc(encodeURIComponent(email))}">${esc(L("Contacter","Contact","Contactar"))}</a>`:""}${p.phone?`<a class="small-btn" href="tel:${esc(String(p.phone).replace(/[^+0-9]/g,""))}">${esc(L("Appeler","Call","Llamar"))}</a>`:""}</div></article>`;
  }});
}
function snAdminRentalReport(main,data){
  const L=saleText,state=snAdminListState("rentalFinance",{months:6}),n=state.months,rows=(data.monthly||[]).slice(-n),s=data.snapshot||{};
  const keys=["requests","paid","gross","fees","refunds","owners","skippers"],a=Object.fromEntries(keys.map(k=>[k,rows.reduce((sum,r)=>sum+Number(r[k]||0),0)]));
  const card=(label,val,detail="")=>`<article class="sn-ceo-kpi"><span>${esc(label)}</span><strong>${esc(val)}</strong><small>${esc(detail)}</small></article>`;
  const month=k=>new Intl.DateTimeFormat(currentLang||"fr",{month:"short",year:"2-digit",timeZone:"UTC"}).format(new Date(k+"-01T00:00:00Z"));
  const max=Math.max(1,...rows.map(r=>Number(r.gross)||0));
  main.innerHTML=`<section class="sn-ceo"><div class="sn-ceo-heading"><div><h3>${esc(L("Finances des locations","Rental finances","Finanzas de alquileres"))}</h3><p>${esc(L("Réservations de bateaux · EUR · distinctes des missions","Boat reservations · EUR · separate from service jobs","Reservas de barcos · EUR · separadas de los servicios"))}</p></div><label class="sn-ceo-period"><span>${esc(L("Période","Period","Periodo"))}</span><select data-rental-period>${[3,6,12].map(v=>`<option value="${v}" ${v===n?"selected":""}>${v} ${esc(L("mois","months","meses"))}</option>`).join("")}</select></label></div>
    <div class="sn-ceo-grid">${card(L("Encaissements bruts","Gross payments","Cobros brutos"),money(a.gross),L(a.paid+" réservations payées",a.paid+" paid reservations",a.paid+" reservas pagadas"))}${card(L("Commissions enregistrées","Recorded commissions","Comisiones registradas"),money(a.fees))}${card(L("Virements propriétaires","Owner transfers","Transferencias a propietarios"),money(a.owners))}${card(L("Virements skippers","Skipper transfers","Transferencias a patrones"),money(a.skippers))}</div>
    <section class="sn-ceo-section"><h4>${esc(L("Évolution des encaissements","Payment evolution","Evolución de cobros"))}</h4><div class="sn-ceo-legend"><span><i></i>${esc(L("Encaissements","Payments","Cobros"))}</span><span><i class="fee"></i>${esc(L("Commissions","Commissions","Comisiones"))}</span></div><div class="sn-ceo-chart">${rows.map(r=>`<div class="sn-ceo-month"><time datetime="${esc(r.month)}">${esc(month(r.month))}</time><div class="sn-ceo-pair">${["gross","fees"].map(k=>`<div><div class="sn-ceo-track"><div class="sn-ceo-bar ${k==="fees"?"fee":""}" style="width:${Math.min(100,100*Number(r[k]||0)/max)}%"></div></div><span>${esc(money(r[k]||0))}</span></div>`).join("")}</div></div>`).join("")}</div></section>
    <section class="sn-ceo-section"><h4>${esc(L("Sommes restant à suivre · toutes dates","Amounts to monitor · all dates","Importes pendientes · todas las fechas"))}</h4><div class="sn-ceo-grid sn-ceo-grid3">${card(L("Propriétaires","Owners","Propietarios"),money(s.pending_owners||0))}${card(L("Skippers","Skippers","Patrones"),money(s.pending_skippers||0))}${card(L("Remboursements demandés","Refunds requested","Reembolsos solicitados"),money(s.refund_pending||0))}</div><p class="sn-ceo-note">${esc(L("Montants des réservations payées non transférées, sauf remboursements. Pas nécessairement éligibles au versement immédiat.","Paid reservations not transferred, excluding refunds. Not necessarily eligible for immediate payout.","Reservas pagadas no transferidas, excepto reembolsos. No necesariamente aptas para pago inmediato."))}</p></section>
    <section class="sn-ceo-section"><h4>${esc(L("Détail mensuel","Monthly detail","Detalle mensual"))}</h4><div class="sn-ceo-tablewrap"><table class="sn-ceo-table"><thead><tr>${[L("Mois","Month","Mes"),L("Demandes","Requests","Solicitudes"),L("Payées","Paid","Pagadas"),L("Brut","Gross","Bruto"),L("Commissions","Commissions","Comisiones"),L("Remboursées*","Refunded*","Reembolsadas*"),L("Virements propriétaires","Owner transfers","Transferencias propietarios"),L("Virements skippers","Skipper transfers","Transferencias patrones")].map(v=>`<th>${esc(v)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(month(r.month))}</th><td>${r.requests}</td><td>${r.paid}</td>${keys.slice(2).map(k=>`<td>${esc(money(r[k]||0))}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>
    <p class="sn-ceo-note sn-ceo-notice">${esc(L("* Montant initial au mois du paiement. Les virements sont classés à leur date de transfert confirmée. Hors frais Stripe, taxes et charges. Ce rapport n’est pas le solde Stripe.","* Original amount in payment month. Transfers use confirmed transfer date. Excludes Stripe fees, tax and expenses. Not the Stripe balance.","* Importe inicial en mes de pago. Transferencias por fecha confirmada. Sin gastos Stripe, impuestos ni costes. No es el saldo Stripe."))}${s.undated||s.other_currency?`<br>${esc(L((s.undated||0)+" paiement(s) sans date, "+(s.other_currency||0)+" réservation(s) hors EUR : exclus des montants mensuels.",(s.undated||0)+" undated payment(s), "+(s.other_currency||0)+" non-EUR reservation(s): excluded from monthly amounts.",(s.undated||0)+" pago(s) sin fecha, "+(s.other_currency||0)+" reserva(s) no EUR: excluidos de importes mensuales."))}`:""}</p></section>`;
  main.querySelector("[data-rental-period]").addEventListener("change",e=>{state.months=Number(e.target.value);snAdminRentalReport(main,data);main.querySelector("[data-rental-period]")?.focus();});
}

function snRenderAdminTraffic(main,s){
  const L=saleText, n=value=>value===null||value===undefined?"—":new Intl.NumberFormat(currentLang||"fr").format(Math.max(0,Number(value)||0));
  const shortDate=value=>{const d=new Date(value+"T12:00:00Z");return Number.isFinite(d.getTime())?d.toLocaleDateString(currentLang||"fr",{day:"2-digit",month:"2-digit",timeZone:"UTC"}):"—";};
  const since=s.tracking_since?new Date(s.tracking_since+"T12:00:00Z").toLocaleDateString(currentLang||"fr",{timeZone:"UTC"}):"—";
  const daily=Array.isArray(s.daily_30d)?s.daily_30d:[];
  const ev=s.booking_events_30d||{};
  const pages=Array.isArray(s.top_pages_30d)?s.top_pages_30d:[];
  const card=(label,value,detail="",panel="",filter="")=>`<div class="kpi${panel?" sn-traffic-click":""}" ${panel?`tabindex="0" role="button" data-admin-panel="${panel}" ${filter?`data-admin-form-filter="${filter}"`:""}`:""}><div class="kpi-top"><span>${esc(label)}</span></div><strong>${esc(n(value))}</strong>${detail?`<small class="sn-traffic-kpi-detail">${esc(detail)}</small>`:""}</div>`;
  const viewsLabel=L("pages vues","page views","páginas vistas");
  const visitorsLabel=L("Visiteurs uniques estimés","Estimated unique visitors","Visitantes únicos estimados");
  const last30=L("30 derniers jours glissants","Last 30 rolling days","Últimos 30 días móviles");
  const todayText=L("Aujourd’hui","Today","Hoy");
  const dayMax=Math.max(1,...daily.map(d=>Math.max(Number(d.views)||0,Number(d.visitors)||0)));
  const dailyGraph=daily.length?`<div class="sn-traffic-graph-scroll"><div class="sn-traffic-graph" role="img" aria-label="${esc(L("Graphique des visiteurs et pages vues par jour. Le tableau détaillé est disponible ci-dessous.","Chart of visitors and page views by day. Detailed table available below.","Gráfico de visitantes y páginas vistas por día. La tabla detallada está debajo."))}">${daily.map((d,i)=>{const a=Math.max(0,Number(d.visitors)||0),b=Math.max(0,Number(d.views)||0);return `<div class="sn-traffic-day ${i===daily.length-1?"is-today":""}" title="${esc(shortDate(d.date)+" · "+n(a)+" "+visitorsLabel.toLowerCase()+" · "+n(b)+" "+viewsLabel)}"><div class="sn-traffic-pair"><i style="height:${100*a/dayMax}%"></i><i style="height:${100*b/dayMax}%"></i></div><small>${i%5===0||i===daily.length-1?esc(shortDate(d.date)):"&nbsp;"}</small></div>`;}).join("")}</div></div><details class="sn-traffic-details"><summary>${esc(L("Voir le détail de chaque journée","View each day","Ver el detalle de cada día"))}</summary><div class="sn-traffic-table-scroll"><table><thead><tr><th>${esc(L("Date","Date","Fecha"))}</th><th>${esc(visitorsLabel)}</th><th>${esc(L("Pages vues","Page views","Páginas vistas"))}</th></tr></thead><tbody>${[...daily].reverse().map((d,i)=>`<tr><th scope="row">${esc(shortDate(d.date))}${i===0?` · ${esc(todayText)}`:""}</th><td>${esc(n(d.visitors))}</td><td>${esc(n(d.views))}</td></tr>`).join("")}</tbody></table></div></details>`:`<div class="empty-note">${esc(L("Le détail journalier n’est pas encore disponible.","Daily breakdown is not yet available.","El detalle diario aún no está disponible."))}</div>`;
  main.innerHTML=`
    <div class="sn-traffic-dashboard">
      <section>
        <div class="dash-section-title">${esc(L("Audience du site","Website audience","Audiencia del sitio"))}</div>
        <div class="kpi-grid">
          ${card(L("Visiteurs uniques aujourd’hui","Unique visitors today","Visitantes únicos hoy"),s.visitors_today,`${n(s.views_today)} ${viewsLabel} · ${L("hier","yesterday","ayer")} : ${n(s.visitors_yesterday)}`)}
          ${card(L("Visiteurs uniques · 7 j","Unique visitors · 7d","Visitantes únicos · 7 d"),s.visitors_7d,`${n(s.views_7d)} ${viewsLabel}`)}
          ${card(L("Visiteurs uniques · 30 j","Unique visitors · 30d","Visitantes únicos · 30 d"),s.visitors_30d,`${n(s.views_30d)} ${viewsLabel}`)}
          ${card(L("Visiteurs uniques · 365 j","Unique visitors · 365d","Visitantes únicos · 365 d"),s.visitors_year,L("Suivi depuis ","Tracking since ","Seguimiento desde ")+since)}
        </div>
        <p class="sn-traffic-help">${esc(L("Un visiteur unique correspond à un identifiant de navigateur, pas nécessairement à une personne. Plusieurs consultations peuvent produire plusieurs pages vues. Les visites des administrateurs connectés ne sont plus enregistrées à partir de cette mise à jour ; les anciennes visites, les robots et les tests non connectés peuvent encore être comptés.","A unique visitor is a browser ID, not necessarily a person. Multiple visits can produce multiple page views. Signed-in admin visits are excluded from new records from this update; older visits, bots and signed-out tests may still be counted.","Un visitante único es un identificador de navegador, no necesariamente una persona. Varias consultas pueden generar varias páginas vistas. Las visitas de administradores conectados se excluyen a partir de esta actualización; las antiguas, los robots y las pruebas sin sesión pueden seguir contándose."))}</p>
      </section>
      <section class="sn-traffic-section">
        <div class="sn-traffic-heading"><div><h3>${esc(L("Fréquentation jour par jour","Daily traffic","Tráfico diario"))}</h3><p>${esc(L("30 jours calendaires · heure de Paris · aujourd’hui inclus","30 calendar days · Paris time · includes today","30 días naturales · hora de París · incluye hoy"))}</p></div></div>
        <div class="sn-traffic-legend"><span><i></i>${esc(visitorsLabel)}</span><span><i></i>${esc(L("Pages vues","Page views","Páginas vistas"))}</span></div>
        ${dailyGraph}
        <p class="sn-traffic-help">${esc(L("Un même navigateur qui revient plusieurs jours apparaît chaque jour, mais une seule fois dans le total unique de la période. Aujourd’hui est encore en cours.","A browser returning on multiple days appears each day but only once in the period's unique total. Today is still in progress.","Un navegador que vuelve varios días aparece cada día, pero una sola vez en el total único del período. Hoy aún no ha terminado."))}</p>
      </section>
      <section>
        <div class="dash-section-title">${esc(L("Intérêt et conversion · 30 jours","Interest and conversion · 30 days","Interés y conversión · 30 días"))}</div>
        <div class="kpi-grid">
          ${card(L("Visiteurs ayant ouvert un formulaire","Visitors opening a form","Visitantes que abrieron un formulario"),s.form_visitors_30d,L("Identifiants distincts","Distinct IDs","Identificadores distintos"),"forms","booking_opened")}
          ${card(L("Ouvertures de formulaire","Form openings","Aperturas de formulario"),ev.booking_opened??0,L("Événements enregistrés","Recorded events","Eventos registrados"),"forms","booking_opened")}
          ${card(L("Nouveaux comptes","New accounts","Nuevas cuentas"),s.accounts_30d,L("Comptes effectivement créés","Accounts actually created","Cuentas realmente creadas"),"users")}
          ${card(L("Demandes enregistrées","Requests recorded","Solicitudes registradas"),s.actual_requests_30d??ev.booking_created,L("Tous parcours de réservation","All booking flows","Todos los flujos de reserva"))}
        </div>
        <div class="sn-traffic-section sn-traffic-funnel">
          <h3>${esc(L("Suivi des formulaires","Form tracking","Seguimiento de formularios"))}</h3>
          <div class="sn-traffic-funnel-grid">
            ${card(L("Connexion demandée","Login required","Se requiere sesión"),ev.booking_login_required??0,"","forms","booking_login_required")}
            ${card(L("Envois tentés","Submissions attempted","Intentos de envío"),ev.booking_submitted??0,"","forms","booking_submitted")}
            ${card(L("Échecs d’envoi","Submission failures","Errores de envío"),ev.booking_failed??0,"","forms","booking_failed")}
          </div>
          <p class="sn-traffic-help">${esc(L("Les ouvertures, connexions et tentatives sont des événements, pas des clients distincts. Aucune raison d’abandon ne peut être déduite automatiquement.","Openings, logins and attempts are events, not distinct clients. The reason for abandonment cannot be inferred automatically.","Las aperturas, sesiones e intentos son eventos, no clientes distintos. No se puede deducir automáticamente el motivo del abandono."))}</p>
        </div>
      </section>
      <section>
        <div class="dash-section-title">${esc(L("Activité professionnelle","Professional activity","Actividad profesional"))}</div>
        <div class="kpi-grid">
          ${card(L("Missions terminées","Completed jobs","Servicios terminados"),s.completed_30d,last30,"missions")}
          ${card(L("Skippers et prestataires vérifiés","Verified skippers and providers","Patrones y proveedores verificados"),s.verified_pros_total,L("Total actuel · toutes dates","Current total · all dates","Total actual · todas las fechas"),"users")}
        </div>
      </section>
      <section class="sn-traffic-section">
        <div class="sn-traffic-heading"><div><h3>${esc(L("Pages les plus consultées","Most viewed pages","Páginas más consultadas"))}</h3><p>${esc(last30+" · "+n(s.views_30d)+" "+viewsLabel)}</p></div></div>
        ${pages.length?`<div class="sn-traffic-pages">${pages.map(p=>{const path=String(p.path||""),safe=/^\/(?![\\/])/.test(path),pct=Number(s.views_30d)>0?Math.min(100,100*(Number(p.views)||0)/Number(s.views_30d)):0;return `<div class="sn-traffic-page" ${safe?`tabindex="0" role="button" data-open-path="${esc(path)}"`:""}><div><span>${esc(path==="/"?L("Accueil","Home","Inicio"):path)}</span><b>${esc(n(p.views))}</b></div><div class="sn-traffic-track"><i style="width:${pct}%"></i></div></div>`;}).join("")}</div>`:`<div class="empty-note">${esc(t("dash.noViewsYet"))}</div>`}
      </section>
    </div>`;
}

async function renderAdminPanel(panel){
  refreshDashboardIdentity(panel);
  const main = document.querySelector("#dashMain");
  if(!main||currentProfile?.role!=="admin")return;
  main.snTrafficToken=null;
  if(panel==="business-reviews"){await snRenderBusinessAdmin(main);return;}
  const adminId=currentUser?.id;
  if(panel==="traffic"){
    main.innerHTML='<div class="empty-note">'+esc(t("dash.loading"))+'</div>';
    const token=Symbol("traffic-render");
    main.snTrafficToken=token;
    const {data,error}=await db.rpc("get_traffic_stats");
    if(!main.isConnected||currentUser?.id!==adminId||currentProfile?.role!=="admin"||main.snTrafficToken!==token)return;
    if(error){main.innerHTML='<div class="empty-note" role="alert">'+esc(friendlyError(error))+'</div>';return;}
    snRenderAdminTraffic(main,data||{});
    return;
  }
  if(panel==="rentalFinance"){
    const {data,error}=await db.rpc("sn_admin_rental_report_v1");
    if(error)throw error;
    if(!data||!Array.isArray(data.monthly))throw new Error("Rental report unavailable");
    if(main.isConnected&&currentUser?.id===adminId&&currentProfile?.role==="admin")snAdminRentalReport(main,data);
    return;
  }
  if(["alerts","market","commercial"].includes(panel)){
    const [missions,profiles]=await Promise.all([snAdminReadAll("missions","*"),snAdminReadAll("profiles","*")]);
    if(!main.isConnected||currentUser?.id!==adminId||currentProfile?.role!=="admin")return;
    adminMissionsCache=missions;adminProfilesCache=profiles;
    if(panel==="alerts")snAdminAlertPanel(main,missions,profiles);
    else if(panel==="market")snAdminMarketPanel(main,missions,profiles);
    else snAdminCommercialPanel(main,missions,profiles);
    return;
  }
  if(panel==="ceo"){
    const rows=await snCeoLoadMissions();
    if(main.isConnected&&currentUser?.id===adminId&&currentProfile?.role==="admin")snRenderCeo(main,rows);
    return;
  }
  const {profiles, missions, settings, boats, payoutsById, ports, heroSlides, destTiles, activities} = await loadAdminData();
  if(!main.isConnected||currentUser?.id!==adminId||currentProfile?.role!=="admin")return;
  adminProfilesCache = profiles;
  const byId = profilesById(profiles);
  adminMissionsCache = missions;
  const pending = profiles.filter(snAdminPendingProfile);
  const activeMissions = missions.filter(m => !["cancelled","completed","declined","rejected"].includes(m.status));
  const heldFunds = missions.filter(m => ["paid","payout_ready"].includes(m.payment_status)).reduce((s,m)=>s+Number(m.amount_cents||0),0);
  const toPayout = missions.filter(m => m.payment_status === "payout_ready");
  const revenue = missions.filter(m => ["paid","transferred","payout_ready"].includes(m.payment_status)).reduce((s,m)=> s + Number(m.platform_fee_cents||0), 0);
  const weekAgo = new Date(Date.now() - 7*24*60*60*1000);
  const newUsers = profiles.filter(p => p.created_at && new Date(p.created_at) > weekAgo).length;
  const openDisputes = missions.filter(m => m.dispute_status === "open").length;

  if(panel === "nucReviews"){ await renderNucAdminPanel(main); return; }
  if(panel === "overview"){
    const {count: completedAllTime, error: completedCountError} = await db.from("missions").select("id", {count:"exact",head:true}).eq("status","completed");
    const completedTotal = completedCountError ? missions.filter(m=>m.status==="completed").length : (completedAllTime ?? 0);
    const priorityItems = [
      ...pending.slice(0,5).map(p=>({type:"validation",level:"warn",title:p.full_name||"—",sub:t("dash.priorityValidation")+" · "+(p.role==="skipper"?t("account.roleSkipper"):t("account.roleProvider")),id:p.id})),
      ...missions.filter(m=>m.dispute_status==="open").slice(0,5).map(m=>({type:"dispute",level:"danger",title:(byId[m.skipper_id]?.full_name||byId[m.client_id]?.full_name||"—"),sub:t("dash.priorityDispute")+" · "+money(m.amount_cents||0),id:m.id})),
      ...toPayout.slice(0,5).map(m=>({type:"payout",level:"warn",title:byId[m.provider_id||m.skipper_id]?.full_name||"—",sub:t("dash.priorityPayout")+" · "+money(m.amount_cents||0),id:m.id}))
    ];
    if(!main.isConnected||currentUser?.id!==adminId)return;
    const actions=[
      {panel:"directRequests",label:saleText("Demandes sans devis","Requests awaiting quotes","Solicitudes sin presupuesto"),count:missions.filter(m=>m.client_id&&(m.provider_id||m.skipper_id)&&m.status==="pending").length,kind:"warn",icon:NAV_ICONS.requests},
      {panel:"users",userFilter:"pending",label:saleText("Profils à valider","Profiles to verify","Perfiles por validar"),count:pending.length,kind:"warn",icon:NAV_ICONS.users},
      {panel:"payouts",label:saleText("Virements à traiter","Payouts to process","Transferencias pendientes"),count:toPayout.length,kind:"warn",icon:NAV_ICONS.payouts},
      {panel:"disputes",label:saleText("Litiges ouverts","Open disputes","Disputas abiertas"),count:openDisputes,kind:"danger",icon:NAV_ICONS.disputes}
    ];
    const l=saleText;
    const dateKey=date=>{const d=new Date(date);return Number.isFinite(d.getTime())?[d.getFullYear(),d.getMonth()+1,d.getDate()].join("-"):"";};
    const today=new Date(),days=Array.from({length:7},(_,i)=>{const d=new Date(today);d.setDate(today.getDate()-6+i);return {key:dateKey(d),label:d.toLocaleDateString(currentLang,{weekday:"short",day:"numeric"})};});
    const counts=(rows)=>{const map=new Map(days.map(d=>[d.key,0]));for(const row of rows){if(!row.created_at)continue;const key=dateKey(row.created_at);if(map.has(key))map.set(key,map.get(key)+1);}return map;};
    const missionDays=counts(missions),accountDays=counts(profiles);
    const maxDay=Math.max(1,...missionDays.values(),...accountDays.values());
    const totalDays=map=>Array.from(map.values()).reduce((a,b)=>a+b,0);
    const actionCount=actions.reduce((sum,a)=>sum+a.count,0);
    const metric=(panel,icon,title,value,sub,tone="")=>`<button type="button" class="sn-control-metric ${tone}" data-admin-panel="${panel}"><span class="sn-control-metric-head"><span>${esc(title)}</span><i>${icon}</i></span><strong>${esc(value)}</strong><small>${esc(sub)}</small><span class="sn-control-metric-arrow" aria-hidden="true">↗</span></button>`;
    const shortcut=(panel,icon,title)=>`<button class="sn-control-shortcut" type="button" data-admin-panel="${panel}">${icon}<span>${esc(title)}</span><span aria-hidden="true">→</span></button>`;
    const latest=missions.slice(0,5);
    main.innerHTML = `
      <div class="sn-control-home">
        <div class="sn-control-intro"><div><h2>${esc(l("Votre activité en un coup d’œil","Your business at a glance","Tu actividad de un vistazo"))}</h2><p>${esc(today.toLocaleDateString(currentLang,{weekday:"long",day:"numeric",month:"long",year:"numeric"}))}</p></div><div class="sn-control-updated"><span></span>${esc(l("Actualisé à","Updated at","Actualizado a las"))} ${esc(today.toLocaleTimeString(currentLang,{hour:"2-digit",minute:"2-digit"}))}</div></div>
        <div class="sn-control-metrics">
           ${metric("commissions",NAV_ICONS.commissions,l("Commissions plateforme","Platform commissions","Comisiones de plataforma"),money(revenue),l("Missions payées · cumul","Paid jobs · total","Servicios pagados · total"),"sn-metric-primary")}
           ${metric("missions",NAV_ICONS.missions,l("Prestations terminées","Completed jobs","Servicios terminados"),completedTotal,l("Depuis le lancement","Since launch","Desde el inicio"))}
           ${metric("missions",NAV_ICONS.requests,l("Missions actives","Active jobs","Servicios activos"),activeMissions.length,l("Hors clôturées et refusées","Excludes closed and declined","Sin cerradas ni rechazadas"))}
           ${metric("users",NAV_ICONS.users,l("Nouveaux comptes","New accounts","Nuevas cuentas"),newUsers,l("7 derniers jours","Last 7 days","Últimos 7 días"))}
        </div>
        <section class="sn-control-section sn-control-actions"><div class="sn-control-section-head"><div><h3>${esc(l("Priorités opérationnelles","Operational priorities","Prioridades operativas"))}</h3><span class="sn-control-sub">${esc(l("Demandes, validations et paiements","Requests, verifications and payments","Solicitudes, verificaciones y pagos"))}</span></div><button type="button" class="sn-control-link" data-admin-panel="alerts">${esc(l("Centre d’alertes","Alert centre","Centro de alertas"))} →</button></div>
          <div class="sn-admin-triage-grid">${actions.map(a=>`<button type="button" class="sn-admin-task ${a.count?a.kind:""}" data-admin-panel="${a.panel}" ${a.userFilter?'data-admin-user-filter="pending"':""}><span class="sn-admin-task-icon">${a.icon}</span><strong>${a.count}</strong><span>${esc(a.label)}</span></button>`).join("")}</div>
          ${actionCount===0?'<p class="sn-control-clear">'+esc(l("Aucune priorité dans ces quatre catégories.","No pending items in these four categories.","Sin pendientes en estas cuatro categorías."))+'</p>':""}
        </section>
        <div class="sn-control-columns">
          <section class="sn-control-section sn-control-chart"><div class="sn-control-section-head"><div><h3>${esc(l("Évolution de l’activité","Activity trends","Evolución de actividad"))}</h3><span class="sn-control-sub">${esc(l("7 jours calendaires · aujourd’hui inclus","7 calendar days · includes today","7 días naturales · incluye hoy"))}</span></div><button type="button" class="sn-control-link" data-admin-panel="market">${esc(l("Statistiques","Analytics","Estadísticas"))} →</button></div>
            <div class="sn-control-legend"><span><i></i>${esc(l("Demandes","Requests","Solicitudes"))} <b>${totalDays(missionDays)}</b></span><span><i></i>${esc(l("Comptes","Accounts","Cuentas"))} <b>${totalDays(accountDays)}</b></span></div>
            <div class="sn-control-bars" role="group" aria-label="${esc(l("Demandes et comptes par jour","Requests and accounts by day","Solicitudes y cuentas por día"))}">${days.map(d=>{const m=missionDays.get(d.key),a=accountDays.get(d.key);return `<div class="sn-control-day" title="${esc(d.label+" : "+m+" "+l("demandes","requests","solicitudes")+" · "+a+" "+l("comptes","accounts","cuentas"))}"><div class="sn-control-bar-pair"><div><span>${m}</span><i style="--pct:${m/maxDay*100}%"></i></div><div><span>${a}</span><i style="--pct:${a/maxDay*100}%"></i></div></div><small>${esc(d.label)}</small></div>`;}).join("")}</div>
          </section>
          <section class="sn-control-section"><div class="sn-control-section-head"><div><h3>${esc(l("Trésorerie des prestations","Service payments","Tesorería de servicios"))}</h3><span class="sn-control-sub">${esc(l("Montants des missions","Job amounts","Importes de servicios"))}</span></div></div>
            <button type="button" class="sn-control-finance" data-admin-panel="payments"><span>${esc(t("dash.kpiHeldFunds"))}</span><strong>${esc(money(heldFunds))}</strong><span aria-hidden="true">→</span></button>
            <button type="button" class="sn-control-finance" data-admin-panel="payouts"><span>${esc(l("Virements à traiter","Pending payouts","Transferencias pendientes"))}</span><strong>${toPayout.length}</strong><span aria-hidden="true">→</span></button>
            ${shortcut("ceo",NAV_ICONS.ceo,l("Pilotage CEO","CEO dashboard","Panel CEO"))}
            ${shortcut("rentalFinance",NAV_ICONS.rentalFinance,l("Finances locations","Rental finances","Finanzas alquileres"))}
          </section>
        </div>
        <div class="sn-control-columns">
          <section class="sn-control-section"><div class="sn-control-section-head"><h3>${esc(l("Dernières demandes","Latest requests","Últimas solicitudes"))}</h3><button class="sn-control-link" type="button" data-admin-panel="missions">${esc(l("Toutes les demandes","All requests","Todas las solicitudes"))} →</button></div>
            ${latest.length?latest.map(m=>`<button class="sn-control-recent" type="button" data-admin-detail="mission" data-admin-id="${esc(m.id)}"><span><strong>${esc(m.boat_type||l("Prestation nautique","Marine service","Servicio náutico"))}</strong><small>${esc(m.port||"—")} · ${esc(adminDate(m.created_at))}</small></span><span class="status-pill ${statusPillClass(m.status)}">${esc(t("status."+(m.status||"pending")))}</span><span aria-hidden="true">→</span></button>`).join(""):'<p class="sn-control-sub">'+esc(l("Aucune demande enregistrée.","No requests recorded.","No hay solicitudes registradas."))+'</p>'}
          </section>
          <section class="sn-control-section"><div class="sn-control-section-head"><h3>${esc(t("dash.priorityQueueTitle"))}</h3></div>${priorityItems.length?priorityItems.map(it=>`<div class="priority-row" tabindex="0" role="button" data-admin-panel="${it.type==="validation"?"users":it.type==="dispute"?"disputes":"payouts"}" ${it.type==="validation"?'data-admin-user-filter="pending"':""}><span class="pr-dot ${it.level}"></span><div class="pr-body"><div class="pr-title">${esc(it.title)}</div><div class="pr-sub">${esc(it.sub)}</div></div></div>`).join(""):`<div class="priority-empty">${esc(t("dash.priorityEmpty"))}</div>`}
          </section>
        </div>
      </div>`;
  }else if(panel === "forms"){
    main.innerHTML = `<div class="empty-note">${esc(t("dash.loading"))}</div>`;
    try{
      const sessions = await loadAdminFormSessions(profiles);
      const initialFilter=adminFormsInitialFilter;
      adminFormsInitialFilter="all";
      renderAdminFormsList(main,sessions,initialFilter);
    }catch(error){
      main.innerHTML = `<div class="empty-note">${esc(friendlyError(error))}<br><small>${esc(adminUiCopy().migration)}</small></div>`;
    }
  }else if(panel === "directRequests"){
    renderAdminDirectRequests(main, missions, byId);
  }else if(panel === "missions"){
    snAdminMissionList(main,missions,byId,"missions");
  }else if(panel === "messages"){
    await renderMessagesPanel("both");
  }else if(panel === "payments"){
    const rows = missions.filter(m => ["paid","transferred","payout_ready","refund_requested","refunded","refund_rejected"].includes(m.payment_status));
    snAdminMissionList(main,rows,byId,"payments",true,`<div class="note-box">${esc(t("dash.paymentsNote"))}</div>`);
  }else if(panel === "payouts"){
    await renderServicePayoutAdmin(main, missions, byId);
  }else if(panel === "refunds"){
    const rows = missions.filter(m => ["refund_requested","refunded","refund_rejected"].includes(m.payment_status));
    snAdminMissionList(main,rows,byId,"refunds",true);
  }else if(panel === "disputes"){
    const rows = missions.filter(m => m.dispute_status === "open");
    const closedRows = missions.filter(m => m.dispute_status === "resolved");
    main.innerHTML = (rows.length ? rows.map(m=>adminMissionCard(m, byId, true)).join("") : `<div class="empty-note">${esc(t("dash.noDisputes"))}</div>`)
      + (closedRows.length ? `<h3 style="margin-top:24px">${esc(t("dash.disputeResolved"))}</h3>${closedRows.map(m=>adminMissionCard(m, byId, true)).join("")}` : "");
    bindAdminMissionActions("disputes");
  }else if(panel === "commissions"){
    const s = settings;
    const providers = profiles.filter(p => ["skipper","provider"].includes(p.role));
    main.innerHTML = `
      <h3>${esc(t("dash.commissionGlobalTitle"))}</h3>
      <div class="setting-row"><div><strong>${esc(t("dash.settingsCommission"))}</strong></div><input id="settingCommission" type="number" min="0" max="50" value="${Number(s.first_commission_percent||15)}"></div>
      <div class="setting-row"><div><strong>${esc(t("dash.settingsUrgent"))}</strong></div><input id="settingUrgent" type="number" min="0" value="${Number(s.urgent_fee_cents||0)/100}"></div>
      <div class="setting-row"><div><strong>${esc(t("dash.settingsSupport"))}</strong></div><input id="settingSupport" type="email" value="${esc(s.support_email||"")}"></div>
      <button class="primary wide" id="saveSettingsBtn">${esc(t("dash.saveSettings"))}</button>
      <p class="ok-text" id="settingsMsg"></p>
      ${providers.length ? `<h3 style="margin-top:24px">${esc(t("dash.commissionProviderTitle"))}</h3>
      <div class="field"><label>${esc(t("dash.chooseProvider"))}</label>
        <select id="commissionProviderSelect">${providers.map(p=>`<option value="${p.id}">${esc(p.full_name||"—")} — ${Number(p.commission_percent ?? s.first_commission_percent ?? 15)}%</option>`).join("")}</select>
      </div>
      <div class="field"><label>${esc(t("dash.customRate"))}</label><input id="commissionCustomRate" type="number" min="0" max="50" step="0.5"></div>
      <button class="primary wide" id="saveProviderRateBtn">${esc(t("dash.saveRate"))}</button>
      <p class="ok-text" id="providerRateMsg"></p>` : ""}
      <div class="note-box">${esc(t("dash.stripeNote"))}</div>`;
    document.querySelector("#saveSettingsBtn").addEventListener("click", async ()=>{
      const {error} = await db.from("platform_settings").upsert({
        id:1,
        first_commission_percent: Number(document.querySelector("#settingCommission").value),
        urgent_fee_cents: Math.round(Number(document.querySelector("#settingUrgent").value)*100),
        support_email: document.querySelector("#settingSupport").value.trim(),
        updated_at: new Date().toISOString()
      });
      document.querySelector("#settingsMsg").textContent = error ? error.message : t("dash.saveSettings");
    });
    const saveRateBtn = document.querySelector("#saveProviderRateBtn");
    if(saveRateBtn) saveRateBtn.addEventListener("click", async ()=>{
      const id = document.querySelector("#commissionProviderSelect").value;
      const rate = Math.max(0, Math.min(50, Number(document.querySelector("#commissionCustomRate").value)));
      const msg = document.querySelector("#providerRateMsg");
      const {error} = await db.from("profiles").update({commission_percent: rate}).eq("id", id);
      msg.textContent = error ? error.message : t("dash.saveRate");
      if(!error) await renderAdminPanel("commissions");
    });
  }else if(panel === "users"){
     const defaultCommission = Number(settings?.first_commission_percent ?? 15);
     snAdminList(main,{key:"users",rows:profiles,render:p=>adminUserCard(p,missions,defaultCommission),fields:p=>[p.id,p.full_name,p.contact_email,p.email,p.phone,p.home_port,p.role,p.provider_activity],filters:snAdminProfileFilters(),placeholder:saleText("Nom, e-mail, téléphone ou port…","Name, email, phone or port…","Nombre, correo, teléfono o puerto…")});
     bindProfileActions();
  }else if(panel === "boats"){
    const [{data:managedOwners},{data:saleInquiries}] = await Promise.all([
      db.from("boat_managed_owners").select("*"),
      db.from("boat_sale_inquiries").select("*").order("created_at",{ascending:false}).limit(50)
    ]);
    const managedByBoat=Object.fromEntries((managedOwners||[]).map(row=>[String(row.boat_id),row]));
    const ownerFilter = adminBoatsFilterOwnerId ? boats.filter(b=>String(b.client_id)===String(adminBoatsFilterOwnerId)) : boats;
    const ownerName = adminBoatsFilterOwnerId ? (byId[String(adminBoatsFilterOwnerId)]?.full_name || "—") : "";
    const boatIntro=`<details class="sn-admin-managed"><summary>${esc(saleText("Publier une annonce pour un propriétaire","Publish a listing for an owner","Publicar un anuncio para un propietario"))}</summary>${adminManagedBoatFormHtml()}</details>`+
      (adminBoatsFilterOwnerId?`<div class="note-box">${esc(t("dash.boatsOf"))} <strong>${esc(ownerName)}</strong> — <a href="#" id="clearBoatsFilter">${esc(t("dash.clearFilter"))}</a></div>`:"");
    snAdminList(main,{key:"boats",rows:ownerFilter,render:b=>adminBoatCard(b,byId,managedByBoat[String(b.id)]),fields:b=>{const o=byId[String(b.client_id)]||{},m=managedByBoat[String(b.id)]||{};return [b.id,b.name,b.model,b.brand,b.home_port,b.boat_type,o.full_name,o.contact_email,o.email,m.owner_name,m.owner_email,m.owner_phone];},
      filters:[{key:"verified",label:saleText("Validation","Verification","Verificación"),options:[["",saleText("Toutes les annonces","All listings","Todos los anuncios")],["yes",saleText("Vérifiées","Verified","Verificadas")],["no",saleText("À valider","Awaiting approval","Pendientes")]],test:(b,v)=>v==="yes"?!!b.verified:!b.verified}],
      placeholder:saleText("Bateau, modèle, propriétaire ou port…","Boat, model, owner or port…","Barco, modelo, propietario o puerto…"),intro:boatIntro,outro:adminManagedInquiriesHtml(saleInquiries||[],boats)});
    const clearBtn = document.querySelector("#clearBoatsFilter");
    if(clearBtn) clearBtn.addEventListener("click", (e)=>{ e.preventDefault(); adminBoatsFilterOwnerId = null; renderAdminPanel("boats"); });
    bindAdminBoatActions();
    await bindAdminManagedBoatForm();
  }else if(panel === "content"){
    renderContentPanel(ports);
  }else if(panel === "hero"){
    renderHeroPanel(heroSlides);
  }else if(panel === "destinations"){
    renderDestinationsPanel(destTiles);
  }else if(panel === "activities"){
    renderActivitiesPanel(activities);
  }
}
let editingPortId = null;
