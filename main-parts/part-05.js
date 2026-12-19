"use strict";
document.querySelector("#listBoatBtn").addEventListener("click", ()=>{
  if(currentUser && currentProfile){ openDashboard(); return; }
  openAccountModal("create", "owner");
});
document.querySelector("#sellBoatBtn")?.addEventListener("click", ()=>{
  if(currentUser && currentProfile){ openDashboard(); return; }
  openAccountModal("create", "owner");
});
document.querySelector("#homeProsViewAll")?.addEventListener("click", ()=>{
  showProviderCategories();
  openModal("providerModal");
});
document.querySelectorAll("[data-role]").forEach(el=>{
  if(el.closest("#roleChoice")) return;
  el.addEventListener("click", ()=>openAccountModal("create", el.dataset.role));
});
document.querySelector("#footerBecomePro").addEventListener("click", ()=>openAccountModal("create","provider"));
document.querySelector("#footerAddBoat").addEventListener("click", ()=>openAccountModal("create","owner"));
document.querySelector("#footerSellBoat")?.addEventListener("click", ()=>openAccountModal("create","owner"));
document.querySelector("#footerFindSkipper").addEventListener("click", ()=>{showProviderResults("skipper");openModal("providerModal")});
document.querySelector("#footerFindProvider").addEventListener("click", ()=>{showProviderCategories();openModal("providerModal")});
document.querySelector("#footerContact").addEventListener("click", async ()=>{
  const {data} = await db.from("platform_settings").select("support_email").eq("id",1).maybeSingle();
  window.location.href = "mailto:" + (data?.support_email || "contact@skippernow.com");
});
document.querySelector("#goHome").addEventListener("click", ()=>window.scrollTo({top:0,behavior:"smooth"}));

const LEGAL_SECTIONS = ["mentions","cgu","cgv","privacy","cancellation","refund","cookies","community"];
function renderLegalTabs(active){
  document.querySelector("#legalTabs").innerHTML = LEGAL_SECTIONS.map(k=>`<button type="button" class="tag" data-legal-tab="${k}" style="cursor:pointer;border:1px solid var(--line)${k===active?";background:var(--navy);color:#fff":""}">${esc(t("legal."+k+"Title"))}</button>`).join("");
  document.querySelectorAll("[data-legal-tab]").forEach(btn=>btn.addEventListener("click", ()=>openLegal(btn.dataset.legalTab)));
}
window.openLegal = function(key){
  document.querySelector("#legalTitle").textContent = t("legal."+key+"Title");
  document.querySelector("#legalContent").textContent = t("legal."+key+"Body");
  renderLegalTabs(key);
  openModal("legalModal");
};
document.querySelectorAll("[data-legal]").forEach(a=>a.addEventListener("click", ()=>openLegal(a.dataset.legal)));

document.querySelector("#authSubmit").addEventListener("click", async ()=>{
  const submit = document.querySelector("#authSubmit");
  const msg = document.querySelector("#authMessage");
  if(submit.disabled) return; // Prevent duplicate requests on slow mobile connections.
  const email = document.querySelector("#accountEmail").value.trim().toLowerCase();
  const password = document.querySelector("#accountPassword").value;
  const name = document.querySelector("#accountName").value.trim();

  msg.style.color = "#b42318";
  msg.textContent = "";

  if(!email || password.length < 8){ msg.textContent = t("account.errMissing"); trackBookingAuthStage("auth_validation_email_password"); return; }
  if(authMode !== "login"){
    if(!name){ msg.textContent = t("account.errName"); trackBookingAuthStage("auth_validation_name"); return; }

  }

  submit.disabled = true;
  submit.setAttribute("aria-busy","true");
  const modeAtSubmit = authMode;
  trackBookingAuthStage(modeAtSubmit==="login"?"auth_login_started":"auth_signup_started");
  try{
    if(modeAtSubmit === "login"){
      const {data, error} = await db.auth.signInWithPassword({email, password});
      if(error) throw error;
      if(!data?.user) throw new Error("Missing authenticated user");
      currentUser = data.user;
      await loadProfile();
      trackBookingAuthStage("auth_success");
      closeModal("accountModal");
      refreshAccountButton();
      if(hasPendingBookingAuth()) resumeBookingDraft();
      else openDashboard();
      return;
    }

    const metadata = {full_name:name, role:"client", lang:currentLang};

    const {data, error} = await db.auth.signUp({email, password, options:{data:metadata}});
    if(error) throw error;
    if(!data?.user) throw new Error("Missing signup user");
    if(!data.session){
      msg.style.color = "#08794e";
      msg.textContent = t("account.signupSuccess");
      trackBookingAuthStage("auth_email_confirmation");
      return;
    }
    currentUser = data.user;
    await loadProfile();
    trackBookingAuthStage("auth_success");
    closeModal("accountModal");
    refreshAccountButton();
    if(hasPendingBookingAuth()) resumeBookingDraft();
    else openDashboard();
  }catch(error){
    console.error("SkipperNow authentication failed:", error);
    msg.style.color = "#b42318";
    const message = String(error?.message || "").toLowerCase();
    trackBookingAuthStage(message.includes("email not confirmed")?"auth_email_confirmation":message.includes("invalid credential")||message.includes("invalid login")?"auth_invalid_credentials":message.includes("network")||message.includes("fetch")?"auth_network_error":"auth_error");
    msg.textContent = modeAtSubmit === "login" && message.includes("email not confirmed")
      ? t("account.emailNotConfirmed")
      : modeAtSubmit === "login" && (message.includes("invalid login credentials") || message.includes("invalid credentials"))
        ? t("account.loginError")
        : friendlyError(error);
  }finally{
    submit.disabled = false;
    submit.removeAttribute("aria-busy");
  }
});

document.querySelector("#forgotPasswordBtn").addEventListener("click", async ()=>{
  const email = document.querySelector("#accountEmail").value.trim().toLowerCase();
  const msg = document.querySelector("#authMessage");
  if(!email){ msg.textContent = t("account.forgotNeedEmail"); return; }
  const {error} = await db.auth.resetPasswordForEmail(email, {redirectTo: location.href.split("#")[0]});
  msg.style.color = error ? "#b42318" : "#08794e";
  msg.textContent = error ? t("account.forgotError") + error.message : t("account.forgotSent");
});

document.querySelector("#recoverySubmit")?.addEventListener("click", async ()=>{
  const pass=document.querySelector("#recoveryPassword").value;
  const confirmPass=document.querySelector("#recoveryPasswordConfirm").value;
  const msg=document.querySelector("#recoveryMessage");
  if(pass.length<8){ msg.textContent=saleText("Le mot de passe doit contenir au moins 8 caractères.","Password must be at least 8 characters.","La contraseña debe tener al menos 8 caracteres."); return; }
  if(pass!==confirmPass){ msg.textContent=saleText("Les deux mots de passe ne correspondent pas.","Passwords do not match.","Las contraseñas no coinciden."); return; }
  const btn=document.querySelector("#recoverySubmit"); btn.disabled=true;
  const {error}=await db.auth.updateUser({password:pass});
  btn.disabled=false;
  msg.style.color=error?"#b42318":"#08794e";
  msg.textContent=error?friendlyError(error):saleText("Mot de passe modifié. Vous pouvez maintenant vous connecter.","Password changed. You can now sign in.","Contraseña modificada. Ya puedes iniciar sesión.");
  if(!error){
    setTimeout(()=>{ closeModal("passwordRecoveryModal"); openDashboard(); },700);
  }
});

async function loadProfile(){
  if(!currentUser){ currentProfile = null; return; }
  const {data} = await db.from("profiles").select("*").eq("id", currentUser.id).maybeSingle();
  currentProfile = data;
}
function refreshAccountButton(){
  const loginBtn = document.querySelector("#loginBtn");
  const signupBtn = document.querySelector("#signupBtn");
  const avatar = document.querySelector("#accountAvatar");
  if(currentUser){
    loginBtn.textContent = t("nav.myAccount");
    signupBtn.style.display = "none";
    avatar.style.display = "inline-flex";
    const photo = currentProfile?.profile_photo_url;
    if(photo){
      avatar.style.backgroundImage = `url('${photo}')`;
      avatar.textContent = "";
    }else{
      avatar.style.backgroundImage = "";
      const source = (currentProfile?.full_name || currentUser.email || "?").trim();
      avatar.textContent = source.split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase();
    }
  }else{
    loginBtn.textContent = t("nav.login");
    signupBtn.style.display = "";
    avatar.style.display = "none";
  }
  document.querySelector("#notifWrap").style.display = currentUser ? "block" : "none";
  if(currentUser) refreshNotifications(); else document.querySelector("#notifBadge").style.display = "none";
}
async function refreshNotifications(){
  if(!currentUser || !currentProfile) return;
  const items = [];
  try{
    const {count: unreadMsgCount} = await db.from("messages").select("id", {count:"exact", head:true}).is("read_at", null).neq("sender_id", currentUser.id).in("conversation_id",
      (await db.from("conversations").select("id").or(`client_id.eq.${currentUser.id},skipper_id.eq.${currentUser.id}`)).data?.map(c=>c.id) || []);
    if(unreadMsgCount) items.push({label: `${unreadMsgCount} ${t("notif.unreadMessages")}`, panel:"messages"});
  }catch(_e){}
  const role = currentProfile.role;
  if(role !== "admin"){
    const {data: quoted} = await db.from("missions").select("id",{count:"exact"}).eq("client_id", currentUser.id).eq("status","quoted");
    if(quoted?.length) items.push({label: `${quoted.length} ${t("notif.quotesReceived")}`, panel:"requests"});
    const {data: awaiting} = await db.from("missions").select("id",{count:"exact"}).eq("client_id", currentUser.id).eq("status","awaiting_validation");
    if(awaiting?.length) items.push({label: `${awaiting.length} ${t("notif.awaitingValidation")}`, panel:"requests"});
  }
  if(role === "client"){
    const {data: incoming} = await db.from("missions").select("id").eq("skipper_id",currentUser.id).eq("status","pending");
    if(incoming?.length) items.push({label:`${incoming.length} ${t("notif.newRequests")}`,panel:"owner-bookings"});
  }
  if(["skipper","provider"].includes(role)){
    const {data: pending} = await db.from("missions").select("id",{count:"exact"}).eq("status","pending").is("skipper_id", null).neq("client_id",currentUser.id);
    if(pending?.length) items.push({label: `${pending.length} ${t("notif.newRequests")}`, panel:"pro-requests"});
  }else if(role === "admin"){
    const {data: newRequests} = await db.from("missions").select("id").eq("status","pending");
    if(newRequests?.length) items.push({label: `${newRequests.length} ${t("notif.adminNewRequests")}`, panel:"missions"});
    const {data: pendingUsers} = await db.from("profiles").select("id",{count:"exact"}).eq("verified", false).in("role",["skipper","provider"]);
    if(pendingUsers?.length) items.push({label: `${pendingUsers.length} ${t("notif.pendingValidations")}`, panel:"validations"});
    const {data: refunds} = await db.from("missions").select("id",{count:"exact"}).eq("payment_status","refund_requested");
    if(refunds?.length) items.push({label: `${refunds.length} ${t("notif.refundRequests")}`, panel:"refunds"});
    const {data: disputes} = await db.from("missions").select("id",{count:"exact"}).eq("dispute_status","open");
    if(disputes?.length) items.push({label: `${disputes.length} ${t("notif.openDisputes")}`, panel:"disputes"});
  }
  const badge = document.querySelector("#notifBadge");
  const total = items.reduce((s,it)=>s + (Number(String(it.label).match(/^\d+/)?.[0]) || 1), 0);
  badge.textContent = total > 9 ? "9+" : String(total);
  badge.style.display = total > 0 ? "flex" : "none";
  const showPushCta = ("Notification" in window) && Notification.permission !== "granted";
  const pushCtaHtml = showPushCta ? `<button type="button" id="enablePushBtn" class="request-card" style="width:100%;text-align:left;cursor:pointer;display:block;margin-bottom:6px;background:var(--mist);font-weight:800">🔔 ${esc(t("push.enable"))}</button>` : "";
  document.querySelector("#notifPanel").innerHTML = pushCtaHtml + (items.length
    ? items.map(it=>`<button type="button" class="request-card" style="width:100%;text-align:left;cursor:pointer;display:block;margin-bottom:6px" data-notif-panel="${it.panel}">${esc(it.label)}</button>`).join("")
    : (showPushCta ? "" : `<div class="empty-note" style="padding:12px">${esc(t("notif.empty"))}</div>`));
  document.querySelector("#enablePushBtn")?.addEventListener("click", async (e)=>{
    e.stopPropagation();
    const ok = await enablePushNotifications();
    if(ok) alert(t("push.enabled"));
    await refreshNotifications();
  });
  document.querySelectorAll("[data-notif-panel]").forEach(btn=>btn.addEventListener("click", async ()=>{
    document.querySelector("#notifPanel").style.display = "none";
    const panel=btn.dataset.notifPanel;
    await openDashboard(panel);
    if(currentProfile?.role === "admin"){
      document.querySelectorAll(".dash-side button").forEach(b=>b.classList.toggle("active", b.dataset.panel===panel));
      await renderAdminPanel(panel);
    }
  }));
}
document.querySelector("#notifBtn").addEventListener("click", ()=>{
  const panel = document.querySelector("#notifPanel");
  panel.style.display = panel.style.display === "none" ? "block" : "none";
});
document.addEventListener("click", (e)=>{
  const wrap = document.querySelector("#notifWrap");
  if(wrap && !wrap.contains(e.target)) document.querySelector("#notifPanel").style.display = "none";
});
setInterval(()=>{ if(currentUser) refreshNotifications(); }, 45000);

const BOOKING_DRAFT_KEY = "skippernow-quick-request";
const BOOKING_DRAFT_MAX_AGE = 24 * 60 * 60 * 1000;
let bookingDraftMemory=null;
let bookingDraftFiles = {sessionId:null, files:[]};
let bookingPhotoPreviewUrls = [];
function readBookingDraft(){
  let draft=bookingDraftMemory;
  try{if(!draft)draft=JSON.parse(sessionStorage.getItem(BOOKING_DRAFT_KEY)||"null");}catch(_e){}
  if(!draft||typeof draft!=="object")return null;
  if(draft.savedAt&&Date.now()-draft.savedAt>BOOKING_DRAFT_MAX_AGE){bookingDraftMemory=null;try{sessionStorage.removeItem(BOOKING_DRAFT_KEY);}catch(_e){}return null;}
  if(draft.owner&&draft.owner!==currentUser?.id)return null;
  return draft;
}
function hasPendingBookingAuth(){const draft=readBookingDraft();return Boolean(draft && draft.awaitingAuth!==false);}
function refreshBookingDraftUI(){
  const bar=document.getElementById("snBookingDraftBar");
  if(bar) bar.hidden=!readBookingDraft();
}
function clearBookingFieldErrors(){
  document.querySelectorAll("#bookingModal .sn-booking-field-error").forEach(el=>el.remove());
  document.querySelectorAll("#bookingModal [aria-invalid=true]").forEach(el=>{el.removeAttribute("aria-invalid");el.removeAttribute("aria-describedby");});
}
function updateBookingAuthUI(){
  const guest=!currentUser;
  document.getElementById("bookingAuthNotice").hidden=!guest;
  document.getElementById("bookingSubmit").textContent=guest?saleText("Continuer vers mon compte","Continue to my account","Continuar a mi cuenta"):t("booking.submit");
}
function showBookingAccountContext(show){
  document.getElementById("snBookingAuthBanner").hidden=!show;
  document.getElementById("snBookingAuthBack").hidden=!show;
}
function makeBookingDraft(awaitingAuth=false){
  const duration=document.querySelector("#bookingDuration").value;
  return {formSessionId:bookingContext.formSessionId,targetId:bookingContext.targetId||null,name:bookingContext.name||"",activity:bookingContext.activity||activeActivity,subcategory:bookingContext.subcategory||"",targetRole:bookingContext.targetRole||"",port:document.querySelector("#bookingPort").value.trim(),date:document.querySelector("#bookingDate").value,duration,days:duration==="multi"?document.querySelector("#bookingDays").value:"",boatType:bookingContext.activity==="boat_rental"?"":document.querySelector("#bookingBoat").value.trim(),details:document.querySelector("#bookingDetails").value.trim(),photoCount:Math.min(4,document.querySelector("#bookingPhotos").files.length),savedAt:Date.now(),owner:currentUser?.id||null,awaitingAuth};
}
function saveBookingDraft(awaitingAuth=false){
  if(!bookingContext.formSessionId||bookingContext.sent)return false;
  const draft=makeBookingDraft(awaitingAuth);
  bookingDraftFiles={sessionId:draft.formSessionId,files:[...document.querySelector("#bookingPhotos").files].slice(0,4)};
  bookingDraftMemory=draft;
  try{sessionStorage.setItem(BOOKING_DRAFT_KEY,JSON.stringify(draft));}catch(_e){}
  refreshBookingDraftUI();return true;
}
function trackBookingAuthStage(stage, eventName="booking_progress"){
  const draft=readBookingDraft();
  if(!draft || !hasPendingBookingAuth() || !draft.formSessionId)return;
  try{window.skTrackEvent?.(eventName,{session_id:draft.formSessionId,stage,activity:draft.activity,subcategory:draft.subcategory||"",source:draft.targetId?"listing":"quick_request",port:draft.port,date:draft.date,duration:draft.duration,days:draft.days,boat_type:draft.boatType,target_id:draft.targetId||"",target_name:draft.name,has_target:Boolean(draft.targetId),has_photos:Boolean(draft.photoCount),photo_count:draft.photoCount||0});}catch(_e){}
}
function leaveBookingAuth(backToForm=false){
  if(!hasPendingBookingAuth())return;
  trackBookingAuthStage(backToForm===true?"auth_back_to_form":"closed_after_auth",backToForm===true?"booking_progress":"booking_abandoned");
  const draft=readBookingDraft();
  if(draft){draft.awaitingAuth=false;bookingDraftMemory=draft;try{sessionStorage.setItem(BOOKING_DRAFT_KEY,JSON.stringify(draft));}catch(_e){}}
  showBookingAccountContext(false);
  refreshBookingDraftUI();
}
function renderBookingPhotos(){
  bookingPhotoPreviewUrls.forEach(url=>URL.revokeObjectURL(url));bookingPhotoPreviewUrls=[];
  const preview=document.querySelector("#bookingPhotosPreview");
  preview.replaceChildren();
  [...document.querySelector("#bookingPhotos").files].slice(0,4).forEach(file=>{
    const url=URL.createObjectURL(file);bookingPhotoPreviewUrls.push(url);
    const img=document.createElement("img");img.src=url;img.loading="lazy";img.alt="";img.style.cssText="width:64px;height:64px;object-fit:cover;border-radius:10px";preview.append(img);
  });
}
function newBookingSessionId(){
  if(window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  return "form-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
}
function bookingFormSnapshot(stage){
  const duration = document.querySelector("#bookingDuration")?.value || "";
  const details = ["submitted","created"].includes(stage) ? sanitizeContactInfo(document.querySelector("#bookingDetails")?.value.trim() || "") : "";
  const files = document.querySelector("#bookingPhotos")?.files;
  return {
    session_id: bookingContext.formSessionId || "",
    stage: stage || "",
    activity: bookingContext.activity || activeActivity,
    subcategory: bookingContext.subcategory || "",
    source: bookingContext.targetId ? "listing" : "quick_request",
    port: document.querySelector("#bookingPort")?.value.trim() || "",
    date: document.querySelector("#bookingDate")?.value || "",
    duration,
    days: duration === "multi" ? (document.querySelector("#bookingDays")?.value || "") : "",
    boat_type: bookingContext.activity === "boat_rental" ? (bookingContext.name || "") : (document.querySelector("#bookingBoat")?.value.trim() || ""),
    details,
    target_id: bookingContext.targetId || "",
    target_name: bookingContext.name || "",
    has_target: Boolean(bookingContext.targetId),
    has_photos: Boolean(files?.length),
    photo_count: files?.length || 0
  };
}
function trackBookingEvent(eventName, metadata){
  try{
    if(typeof window.skTrackEvent === "function"){
      const detail = eventName.startsWith("booking_") ? bookingFormSnapshot(metadata?.stage || eventName.replace("booking_","")) : {};
      window.skTrackEvent(eventName, {...detail, ...(metadata || {}), session_id: bookingContext.formSessionId || metadata?.session_id || ""});
    }
  }catch(_e){}
}
let bookingProgressTimer = null;
function queueBookingProgress(stage){
  if(!bookingContext.formSessionId || bookingContext.sent) return;
  bookingContext.lastStage = stage;
  saveBookingDraft();
  clearTimeout(bookingProgressTimer);
  bookingProgressTimer = setTimeout(()=>trackBookingEvent("booking_progress", {stage}), 450);
}
function updateBookingDaysVisibility(){
  const durationValue = document.querySelector("#bookingDuration").value;
  document.querySelector("#bookingDaysField").style.display = durationValue === "multi" ? "block" : "none";
}
document.querySelector("#bookingDuration").addEventListener("change", updateBookingDaysVisibility);
function clearBookingDraft(){
  try{ sessionStorage.removeItem(BOOKING_DRAFT_KEY); }catch(_e){}
  bookingDraftMemory=null;
  bookingDraftFiles={sessionId:null,files:[]};
  refreshBookingDraftUI();
  showBookingAccountContext(false);
}
window.openBookingFor = function(targetId, name, homePort, activity, subcategory, targetRole, draft=null){
  if(currentUser && targetId && String(targetId) === String(currentUser.id)){
    alert(t("boatDetail.ownListing"));
    return;
  }
  if(!draft){
    const previous=readBookingDraft();
    if(previous && (previous.targetId||null)===(targetId||null) && previous.activity===activity && (previous.subcategory||"")===(subcategory||"") && (!homePort || String(previous.port||"").toLowerCase()===String(homePort).trim().toLowerCase())){
      draft=previous;
    }
  }
  clearTimeout(bookingProgressTimer);
  bookingContext = {targetId, name, homePort, activity, subcategory, targetRole, formSessionId:draft?.formSessionId||newBookingSessionId(), sent:false, abandonTracked:false, lastStage:draft?.formSessionId?"resumed":"opened"};
  document.querySelector("#bookingTargetName").textContent = name || t("booking.defaultTarget");
  document.querySelector("#bookingSummaryPrice").textContent = t("booking.priceTbd");
  const bookingPort = document.querySelector("#bookingPort");
  const bookingDate = document.querySelector("#bookingDate");
  const bookingDuration = document.querySelector("#bookingDuration");
  bookingPort.value = homePort || portInput.value || "";
  bookingDate.min = dateInput.min || localDateStr();
  bookingDate.value = dateInput.value || bookingDate.min;
  bookingDuration.value = document.querySelector("#durationInput").value || "day";
  document.querySelector("#bookingDays").value = "2";
  updateBookingDaysVisibility();
  document.querySelector("#bookingForm").style.display = "block";
  document.querySelector("#bookingSuccess").style.display = "none";
  document.querySelector("#bookingMessage").textContent = "";
  document.querySelector("#bookingSubmit").disabled = false;
  document.querySelector("#bookingMessage").style.color="";
  clearBookingFieldErrors();
  updateBookingAuthUI();
  const isBoatRental = activity === "boat_rental";
  const isSupply = activity === "provisioning";
  document.querySelector("#bookingBoatField").style.display = isBoatRental ? "none" : "block";
  const detailsLabel = document.querySelector("#bookingDetailsLabel");
  const detailsInput = document.querySelector("#bookingDetails");
  const subDef = subcategory && (PROVIDER_SUBCATEGORIES[activity]||[]).find(s=>s.key===subcategory);
  const subLabel = subDef ? t(subDef.labelKey) : "";
  if(isSupply){
    detailsLabel.textContent = subDef ? `${activityLabel(activity)} – ${subLabel}` : t("booking.detailsLabel");
    detailsInput.placeholder = t("booking.provisioningPlaceholder", {sub: subLabel || t("sub.provisioning.custom")});
  }else{
    detailsLabel.textContent = isBoatRental ? saleText("PRÉCISEZ VOTRE DEMANDE","DESCRIBE YOUR REQUEST","DESCRIBE TU SOLICITUD") : t("booking.detailsLabel");
    detailsInput.placeholder = isBoatRental ? t("booking.rentalDetailsPlaceholder") : t("booking.detailsPlaceholder");
  }
  detailsInput.value = "";
  document.querySelector("#bookingBoat").value = "";
  document.querySelector("#bookingPhotos").value = "";
  document.querySelector("#bookingOptional").open=false;
  if(draft){
    bookingPort.value=draft.port||"";
    if(draft.date) bookingDate.value=draft.date;
    if(draft.duration)bookingDuration.value=draft.duration;
    updateBookingDaysVisibility();
    if(draft.days)document.querySelector("#bookingDays").value=draft.days;
    document.querySelector("#bookingBoat").value=draft.boatType||"";
    detailsInput.value=draft.details||"";
    if(draft.boatType)document.querySelector("#bookingOptional").open=true;
    if(bookingDraftFiles.sessionId===draft.formSessionId && bookingDraftFiles.files.length){
      try{const files=new DataTransfer();bookingDraftFiles.files.forEach(file=>files.items.add(file));document.querySelector("#bookingPhotos").files=files.files;document.querySelector("#bookingOptional").open=true;}catch(_e){}
    }
    if(draft.photoCount && !document.querySelector("#bookingPhotos").files.length){
      document.querySelector("#bookingOptional").open=true;
      document.querySelector("#bookingMessage").textContent=saleText("Merci de sélectionner à nouveau vos photos.","Please select your photos again.","Selecciona de nuevo tus fotos.");
    }
  }
  renderBookingPhotos();
  openModal("bookingModal");
  // Open-service requests return to the two choices instead of closing the journey.
  const modal = document.querySelector("#bookingModal");
  let returnBtn = modal?.querySelector("[data-sn-return-choice]");
  if(!returnBtn && modal){
    returnBtn=document.createElement("button");
    returnBtn.type="button";
    returnBtn.dataset.snReturnChoice="1";
    returnBtn.textContent=saleText("Retour aux deux options","Back to both options","Volver a las dos opciones");
    returnBtn.style.cssText="display:block;margin:0 0 14px;padding:10px 14px;border:1px solid #cadad9;border-radius:10px;background:#fff;color:#123b4a;font-weight:700;cursor:pointer";
    const heading=modal.querySelector("#bookingTargetName");
    (heading?.parentElement||modal.firstElementChild||modal).prepend(returnBtn);
  }
  if(returnBtn){
    const openService=!targetId && activity && activity!=="skipper" && activity!=="boat_rental";
    returnBtn.style.display=openService?"block":"none";
    returnBtn.onclick=()=>{
      const chosenPort=document.querySelector("#bookingPort").value.trim();
      const chosenDate=document.querySelector("#bookingDate").value;
      const chosenDuration=document.querySelector("#bookingDuration").value;
      portInput.value=chosenPort;
      if(chosenDate) dateInput.value=chosenDate;
      document.querySelector("#durationInput").value=chosenDuration;
      trackBookingAbandonment();
      closeModal("bookingModal");
      if(typeof window.snServiceChoiceBack==="function") window.snServiceChoiceBack(activity);
      else location.href="/?activity=service&source=home_choice";
    };
  }
  trackBookingEvent(draft?.formSessionId?"booking_progress":"booking_opened", {
    stage:draft?.formSessionId?"resumed":"opened",activity: activity || activeActivity,
    has_target: Boolean(targetId),source: targetId ? "listing" : "quick_request"
  });
  saveBookingDraft();
};
// Reprend un brouillon de demande (barre "demande rapide" OU formulaire de
// réservation complet interrompu par une connexion/inscription) et
// rouvre automatiquement le bon formulaire, pré-rempli.
function applyBookingDraftAndOpen(draft){
  if(draft.port) portInput.value = draft.port;
  if(draft.date) dateInput.value = draft.date;
  if(draft.duration) document.querySelector("#durationInput").value = draft.duration;
  const validActivities = ["skipper","cleaning","dock_service","shipyard","day_sailor","provisioning","boat_rental","boat_rental_pro","excursion"];
  const restoredActivity = validActivities.includes(draft.activity) ? draft.activity : "skipper";
  if(TAB_CONFIG[restoredActivity]) activeActivity=restoredActivity;
  const targetId = draft.targetId || null;
  const name = draft.name || (targetId ? t("booking.defaultTarget") : t("quickRequest.openTitle"));
  showBookingAccountContext(false);
  window.openBookingFor(targetId,name,draft.port||portInput.value,restoredActivity,draft.subcategory||"",draft.targetRole||"",draft);
}
function resumeBookingDraft(){
  const draft=readBookingDraft();
  if(draft)applyBookingDraftAndOpen(draft);
}
function openQuickRequest(){
  window.openBookingFor(null,t("quickRequest.openTitle"),portInput.value.trim(),activeActivity,"",activeActivity==="skipper"?"skipper":"provider");
}
document.getElementById("snResumeBookingBtn").addEventListener("click",resumeBookingDraft);
document.getElementById("snDiscardBookingBtn").addEventListener("click",clearBookingDraft);
document.getElementById("snBookingAuthBack").addEventListener("click",()=>{
  leaveBookingAuth(true);closeModal("accountModal");resumeBookingDraft();
});
document.querySelector("#accountModal [data-close='accountModal']")?.addEventListener("click",leaveBookingAuth,{capture:true});
document.querySelector("#accountModal")?.addEventListener("click",e=>{if(e.target===e.currentTarget)leaveBookingAuth();},{capture:true});
window.addEventListener("pagehide",()=>{
  if(document.querySelector("#accountModal")?.classList.contains("open")&&hasPendingBookingAuth())trackBookingAuthStage("left_during_auth","booking_abandoned");
});
document.getElementById("languageSelect")?.addEventListener("change",()=>{if(document.querySelector("#bookingModal")?.classList.contains("open"))updateBookingAuthUI();});
document.querySelector("#bookingPhotos").addEventListener("change",()=>{
  renderBookingPhotos();queueBookingProgress("photos");
});
refreshBookingDraftUI();
["bookingPort","bookingDate","bookingDuration","bookingDays","bookingBoat","bookingDetails"].forEach(id=>{
  const field = document.querySelector("#"+id);
  if(!field) return;
  const stage = ({bookingPort:"port",bookingDate:"date",bookingDuration:"duration",bookingDays:"days",bookingBoat:"boat_type",bookingDetails:"details"})[id];
  const changed=()=>{field.removeAttribute("aria-invalid");field.removeAttribute("aria-describedby");document.getElementById("sn-error-"+id)?.remove();queueBookingProgress(stage);};
  field.addEventListener(["bookingPort","bookingBoat","bookingDetails","bookingDays"].includes(id)?"input":"change",changed);
});
function trackBookingAbandonment(){
  const modal = document.querySelector("#bookingModal");
  if(!modal?.classList.contains("open") || !bookingContext.formSessionId || bookingContext.sent || bookingContext.abandonTracked) return;
  bookingContext.abandonTracked = true;
  saveBookingDraft();
  clearTimeout(bookingProgressTimer);
  trackBookingEvent("booking_abandoned", {stage:"closed_after_"+(bookingContext.lastStage||"opened")});
}
document.querySelector("#bookingModal [data-close='bookingModal']")?.addEventListener("click", trackBookingAbandonment, {capture:true});
document.querySelector("#bookingModal")?.addEventListener("click", e=>{ if(e.target === e.currentTarget) trackBookingAbandonment(); }, {capture:true});
window.addEventListener("pagehide", trackBookingAbandonment);
document.querySelector("#bookingSubmit").addEventListener("click", async ()=>{
  const msg = document.querySelector("#bookingMessage");
  const submitBtn = document.querySelector("#bookingSubmit");
  if(submitBtn.disabled) return; // évite un double envoi (double-clic pendant le chargement)
  clearTimeout(bookingProgressTimer);
  const isBoatRental = bookingContext.activity === "boat_rental";
  const boatType = isBoatRental ? (bookingContext.name || "") : document.querySelector("#bookingBoat").value.trim();
  const requestedPort = document.querySelector("#bookingPort").value.trim();
  const requestedDate = document.querySelector("#bookingDate").value;
  const details = sanitizeContactInfo(document.querySelector("#bookingDetails").value.trim());
  const durationValue = document.querySelector("#bookingDuration").value;
  const invalid=(field,message,stage)=>{
    clearBookingFieldErrors();
    msg.style.color="#b42318";msg.textContent=message;
    bookingContext.lastStage=stage;saveBookingDraft();
    trackBookingEvent("booking_progress",{stage});
    const el=field&&document.getElementById(field);
    if(el){
      const error=document.createElement("p");error.id="sn-error-"+field;error.className="sn-booking-field-error";error.setAttribute("role","alert");error.textContent=message;
      el.parentElement.append(error);el.setAttribute("aria-invalid","true");el.setAttribute("aria-describedby",error.id);msg.textContent="";
      el.focus();el.scrollIntoView({block:"center",behavior:"smooth"});
    }
  };
  if(!requestedPort){invalid("bookingPort",t("booking.needPort"),"validation_port");return;}
  if(!requestedDate){invalid("bookingDate",t("booking.needDate"),"validation_date");return;}
  if(requestedDate < localDateStr()){invalid("bookingDate",t("booking.needFutureDate"),"validation_future_date");return;}
  if(!details){invalid("bookingDetails",t("booking.needDetails"),"validation_details");return;}
  let days=1;
  if(durationValue==="multi"){
    days=Math.round(Number(document.querySelector("#bookingDays").value));
    if(!Number.isFinite(days)||days<2){invalid("bookingDays",t("booking.needDays"),"validation_days");return;}
  }
  if(!currentUser){
    if(!saveBookingDraft(true)){msg.textContent=saleText("Le brouillon n’a pas pu être enregistré dans cet onglet. Réessayez après avoir autorisé le stockage du navigateur.","The draft could not be saved in this tab. Try again after allowing browser storage.","No se pudo guardar el borrador en esta pestaña. Permite el almacenamiento del navegador e inténtalo de nuevo.");return;}
    bookingContext.lastStage="auth_required";
    trackBookingEvent("booking_login_required",{stage:"auth_required",activity:bookingContext.activity||activeActivity,has_target:Boolean(bookingContext.targetId)});
    closeModal("bookingModal");
    openAccountModal("create","client");
    showBookingAccountContext(true);
    return;
  }
  if(!currentProfile||currentProfile.suspended||!["client","admin","provider","skipper"].includes(currentProfile.role)){invalid(null,t("booking.needClient"),"validation_account");return;}
  if(bookingContext.targetId&&String(bookingContext.targetId)===String(currentUser.id)){invalid(null,saleText("Vous ne pouvez pas réserver votre propre annonce.","You cannot book your own listing.","No puedes reservar tu propio anuncio."),"validation_own_listing");return;}
  clearBookingFieldErrors();
  saveBookingDraft();
  bookingContext.lastStage="submitted";
  msg.style.color = "";
  msg.textContent = t("booking.sending");
  submitBtn.disabled = true;
  trackBookingEvent("booking_submitted", {
    activity: bookingContext.activity || activeActivity,
    duration: durationValue,
    has_target: Boolean(bookingContext.targetId),
    has_photos: document.querySelector("#bookingPhotos").files.length > 0
  });

  const start = new Date(requestedDate + "T09:00:00");
  // Demi-journée = 4h, journée = 8h, plusieurs jours = nombre de jours x 24h.
  const hours = durationValue === "half" ? 4 : durationValue === "day" ? 8 : days*24;
  const end = new Date(start.getTime() + hours*3600000);

  try{
    const photoFiles = [...document.querySelector("#bookingPhotos").files].slice(0,4);
    const photoUrls = [];
    for(const file of photoFiles){
      const path = `${currentUser.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g,"_")}`;
      const {error: uploadError} = await db.storage.from("mission-photos").upload(path, file);
      if(uploadError){
        bookingContext.lastStage="photo_upload";trackBookingEvent("booking_failed", {stage:"photo_upload"});
        msg.style.color = "#b42318"; msg.textContent = friendlyError(uploadError); submitBtn.disabled = false; return;
      }
      const {data: pub} = db.storage.from("mission-photos").getPublicUrl(path);
      photoUrls.push(pub.publicUrl);
    }

    // Open cleaning requests are marketplace listings, not assigned missions.
    // Direct requests continue through the existing mission/payment workflow.
    if(!bookingContext.targetId && (bookingContext.activity || activeActivity) === "cleaning"){
      const {data: openRequest,error: openError} = await db.from("provider_requests").insert({
        client_id: currentUser.id,
        provider_id: null,
        activity: "cleaning",
        port: requestedPort,
        boat_name: boatType || "Bateau",
        task_description: details,
        desired_date: requestedDate || null,
        photo_urls: photoUrls,
        status: "open"
      }).select("id").single();
      if(openError){trackBookingEvent("booking_failed",{stage:"open_request_insert"});bookingContext.lastStage="open_request_insert";msg.style.color="#b42318";msg.textContent=friendlyError(openError);submitBtn.disabled=false;return;}
      trackBookingEvent("booking_created",{activity:"cleaning",source:"open_request",request_id:openRequest.id});
      bookingContext.sent=true;clearBookingDraft();
      document.querySelector("#bookingForm").style.display="none";
      document.querySelector("#bookingSuccess").style.display="block";
      return;
    }
    const missionPayload = {
      client_id: currentUser.id,
      port: requestedPort,
      boat_type: boatType,
      description: details,
      photo_urls: photoUrls.length ? photoUrls : null,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      amount_cents: 0,
      urgent_fee_cents: 0,
      platform_fee_cents: 0,
      status: "pending",
      payment_status: "unpaid"
    };
    if(bookingContext.targetId){
      if(bookingContext.targetRole === "provider") missionPayload.provider_id = bookingContext.targetId;
      else missionPayload.skipper_id = bookingContext.targetId;
    }
    const {data: createdMission, error} = await db.from("missions").insert(missionPayload).select("id").single();
    if(error){
      bookingContext.lastStage="mission_insert";trackBookingEvent("booking_failed", {stage:"mission_insert"});
      msg.style.color = "#b42318"; msg.textContent = friendlyError(error); submitBtn.disabled = false; return;
    }
    trackBookingEvent("booking_created", {
      activity: bookingContext.activity || activeActivity,
      duration: durationValue,
      has_target: Boolean(bookingContext.targetId),
      mission_id: createdMission.id
    });
    bookingContext.sent = true;
    clearBookingDraft();
    document.querySelector("#bookingForm").style.display = "none";
    document.querySelector("#bookingSuccess").style.display = "block";
  }catch(err){
    // Le bouton est réactivé en cas d'erreur (réseau, etc.) pour permettre un nouvel essai.
    bookingContext.lastStage="unexpected";trackBookingEvent("booking_failed", {stage:"unexpected"});
    msg.style.color = "#b42318";
    msg.textContent = friendlyError(err);
    submitBtn.disabled = false;
  }
});
document.querySelector("#bookingSuccessDone").addEventListener("click", ()=>{ closeModal("bookingModal"); openDashboard("requests"); });

let paymentOpenVersion=0;
let paymentConfirmedIntent=null;
async function paymentCall(name,body){
  const {data:{session}}=await db.auth.getSession();
  if(!session) throw new Error(t("payment.session"));
  const res=await fetch(SUPABASE_URL+"/functions/v1/"+name,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token,apikey:SUPABASE_KEY},body:JSON.stringify(body)});
  const json=await res.json();
  if(!res.ok) throw new Error(json.error||t("payment.unavailable"));
  return json;
}
window.openPaymentFor = async function(missionId, amountCents){
  const version=++paymentOpenVersion;
  currentPaymentMissionId=missionId;paymentConfirmedIntent=null;paymentElementsInstance=null;
  closeModal("dashboardModal");
  document.querySelector("#paymentAmount").textContent=money(amountCents);
  document.querySelector("#paymentMessage").textContent="";
  document.querySelector("#paymentElementWrap").innerHTML=`<div class="empty-note">${esc(t("dash.loading"))}</div>`;
  const submit=document.querySelector("#paymentSubmit");
  submit.style.display="none";submit.disabled=false;submit.textContent=t("payment.pay");
  openModal("paymentModal");
  try{
    await loadStripeClient();
    const json=await paymentCall("smooth-function",{missionId});
    if(version!==paymentOpenVersion) return;
    if(json.paid){closeModal("paymentModal");await openDashboard("requests");return;}
    if(json.processing){document.querySelector("#paymentElementWrap").textContent=t("payment.processing");return;}
    document.querySelector("#paymentAmount").textContent=moneyC(json.amount,json.currency);
    document.querySelector("#paymentElementWrap").innerHTML="";
    paymentElementsInstance=stripeClient.elements({clientSecret:json.client_secret});
    paymentElementsInstance.create("payment").mount("#paymentElementWrap");
    submit.style.display="block";
  }catch(err){document.querySelector("#paymentElementWrap").textContent=friendlyError(err);}
};
document.querySelector("#paymentSubmit").addEventListener("click",async ()=>{
  const msg=document.querySelector("#paymentMessage"), btn=document.querySelector("#paymentSubmit");
  if(btn.disabled || !paymentElementsInstance) return;
  btn.disabled=true;msg.textContent="";
  try{
    if(!paymentConfirmedIntent){
      const returnUrl=new URL(location.origin+"/");returnUrl.searchParams.set("payment_mission",currentPaymentMissionId);
      const {error,paymentIntent}=await stripeClient.confirmPayment({elements:paymentElementsInstance,confirmParams:{return_url:returnUrl.href},redirect:"if_required"});
      if(error) throw error;
      if(!paymentIntent) throw new Error(t("payment.processing"));
      paymentConfirmedIntent=paymentIntent.id;
    }
    btn.textContent=t("payment.check");
    const result=await paymentCall("clever-processor",{missionId:currentPaymentMissionId,paymentIntentId:paymentConfirmedIntent});
    if(!result.ok){msg.textContent=t("payment.processing");return;}
    closeModal("paymentModal");await openDashboard("requests");
  }catch(err){msg.textContent=friendlyError(err);}
  finally{btn.disabled=false;}
});
async function resumePaymentReturn(){
  const params=new URLSearchParams(location.search), missionId=params.get("payment_mission");
  if(!missionId) return false;
  const intentId=params.get("payment_intent"), clean=new URL(location.href);
  ["payment_intent","payment_intent_client_secret","redirect_status"].forEach(k=>clean.searchParams.delete(k));
  history.replaceState(null,"",clean.pathname+clean.search+clean.hash);
  if(!currentUser){openAccountModal("login");return true;}
  closeModal("accountModal");openModal("paymentModal");
  document.querySelector("#paymentSubmit").style.display="none";
  document.querySelector("#paymentElementWrap").textContent=t("dash.loading");
  try{
    const result=await paymentCall("clever-processor",{missionId,paymentIntentId:intentId});
    document.querySelector("#paymentElementWrap").textContent=t(result.ok?"payment.confirmed":"payment.processing");
    if(result.ok){clean.searchParams.delete("payment_mission");history.replaceState(null,"",clean.pathname+clean.search+clean.hash);closeModal("paymentModal");await openDashboard();}
  }catch(err){document.querySelector("#paymentElementWrap").textContent=friendlyError(err);}
  return true;
}

async function openDashboard(initialPanel){
  if(!currentUser){ openAccountModal("login"); return; }
  if(!currentProfile) await loadProfile();
  if(!currentProfile){ alert(t("account.signupSuccess")); return; }

  const role = currentProfile.role;
  const roleEyebrow = role==="admin" ? "dash.adminEyebrow" : ["skipper","provider"].includes(role) ? "dash.proEyebrow" : "dash.clientEyebrow";
  const roleTitle = role==="admin" ? "dash.adminTitle" : ["skipper","provider"].includes(role) ? "dash.proTitle" : "dash.clientTitle";
  document.querySelector("#dashRole").textContent = role==="admin"?saleText("ADMINISTRATION","ADMINISTRATION","ADMINISTRACIÓN"):t(roleEyebrow);
  document.querySelector("#dashTitle").textContent = "SkipperNow";
  snUpdateWorkspaceHeading(role==="admin"?"overview":initialPanel);

  const modal=document.getElementById("dashboardModal"),top=document.getElementById("dashLogoutTop");
  modal.classList.toggle("sn-admin-mode",role==="admin");modal.classList.toggle("sn-pro-mode",["provider","skipper"].includes(role));top.hidden=false;
  if(role==="admin"){
    const panel=typeof initialPanel==="string"?initialPanel:(modal.classList.contains("open")?modal.querySelector(".dash-side button.active")?.dataset.panel:"overview");
    document.getElementById("dashboardBody").innerHTML='<div class="empty-note" role="status">'+esc(t("dash.loading"))+'</div>';
    openModal("dashboardModal");await renderAdminDashboard(panel);
  }else{await renderUnifiedDashboard(typeof initialPanel === "string" ? initialPanel : (["provider","skipper"].includes(role)&&currentProfile.provider_activity!=="boat_rental_pro"&&!currentProfile.suspended?"provider-center":"activities"));openModal("dashboardModal");}
}

const NAV_ICONS = {
  alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>',
  market:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3v18h18M8 16v-5m5 5V7m5 9V4"/></svg>',
  commercial:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3"/><path d="M3 20v-3a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v3M16 5a3 3 0 0 1 0 6m2 2a4 4 0 0 1 3 4v3"/></svg>',
  rentalFinance:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v17M4 13h16l-3 5H7l-3-5M8 10l4-7 4 7M3 21h18"/></svg>',
  ceo:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18M7 15l4-4 4 2 5-7M15 6h5v5"/></svg>',
  overview:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 19h16M8 19V9m4 10V5m4 14v-7"/></svg>',
  missions:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v5m0 13v-5M4.2 6.2l3.5 3.5m8.6 8.6l3.5 3.5M2 12h5m10 0h5M4.2 17.8l3.5-3.5m8.6-8.6l3.5-3.5"/></svg>',
  messages:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></svg>',
  payments:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>',
  payouts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  refunds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  disputes:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
  commissions:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5L5 19M6.5 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM17.5 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5z"/></svg>',
  users:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>',
  boats:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20a3 3 0 003 1.5 3 3 0 003-1.5 3 3 0 003 1.5 3 3 0 003-1.5 3 3 0 003 1.5 3 3 0 003-1.5M4 18l-1-6h18l-2 6M6 12V6h9l3 6"/></svg>',
  requests:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>',
  forms:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  support:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  profile:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  content:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>',
  hero:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  destinations:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6v16l7-4 8 4 7-4V2l-7 4-8-4-7 4z"/><path d="M8 2v16M16 6v16"/></svg>',
  activities:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h5l2-8 4 16 2-8h7"/></svg>',
  excursions:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>'
};
function dashboardAccountHtml(p){
  if(!p) return "";
  if(p.role==="admin"){const name=p.full_name||currentUser?.email||"SkipperNow";return `<div class="sn-admin-identity"><span class="sn-admin-identity-avatar" aria-hidden="true">${esc(name.slice(0,1).toUpperCase())}</span><div><strong title="${esc(name)}">${esc(name)}</strong><small>${esc(saleText("Administrateur","Administrator","Administrador"))}</small></div></div>`;}
  const copy = ({fr:{current:"Compte connecté",client:"Client",skipper:"Skipper",sailor:"Marin à la journée",provider:"Prestataire",owner:"Propriétaire",admin:"Administrateur",verified:"Profil vérifié",pending:"À valider",suspended:"Profil suspendu",available:"Disponible",unavailable:"Indisponible",progress:"Présentation du profil",hint:"Ce pourcentage décrit les informations renseignées, pas la validation du compte."},en:{current:"Signed-in account",client:"Client",skipper:"Skipper",sailor:"Day sailor",provider:"Service provider",owner:"Boat owner",admin:"Administrator",verified:"Verified profile",pending:"Awaiting verification",suspended:"Suspended profile",available:"Available",unavailable:"Unavailable",progress:"Profile details",hint:"This percentage reflects completed information, not account verification."},es:{current:"Cuenta conectada",client:"Cliente",skipper:"Patrón",sailor:"Marinero por día",provider:"Prestador",owner:"Propietario",admin:"Administrador",verified:"Perfil verificado",pending:"Pendiente de validación",suspended:"Perfil suspendido",available:"Disponible",unavailable:"No disponible",progress:"Información del perfil",hint:"Este porcentaje refleja la información completada, no la validación de la cuenta."}})[currentLang] || null;
  const c = copy || {current:t("dash.navProfile"),client:t("account.roleClient"),skipper:t("account.roleSkipper"),provider:t("account.roleProvider")};
  const professional = ["skipper","provider"].includes(p.role);
  const role = p.role === "skipper" || (p.role === "provider" && p.provider_activity === "skipper") ? c.skipper : p.role === "provider" && p.provider_activity === "day_sailor" ? c.sailor : c[p.role] || p.role;
  const activity = p.role === "provider" && !["skipper","day_sailor"].includes(p.provider_activity) && p.provider_activity ? activityLabel(p.provider_activity) : "";
  const name = p.full_name || currentUser?.email || role;
  const completion = profileCompletionPercent(p);
  const status = p.suspended ? c.suspended : p.verified ? c.verified : c.pending;
  const photo = /^https?:\/\//i.test(p.profile_photo_url||"") ? p.profile_photo_url : "";
  return `<section class="dash-account" aria-label="${esc(c.current)}">
    <div class="dash-identity">${photo ? `<img class="dash-avatar" src="${esc(photo)}" alt="">` : `<div class="dash-avatar" aria-hidden="true">${esc(name.slice(0,1).toUpperCase())}</div>`}
      <div class="dash-identity-text"><small>${esc(c.current)}</small><h3>${esc(name)}</h3><div class="dash-account-email">${esc(currentUser?.email || p.contact_email || "")}</div>
        <div class="dash-account-tags"><span>${esc(p.role==="admin"?role:saleText("Compte SkipperNow","SkipperNow account","Cuenta SkipperNow"))}</span>${p.role!=="admin"&&snUnifiedState?.id===currentUser?.id&&snUnifiedState.rental?`<span>${esc(saleText("Gestion de flotte","Fleet management","Gestión de flota"))}</span>`:""}${professional?`<span>${esc(role)}</span>`:""}${activity ? `<span>${esc(activity)}</span>` : ""}${professional ? `<span class="${p.suspended ? "is-suspended" : p.verified ? "is-ok" : "is-pending"}">${esc(status)}</span>${!p.suspended && p.verified ? `<span>${esc(p.available ? c.available : c.unavailable)}</span>` : ""}` : ""}</div>
        ${p.home_port ? `<div class="dash-account-email" style="margin-top:8px">${esc(p.home_port)}</div>` : ""}
      </div></div>
    ${completion !== null ? `<div class="dash-account-progress"><strong>${esc(c.progress)} · ${completion}%</strong><progress max="100" value="${completion}" aria-label="${esc(c.progress)}"></progress><p>${esc(c.hint)}</p></div>` : ""}
  </section>`;
}
function snWorkspaceName(p,metadata,state,panel){
  const clean=v=>typeof v==="string"?v.trim().slice(0,200):"";
  if(p?.role==="admin")return "";
  if(panel==="agency"&&clean(state?.agencyName))return clean(state.agencyName);
  return clean(metadata?.sn_business_name)||clean(state?.legalName)||clean(p?.full_name)||saleText("Mon espace","My workspace","Mi espacio");
}
function snUpdateWorkspaceHeading(panel){
  const p=currentProfile;if(!p)return;
  const nameEl=document.getElementById("snWorkspaceName"),typeEl=document.getElementById("snWorkspaceType");if(!nameEl||!typeEl)return;
  const state=typeof snUnifiedState!=="undefined"&&snUnifiedState?.id===currentUser?.id?snUnifiedState:null;
  const l=saleText,admin=p.role==="admin";
  const fleet=panel==="boats"||String(panel||"").startsWith("owner-")||(!state?.professional&&state?.rental&&["activities","profile"].includes(panel));
  const type=panel==="agency"?l("ESPACE AGENCE","AGENCY WORKSPACE","ESPACIO AGENCIA"):fleet?l("ESPACE PROPRIÉTAIRE","OWNER WORKSPACE","ESPACIO PROPIETARIO"):p.role==="skipper"||p.provider_activity==="skipper"?l("ESPACE SKIPPER","SKIPPER WORKSPACE","ESPACIO PATRÓN"):p.role==="provider"?l("ESPACE PRESTATAIRE","SERVICE PROVIDER WORKSPACE","ESPACIO PRESTADOR"):l("ESPACE CLIENT","CLIENT WORKSPACE","ESPACIO CLIENTE");
  const name=admin?l("ADMINISTRATION","ADMINISTRATION","ADMINISTRACIÓN"):snWorkspaceName(p,currentUser?.user_metadata,state,panel);
  typeEl.hidden=admin;typeEl.textContent=admin?"":type;nameEl.textContent=name;nameEl.title=name;
  document.getElementById("dashboardModal")?.classList.toggle("sn-named-workspace",!admin);
}
function snSetAgencyHeading(context,owner){if(currentUser?.id!==owner||snUnifiedState?.id!==owner||!document.querySelector('.dash-side [data-panel="agency"].active'))return;snUnifiedState.agencyName=context?.name||"";snUpdateWorkspaceHeading("agency");}
function refreshDashboardIdentity(panel){
  snUpdateWorkspaceHeading(panel);
  const identity = document.querySelector("#dashAccountIdentity");
  if(identity) identity.innerHTML = dashboardAccountHtml(currentProfile);
  const nav = [...document.querySelectorAll(".dash-side [data-panel]")].find(btn=>btn.dataset.panel === panel);
  const heading = document.querySelector("#dashPanelHeading");
  if(nav && heading) heading.textContent = nav.textContent.trim();
}
function dashShell(navItems, activePanel){
  const admin=currentProfile?.role==="admin";
  const unified=!admin&&navItems.some(n=>n.id==="activities");
  let lastGroup = null, rows = "";
  navItems.forEach(n=>{
    if(n.group && n.group !== lastGroup){ rows += `<div class="dash-side-group">${esc(n.group)}</div>`; lastGroup = n.group; }
    rows += `<button class="${n.id===activePanel?"active":""}" data-panel="${n.id}"${n.id===activePanel?' aria-current="page"':""}>${NAV_ICONS[n.id]||(admin?(NAV_ICONS[({traffic:"market",directRequests:"requests","business-reviews":"support",nucReviews:"support"})[n.id]]||NAV_ICONS.overview):unified?snAccountIcon(({activities:"home",agency:"briefcase","owner-bookings":"calendar","owner-availability":"calendar","owner-calendar":"calendar","owner-revenue":"wallet","pro-requests":"briefcase",availability:"calendar",myLink:"link",nucDocs:"file"})[n.id]||"arrow"):"")}<span>${esc(n.label)}</span></button>`;
  });
  return `${admin?"":`<div id="dashAccountIdentity">${dashboardAccountHtml(currentProfile)}</div>`}<div class="dash-shell${admin?" sn-admin-shell":unified?" sn-unified-shell":""}">
    ${admin||unified?`<button type="button" class="sn-mobile-menu" aria-expanded="false" aria-controls="sn-account-nav">${snAccountIcon("menu")}<span>${esc(admin?snLabel("Menu administrateur","Admin menu","Menú administrador"):snLabel("Menu de mon espace","Account menu","Menú de mi cuenta"))}</span>${snAccountIcon("chevron")}</button>`:""}
    <aside class="dash-side"${admin||unified?` id="sn-account-nav" aria-label="${esc(snLabel("Navigation du compte","Account navigation","Navegación de la cuenta"))}"`:""}>
      ${admin?`<div id="dashAccountIdentity">${dashboardAccountHtml(currentProfile)}</div>`:""}
      ${rows}
      ${admin||unified?"":`<button type="button" class="logout-btn" data-panel="__logout">${NAV_ICONS.payouts.replace('M12 19V5M5 12l7-7 7 7','M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9')}<span>${esc(t("dash.logout"))}</span></button>`}
    </aside>
    <section class="dash-main"><div class="sn-admin-panelbar"><h3 class="dash-panel-heading" id="dashPanelHeading">${esc(navItems.find(n=>n.id===activePanel)?.label || "")}</h3>${admin?`<button type="button" id="snAdminRefresh" class="sn-admin-refresh">${NAV_ICONS.refunds}<span>${esc(snLabel("Actualiser","Refresh","Actualizar"))}</span></button>`:""}</div><div id="dashMain"></div></section>
  </div>`;
}
function bindDashNav(renderFn){
  const menu=document.querySelector(".sn-mobile-menu");
  const shell=menu?.closest(".dash-shell");
  const admin=shell?.classList.contains("sn-admin-shell");
  if(menu&&shell){
    const setOpen=open=>{menu.setAttribute("aria-expanded",String(open));shell.classList.toggle("sn-menu-open",open);};
    menu.addEventListener("click",()=>setOpen(menu.getAttribute("aria-expanded")!=="true"));
    shell.querySelector(".dash-side")?.addEventListener("click",e=>{
      if(e.target.closest("button[data-panel]")&&window.matchMedia(admin?"(max-width:800px)":"(max-width:760px)").matches){setOpen(false);menu.focus();}
    });
  }
  const buttons=[...document.querySelectorAll("#dashboardBody .dash-side button[data-panel]")];
  const refresh=document.getElementById("snAdminRefresh");
  let busy=false;
  async function navigate(btn,resetBoatFilter){
    if(busy||!btn)return;
    if(btn.dataset.panel==="__logout"){await logout();return;}
    if(resetBoatFilter&&btn.dataset.panel==="boats"){adminBoatsFilterOwnerId=null;editingBoatId=null;}
    unsubscribeThreadChannel();
    buttons.forEach(b=>{b.classList.toggle("active",b===btn);if(b===btn)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
    const heading=document.getElementById("dashPanelHeading");if(heading)heading.textContent=btn.textContent.trim();
    const main=document.getElementById("dashMain");
    if(admin){busy=true;buttons.forEach(b=>b.disabled=true);if(refresh)refresh.disabled=true;main?.setAttribute("aria-busy","true");if(main)main.innerHTML='<div class="empty-note" role="status">'+esc(t("dash.loading"))+'</div>';main?.closest(".dash-main")?.scrollTo({top:0});}
    try{await renderFn(btn.dataset.panel);}
    catch(error){if(!admin)throw error;if(main?.isConnected)main.innerHTML='<div class="empty-note" role="alert">'+esc(friendlyError(error))+'</div>';}
    finally{if(admin){busy=false;buttons.forEach(b=>b.disabled=false);if(refresh)refresh.disabled=false;main?.removeAttribute("aria-busy");}}
  }
  buttons.forEach(btn=>btn.addEventListener("click",()=>navigate(btn,true)));
  refresh?.addEventListener("click",()=>navigate(buttons.find(b=>b.classList.contains("active")),false));
}
let snLogoutBusy=false;
async function logout(){
  if(snLogoutBusy)return;snLogoutBusy=true;
  const top=document.getElementById("dashLogoutTop");if(top)top.disabled=true;
  try{
    unsubscribeThreadChannel();const {error}=await db.auth.signOut();if(error)throw error;
    currentUser=null;currentProfile=null;closeModal("dashboardModal");
    document.getElementById("adminDetailBackdrop")?.remove();
    document.getElementById("dashboardBody").replaceChildren();
    if(typeof snAdminListStates!=="undefined")snAdminListStates.clear();
    document.getElementById("dashboardModal").classList.remove("sn-admin-mode","sn-pro-mode","sn-named-workspace");if(top)top.hidden=true;refreshAccountButton();
  }catch(error){alert(saleText("Déconnexion impossible. Réessayez.","Unable to sign out. Please try again.","No se pudo cerrar sesión."));}
  finally{snLogoutBusy=false;if(top)top.disabled=false;}
}
document.getElementById("dashLogoutTop").addEventListener("click",logout);

async function renderClientDashboard(){return renderUnifiedDashboard("requests");}

const ownerLabel=(fr,en,es)=>saleText(fr,en,es);


/* Single-account navigation. Rental preference is UI only, never an authorization grant.
   Professional roles and verification remain enforced by the existing database/backend. */
let snUnifiedState = null;
const snLabel=(fr,en,es)=>saleText(fr,en,es);
function snUnifiedNav({professional,provider,rental,agency,proCenter}){
  const n=[
    ...(proCenter?[{id:"provider-center",label:snLabel("Vue d’ensemble pro","Business overview","Resumen profesional"),group:snLabel("MON ESPACE","MY ACCOUNT","MI ESPACIO")}]:[]),
    {id:"activities",label:proCenter?snLabel("Mes activités","My activities","Mis actividades"):snLabel("Vue d’ensemble","Overview","Resumen"),group:snLabel("MON ESPACE","MY ACCOUNT","MI ESPACIO")},
    {id:"requests",label:snLabel("Mes réservations","My bookings","Mis reservas"),group:snLabel("RÉSERVER","BOOK","RESERVAR")},
    {id:"quotes",label:snLabel("Mes devis","My quotes","Mis presupuestos")}
  ];
  if(rental){
    n.push({id:"boats",label:snLabel("Mes bateaux","My boats","Mis barcos"),group:snLabel("MA FLOTTE","MY FLEET","MI FLOTA")});
    n.push({id:"owner-availability",label:snLabel("Calendrier et tarifs","Calendar and rates","Calendario y tarifas")});
    // A professional's incoming missions cannot reliably be distinguished from rental
    // missions in the legacy schema. Keep them together rather than double-count income.
    if(!professional)n.push(
      {id:"owner-bookings",label:snLabel("Réservations reçues","Received bookings","Reservas recibidas")},
      {id:"owner-calendar",label:snLabel("Planning des bateaux","Boat schedule","Agenda de barcos")},
      {id:"owner-revenue",label:snLabel("Revenus de location","Rental income","Ingresos de alquiler")});
  }
  if(agency)n.push({id:"agency",label:snLabel("Dashboard agence","Agency dashboard","Panel de agencia"),group:snLabel("ESPACE AGENCE","AGENCY WORKSPACE","ESPACIO AGENCIA")});
  if(professional){
    n.push({id:"pro-requests",label:snLabel("Demandes professionnelles","Professional requests","Solicitudes profesionales"),group:snLabel("MON ACTIVITÉ PRO","MY PROFESSIONAL ACTIVITY","MI ACTIVIDAD PROFESIONAL")},
      {id:"payments",label:snLabel("Paiements reçus","Received payments","Pagos recibidos")},{id:"customer-reviews",label:snLabel("Avis clients","Customer reviews","Opiniones de clientes")});
    if(provider)n.push({id:"excursions",label:t("dash.navExcursions")},{id:"nucDocs",label:"⚓ Documents NUC"});
    n.push({id:"myLink",label:t("dash.navMyLink")},{id:"availability",label:t("dash.navAvailability")});
  }
  if(professional||rental)n.push({id:"business-verification",label:snLabel("Vérifier mon identité professionnelle","Verify professional identity","Verificar identidad profesional")});
  n.push({id:"messages",label:t("dash.navMessages"),group:snLabel("MON COMPTE","ACCOUNT","MI CUENTA")},{id:"profile",label:t("dash.navProfile")},{id:"support",label:t("dash.navSupport")});
  return n;
}
async function renderUnifiedDashboard(initialPanel="activities"){
  if(!currentUser || !currentProfile || currentProfile.role==="admin")return;
  const id=currentUser.id, p=currentProfile;
  const professional=["skipper","provider"].includes(p.role);
  const [ownBoats,agencyCtx,business]=await Promise.all([db.from("boats").select("id").eq("client_id",id).in("listing_type",["rental","both"]).limit(1),window.snAgencyDashboard?.context().catch(()=>({}))||Promise.resolve({}),db.from("business_verification_requests").select("kind,legal_name").eq("owner_id",id).order("created_at",{ascending:false}).limit(1)]);
  // Preserve former owners' booking history even when they no longer list a boat.
  const history=professional ? {data:[]} : await db.from("missions").select("id").eq("skipper_id",id).limit(1);
  if(currentUser?.id!==id)return;
  const metadata=currentUser.user_metadata||{};
  const legacy=metadata.account_type==="owner" || Boolean(metadata.home_port && metadata.role==="client") || p.provider_activity==="boat_rental_pro";
  const forced=Boolean(ownBoats.data?.length||history.data?.length);
  const rental=forced||metadata.sn_rental_workspace===true||(metadata.sn_rental_workspace!==false&&legacy);
  snUnifiedState={id,agencyName:agencyCtx?.name||"",legalName:!business.error&&business.data?.[0]?.kind==="company"?business.data[0].legal_name:"",professional,proCenter:professional&&p.provider_activity!=="boat_rental_pro"&&!p.suspended,provider:p.role==="provider",rental,forced,agency:Boolean(agencyCtx?.owner_id||ownBoats.data?.length),agencyEligible:Boolean(ownBoats.data?.length),loadError:ownBoats.error||history.error};
  const nav=snUnifiedNav(snUnifiedState);
  const panel=nav.some(x=>x.id===initialPanel)?initialPanel:"activities";
  document.querySelector("#dashRole").textContent=snLabel("COMPTE SKIPPERNOW","SKIPPERNOW ACCOUNT","CUENTA SKIPPERNOW");
  document.querySelector("#dashTitle").textContent="SkipperNow";
  snUpdateWorkspaceHeading(panel);
  document.querySelector("#dashboardBody").innerHTML=dashShell(nav,panel);
  bindDashNav(renderUnifiedPanel);
  await renderUnifiedPanel(panel);
}
async function renderUnifiedPanel(panel){
  const main=document.querySelector("#dashMain");
  if(!main||!currentUser||snUnifiedState?.id!==currentUser.id)return;
  delete main.dataset.pdCenterActive;
  delete main.dataset.snCleaningChecked;
  if(!document.querySelector("#dashPanelHeading")){
    const h=document.createElement("h3");h.id="dashPanelHeading";h.className="dash-panel-heading";main.before(h);
  }
  refreshDashboardIdentity(panel);
  const logoutTop=document.getElementById("dashLogoutTop");if(logoutTop)logoutTop.hidden=false;
  main.closest(".dash-main")?.scrollTo({top:0});
  if(panel==="provider-center")return window.snProviderCenter?.open()||renderUnifiedActivities(main);
  if(panel==="customer-reviews"){main.innerHTML=`<section class="sn-pro-review-panel"><div class="sn-pro-review-summary"><div><h2>${esc(snLabel("Vos avis clients","Your customer reviews","Tus opiniones de clientes"))}</h2><p class="muted">${esc(snLabel("Les avis laissés après une prestation terminée sont visibles sur votre profil public.","Reviews after a completed job are visible on your public profile.","Las opiniones tras un servicio finalizado aparecen en tu perfil público."))}</p></div><strong>★ ${esc(currentProfile.rating_count?Number(currentProfile.rating).toFixed(1)+"/5":"—")}<small>${esc(String(currentProfile.rating_count||0))} ${esc(t("profile.reviews"))}</small></strong></div><div id="snProReviews" aria-live="polite">${esc(t("dash.loading"))}</div></section>`;return loadProfileReviews(currentUser.id,main.querySelector("#snProReviews"));}
  if(panel==="agency")return window.snAgencyDashboard?.render(main,snUnifiedState.agencyEligible);
  if(panel==="business-verification")return snRenderBusinessVerification(main);
  if(panel==="activities")return renderUnifiedActivities(main);
  if(panel==="requests")return renderClientPanel("requests",true);
  if(panel==="quotes"||panel==="messages"||panel==="support")return renderClientPanel(panel);
  if(panel==="profile"){await (snUnifiedState.professional?renderProPanel(panel):renderClientPanel(panel));if(main.isConnected&&snUnifiedState?.id===currentUser?.id&&document.querySelector('.dash-side [data-panel="profile"].active'))snMountWorkspaceNameForm(main);return;}
  if(panel==="boats"||panel.startsWith("owner-"))return renderOwnerPanel(panel);
  if(snUnifiedState.professional){await renderProPanel(panel==="pro-requests"?"requests":panel);refreshDashboardIdentity(panel);}
}
function snMountWorkspaceNameForm(main){
  if(main.querySelector("#snWorkspaceNameForm"))return;
  const l=saleText,form=document.createElement("form"),owner=currentUser?.id;if(!owner)return;
  form.id="snWorkspaceNameForm";form.className="sn-workspace-name-form request-card";
  form.innerHTML=`<h3>${esc(l("Nom commercial ou entreprise","Business or trading name","Nombre comercial o empresa"))}</h3><p class="muted">${esc(l("Ce nom personnalise l’en-tête de votre espace. Il ne modifie pas votre identité professionnelle vérifiée ni votre profil public.","This name personalizes your workspace header. It does not change your verified professional identity or public profile.","Este nombre personaliza la cabecera de tu espacio. No cambia tu identidad profesional verificada ni tu perfil público."))}</p><label><span>${esc(l("Nom de l’entreprise (facultatif)","Company name (optional)","Nombre de la empresa (opcional)"))}</span><input name="business_name" maxlength="200" value="${esc(currentUser?.user_metadata?.sn_business_name||"")}" placeholder="${esc(l("Nom de votre entreprise","Your business name","Nombre de tu empresa"))}"></label><button type="submit" class="small-btn fill">${esc(l("Enregistrer le nom","Save name","Guardar nombre"))}</button><p role="status" aria-live="polite" data-name-msg></p>`;
  main.prepend(form);form.addEventListener("submit",async e=>{e.preventDefault();if(currentUser?.id!==owner)return;const button=form.querySelector("button"),msg=form.querySelector("[data-name-msg]");button.disabled=true;msg.textContent="";try{const {data,error}=await db.auth.updateUser({data:{sn_business_name:form.elements.business_name.value.trim()}});if(error)throw error;if(currentUser?.id!==owner||!form.isConnected)return;if(data?.user)currentUser=data.user;snUpdateWorkspaceHeading(document.querySelector(".dash-side button.active")?.dataset.panel);msg.textContent=l("Nom enregistré.","Name saved.","Nombre guardado.");}catch(error){if(form.isConnected)msg.textContent=friendlyError(error);}finally{button.disabled=false;}});
}
async function snSetRentalWorkspace(enabled,button){
  if(!currentUser||snUnifiedState?.id!==currentUser.id)return;
  if(!enabled&&(snUnifiedState.forced||snUnifiedState.loadError))return;
  button.disabled=true;
  const id=currentUser.id;
  try{
    const {data,error}=await db.auth.updateUser({data:{sn_rental_workspace:enabled}});
    if(error)throw error;
    if(currentUser?.id!==id)return;
    if(data?.user)currentUser=data.user;
    await renderUnifiedDashboard(enabled?"boats":"activities");
  }catch(e){button.disabled=false;alert(friendlyError(e));}
}

function snAccountIcon(name){
 const shapes={
 home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z"/>',
 boat:'<path d="M3 15h18l-3 5H6l-3-5Zm5 0V6h8v9M2 22c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1"/>',
 tools:'<path d="m14 6 4 4 3-3a6 6 0 0 1-8 8l-7 7-4-4 7-7a6 6 0 0 1 8-8z"/>',
 anchor:'<circle cx="12" cy="5" r="2.5"/><path d="M12 8v13M5 10h14M3 15c0 3 4 6 9 6s9-3 9-6M3 15l3 2M21 15l-3 2"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z"/>',
 briefcase:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V4h8v3M3 13h18M10 13v3h4v-3"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 5h3m4 0h3"/>',
 file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
 wallet:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 8V5l14-3v4m4 6h-6v4h6"/>',
 message:'<path d="M20 11a8 8 0 0 1-8 8 10 10 0 0 1-3-.5L4 21l1.5-5A8 8 0 1 1 20 11Z"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 chevron:'<path d="m6 9 6 6 6-6"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
 link:'<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>'
 };
 return '<svg aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(shapes[name]||shapes.arrow)+'</svg>';
}
function snRenderProfessionalSetup(main,role){
 const l=snLabel,owner=currentUser?.id,p=currentProfile;
 if(!owner||p?.role!=="client"||!["skipper","provider"].includes(role))return;
 const options=[["cleaning","Préparation, nettoyage et services à quai","Cleaning and dockside services","Limpieza y servicios en puerto"],["shipyard","Chantier, mécanique et entretien","Shipyard, mechanics and maintenance","Astillero, mecánica y mantenimiento"],["day_sailor","Marin à la journée","Day sailor","Marinero por día"],["provisioning","Courses et avitaillement","Provisioning","Avituallamiento"]];
 main.innerHTML=`<section class="request-card" style="padding:20px"><button type="button" class="small-btn" id="snProBack">← ${esc(l("Mes activités","My activities","Mis actividades"))}</button><h2 style="margin:15px 0 8px">${esc(role==="skipper"?l("Créer mon profil skipper","Create my skipper profile","Crear mi perfil de patrón"):l("Créer mon profil professionnel","Create my professional profile","Crear mi perfil profesional"))}</h2><p class="muted">${esc(l("Vous gardez votre compte actuel. Complétez ensuite votre profil, vos tarifs et justificatifs. Votre activité ne sera publiée qu’après validation de SkipperNow.","Keep your existing account. Next, complete your profile, rates and documents. Your activity will only be published after SkipperNow approval.","Conserva tu cuenta actual. Después completa tu perfil, tarifas y documentos. Tu actividad solo se publicará tras la validación de SkipperNow."))}</p><form id="snProSetupForm" style="display:grid;gap:12px">${role==="provider"?`<label class="field">${esc(l("Activité principale","Main activity","Actividad principal"))}<select name="activity" required>${options.map(([v,fr,en,es])=>`<option value="${v}">${esc(l(fr,en,es))}</option>`).join("")}</select></label>`:""}<label class="field">${esc(l("Ville, port ou zone d’intervention","City, port or service area","Ciudad, puerto o zona de servicio"))}<input name="port" maxlength="200" value="${esc(p.home_port||"")}" required placeholder="Cannes, France"></label><label class="field">${esc(l("Téléphone professionnel","Professional phone","Teléfono profesional"))}<input name="phone" type="tel" autocomplete="tel" maxlength="40" value="${esc(p.phone||"")}" required placeholder="+33 …"></label><p class="muted" style="font-size:12px">${esc(l("Vous pourrez aussi utiliser l’IA pour compléter votre profil à partir de votre site internet.","You can also use AI to complete your profile from your website.","También puedes usar IA para completar tu perfil desde tu web."))}</p><button class="primary wide" type="submit">${esc(l("Créer mon profil","Create my profile","Crear mi perfil"))}</button><p role="status" id="snProSetupStatus" aria-live="polite"></p></form></section>`;
 main.querySelector("#snProBack").onclick=()=>renderUnifiedActivities(main);
 const form=main.querySelector("#snProSetupForm"),status=main.querySelector("#snProSetupStatus"),button=form.querySelector("button");
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(button.disabled||currentUser?.id!==owner)return;
  const f=new FormData(form),phone=String(f.get("phone")||"").trim(),port=String(f.get("port")||"").trim();
  if(port.length<2||!/^[+\d ().-]+$/.test(phone)||phone.replace(/\D/g,"").length<6||phone.replace(/\D/g,"").length>15){status.textContent=l("Vérifiez votre téléphone et votre zone d’intervention.","Check your phone and service area.","Revisa tu teléfono y zona de servicio.");return;}
  button.disabled=true;status.textContent=l("Création du profil…","Creating profile…","Creando perfil…");
  try{
   const {data:{session}}=await db.auth.getSession();
   if(!session||session.user.id!==owner)throw Error("Session expired");
   const result=await fetch(SUPABASE_URL+"/functions/v1/activate-professional-profile",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token,"apikey":SUPABASE_KEY},body:JSON.stringify({role,activity:f.get("activity"),phone,port})});
   if(!result.ok)throw Error(l("Activation impossible. Vérifiez votre adresse e-mail ou contactez SkipperNow.","Activation unavailable. Check your email or contact SkipperNow.","No se puede activar. Verifica tu correo o contacta con SkipperNow."));
   if(currentUser?.id!==owner)return;
   await loadProfile();
   if(currentProfile?.role!==role)throw Error(l("Actualisez votre espace pour retrouver votre profil.","Refresh your workspace to access your profile.","Actualiza tu espacio para acceder a tu perfil."));
   await renderUnifiedDashboard("profile");
  }catch(err){status.textContent=String(err.message||err);button.disabled=false;}
 });
}
function renderUnifiedActivities(main){
 const state=snUnifiedState,p=currentProfile,l=snLabel;
 const proActive=state.professional&&(p.role==="skipper"||p.provider_activity==="skipper");
 const servicesActive=state.professional&&!proActive&&p.provider_activity!=="boat_rental_pro";
 const name=(p.full_name||"").trim();
 const greeting=name?l("Bonjour, "+name,"Hello, "+name,"Hola, "+name):l("Bienvenue à bord","Welcome aboard","Bienvenido a bordo");
 const card=(icon,title,desc,action,cta,status="",tone="")=>'<button type="button" class="sn-activity-card '+tone+'" data-sn-activity="'+action+'"><span class="sn-card-top"><span class="sn-activity-icon">'+snAccountIcon(icon)+'</span>'+(status?'<span class="sn-activity-status">'+esc(status)+'</span>':'')+'</span><span class="sn-card-title">'+esc(title)+'</span><span class="sn-card-desc">'+esc(desc)+'</span><span class="sn-card-cta">'+esc(cta)+snAccountIcon("arrow")+'</span></button>';
 const shortcut=(icon,title,panel)=>'<button type="button" class="sn-quick-link" data-sn-activity="nav:'+panel+'">'+snAccountIcon(icon)+'<span>'+esc(title)+'</span>'+snAccountIcon("arrow")+'</button>';
 const group=(title,desc,content)=>'<section class="sn-activity-section"><div class="sn-section-head"><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p></div><div class="sn-activity-grid">'+content+'</div></section>';
 const activeLabel=l("Activé","Enabled","Activado"),approvalLabel=l("Sur validation","Approval required","Con validación");
 const rentCard=card("boat",l("Louer un bateau","Rent a boat","Alquilar un barco"),l("Trouvez le bateau idéal pour votre prochaine sortie en mer.","Find the ideal boat for your next trip.","Encuentra el barco ideal para tu próxima salida."),"rent",l("Rechercher un bateau","Find a boat","Buscar un barco"),"","sn-card-book");
 const serviceCard=card("tools",l("Réserver une prestation","Book a service","Reservar un servicio"),l("Skipper, nettoyage, entretien ou assistance à quai.","Skippers, cleaning, maintenance or dockside help.","Patrón, limpieza, mantenimiento o ayuda en puerto."),"service",l("Trouver un professionnel","Find a professional","Buscar un profesional"),"","sn-card-book");
 const fleetCard=card("anchor",l("Mettre mes bateaux en location","List my boats for rent","Ofrecer mis barcos en alquiler"),l("Pour propriétaires et agences. Gérez votre flotte, vos annonces et vos tarifs.","For owners and agencies. Manage your fleet, listings and rates.","Para propietarios y agencias. Gestiona tu flota, anuncios y tarifas."),"fleet",state.rental?l("Gérer ma flotte","Manage my fleet","Gestionar mi flota"):l("Ajouter mes bateaux","List my boats","Añadir mis barcos"),state.rental?activeLabel:"","sn-card-fleet");
 const skipperCard=card("compass",l("Exercer comme skipper","Work as a skipper","Trabajar como patrón"),proActive?l("Retrouvez vos demandes et gérez vos missions de navigation.","Manage your requests and navigation jobs.","Gestiona tus solicitudes y servicios de navegación."):l("Proposez vos compétences après vérification de vos qualifications.","Offer your skills after your qualifications are verified.","Ofrece tus servicios tras verificar tus cualificaciones."),proActive?"pro":"skipper",proActive?l("Gérer mon activité","Manage my activity","Gestionar mi actividad"):l("Créer mon profil","Create my profile","Crear mi perfil"),proActive&&p.verified?activeLabel:approvalLabel);
 const providerCard=card("briefcase",l("Proposer mes services nautiques","Offer marine services","Ofrecer servicios náuticos"),servicesActive?l("Retrouvez vos demandes, missions et paiements.","Access your requests, jobs and payments.","Accede a tus solicitudes, servicios y pagos."):l("Nettoyage, entretien, préparation et autres services professionnels.","Cleaning, maintenance, preparation and other professional services.","Limpieza, mantenimiento, preparación y otros servicios profesionales."),servicesActive?"pro":"provider",servicesActive?l("Gérer mon activité","Manage my activity","Gestionar mi actividad"):l("Créer mon profil","Create my profile","Crear mi perfil"),servicesActive&&p.verified?activeLabel:approvalLabel);
 const professionalGroup=group(l("Développer mon activité","Grow my business","Desarrollar mi actividad"),l("Proposez vos bateaux ou vos services avec votre compte actuel.","Offer boats or services with your existing account.","Ofrece barcos o servicios con tu cuenta actual."),fleetCard+skipperCard+providerCard);
 const bookGroup=group(l("Réserver un bateau ou un service","Book a boat or service","Reservar un barco o servicio"),l("Réservez librement, même avec un compte professionnel.","Book freely, even with a professional account.","Reserva libremente, incluso con una cuenta profesional."),rentCard+serviceCard);
 main.innerHTML='<div class="sn-account-home"><section class="sn-welcome"><div class="sn-welcome-copy"><span class="sn-welcome-eyebrow">SKIPPERNOW</span><h2>'+esc(greeting)+'</h2><p>'+esc(l("La mer commence ici. Un seul compte pour toutes vos activités.","Your journey starts here. One account for all your activities.","El mar empieza aquí. Una cuenta para todas tus actividades."))+'</p></div><div class="sn-welcome-mark" aria-hidden="true">'+snAccountIcon("compass")+'</div></section>'+
 '<section class="sn-quick-section"><h3>'+esc(l("Accès rapides","Quick access","Accesos rápidos"))+'</h3><div class="sn-quick-grid">'+
 shortcut("calendar",l("Mes réservations","My bookings","Mis reservas"),"requests")+
 shortcut("file",l("Mes devis","My quotes","Mis presupuestos"),"quotes")+
 (state.rental?shortcut("boat",l("Mes bateaux","My boats","Mis barcos"),"boats"):"")+
 (state.professional?shortcut("briefcase",l("Mes missions","My jobs","Mis servicios"),"pro-requests"):"")+
 shortcut("message",l("Messages","Messages","Mensajes"),"messages")+
 shortcut("user",l("Mon profil","My profile","Mi perfil"),"profile")+
 '</div></section>'+
 (state.rental||state.professional?'<div class="request-card" style="padding:14px;margin:12px 0"><strong>'+esc(l("Vérification de votre identité professionnelle","Professional identity verification","Verificación de identidad profesional"))+'</strong><p class="muted">'+esc(l("Préparez vos annonces librement. La publication nécessite une validation de votre identité.","Prepare listings freely. Publishing requires identity verification.","Prepara anuncios libremente. Publicar requiere verificar tu identidad."))+'</p><button type="button" class="small-btn fill" data-sn-activity="nav:business-verification">'+esc(l("Mon dossier de vérification","My verification dossier","Mi expediente de verificación"))+' →</button></div>':"")+(state.rental||state.professional?professionalGroup+bookGroup:bookGroup+professionalGroup)+
 '<div class="sn-help-line"><span>'+esc(l("Besoin d’aide pour configurer votre compte ?","Need help setting up your account?","¿Necesitas ayuda para configurar tu cuenta?"))+'</span><button type="button" class="sn-text-button" data-sn-activity="nav:support">'+esc(l("Nous contacter","Contact us","Contáctanos"))+' '+snAccountIcon("arrow")+'</button></div>'+
 (state.rental&&!state.forced&&!state.loadError?'<p class="sn-secondary-setting"><button type="button" class="sn-text-button" data-sn-activity="hide-fleet">'+esc(l("Masquer la gestion de flotte","Hide fleet management","Ocultar gestión de flota"))+'</button></p>':'')+
 (state.loadError?'<p class="muted">'+esc(l("Certaines informations de flotte n’ont pas pu être chargées. Actualisez la page.","Some fleet information could not be loaded. Refresh the page.","No se pudo cargar parte de la información de la flota. Actualiza la página."))+'</p>':'')+'</div>';
  main.querySelectorAll("[data-sn-activity]").forEach(btn=>btn.addEventListener("click",async()=>{
    const a=btn.dataset.snActivity;
    if(a.startsWith("nav:")){const panel=a.slice(4);if(snUnifiedNav(state).some(n=>n.id===panel))document.querySelector(`.dash-side [data-panel="${panel}"]`)?.click();return;}
    if(a==="rent"){closeModal("dashboardModal");await openBoatFinder();return;}
    if(a==="service"){closeModal("dashboardModal");showProviderCategories();openModal("providerModal");return;}
    if(a==="fleet"){if(state.rental){document.querySelector('.dash-side [data-panel="boats"]')?.click();}else await snSetRentalWorkspace(true,btn);return;}
    if(a==="hide-fleet"){await snSetRentalWorkspace(false,btn);return;}
    if(a==="pro"){document.querySelector('.dash-side [data-panel="pro-requests"]')?.click();return;}
    if((a==="skipper"||a==="provider")&&currentProfile?.role==="client"){snRenderProfessionalSetup(main,a);return;}
    // Open a support conversation and prefill a request, without auto-sending
    // or letting an unverified user grant themselves a professional role.
    const support=document.querySelector('.dash-side [data-panel="support"]');
    document.querySelectorAll(".dash-side button").forEach(b=>b.classList.toggle("active",b===support));
    await renderUnifiedPanel("support");
    const input=document.querySelector("#messageInput");
    if(input){input.value=a==="skipper"?l("Bonjour, je souhaite activer une activité de skipper sur mon compte existant.","Hello, I would like to activate a skipper activity on my existing account.","Hola, quisiera activar la actividad de patrón en mi cuenta actual."):l("Bonjour, je souhaite proposer des services nautiques avec mon compte existant.","Hello, I would like to offer marine services with my existing account.","Hola, quisiera ofrecer servicios náuticos con mi cuenta actual.");input.focus();}
  }));
}
