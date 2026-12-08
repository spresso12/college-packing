// Ride notifications in the iPhone app: talks to the native code
// (AppPushPlugin in ios/App/App/AppDelegate.swift). On the website (not the
// app) this doesn't exist: appPushAvailable() is false and web push is used.
import { Capacitor, registerPlugin } from "@capacitor/core";

export type AppPushPermission = "granted" | "denied" | "prompt";

type Plugin = {
  status(): Promise<{ permission: AppPushPermission }>;
  register(options: { site: string }): Promise<{ token: string; sandbox: boolean }>;
};

const AppPush = registerPlugin<Plugin>("AppPush");

/** Only in the iPhone app (a version built with ride notifications). */
export function appPushAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("AppPush");
}

// Remembered on the phone: this phone's push address, and whether the student
// turned notifications off in OffCampus (so we don't turn them back on).
const TOKEN_KEY = "oc.appPush.token";
const OFF_KEY = "oc.appPush.off";
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}

export const appPush = {
  permission: async () => (await AppPush.status()).permission,
  /** Asks iPhone (shows the "Allow notifications?" popup the first time). */
  register: async () => {
    const result = await AppPush.register({ site: window.location.origin });
    write(TOKEN_KEY, result.token);
    write(OFF_KEY, null);
    return result;
  },
  savedToken: () => read(TOKEN_KEY),
  forgetToken: () => write(TOKEN_KEY, null),
  turnedOff: () => read(OFF_KEY) === "1",
  markOff: () => {
    write(OFF_KEY, "1");
    write(TOKEN_KEY, null);
  },
};
