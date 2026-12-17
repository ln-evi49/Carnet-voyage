/* Préparation et publication des deux guides familiaux.
   Les règles Firestore réservent les écritures au compte propriétaire.
   Le document David et le document Soline sont publiés séparément. */
(function(){
  'use strict';
  const DAY_FIELDS = ['id','title','date','color','departure','weather','weatherAuto','attention','morningAddress','steps','nextDeparture','nextInfo','region','dailyQuizRequired','dailyQuizQuestions'];
  const ACTIVITY_FIELDS = ['id','category','icon','timeStart','timeEnd','endNextDay','duration','walkLegs','walkFromCustomLabel','walk','walkTransport','title','address','openingHours','meetingAddress','lastEntryTime','hike','hikeElevationGain','hikeElevationLoss','hikeDifficulty','hikeWebsite','ticketLinks','websiteLinks','ticket','website','siteName','phone','bookingPlatform','accommodationRooms','accommodationNights','accommodationBeds','accommodationBreakfast','accommodationWifi','accommodationParking','accommodationCoffee','accommodationCleaning','accommodationExtra','accommodationAmenities','accommodationOther','cancellation','attention','info','alert','alertText','alertColor','surprise','surpriseQuiz','image','hikePhoto'];
  const PRICE_FIELDS = ['price','priceCurrency','priceRate','priceRateDate','priceEURMin','priceEURMax','priceTotal','priceParticipants','feeParking','feeGuide','feeOtherLabel','feeOther','priceType','priceInfo','paymentCards','paymentCardOther','paymentMethod','paymentStatus','paymentOther','cashbackSite','cashbackPercent','cashbackAmount','countInTotals'];
  const STORE_DAVID='family-guide-david-share-id-v1', STORE_SOLINE='family-guide-soline-share-id-v1';
  let appPromise=null, auth=null, db=null, authApi=null, dbApi=null;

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
  function safeImage(v,report){if(typeof v!=='string'||!v)return '';if(/^https?:\/\//i.test(v))return v;if(/^data:image\//i.test(v))report.localImagesOmitted++;return '';}
  function copyLinks(v){return Array.isArray(v)?v.filter(x=>x&&typeof x==='object').map(x=>copyFields(x,['name','label','title','url'])).filter(x=>x.url):[];}
  function copyPhotos(v,report){return Array.isArray(v)?v.filter(x=>x&&typeof x==='object').map(x=>{const p=copyFields(x,['title','caption','alt','sourceUrl']);p.url=safeImage(x.url,report);return p;}).filter(p=>p.url):[];}
  function cleanSurpriseQuiz(value){if(!value||typeof value!=='object')return null;const question=String(value.question||'').trim();const choices=Array.isArray(value.choices)?value.choices.slice(0,4).map(v=>String(v||'').trim()):[];const correctIndex=Number(value.correctIndex);if(!question||choices.length!==4||choices.some(v=>!v)||!Number.isInteger(correctIndex)||correctIndex<0||correctIndex>3)return null;return {question,choices,correctIndex,theme:String(value.theme??value.category??'').trim(),category:String(value.category??value.theme??'').trim(),explanation:String(value.explanation??'').trim()};}
  function copyActivity(a,prices,report){const o=copyFields(a,ACTIVITY_FIELDS);o.surpriseQuiz=cleanSurpriseQuiz(a.surpriseQuiz);o.image=safeImage(a.image,report);o.hikePhoto=safeImage(a.hikePhoto,report);o.websiteLinks=copyLinks(a.websiteLinks);o.ticketLinks=copyLinks(a.ticketLinks);if(a.parking&&typeof a.parking==='object')o.parking=copyFields(a.parking,prices?['type','price','addresses']:['type','addresses']);if(prices)Object.assign(o,copyFields(a,PRICE_FIELDS));return o;}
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
  function build(state,prices,report){const src=state&&typeof state==='object'?state:{};const o=copyFields(src,['tripName','tripPlace','travelers','startDate','endDate']);const titleInput=document.getElementById('tripName');if(titleInput&&titleInput.value.trim())o.tripName=titleInput.value.trim();o.design=cleanGuideDesign(src.familyGuideDesign);o.adultCode=String(src.familyGuideAdultCode||'').trim().slice(0,40);o.days=(Array.isArray(src.days)?src.days:[]).filter(Boolean).map(d=>{const x=copyFields(d,DAY_FIELDS);if(typeof window.getDayRegion==='function')x.region=window.getDayRegion(d);x.dailyQuizQuestions=cleanDailyQuizQuestions(d.dailyQuizQuestions);x.photos=copyPhotos(d.photos,report);x.activities=(Array.isArray(d.activities)?d.activities:[]).filter(Boolean).map(a=>copyActivity(a,prices,report));return x;});return o;}
  function prepare(state){const dr={localImagesOmitted:0},sr={localImagesOmitted:0};const david=build(state,true,dr),soline=build(state,false,sr);return {david,soline,report:{days:david.days.length,activities:david.days.reduce((n,d)=>n+d.activities.length,0),localImagesOmitted:dr.localImagesOmitted,privateNotesExcluded:true,solinePriceFieldsExcluded:true}};}
  function randomId(){const b=new Uint8Array(24);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');}
  function getId(key){let id=localStorage.getItem(key);if(!id){id=randomId();localStorage.setItem(key,id);}return id;}
  function status(message,error){const el=document.getElementById('familyPublishStatus');if(el){el.textContent=message;el.style.color=error?'#B4472F':'var(--ink-soft)';}}
  async function firebase(){if(appPromise)return appPromise;appPromise=(async()=>{const v='10.12.2',base='https://www.gstatic.com/firebasejs/'+v+'/';const [appMod,authMod,dbMod]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);const cfg=window.FIREBASE_CONFIG;if(!cfg)throw new Error('Configuration Firebase introuvable.');const app=appMod.getApps().length?appMod.getApp():appMod.initializeApp(cfg);authApi=authMod;dbApi=dbMod;auth=authMod.getAuth(app);await authMod.setPersistence(auth,authMod.browserLocalPersistence);db=dbMod.getFirestore(app);return {auth,db};})();return appPromise;}
  async function login(){try{status('Vérification de la connexion Firebase…');await firebase();if(auth.currentUser&&!auth.currentUser.isAnonymous){const p=document.getElementById('familyPublishPassword');if(p)p.value='';status('Tu es déjà connectée au compte Firebase propriétaire.');return;}if(auth.currentUser&&auth.currentUser.isAnonymous){await authApi.signOut(auth);status('Ancienne session anonyme déconnectée. Connecte-toi maintenant avec le compte propriétaire.');}const email=(document.getElementById('familyPublishEmail')||{}).value.trim(),password=(document.getElementById('familyPublishPassword')||{}).value;if(!email||!password){status('Saisis ton adresse e-mail et ton mot de passe Firebase pour cette première connexion.',true);return;}status('Connexion à Firebase…');await authApi.signInWithEmailAndPassword(auth,email,password);const p=document.getElementById('familyPublishPassword');if(p)p.value='';status('Connexion mémorisée sur cet appareil. Tu pourras publier les prochaines fois sans ressaisir tes identifiants.');}catch(e){status('Connexion impossible : '+(e.code||e.message||'erreur inconnue'),true);}}
  async function logout(){try{await firebase();await authApi.signOut(auth);status('Déconnectée de Firebase.');}catch(e){status('Déconnexion impossible : '+(e.message||e),true);}}
  async function publish(){try{status('Préparation des deux versions…');await firebase();if(!auth.currentUser||auth.currentUser.isAnonymous){status('La session Firebase est anonyme ou absente. Clique sur Connexion et utilise le compte propriétaire avant de publier.',true);return;}const prepared=prepare(window.getFamilyPrivateState?window.getFamilyPrivateState():window.__familyPrivateState);if(!prepared.david.days.length){status('Aucune journée à publier.',true);return;}const davidId=getId(STORE_DAVID),solineId=getId(STORE_SOLINE);prepared.david.leaderboardId=davidId;prepared.soline.leaderboardId=davidId;const davidPayload=JSON.stringify(prepared.david),solinePayload=JSON.stringify(prepared.soline);if(davidPayload.length>=700000||solinePayload.length>=700000){status('Le programme dépasse la limite de 700 Ko autorisée par les règles Firestore. Rien n’a été publié.',true);return;}const stamp= dbApi.serverTimestamp();let authUid='inconnu';try{await auth.currentUser.getIdToken(true);authUid=auth.currentUser.uid;}catch(tokenError){}try{status('Publication du guide de David…');await dbApi.setDoc(dbApi.doc(db,'familyGuidesDavid',davidId),{payload:davidPayload,publishedAt:stamp,version:1});}catch(e){status('Refus Firebase pour le guide de David : '+(e.code||e.message||'erreur inconnue')+' | compte connecté : '+authUid+' | projet : '+(window.FIREBASE_CONFIG&&window.FIREBASE_CONFIG.projectId||'inconnu')+' | taille : '+davidPayload.length+' caractères',true);return;}try{status('Guide de David publié. Publication du guide de Soline…');await dbApi.setDoc(dbApi.doc(db,'familyGuidesSoline',solineId),{payload:solinePayload,publishedAt:dbApi.serverTimestamp(),version:1});}catch(e){status('Guide de David publié, mais refus Firebase pour le guide de Soline : '+(e.code||e.message||'erreur inconnue'),true);return;}renderShareLinks(davidId,solineId);status('Publication réussie des deux guides. Les deux liens de consultation sont affichés ci-dessous. Images locales écartées : '+prepared.report.localImagesOmitted+'.');}catch(e){status('Publication non terminée : '+(e.code||e.message||'erreur inconnue'),true);}}
  function renderShareLinks(davidId,solineId){
    const statusEl=document.getElementById('familyPublishStatus');
    if(!statusEl)return;
    let box=document.getElementById('familyGuideLinks');
    if(!box){box=document.createElement('div');box.id='familyGuideLinks';box.style.cssText='margin-top:12px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card-bg,transparent);font-size:13px;line-height:1.6;';statusEl.insertAdjacentElement('afterend',box);}
    const base=new URL('famille/index.html',window.location.href);
    const davidUrl=new URL(base.href);davidUrl.searchParams.set('role','david');davidUrl.searchParams.set('id',davidId);
    const solineUrl=new URL(base.href);solineUrl.searchParams.set('role','soline');solineUrl.searchParams.set('id',solineId);
    const familyUrl=new URL(base.href);familyUrl.searchParams.set('role','family');familyUrl.searchParams.set('id',solineId);
    box.innerHTML='<strong>Liens de consultation à partager</strong><p style="margin:7px 0"><a href="'+davidUrl.href+'" target="_blank" rel="noopener noreferrer">Ouvrir le guide de David · avec tarifs</a></p><p style="margin:7px 0"><a href="'+solineUrl.href+'" target="_blank" rel="noopener noreferrer">Ouvrir le guide de Soline · sans tarifs · DAY\'FI obligatoires</a></p><p style="margin:7px 0"><a href="'+familyUrl.href+'" target="_blank" rel="noopener noreferrer">Ouvrir le Guide Famille · sans tarifs · DAY\'FI facultatifs</a></p><p style="margin:7px 0 0;color:var(--ink-soft)">Le guide Famille partage le contenu sans tarifs de Soline, mais les journées restent toutes accessibles et les défis sont facultatifs.</p>';
  }
  function showSavedShareLinks(){
    try{const d=localStorage.getItem(STORE_DAVID),s=localStorage.getItem(STORE_SOLINE);if(d&&s)renderShareLinks(d,s);}catch(e){}
  }
  window.FamilyPublication={version:5,prepare,login,logout,publish,showSavedShareLinks};
  window.familyPublicationLogin=login;window.familyPublicationLogout=logout;window.familyPublicationPublish=publish;
  showSavedShareLinks();
})();