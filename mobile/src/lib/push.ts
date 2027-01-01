import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { reportError } from './errors';
import { t } from './i18n';
import { supabase } from './supabase';

// Push notifications: jobs assigned, payments received, plan ending, services due and messages from
// the TiruFix team. The phone's Firebase token is saved for the signed-in user (save_push_token)
// and removed on sign-out. Tapping a notification opens the screen named in its data.link.

let savedToken = '';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

export async function registerForPush() {
  if (Platform.OS !== 'android') return;
  try {
    // Android 13+ asks for permission only once a channel exists.
    await Notifications.setNotificationChannelAsync('default', { name: t('Alerts'), importance: 6 /* AndroidImportance.HIGH */ });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;
    // Builds without Firebase set up have no token; the app works the same without pushes.
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (typeof token !== 'string' || !token || token === savedToken) return;
    const { error } = await supabase.rpc('save_push_token', { device_token: token });
    if (error) reportError(error, 'registerForPush');
    else savedToken = token;
  } catch {
    // No permission prompt or no Firebase: nothing to save.
  }
}

// Call before signing out, while the session can still remove its own token.
export async function forgetPushToken() {
  if (!savedToken) return;
  const token = savedToken;
  savedToken = '';
  await supabase.rpc('forget_push_token', { device_token: token }).then(() => undefined, () => undefined);
}

function linkOf(response: Notifications.NotificationResponse | null): string {
  const data = (response?.notification.request.content.data || {}) as Record<string, unknown>;
  let link = data.link;
  if (typeof link !== 'string' && typeof data.dataString === 'string') {
    try { link = (JSON.parse(data.dataString) as Record<string, unknown>).link; } catch { link = ''; }
  }
  return typeof link === 'string' && link.startsWith('/') ? link : '';
}

// Registers the phone once the workspace is open, and opens tapped notifications.
export function usePushNotifications(ready: boolean, userId: string | undefined) {
  useEffect(() => {
    if (ready && userId) registerForPush();
  }, [ready, userId]);

  useEffect(() => {
    if (!ready) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const link = linkOf(response);
      if (link) router.push(link as Href);
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      open(last);
      Notifications.clearLastNotificationResponse();
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [ready]);
}
