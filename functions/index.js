const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret, defineString } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const webpush = require("web-push");

initializeApp();
const db = getFirestore();
const vapidPrivateKey = defineSecret("VAPID_PRIVATE_KEY");
const vapidPublicKey = defineString("VAPID_PUBLIC_KEY");
const vapidSubject = defineString("VAPID_SUBJECT", { default: "mailto:notifications@carnet-voyage.app" });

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
        .where("recipientId", "in", recipients.slice(0, 10))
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
