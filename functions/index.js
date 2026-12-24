const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const crypto = require("crypto");
const { defineSecret, defineString } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp, FieldValue } = require("firebase-admin/firestore");
const webpush = require("web-push");

initializeApp();
const db = getFirestore();
const vapidPrivateKey = defineSecret("VAPID_PRIVATE_KEY");
const vapidPublicKey = defineString("VAPID_PUBLIC_KEY");
const vapidSubject = defineString("VAPID_SUBJECT");


const VALID_ROLES = ["carnet", "helene", "david", "soline", "family"];
function requireSignedIn(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Connexion anonyme Firebase requise.");
}
function validateVoyageKey(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{48}$/i.test(value)) {
    throw new HttpsError("invalid-argument", "Identifiant de voyage invalide.");
  }
  return value;
}

exports.registerPushSubscription = onCall({ region: "europe-west1" }, async request => {
  requireSignedIn(request);
  const data = request.data || {};
  const voyageKey = validateVoyageKey(data.voyageKey);
  const recipientId = String(data.recipientId || "");
  const sub = data.subscription || {};
  if (!VALID_ROLES.includes(recipientId) || typeof sub.endpoint !== "string" ||
      !sub.endpoint.startsWith("https://") || !sub.keys ||
      typeof sub.keys.p256dh !== "string" || typeof sub.keys.auth !== "string") {
    throw new HttpsError("invalid-argument", "Abonnement de notification invalide.");
  }
  const id = crypto.createHash("sha256").update(sub.endpoint).digest("hex");
  await db.collection("pushSubscriptions").doc(id).set({
    voyageKey, recipientIds: FieldValue.arrayUnion(recipientId), endpoint: sub.endpoint,
    expirationTime: sub.expirationTime || null, keys: sub.keys,
    updatedAt: Timestamp.now(),
    userAgent: String(data.userAgent || "").slice(0, 250)
  }, { merge: true });
  return { ok: true };
});

exports.createPushSchedule = onCall({ region: "europe-west1" }, async request => {
  requireSignedIn(request);
  const data = request.data || {};
  const voyageKey = validateVoyageKey(data.voyageKey);
  const body = String(data.body || "").trim();
  const recipients = Array.isArray(data.recipients) ? [...new Set(data.recipients)] : [];
  const sendAtMs = Number(data.sendAtMs);
  if (!body || body.length > 240) throw new HttpsError("invalid-argument", "Le message doit contenir de 1 à 240 caractères.");
  if (!recipients.length || recipients.length > 5 || recipients.some(role => !VALID_ROLES.includes(role))) {
    throw new HttpsError("invalid-argument", "Choisis un à cinq destinataires valides.");
  }
  if (!Number.isFinite(sendAtMs) || sendAtMs <= Date.now()) throw new HttpsError("invalid-argument", "La date d'envoi doit être dans le futur.");
  const ref = await db.collection("pushSchedules").add({
    voyageKey, title: "Carnet de voyage", body, recipients,
    sendAt: Timestamp.fromMillis(sendAtMs), status: "scheduled",
    createdAt: Timestamp.now(),
    createdByRole: VALID_ROLES.includes(data.createdByRole) ? data.createdByRole : "carnet"
  });
  return { id: ref.id };
});

exports.listPushSchedules = onCall({ region: "europe-west1" }, async request => {
  requireSignedIn(request);
  const voyageKey = validateVoyageKey(request.data && request.data.voyageKey);
  const snap = await db.collection("pushSchedules").where("voyageKey", "==", voyageKey).limit(100).get();
  const items = snap.docs.map(d => {
    const v = d.data();
    return {
      id: d.id, body: v.body || "", title: v.title || "",
      recipients: Array.isArray(v.recipients) ? v.recipients : [],
      status: v.status || "scheduled",
      sendAtMs: v.sendAt && typeof v.sendAt.toMillis === "function" ? v.sendAt.toMillis() : 0,
      noSubscribers: !!v.noSubscribers,
      deliveryCount: Number(v.deliveryCount || 0)
    };
  }).sort((a,b) => a.sendAtMs - b.sendAtMs);
  return { items };
});

exports.cancelPushSchedule = onCall({ region: "europe-west1" }, async request => {
  requireSignedIn(request);
  const data = request.data || {};
  const voyageKey = validateVoyageKey(data.voyageKey);
  const id = String(data.scheduleId || "");
  if (!/^[A-Za-z0-9_-]{10,150}$/.test(id)) throw new HttpsError("invalid-argument", "Identifiant de notification invalide.");
  const ref = db.collection("pushSchedules").doc(id);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().voyageKey !== voyageKey) throw new HttpsError("not-found", "Notification introuvable.");
    if (snap.data().status !== "scheduled") throw new HttpsError("failed-precondition", "Cette notification a déjà été prise en charge.");
    tx.update(ref, { status: "cancelled", cancelledAt: Timestamp.now() });
  });
  return { ok: true };
});

exports.dispatchDuePushNotifications = onSchedule({
  schedule: "every 1 minutes",
  timeZone: "Europe/Paris",
  region: "europe-west1",
  secrets: [vapidPrivateKey],
  timeoutSeconds: 120,
  memory: "256MiB"
}, async () => {
  webpush.setVapidDetails(vapidSubject.value(), vapidPublicKey.value(), vapidPrivateKey.value());
  const now = Timestamp.now();
  const due = await db.collection("pushSchedules")
    .where("status", "==", "scheduled")
    .where("sendAt", "<=", now)
    .limit(50)
    .get();

  for (const scheduleDoc of due.docs) {
    const claimed = await db.runTransaction(async tx => {
      const fresh = await tx.get(scheduleDoc.ref);
      if (!fresh.exists || fresh.data().status !== "scheduled") return false;
      tx.update(scheduleDoc.ref, { status: "processing", processingAt: Timestamp.now() });
      return true;
    });
    if (!claimed) continue;

    const item = scheduleDoc.data();
    try {
      const recipients = Array.isArray(item.recipients) ? item.recipients.filter(x => typeof x === "string") : [];
      if (!item.voyageKey || recipients.length === 0) throw new Error("Aucun destinataire défini.");
      const subsSnap = await db.collection("pushSubscriptions")
        .where("voyageKey", "==", item.voyageKey)
        .get();

      const payload = JSON.stringify({
        title: item.title || "Carnet de voyage",
        body: item.body || "Tu as une nouvelle notification.",
        url: item.url || "./",
        tag: "trip-" + scheduleDoc.id
      });
      let sent = 0, expired = 0, failed = 0;
      for (const subDoc of subsSnap.docs) {
        const sub = subDoc.data();
        const subscribedRoles = Array.isArray(sub.recipientIds) ? sub.recipientIds : [sub.recipientId].filter(Boolean);
        if (!subscribedRoles.some(role => recipients.includes(role))) continue;
        if (!sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) continue;
        try {
          await webpush.sendNotification({
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime || null,
            keys: sub.keys
          }, payload, { TTL: 86400, urgency: "normal" });
          sent++;
        } catch (error) {
          if (error.statusCode === 404 || error.statusCode === 410) {
            await subDoc.ref.delete();
            expired++;
          } else {
            failed++;
            console.error("Échec push", scheduleDoc.id, error.statusCode || error.message);
          }
        }
      }
      await scheduleDoc.ref.update({
        status: "sent",
        sentAt: Timestamp.now(),
        deliveryCount: sent,
        expiredSubscriptions: expired,
        failedDeliveries: failed,
        noSubscribers: subsSnap.empty
      });
    } catch (error) {
      await scheduleDoc.ref.update({
        status: "error",
        error: String(error && error.message || error).slice(0, 500),
        failedAt: Timestamp.now()
      });
      console.error("Notification non envoyée", scheduleDoc.id, error);
    }
  }
});
