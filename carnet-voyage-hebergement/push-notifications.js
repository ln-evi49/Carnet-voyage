// Gestion des notifications programmées du carnet et des guides.
const FB_VER = "10.12.2";
const FB_BASE = "https://www.gstatic.com/firebasejs/" + FB_VER + "/";
const VAPID_PUBLIC_KEY = "REMPLACER_PAR_LA_CLE_PUBLIQUE_VAPID";
const ROLES = [
  ["carnet", "Carnet"],
  ["helene", "Hélène"],
  ["david", "David"],
  ["soline", "Soline"],
  ["family", "Famille"]
];
let pushDb = null, pushFs = null, pushRole = "carnet";
let pushModal = null;

function currentTripCode() {
  try { return localStorage.getItem("trip-sync-code") || ""; } catch (_) { return ""; }
}
function guideLinks() {
  const links = Object.assign({}, window.GUIDE_LINKS || (window.familyClockTrip && window.familyClockTrip.guideLinks) || {});
  const keys = { helene:"family-guide-helene-share-id-v1", david:"family-guide-david-share-id-v1", soline:"family-guide-soline-share-id-v1", family:"family-guide-family-share-id-v1" };
  Object.entries(keys).forEach(([role,key]) => {
    if (!/^[a-f0-9]{48}$/i.test(String(links[role] || ""))) {
      try { const saved = localStorage.getItem(key); if (/^[a-f0-9]{48}$/i.test(String(saved || ""))) links[role] = saved; } catch (_) {}
    }
  });
  const ownId = new URLSearchParams(location.search).get("id") || "";
  const ownRole = currentRole();
  if (ownId && ["helene","david","soline","family"].includes(ownRole) && !links[ownRole]) links[ownRole] = ownId;
  return links;
}
function currentVoyageKey() {
  const links = guideLinks();
  const key = links.david || links.helene || links.soline || links.family || currentTripCode();
  if (!key) throw new Error("Les guides doivent d'abord être publiés depuis le carnet pour relier leurs notifications.");
  return key;
}
function currentRole() {
  const role = new URLSearchParams(location.search).get("role");
  return ROLES.some(([id]) => id === role) ? role : "carnet";
}
function roleLabel(id) {
  const item = ROLES.find(([key]) => key === id);
  return item ? item[1] : id;
}
function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function urlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function endpointId(endpoint) {
  const bytes = new TextEncoder().encode(endpoint);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
async function initPushFirebase() {
  if (pushDb && pushFs) return;
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey) throw new Error("La configuration Firebase du voyage est introuvable.");
  const [appMod, fsMod] = await Promise.all([
    import(FB_BASE + "firebase-app.js"),
    import(FB_BASE + "firebase-firestore.js")
  ]);
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
  pushFs = fsMod;
  pushDb = fsMod.getFirestore(app);
}
function currentVoyageKey() {
  const code = currentTripCode();
  if (!code) throw new Error("La synchronisation du voyage n'est pas activée sur cet appareil. Active-la d'abord pour rattacher les notifications au bon voyage.");
  return code;
}
async function enablePushForCurrentRole() {
  await initPushFirebase();
  const voyageKey = currentVoyageKey();
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("Ce navigateur ne prend pas en charge les notifications push.");
  }
  if (VAPID_PUBLIC_KEY.startsWith("REMPLACER_")) {
    throw new Error("Le service push doit encore être configuré avec sa clé publique Firebase (voir NOTIFICATIONS-PUSH.md).");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Les notifications ne sont pas autorisées sur cet appareil.");
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
  }
  const json = subscription.toJSON();
  const id = await endpointId(subscription.endpoint);
  await pushFs.setDoc(pushFs.doc(pushDb, "pushSubscriptions", id), {
    voyageKey,
    recipientId: pushRole,
    endpoint: subscription.endpoint,
    expirationTime: json.expirationTime || null,
    keys: json.keys || {},
    updatedAt: pushFs.Timestamp.now(),
    userAgent: navigator.userAgent.slice(0, 250)
  }, { merge: true });
  return "Cet appareil est inscrit pour recevoir les notifications du rôle " + roleLabel(pushRole) + ".";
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
        <label for="tripPushMessage">Message à envoyer</label>
        <textarea id="tripPushMessage" rows="3" maxlength="240" required placeholder="Ex. Pensez à prendre vos passeports !"></textarea>
        <div class="trip-push-datetime"><div><label for="tripPushDate">Date</label><input id="tripPushDate" type="date" required></div><div><label for="tripPushTime">Heure</label><input id="tripPushTime" type="time" required></div></div>
        <fieldset><legend>Destinataires</legend><div class="trip-push-recipients" id="tripPushRecipients"></div></fieldset>
        <button type="submit" class="trip-push-submit">Programmer la notification</button>
        <p id="tripPushFormStatus" role="status" aria-live="polite"></p>
      </form>
      <div class="trip-push-upcoming"><h3>À venir et historique</h3><div id="tripPushList">Chargement…</div></div>
      <p class="trip-push-footnote">L'envoi en arrière-plan nécessite l'activation du service serveur Firebase.</p>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector(".trip-push-close").addEventListener("click", closePushNotifications);
  overlay.addEventListener("click", e => { if (e.target === overlay) closePushNotifications(); });
  overlay.querySelector("#tripPushEnable").addEventListener("click", async () => {
    const status = overlay.querySelector("#tripPushDeviceStatus");
    status.textContent = "Activation en cours…";
    try { status.textContent = await enablePushForCurrentRole(); }
    catch (e) { status.textContent = e.message || String(e); }
  });
  overlay.querySelector("#tripPushForm").addEventListener("submit", savePushSchedule);
  const recipients = overlay.querySelector("#tripPushRecipients");
  recipients.innerHTML = ROLES.map(([id,label]) => `<label><input type="checkbox" value="${id}" ${id === pushRole ? "checked" : ""}><span>${label}</span></label>`).join("");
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
    const later = new Date(now.getTime() + 60 * 60000);
    modal.querySelector("#tripPushTime").value = later.toTimeString().slice(0,5);
  }
  loadPushSchedules();
}
function closePushNotifications() {
  if (pushModal) pushModal.classList.remove("open");
}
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
    await pushFs.addDoc(pushFs.collection(pushDb, "pushSchedules"), {
      voyageKey,
      title: "Carnet de voyage",
      body,
      recipients,
      sendAt: pushFs.Timestamp.fromDate(sendAt),
      status: "scheduled",
      createdAt: pushFs.Timestamp.now(),
      createdByRole: pushRole,
      source: pushRole === "carnet" ? "carnet" : "guide",
      url: "./"
    });
    pushModal.querySelector("#tripPushMessage").value = "";
    status.textContent = "Notification programmée.";
    await loadPushSchedules();
  } catch (e) {
    status.textContent = e.message || String(e);
  }
}
async function loadPushSchedules() {
  if (!pushModal || !pushModal.classList.contains("open")) return;
  const host = pushModal.querySelector("#tripPushList");
  try {
    await initPushFirebase();
    const voyageKey = currentVoyageKey();
    const snap = await pushFs.getDocs(pushFs.query(
      pushFs.collection(pushDb, "pushSchedules"),
      pushFs.where("voyageKey", "==", voyageKey)
    ));
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a,b) => (a.sendAt?.toMillis?.() || 0) - (b.sendAt?.toMillis?.() || 0));
    if (!items.length) { host.textContent = "Aucune notification programmée pour ce voyage."; return; }
    host.innerHTML = items.map(item => {
      const when = item.sendAt && item.sendAt.toDate ? new Intl.DateTimeFormat("fr-FR", {dateStyle:"medium",timeStyle:"short"}).format(item.sendAt.toDate()) : "Date inconnue";
      const names = (item.recipients || []).map(roleLabel).join(", ");
      const canCancel = item.status === "scheduled";
      return `<article class="trip-push-item"><div><strong>${escapeHtml(when)}</strong><small>${escapeHtml(names)} · ${escapeHtml(item.status || "programmé")}</small><p>${escapeHtml(item.body || "")}</p></div>${canCancel ? `<button type="button" data-cancel="${escapeHtml(item.id)}">Annuler</button>` : ""}</article>`;
    }).join("");
    host.querySelectorAll("[data-cancel]").forEach(button => button.addEventListener("click", async () => {
      try {
        await pushFs.deleteDoc(pushFs.doc(pushDb, "pushSchedules", button.dataset.cancel));
        await loadPushSchedules();
      } catch (e) { host.textContent = "Impossible d'annuler : " + (e.message || e); }
    }));
  } catch (e) {
    host.textContent = e.message || String(e);
  }
}
function mountPushNotifications() {
  pushRole = currentRole();
  const host = document.getElementById("push-notifications-panel");
  if (host) {
    host.innerHTML = `<div class="trip-push-settings-card"><h2>🔔 Notifications programmées</h2><p>Crée un rappel avec une date, une heure et les destinataires de ton choix.</p><button type="button" id="tripPushOpenFromGuide">Gérer les notifications</button></div>`;
    host.querySelector("#tripPushOpenFromGuide").addEventListener("click", openPushNotifications);
  }
  if (pushRole === "carnet") {
    const nav = document.querySelector(".side-menu");
    if (nav && !document.getElementById("sideMenuPushNotifications")) {
      const button = document.createElement("button");
      button.id = "sideMenuPushNotifications";
      button.className = "side-menu-item";
      button.type = "button";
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
