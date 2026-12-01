// Push notifications (Android via Firebase Cloud Messaging, iPhone via APNs through FCM).
// Activates only in the installed app, and only once the Firebase project files are in place
// (android/app/google-services.json, ios/App/App/GoogleService-Info.plist). Otherwise it stays silent.
import { Capacitor } from '@capacitor/core';
import * as store from './store.js';
import { PUSH_READY } from './firebase-config.js';
import { S, toast } from './ui.js';

export const pushAvailable = () => PUSH_READY && Capacitor.isNativePlatform() && store.LIVE;
let started = false;
export async function initPush() {
  if (!pushAvailable() || started) return;
  started = true;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return;
    await PushNotifications.addListener('registration', tok => store.savePushToken(tok.value, Capacitor.getPlatform(), S.prefs.lang).catch(() => {}));
    await PushNotifications.addListener('registrationError', e => console.warn('push registration failed', e));
    await PushNotifications.addListener('pushNotificationReceived', n => toast(n.title || n.body || 'הודעה חדשה מהמועצה'));
    await PushNotifications.addListener('pushNotificationActionPerformed', () => { location.hash = 'news'; });
    await PushNotifications.register();
  } catch (e) { console.warn('push unavailable', e); started = false; }
}
