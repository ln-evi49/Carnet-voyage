/* Préparation des deux versions du guide familial.
   Ce module ne publie rien et ne contacte aucun service distant.
   Il construit deux objets distincts à partir de l'état privé du carnet. */
(function(){
  'use strict';

  const DAY_FIELDS = [
    'id','title','date','color','departure','weather','weatherAuto','attention',
    'morningAddress','steps','nextDeparture','nextInfo','region','dailyQuizRequired','dailyQuizQuestions'
  ];
  const ACTIVITY_FIELDS = [
    'id','category','icon','timeStart','timeEnd','endNextDay','duration',
    'walkLegs','walkFromCustomLabel','walk','walkTransport','title','address',
    'openingHours','meetingAddress','lastEntryTime','hike','hikeElevationGain',
    'hikeElevationLoss','hikeDifficulty','hikeWebsite','ticketLinks','websiteLinks',
    'ticket','website','siteName','phone','bookingPlatform','accommodationRooms',
    'accommodationNights','accommodationBeds','accommodationBreakfast','accommodationWifi',
    'accommodationParking','accommodationCoffee','accommodationCleaning','accommodationExtra',
    'accommodationAmenities','accommodationOther','cancellation','attention','info',
    'alert','alertText','alertColor','surprise','image','hikePhoto'
  ];
  const DAVID_PRICE_FIELDS = [
    'price','priceCurrency','priceRate','priceRateDate','priceEURMin','priceEURMax',
    'priceTotal','priceParticipants','feeParking','feeGuide','feeOtherLabel','feeOther',
    'priceType','priceInfo','paymentCards','paymentCardOther','paymentMethod',
    'paymentStatus','paymentOther','cashbackSite','cashbackPercent','cashbackAmount',
    'countInTotals'
  ];

  function copyFields(source, fields){
    const out={};
    fields.forEach(key=>{
      if(Object.prototype.hasOwnProperty.call(source,key) && source[key] !== undefined){
        out[key]=source[key];
      }
    });
    return out;
  }

  function safeImage(value, report){
    if(typeof value !== 'string' || !value) return '';
    if(/^https?:\/\//i.test(value)) return value;
    if(/^data:image\//i.test(value)) report.localImagesOmitted++;
    return '';
  }

  function copyLinks(value){
    if(!Array.isArray(value)) return [];
    return value.filter(x=>x && typeof x==='object').map(x=>copyFields(x,['label','title','url'])).filter(x=>x.url);
  }

  function copyPhotos(value, report){
    if(!Array.isArray(value)) return [];
    return value.filter(x=>x && typeof x==='object').map(photo=>{
      const p=copyFields(photo,['title','caption','alt','sourceUrl']);
      p.url=safeImage(photo.url,report);
      return p;
    }).filter(p=>p.url);
  }

  function copyActivity(activity, includePrices, report){
    const out=copyFields(activity,ACTIVITY_FIELDS);
    out.image=safeImage(activity.image,report);
    out.hikePhoto=safeImage(activity.hikePhoto,report);
    out.websiteLinks=copyLinks(activity.websiteLinks);
    out.ticketLinks=copyLinks(activity.ticketLinks);
    if(activity.parking && typeof activity.parking==='object'){
      out.parking=copyFields(activity.parking,includePrices
        ? ['type','price','addresses'] : ['type','addresses']);
    }
    if(includePrices){
      Object.assign(out,copyFields(activity,DAVID_PRICE_FIELDS));
    }
    return out;
  }

  function cleanDailyQuizQuestions(value){
    if(!Array.isArray(value)) return [];
    return value.filter(q=>q&&typeof q==='object').map(q=>{
      const choices=Array.isArray(q.choices)?q.choices.slice(0,4).map(v=>String(v??'').trim()):[];
      const question=String(q.question??'').trim();
      const correctIndex=Number.isInteger(Number(q.correctIndex))?Number(q.correctIndex):0;
      return {
        question:question,
        choices:choices,
        correctIndex:Math.max(0,Math.min(correctIndex,Math.max(0,choices.length-1))),
        explanation:String(q.explanation??'').trim()
      };
    }).filter(q=>q.question&&q.choices.length>=2&&q.choices.every(Boolean));
  }

  function buildVersion(state, includePrices, report){
    const source=state && typeof state==='object'?state:{};
    const out=copyFields(source,['tripName','tripPlace','travelers','startDate','endDate']);
    out.days=(Array.isArray(source.days)?source.days:[]).filter(d=>d&&typeof d==='object').map(day=>{
      const clean=copyFields(day,DAY_FIELDS);
      clean.dailyQuizQuestions=cleanDailyQuizQuestions(day.dailyQuizQuestions);
      clean.photos=copyPhotos(day.photos,report);
      clean.activities=(Array.isArray(day.activities)?day.activities:[])
        .filter(a=>a&&typeof a==='object')
        .map(a=>copyActivity(a,includePrices,report));
      return clean;
    });
    return out;
  }

  window.FamilyPublication={
    version:1,
    prepare:function(privateState){
      const davidReport={localImagesOmitted:0};
      const solineReport={localImagesOmitted:0};
      const david=buildVersion(privateState,true,davidReport);
      const soline=buildVersion(privateState,false,solineReport);
      return {
        david:david,
        soline:soline,
        report:{
          days:david.days.length,
          activities:david.days.reduce((n,d)=>n+d.activities.length,0),
          localImagesOmitted:davidReport.localImagesOmitted,
          privateNotesExcluded:true,
          solinePriceFieldsExcluded:true
        }
      };
    }
  };
})();