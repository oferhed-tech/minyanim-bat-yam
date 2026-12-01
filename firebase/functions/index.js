// Sends a push notification to every registered phone when an admin publishes an announcement with "push" checked.
// Deploy: firebase deploy --only functions   (requires the Firebase Blaze plan)
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
initializeApp();

exports.notifyAnnouncement = onDocumentCreated({ document: 'announcements/{id}', region: 'europe-west1' }, async event => {
  const a = event.data && event.data.data();
  if (!a || !a.push) return;
  const db = getFirestore();
  const snap = await db.collection('pushTokens').get();
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 500) {
    const chunk = docs.slice(i, i + 500);
    const res = await getMessaging().sendEachForMulticast({
      tokens: chunk.map(d => d.get('token')),
      notification: { title: a.title || 'הודעה מהמועצה הדתית', body: (a.body || '').slice(0, 180) },
      data: { route: 'news', id: event.params.id },
      android: { priority: 'high', notification: { channelId: 'default' } },
      apns: { payload: { aps: { sound: 'default' } } },
    });
    // remove tokens of uninstalled apps
    await Promise.all(res.responses.map((r, k) => {
      const code = r.error && r.error.code;
      return code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token' ? chunk[k].ref.delete() : null;
    }));
  }
});
