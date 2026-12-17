(function(){
  "use strict";

  try{
    const SUPABASE_URL = "https://pzvlarwsfvhenrniepkw.supabase.co";
    const SUPABASE_KEY = "sb_publishable_OxikOn1mhDcxkAVAucN5Lg_za-bJMS5";
    const VISITOR_KEY = "skippernow-visitor-id";
    const SENT_FLAG = "__skippernowAnalyticsSent";

    if(window[SENT_FLAG]) return;
    window[SENT_FLAG] = true;

    const EXCLUDED_PATH_PATTERNS = [
      /^\/google[a-f0-9]+\.html$/i,
      /^\/index\s?\([0-9]+\)\.html$/i,
      /^\/index-formulaire-simple\.html$/i,
      /^\/index-services\.html$/i,
      /^\/archive\//i
    ];

    const path = location.pathname || "/";
    const decodedPath = (function(){
      try{ return decodeURIComponent(path); }catch(_e){ return path; }
    })();
    if(EXCLUDED_PATH_PATTERNS.some(function(re){ return re.test(decodedPath); })){
      return;
    }

    function makeVisitorId(){
      if(window.crypto && typeof window.crypto.randomUUID === "function"){
        return window.crypto.randomUUID();
      }
      return "sn-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    }

    function getVisitorId(){
      try{
        let visitorId = window.localStorage.getItem(VISITOR_KEY);
        if(!visitorId){
          visitorId = makeVisitorId();
          window.localStorage.setItem(VISITOR_KEY, visitorId);
        }
        return visitorId;
      }catch(_error){
        return makeVisitorId();
      }
    }

    // Keep this browser-only approximation in one place so every page sends
    // the same country, timezone and language fields to the v2 RPC.
    function getApproximateRegion(){
      const language = String(navigator.language || "").slice(0, 35);
      let timezone = "";
      let countryCode = "";
      try{
        timezone = String(Intl.DateTimeFormat().resolvedOptions().timeZone || "").slice(0, 80);
      }catch(_error){}
      try{
        if(typeof Intl.Locale === "function" && language){
          countryCode = String(new Intl.Locale(language).region || "").toUpperCase();
        }
      }catch(_error){}
      if(!/^[A-Z]{2}$/.test(countryCode)) countryCode = "";
      return {countryCode: countryCode || null, timezone: timezone || null, language: language || null};
    }

    function postRpc(name, body){
      const headers = {
        "apikey": SUPABASE_KEY,
        "Content-Type": "application/json"
      };
      try{
        const storedSession = JSON.parse(window.localStorage.getItem("skippernow-auth") || "null");
        const accessToken = storedSession && storedSession.access_token;
        if(accessToken) headers.Authorization = "Bearer " + accessToken;
      }catch(_error){}
      return fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, {
        method: "POST",
        keepalive: true,
        headers: headers,
        body: JSON.stringify(body)
      }).then(function(response){
        if(!response.ok){
          console.warn("SkipperNow analytics: " + name + " HTTP " + response.status);
        }
        return response.ok;
      }).catch(function(error){
        console.warn("SkipperNow analytics:", error);
        return false;
      });
    }

    window.skTrackEvent = function(eventName, metadata){
      if(typeof eventName !== "string" || !eventName) return Promise.resolve(false);
      return postRpc("record_booking_event", {
        p_visitor_id: getVisitorId(),
        p_event_name: eventName,
        p_path: (location.pathname || "/").slice(0, 500),
        p_metadata: metadata && typeof metadata === "object" ? metadata : {}
      });
    };

    const referrer = document.referrer && !document.referrer.startsWith(location.origin)
      ? document.referrer.slice(0, 500)
      : null;

    const approximateRegion = getApproximateRegion();
    postRpc("record_page_visit_v2", {
        p_visitor_id: getVisitorId(),
        p_path: path.slice(0, 500),
        p_referrer: referrer,
        p_country_code: approximateRegion.countryCode,
        p_timezone: approximateRegion.timezone,
        p_language: approximateRegion.language
    });

    const conversion = document.createElement("script");
    conversion.src = "/conversion-ux-v1.js?v=20261214-refined-home-v4";
    conversion.defer = true;
    document.head.appendChild(conversion);

    if(path === "/" || path === "/index.html"){
      const ux = document.createElement("script");
      ux.src = "/dashboard-ux.js?v=20261217-single-logout";
      ux.defer = true;
      document.head.appendChild(ux);
    }
  }catch(error){
    try{ console.warn("SkipperNow analytics:", error); }catch(_e){}
  }
})();
