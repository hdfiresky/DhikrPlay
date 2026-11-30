import { PermissionsAndroid, Platform } from 'react-native';

/**
 * Android 13+ requires notification permission for the ongoing session
 * controls. Playback still works if it is declined, so this never throws.
 */
export async function ensureNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  try {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
  } catch {
    // The session still runs without the notification permission.
  }
}
