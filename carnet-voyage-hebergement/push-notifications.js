// Programmation des notifications pour le carnet et les quatre guides.
const FB_VER = "10.12.2";
const FB_BASE = "https://www.gstatic.com/firebasejs/" + FB_VER + "/";
const VAPID_PUBLIC_KEY = "BJZMjSpv4rdURh-z4qkLEPi3ehwODyN8oljSc7J1-mbzi_SUeeQkA20SdJTrgOFXFL9gLzlRWfvRcJz2Z11DDGc";
const ROLES = [["carnet","Carnet"],["helene","Hélène"],["david","David"],["soline","Soline"],["family","Famille"]];
let pushRole = "carnet", pushAuth = null, pushCallable = null, pushModal = null;

function currentRole() {
  const role = new URLSearchParams(location.search).get("role");
  if (ROLES.some(([id]) => id === role)) return role;
  return location.pathname.includes("/famille/") ? "family" : "carnet";
}
function roleLabel(id) { return (ROLES.find(([key]) => key === id) || [id,id])[1]; }
function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function guideLinks() {
  const links = Object.assign({}, window.GUIDE_LINKS || (window.familyClockTrip && window.familyClockTrip.guideLinks) || {});
  const keys = {helene:"family-guide-helene-share-id-v1",david:"family-guide-david-share-id-v1",soline:"family-guide-soline-share-id-v1",family:"family-guide-family-share-id-v1"};
  Object.entries(keys).forEach(([role,key]) => {
    if (!/^[a-f0-9]{48}$/i.test(String(links[role] || ""))) {
      try { const saved = localStorage.getItem(key); if (/^[a-f0-9]{48}$/i.test(String(saved || ""))) links[role] = saved; } catch (_) {}
    }
  });
  const ownId = new URLSearchParams(location.search).get("id") || "";
  if (ownId && ["helene","david","soline","family"].includes(pushRole) && !links[pushRole]) links[pushRole] = ownId;
  return links;
}
function currentVoyageKey() {
  const links = guideLinks();
  const key = links.david || links.helene || links.soline || links.family;
  if (!/^[a-f0-9]{48}$/i.test(String(key || ""))) {
    throw new Error("Publie d'abord les quatre guides depuis le carnet pour les relier aux notifications.");
  }
  return key;
}
async function initPushFirebase() {
  if (pushCallable) return;
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey) throw new Error("La configuration Firebase du voyage est introuvable.");
  const [appMod, authMod, functionsMod] = await Promise.all([
    import(FB_BASE + "firebase-app.js"),
    import(FB_BASE + "firebase-auth.js"),
    import(FB_BASE + "firebase-functions.js")
  ]);
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
  pushAuth = authMod.getAuth(app);
  if (!pushAuth.currentUser) await authMod.signInAnonymously(pushAuth);
  const functions = functionsMod.getFunctions(app, "europe-west1");
  pushCallable = name => functionsMod.httpsCallable(functions, name);
}
function urlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function enablePushForCurrentRole(permissionPromise) {
  await initPushFirebase();
  const voyageKey = currentVoyageKey();
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("Ce navigateur ne prend pas en charge les notifications push.");
  }
  if (VAPID_PUBLIC_KEY.startsWith("REMPLACER_")) {
    throw new Error("La clé publique Web Push doit encore être configurée (voir NOTIFICATIONS-PUSH.md).");
  }
  const permission = await permissionPromise;
  if (permission !== "granted") throw new Error("Les notifications ne sont pas autorisées sur cet appareil.");
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
  });
  await pushCallable("registerPushSubscription")({
    voyageKey,
    recipientId: pushRole,
    subscription: subscription.toJSON(),
    userAgent: navigator.userAgent.slice(0,250)
  });
  return "Cet appareil est inscrit pour recevoir les notifications du profil " + roleLabel(pushRole) + ".";
}
function injectPushStyles() {
  if (document.getElementById("trip-push-styles")) return;
  const style = document.createElement("style");
  style.id = "trip-push-styles";
  style.textContent = `
  .trip-push-overlay{position:fixed;inset:0;z-index:20000;background:#211b30a8;display:none;align-items:center;justify-content:center;padding:14px}
  .trip-push-overlay.open{display:flex}
  .trip-push-modal{width:min(560px,100%);max-height:92dvh;overflow:auto;background:var(--paper-raised,#fff);color:var(--ink,#30283b);border-radius:20px;padding:18px;box-shadow:0 16px 55px #17112655;font:inherit}
  .trip-push-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.trip-push-head h2{margin:0;font-size:1.2rem}.trip-push-head p{margin:4px 0 14px;color:var(--ink-soft,#687087);font-size:.86rem}
  .trip-push-close{border:0;background:transparent;color:inherit;font-size:28px;line-height:1;cursor:pointer}
  .trip-push-permission{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;border:1px solid var(--line,#ddd);border-radius:13px;margin:6px 0 16px}
  .trip-push-permission strong,.trip-push-permission small{display:block}.trip-push-permission small{font-size:.76rem;color:var(--ink-soft,#687087);margin-top:3px}
  .trip-push-modal button{cursor:pointer;border:0;border-radius:10px;padding:9px 13px;font:inherit;font-weight:800;background:var(--palette-accent,#9b80bd);color:white}
  .trip-push-modal form>label,.trip-push-datetime label{display:block;font-weight:800;font-size:.88rem;margin:10px 0 5px}
  .trip-push-modal textarea,.trip-push-modal input[type=date],.trip-push-modal input[type=time]{width:100%;border:1px solid var(--line,#ddd);border-radius:10px;background:var(--paper,#fff);color:var(--ink,#30283b);padding:10px;font:inherit}
  .trip-push-datetime{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .trip-push-modal fieldset{border:1px solid var(--line,#ddd);border-radius:12px;margin:13px 0;padding:10px}
  .trip-push-modal legend{font-weight:800;padding:0 5px}.trip-push-recipients{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .trip-push-recipients label{display:flex;align-items:center;gap:7px;font-size:.88rem}
  .trip-push-submit{width:100%;margin-top:3px}.trip-push-modal #tripPushFormStatus{font-size:.82rem;color:var(--ink-soft,#687087);min-height:1.2em}
  .trip-push-upcoming{border-top:1px solid var(--line,#ddd);margin-top:13px;padding-top:12px}.trip-push-upcoming h3{margin:0 0 8px;font-size:1rem}
  .trip-push-item{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid var(--line,#ddd);border-radius:11px;padding:9px;margin:7px 0}
  .trip-push-item strong,.trip-push-item small{display:block}.trip-push-item small{font-size:.75rem;color:var(--ink-soft,#687087)}.trip-push-item p{margin:4px 0 0;font-size:.86rem;overflow-wrap:anywhere}
  .trip-push-item button{flex:none;background:#a84e5a}.trip-push-footnote{font-size:.73rem;color:var(--ink-soft,#687087);margin:12px 0 0}
  .trip-push-panel{margin-top:16px}.trip-push-settings-card{border:1px solid var(--line,#ddd);border-radius:15px;padding:14px;background:var(--paper-raised,#fff)}.trip-push-settings-card h2{margin:0 0 5px;font-size:1rem}.trip-push-settings-card p{margin:0 0 10px;color:var(--ink-soft,#687087);font-size:.86rem}.trip-push-settings-card button{border:0;border-radius:10px;padding:9px 13px;font:inherit;font-weight:800;background:var(--palette-accent,#9b80bd);color:white;cursor:pointer}
  /* Contraste des cartes de notifications dans les paramètres en thème sombre. */
  :root[data-theme="dark"] .trip-push-settings-card,
  :root[data-theme="dark"] .trip-push-modal{
    background:#211c29!important;color:#eee8f5!important;border-color:#51465e!important
  }
  :root[data-theme="dark"] .trip-push-settings-card p,
  :root[data-theme="dark"] .trip-push-modal .trip-push-head p{
    color:#c8bfd1!important
  }
  :root[data-theme="system"] .trip-push-settings-card,
  :root[data-theme="system"] .trip-push-modal{
    background:#211c29!important;color:#eee8f5!important;border-color:#51465e!important
  }
  :root[data-theme="system"] .trip-push-settings-card p,
  :root[data-theme="system"] .trip-push-modal .trip-push-head p{
    color:#c8bfd1!important
  }
  @media(prefers-color-scheme:dark){
    :root[data-theme="system"] .trip-push-settings-card,
    :root[data-theme="system"] .trip-push-modal{
      background:#211c29!important;color:#eee8f5!important;border-color:#51465e!important
    }
    :root[data-theme="system"] .trip-push-settings-card p,
    :root[data-theme="system"] .trip-push-modal .trip-push-head p{color:#c8bfd1!important}
  }
  @media(max-width:390px){.trip-push-modal{padding:14px}.trip-push-permission{align-items:flex-start;flex-direction:column}.trip-push-item{align-items:flex-start}.trip-push-item button{font-size:.78rem}}
  `;
  document.head.appendChild(style);
}
function createPushModal() {
  if (pushModal) return pushModal;
  const overlay = document.createElement("div");
  overlay.id = "tripPushOverlay";
  overlay.className = "trip-push-overlay";
  overlay.innerHTML = `
    <div class="trip-push-modal" role="dialog" aria-modal="true" aria-labelledby="tripPushTitle">
      <div class="trip-push-head"><div><h2 id="tripPushTitle">🔔 Notifications du voyage</h2><p>Programme un message pour un ou plusieurs guides.</p></div><button type="button" class="trip-push-close" aria-label="Fermer">×</button></div>
      <div class="trip-push-permission"><div><strong>Recevoir les notifications sur cet appareil</strong><small id="tripPushDeviceStatus">Autorise les notifications pour ce profil.</small></div><button type="button" id="tripPushEnable">Activer</button></div>
      <form id="tripPushForm">
        <label for="tripPushMessage">Message à envoyer</label><textarea id="tripPushMessage" rows="3" maxlength="240" required placeholder="Ex. Pensez à prendre vos passeports !"></textarea>
        <div class="trip-push-datetime"><div><label for="tripPushDate">Date</label><input id="tripPushDate" type="date" required></div><div><label for="tripPushTime">Heure</label><input id="tripPushTime" type="time" required></div></div>
        <fieldset><legend>Destinataires</legend><div class="trip-push-recipients" id="tripPushRecipients"></div></fieldset>
        <button type="submit" class="trip-push-submit">Programmer la notification</button><p id="tripPushFormStatus" role="status" aria-live="polite"></p>
      </form>
      <div class="trip-push-upcoming"><h3>À venir et historique</h3><div id="tripPushList">Chargement…</div></div>
      <p class="trip-push-footnote">L'envoi même lorsque l'application est fermée nécessite le déploiement du service serveur Firebase.</p>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector(".trip-push-close").addEventListener("click", closePushNotifications);
  overlay.addEventListener("click", e => { if (e.target === overlay) closePushNotifications(); });
  overlay.querySelector("#tripPushEnable").addEventListener("click", async () => {
    const status = overlay.querySelector("#tripPushDeviceStatus");
    status.textContent = "Activation en cours…";
    try {
      if (!("Notification" in window)) throw new Error("Les notifications ne sont pas prises en charge sur cet appareil.");
      const permissionPromise = Notification.requestPermission();
      status.textContent = await enablePushForCurrentRole(permissionPromise);
    } catch (e) { status.textContent = e.message || String(e); }
  });
  overlay.querySelector("#tripPushForm").addEventListener("submit", savePushSchedule);
  overlay.querySelector("#tripPushRecipients").innerHTML = ROLES.map(([id,label]) => `<label><input type="checkbox" value="${id}" ${id === pushRole ? "checked" : ""}><span>${label}</span></label>`).join("");
  pushModal = overlay;
  return overlay;
}
function openPushNotifications() {
  const modal = createPushModal();
  modal.classList.add("open");
  const date = modal.querySelector("#tripPushDate");
  if (!date.value) {
    const now = new Date();
    date.value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
    modal.querySelector("#tripPushTime").value = new Date(now.getTime() + 3600000).toTimeString().slice(0,5);
  }
  loadPushSchedules();
}
function closePushNotifications() { if (pushModal) pushModal.classList.remove("open"); }
async function savePushSchedule(event) {
  event.preventDefault();
  const status = pushModal.querySelector("#tripPushFormStatus");
  status.textContent = "Enregistrement…";
  try {
    await initPushFirebase();
    const voyageKey = currentVoyageKey();
    const body = pushModal.querySelector("#tripPushMessage").value.trim();
    const dateValue = pushModal.querySelector("#tripPushDate").value;
    const timeValue = pushModal.querySelector("#tripPushTime").value;
    const recipients = Array.from(pushModal.querySelectorAll("#tripPushRecipients input:checked")).map(el => el.value);
    const links = guideLinks();
    const missing = recipients.filter(role => role !== "carnet" && !links[role]);
    if (missing.length) throw new Error("Lien de guide manquant pour : " + missing.map(roleLabel).join(", ") + ". Republie les quatre guides depuis le carnet.");
    if (!body) throw new Error("Écris le message à envoyer.");
    if (!dateValue || !timeValue) throw new Error("Choisis une date et une heure.");
    if (!recipients.length) throw new Error("Choisis au moins un destinataire.");
    const sendAt = new Date(dateValue + "T" + timeValue + ":00");
    if (Number.isNaN(sendAt.getTime()) || sendAt.getTime() <= Date.now()) throw new Error("Choisis une date et une heure dans le futur.");
    await pushCallable("createPushSchedule")({voyageKey,body,recipients,sendAtMs:sendAt.getTime(),createdByRole:pushRole});
    pushModal.querySelector("#tripPushMessage").value = "";
    status.textContent = "Notification programmée.";
    await loadPushSchedules();
  } catch (e) { status.textContent = e.message || String(e); }
}
async function loadPushSchedules() {
  if (!pushModal || !pushModal.classList.contains("open")) return;
  const host = pushModal.querySelector("#tripPushList");
  try {
    await initPushFirebase();
    const result = await pushCallable("listPushSchedules")({voyageKey:currentVoyageKey()});
    const items = result.data.items || [];
    if (!items.length) { host.textContent = "Aucune notification programmée pour ce voyage."; return; }
    host.innerHTML = items.map(item => {
      const when = item.sendAtMs ? new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(item.sendAtMs)) : "Date inconnue";
      const names = (item.recipients || []).map(roleLabel).join(", ");
      const statusNames = {scheduled:"programmée",processing:"en cours d'envoi",sent:"envoyée",cancelled:"annulée",error:"erreur"};
      const statusText = item.status === "sent" && item.noSubscribers ? "aucun appareil inscrit" : (statusNames[item.status] || item.status || "programmée");
      const deliveryText = item.status === "sent" && item.deliveryCount ? " · " + item.deliveryCount + " appareil(s)" : "";
      const canCancel = item.status === "scheduled";
      return `<article class="trip-push-item"><div><strong>${escapeHtml(when)}</strong><small>${escapeHtml(names)} · ${escapeHtml(statusText)}${escapeHtml(deliveryText)}</small><p>${escapeHtml(item.body || "")}</p></div>${canCancel ? `<button type="button" data-cancel="${escapeHtml(item.id)}">Annuler</button>` : ""}</article>`;
    }).join("");
    host.querySelectorAll("[data-cancel]").forEach(button => button.addEventListener("click", async () => {
      try { await pushCallable("cancelPushSchedule")({voyageKey:currentVoyageKey(),scheduleId:button.dataset.cancel}); await loadPushSchedules(); }
      catch (e) { host.textContent = "Impossible d'annuler : " + (e.message || e); }
    }));
  } catch (e) { host.textContent = e.message || String(e); }
}
function mountPushNotifications() {
  pushRole = currentRole();
  injectPushStyles();
  const host = document.getElementById("push-notifications-panel");
  if (host) {
    host.classList.add("trip-push-panel");
    host.innerHTML = `<div class="trip-push-settings-card"><h2>🔔 Notifications programmées</h2><p>Crée un rappel avec une date, une heure et les destinataires de ton choix.</p><button type="button" id="tripPushOpenFromGuide">Gérer les notifications</button></div>`;
    host.querySelector("#tripPushOpenFromGuide").addEventListener("click", openPushNotifications);
  }
  if (pushRole === "carnet") {
    const nav = document.querySelector(".side-menu");
    if (nav && !document.getElementById("sideMenuPushNotifications")) {
      const button = document.createElement("button");
      button.id = "sideMenuPushNotifications"; button.className = "side-menu-item"; button.type = "button";
      button.textContent = "🔔 Notifications";
      button.addEventListener("click", () => { if (typeof window.toggleSideMenu === "function") window.toggleSideMenu(false); openPushNotifications(); });
      const settings = nav.querySelector(".side-menu-settings");
      nav.insertBefore(button, settings || null);
    }
  }
}
window.openPushNotifications = openPushNotifications;
window.closePushNotifications = closePushNotifications;
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountPushNotifications, {once:true});
else mountPushNotifications();
