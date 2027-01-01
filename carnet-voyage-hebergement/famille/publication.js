/* Préparation et publication des deux guides familiaux.
   Les règles Firestore réservent les écritures au compte propriétaire.
   Le document David et le document Soline sont publiés séparément. */
(function(){
  'use strict';
  const DAY_FIELDS = ['id','title','date','color','departure','weather','weatherAuto','attention','morningAddress','steps','nextDeparture','nextInfo','region','dailyQuizRequired','dailyQuizQuestions','guideShare'];
  const ACTIVITY_FIELDS = ['id','optionGroup','category','icon','timeStart','timeEnd','endNextDay','duration','walkLegs','walkFromCustomLabel','walk','walkTransport','title','address','parking','openingHours','meetingAddress','lastEntryTime','hike','hikeElevationGain','hikeElevationLoss','hikeDifficulty','hikeWebsite','ticketLinks','websiteLinks','ticket','website','siteName','phone','bookingPlatform','accommodationRooms','accommodationNights','accommodationBeds','accommodationBreakfast','accommodationWifi','accommodationParking','accommodationCoffee','accommodationCleaning','accommodationExtra','accommodationAmenities','accommodationOther','cancellation','attention','info','notes','alert','alertText','alertColor','surprise','surpriseQuiz','image','hikePhoto','guideShare'];
  const PRICE_FIELDS = ['price','priceCurrency','priceRate','priceRateDate','priceEURMin','priceEURMax','priceTotal','priceParticipants','feeParking','feeGuide','feeOtherLabel','feeOther','priceType','priceInfo','paymentCards','paymentCardOther','paymentMethod','paymentStatus','paymentOther','cashbackSite','cashbackPercent','cashbackAmount','countInTotals'];
  const STORE_HELENE='family-guide-helene-share-id-v1', STORE_DAVID='family-guide-david-share-id-v1', STORE_SOLINE='family-guide-soline-share-id-v1', STORE_FAMILY='family-guide-family-share-id-v1';
  let appPromise=null, auth=null, db=null, authApi=null, dbApi=null, autoPublishTimer=null, autoPublishRunning=false, autoPublishAgain=false;
  const PUBLISHED_TRIP_KEY='family-guide-published-trip-name-v1';

  function cleanDailyQuizQuestions(value){
    if(!Array.isArray(value)) return [];
    return value.filter(q=>q&&typeof q==='object').map(q=>{
      const choices=Array.isArray(q.choices)?q.choices.slice(0,4).map(v=>String(v??'').trim()):[];
      const question=String(q.question??'').trim();
      const rawIndex=Number(q.correctIndex);
      const correctIndex=Number.isInteger(rawIndex)?rawIndex:0;
      return {question,choices,correctIndex:Math.max(0,Math.min(correctIndex,Math.max(0,choices.length-1))),theme:String(q.theme??q.category??'').trim(),category:String(q.category??q.theme??'').trim(),explanation:String(q.explanation??'').trim()};
    }).filter(q=>q.question&&q.choices.length>=2&&q.choices.every(Boolean));
  }
  function copyFields(source,fields){const out={};fields.forEach(k=>{if(Object.prototype.hasOwnProperty.call(source,k)&&source[k]!==undefined)out[k]=source[k];});return out;}
  function safeCoverImage(v){return typeof v==='string'&&(/^https?:\/\//i.test(v)||/^data:image\/(?:jpeg|png|webp);base64,/i.test(v))?v:'';}
  function safeImage(v,report){if(typeof v!=='string'||!v)return '';if(/^https?:\/\//i.test(v))return v;if(/^data:image\//i.test(v))report.localImagesOmitted++;return '';}
  function copyLinks(v){return Array.isArray(v)?v.filter(x=>x&&typeof x==='object').map(x=>copyFields(x,['name','label','title','url'])).filter(x=>x.url):[];}
  function copyPhotos(v,report){return Array.isArray(v)?v.filter(x=>x&&typeof x==='object').map(x=>{const p=copyFields(x,['title','caption','alt','sourceUrl']);p.url=safeImage(x.url,report);return p;}).filter(p=>p.url):[];}
  function cleanSurpriseQuiz(value){if(!value||typeof value!=='object')return null;const question=String(value.question||'').trim();const choices=Array.isArray(value.choices)?value.choices.slice(0,4).map(v=>String(v||'').trim()):[];const correctIndex=Number(value.correctIndex);if(!question||choices.length!==4||choices.some(v=>!v)||!Number.isInteger(correctIndex)||correctIndex<0||correctIndex>3)return null;return {question,choices,correctIndex,theme:String(value.theme??value.category??'').trim(),category:String(value.category??value.theme??'').trim(),explanation:String(value.explanation??'').trim()};}
  function copyActivity(a,prices,report,fullDetails){const o=fullDetails?JSON.parse(JSON.stringify(a||{})):copyFields(a,ACTIVITY_FIELDS);o.surpriseQuiz=cleanSurpriseQuiz(a.surpriseQuiz);o.image=safeImage(a.image,report);o.hikePhoto=safeImage(a.hikePhoto,report);if(!fullDetails){o.websiteLinks=copyLinks(a.websiteLinks);o.ticketLinks=copyLinks(a.ticketLinks);if(a.parking&&typeof a.parking==='object')o.parking=copyFields(a.parking,prices?['type','price','addresses']:['type','addresses']);if(prices)Object.assign(o,copyFields(a,PRICE_FIELDS));}return o;}
  const GUIDE_FONTS=["'Fredoka',sans-serif","'Playfair Display',serif","'DM Sans',sans-serif","Georgia,serif","Arial,sans-serif","Verdana,sans-serif"];
  function cleanGuideDesign(value){
    const d=value&&typeof value==='object'?value:{};
    const color=(v,fallback)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
    const font=(v,fallback)=>GUIDE_FONTS.includes(v)?v:fallback;
    return {
      primary:color(d.primary,'#70558f'),accent:color(d.accent,'#f2b8d5'),
      paper:color(d.paper,'#fbf9fd'),card:color(d.card,'#ffffff'),ink:color(d.ink,'#30283b'),
      heading:font(d.heading,"'Fredoka',sans-serif"),body:font(d.body,"'DM Sans',sans-serif"),
      radius:Math.max(8,Math.min(32,Number(d.radius)||22))
    };
  }
  const DAY_COLOR_DEFAULTS=['#D778A3','#568F9B','#B8C9F4','#F6BD60','#F3A58A','#C4E7B8','#D8BDF0','#A7E4D4','#F2B8D5','#A9D8F0','#9C7BB5'];
  function effectiveCarnetDayColor(day,index){const color=String(day&&day.color||'');if(color.toUpperCase()==='#DFB400')return '#FFE500';if(/^#[0-9a-f]{6}$/i.test(color)&&color.toUpperCase()!==DAY_COLOR_DEFAULTS[index%DAY_COLOR_DEFAULTS.length].toUpperCase())return color;try{const settings=JSON.parse(localStorage.getItem('carnet-theme-settings-v1')||'{}');const custom=settings&&settings['day'+(index%DAY_COLOR_DEFAULTS.length)];if(typeof custom==='string'&&/^#[0-9a-f]{6}$/i.test(custom))return custom;}catch(e){}return DAY_COLOR_DEFAULTS[index%DAY_COLOR_DEFAULTS.length];}
  function build(state,prices,report,fullDetails){const src=state&&typeof state==='object'?state:{};const o=fullDetails?JSON.parse(JSON.stringify(src)):copyFields(src,['tripName','tripPlace','travelers','startDate','endDate']);o.coverImage=safeCoverImage(src.coverImage);o.regionInfo=src.regionInfo&&typeof src.regionInfo==='object'?JSON.parse(JSON.stringify(src.regionInfo)):{};o.regionNames=src.regionNames&&typeof src.regionNames==='object'?JSON.parse(JSON.stringify(src.regionNames)):{};const titleInput=document.getElementById('tripName');if(titleInput&&titleInput.value.trim())o.tripName=titleInput.value.trim();o.design=cleanGuideDesign({});o.days=(Array.isArray(src.days)?src.days:[]).filter(Boolean).map(d=>{const x=fullDetails?JSON.parse(JSON.stringify(d)):copyFields(d,DAY_FIELDS);x.color=effectiveCarnetDayColor(d,state.days.indexOf(d));if(typeof window.getDayRegion==='function')x.region=window.getDayRegion(d);x.dailyQuizQuestions=cleanDailyQuizQuestions(d.dailyQuizQuestions);x.photos=copyPhotos(d.photos,report);x.activities=(Array.isArray(d.activities)?d.activities:[]).filter(Boolean).map(a=>copyActivity(a,prices,report,fullDetails));return x;});return o;}
  function prepare(state){const hr={localImagesOmitted:0},dr={localImagesOmitted:0},sr={localImagesOmitted:0},fr={localImagesOmitted:0};const helene=build(state,true,hr,true),david=build(state,true,dr,true),soline=build(state,false,sr,false),family=build(state,false,fr,false);return {helene,david,soline,family,report:{days:david.days.length,activities:david.days.reduce((n,d)=>n+d.activities.length,0),localImagesOmitted:hr.localImagesOmitted+dr.localImagesOmitted+sr.localImagesOmitted+fr.localImagesOmitted,heleneFullDetails:true,solinePriceFieldsExcluded:true,familyPriceFieldsExcluded:true}};}
  function randomId(){const b=new Uint8Array(24);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');}
  function seedExistingShareIds(){
    // Préserve les liens historiques déjà utilisés par WeTrip avant de créer de nouveaux identifiants.
    const legacyHeleneId='2a8187e6c765a0000da454d12a2f089a721a0349d022e6ed';
    const keys={helene:STORE_HELENE,david:STORE_DAVID,soline:STORE_SOLINE,family:STORE_FAMILY};
    let cached=null;
    try{cached=JSON.parse(localStorage.getItem('familyGuideOfflineTrip:helene:'+legacyHeleneId)||'null');}catch(e){}
    const links=cached&&cached.guideLinks&&typeof cached.guideLinks==='object'?cached.guideLinks:{};
    Object.keys(keys).forEach(role=>{
      // Les liens du cache WeTrip sont la référence historique, même si une première
      // publication LabTrip a déjà créé par erreur de nouveaux identifiants.
      const candidate=String(links[role]|| (role==='helene'?legacyHeleneId:'')).trim();
      if(candidate&&candidate.length<=128)localStorage.setItem(keys[role],candidate);
    });
  }
  function getId(key){let id=localStorage.getItem(key);if(!id){id=randomId();localStorage.setItem(key,id);}return id;}
  function status(message,error){const el=document.getElementById('familyPublishStatus');if(el){el.textContent=message;el.style.color=error?'#B4472F':'var(--ink-soft)';}}
  async function firebase(){if(appPromise)return appPromise;appPromise=(async()=>{const v='10.12.2',base='https://www.gstatic.com/firebasejs/'+v+'/';const [appMod,authMod,dbMod]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);const cfg=window.FIREBASE_CONFIG;if(!cfg)throw new Error('Configuration Firebase introuvable.');const app=appMod.getApps().length?appMod.getApp():appMod.initializeApp(cfg);authApi=authMod;dbApi=dbMod;auth=authMod.getAuth(app);await authMod.setPersistence(auth,authMod.browserLocalPersistence);db=dbMod.getFirestore(app);return {auth,db};})();return appPromise;}
  async function login(){try{status('Vérification de la connexion Firebase…');await firebase();if(auth.currentUser&&!auth.currentUser.isAnonymous){const p=document.getElementById('familyPublishPassword');if(p)p.value='';status('Tu es déjà connectée au compte Firebase propriétaire.');return;}if(auth.currentUser&&auth.currentUser.isAnonymous){await authApi.signOut(auth);status('Ancienne session anonyme déconnectée. Connecte-toi maintenant avec le compte propriétaire.');}const email=(document.getElementById('familyPublishEmail')||{}).value.trim(),password=(document.getElementById('familyPublishPassword')||{}).value;if(!email||!password){status('Saisis ton adresse e-mail et ton mot de passe Firebase pour cette première connexion.',true);return;}status('Connexion à Firebase…');await authApi.signInWithEmailAndPassword(auth,email,password);const p=document.getElementById('familyPublishPassword');if(p)p.value='';status('Connexion mémorisée sur cet appareil. Tu pourras publier les prochaines fois sans ressaisir tes identifiants.');}catch(e){status('Connexion impossible : '+(e.code||e.message||'erreur inconnue'),true);}}
  async function logout(){try{await firebase();await authApi.signOut(auth);status('Déconnectée de Firebase.');}catch(e){status('Déconnexion impossible : '+(e.message||e),true);}}
  async function publish(){try{status('Préparation des quatre guides…');await firebase();if(!auth.currentUser||auth.currentUser.isAnonymous){status('La session Firebase est anonyme ou absente. Clique sur Connexion et utilise le compte propriétaire avant de publier.',true);return;}const prepared=prepare(window.getFamilyPrivateState?window.getFamilyPrivateState():window.__familyPrivateState);if(!prepared.david.days.length){status('Aucune journée à publier.',true);return;}seedExistingShareIds();const heleneId=getId(STORE_HELENE),davidId=getId(STORE_DAVID),solineId=getId(STORE_SOLINE),familyId=getId(STORE_FAMILY);prepared.david.leaderboardId=davidId;prepared.soline.leaderboardId=davidId;const publicationDate=new Date().toISOString();prepared.helene.publishedAt=publicationDate;prepared.david.publishedAt=publicationDate;prepared.soline.publishedAt=publicationDate;prepared.family.publishedAt=publicationDate;prepared.helene.guideRole='helene';prepared.david.guideRole='david';prepared.soline.guideRole='soline';prepared.family.guideRole='family';prepared.helene.guideLinks={helene:heleneId,david:davidId,soline:solineId,family:familyId};prepared.david.guideLinks={helene:heleneId,david:davidId,soline:solineId,family:familyId};
    const helenePayload=JSON.stringify(prepared.helene),davidPayload=JSON.stringify(prepared.david),solinePayload=JSON.stringify(prepared.soline),familyPayload=JSON.stringify(prepared.family);if([helenePayload,davidPayload,solinePayload,familyPayload].some(v=>v.length>=700000)){status('Le programme dépasse la limite de 700 Ko autorisée par les règles Firestore. Rien n’a été publié.',true);return;}let authUid='inconnu';try{await auth.currentUser.getIdToken(true);authUid=auth.currentUser.uid;}catch(tokenError){}const writes=[['Guide Hélène','familyGuidesDavid',heleneId,helenePayload],['Guide de David','familyGuidesDavid',davidId,davidPayload],['Guide de Soline','familyGuidesSoline',solineId,solinePayload],['Guide Famille','familyGuidesSoline',familyId,familyPayload]];for(let i=0;i<writes.length;i++){const [label,collection,id,payload]=writes[i];try{status('Publication du '+label+' ('+(i+1)+'/4)…');await dbApi.setDoc(dbApi.doc(db,collection,id),{payload,publishedAt:dbApi.serverTimestamp(),version:1});}catch(e){status((i?'Publication partielle : ':'')+'refus Firebase pour '+label+' : '+(e.code||e.message||'erreur inconnue')+' | compte connecté : '+authUid,true);return;}}renderShareLinks(heleneId,davidId,solineId,familyId);try{localStorage.setItem(PUBLISHED_TRIP_KEY,String(prepared.helene.tripName||''));}catch(e){}status('Publication réussie des quatre guides. Images locales écartées : '+prepared.report.localImagesOmitted+'.');}catch(e){status('Publication non terminée : '+(e.code||e.message||'erreur inconnue'),true);}}
  async function waitForAuthState(){
    return new Promise((resolve,reject)=>{
      let unsubscribe=()=>{};
      unsubscribe=authApi.onAuthStateChanged(auth,user=>{unsubscribe();resolve(user);},error=>{unsubscribe();reject(error);});
    });
  }
  function scheduleAutoPublish(){
    clearTimeout(autoPublishTimer);
    autoPublishTimer=setTimeout(async()=>{
      if(autoPublishRunning){autoPublishAgain=true;return;}
      autoPublishRunning=true;
      try{
        const current=window.getFamilyPrivateState?window.getFamilyPrivateState():null;
        const currentName=String((current&&current.tripName)||((document.getElementById('tripName')||{}).value)||'').trim();
        if(!currentName)return;
        let publishedName=localStorage.getItem(PUBLISHED_TRIP_KEY)||'';
        const heleneId=localStorage.getItem(STORE_HELENE),davidId=localStorage.getItem(STORE_DAVID),solineId=localStorage.getItem(STORE_SOLINE),familyId=localStorage.getItem(STORE_FAMILY);
        if(!publishedName&&heleneId&&davidId&&solineId&&familyId){
          try{const cached=JSON.parse(localStorage.getItem('familyGuideOfflineTrip:helene:'+heleneId)||'null');if(cached&&cached.tripName)publishedName=String(cached.tripName).trim();if(publishedName)localStorage.setItem(PUBLISHED_TRIP_KEY,publishedName);}catch(e){}
        }
        if(!publishedName||publishedName!==currentName||!heleneId||!davidId||!solineId||!familyId){
          status('Publication automatique en attente : une première publication des quatre guides est nécessaire.',true);
          return;
        }
        if(!navigator.onLine){status('Publication automatique en attente : connexion Internet nécessaire.',true);return;}
        await firebase();
        const user=await waitForAuthState();
        if(!user||user.isAnonymous){
          status('Publication automatique en attente : connecte-toi au compte Firebase propriétaire sur cet appareil.',true);
          return;
        }
        status('Mise à jour automatique des quatre guides…');
        await publish();
      }catch(e){
        status('Publication automatique non effectuée : '+(e.code||e.message||'erreur inconnue'),true);
        console.warn('Mise à jour automatique des guides non effectuée :',e);
      }finally{
        autoPublishRunning=false;
        if(autoPublishAgain){autoPublishAgain=false;scheduleAutoPublish();}
      }
    },1800);
  }
  function renderShareLinks(heleneId,davidId,solineId,familyId){
    const statusEl=document.getElementById('familyPublishStatus');
    if(!statusEl)return;
    let box=document.getElementById('familyGuideLinks');
    if(!box){box=document.createElement('div');box.id='familyGuideLinks';box.style.cssText='margin-top:12px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card-bg,transparent);font-size:13px;line-height:1.6;';statusEl.insertAdjacentElement('afterend',box);}
    const base=new URL('famille/index.html',window.location.href);
    const heleneUrl=new URL(base.href);heleneUrl.searchParams.set('role','helene');heleneUrl.searchParams.set('id',heleneId);
    const davidUrl=new URL(base.href);davidUrl.searchParams.set('role','david');davidUrl.searchParams.set('id',davidId);
    const solineUrl=new URL(base.href);solineUrl.searchParams.set('role','soline');solineUrl.searchParams.set('id',solineId);
    const familyUrl=new URL(base.href);familyUrl.searchParams.set('role','family');familyUrl.searchParams.set('id',familyId);
    box.innerHTML='<strong>Les quatre guides publiés</strong><p style="margin:7px 0"><a href="'+heleneUrl.href+'" target="_blank" rel="noopener noreferrer">🪷 Guide Hélène · programme, tarifs et profil personnel</a></p><p style="margin:7px 0"><a href="'+davidUrl.href+'" target="_blank" rel="noopener noreferrer">👨 Guide de David · programme et tarifs</a></p><p style="margin:7px 0"><a href="'+solineUrl.href+'" target="_blank" rel="noopener noreferrer">🌺 Guide de Soline · sans tarifs · DAY\'FI obligatoires</a></p><p style="margin:7px 0"><a href="'+familyUrl.href+'" target="_blank" rel="noopener noreferrer">👨‍👩‍👧 Guide Famille · sans tarifs · DAY\'FI facultatifs</a></p><p style="margin:7px 0 0;color:var(--ink-soft)">Hélène et David ont chacun leur lien et leur progression, tout en retrouvant le même programme avec tarifs.</p>';
  }
  function showSavedShareLinks(){
    try{const h=localStorage.getItem(STORE_HELENE),d=localStorage.getItem(STORE_DAVID),s=localStorage.getItem(STORE_SOLINE);const f=localStorage.getItem(STORE_FAMILY);if(h&&d&&s&&f)renderShareLinks(h,d,s,f);}catch(e){}
  }
  window.FamilyPublication={version:8,prepare,login,logout,publish,showSavedShareLinks,schedule:scheduleAutoPublish};
  window.familyPublicationLogin=login;window.familyPublicationLogout=logout;window.familyPublicationPublish=publish;
  showSavedShareLinks();
  // Au démarrage, retenter une éventuelle mise à jour en attente après restauration de la session Firebase.
  setTimeout(scheduleAutoPublish, 0);
})();