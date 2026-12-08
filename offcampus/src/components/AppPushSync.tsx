"use client";
// Runs on every page inside the iPhone app (renders nothing):
// - signed in: notifications are on by default. The first time, iPhone asks
//   "Allow notifications?"; after that we tell our server this phone's push
//   address each time the app opens (Apple can change it). Students who want
//   them off use iPhone Settings, like any app.
// - signed out: tells our server to stop sending to this phone, so the next
//   person to sign in here doesn't get your ride notifications.
import { useEffect } from "react";
import { appPush, appPushAvailable } from "@/lib/app-push";
import { forgetAppPushToken, saveAppPushToken } from "@/app/notifications/actions";

let doneThisLaunch = false;

export function AppPushSync({ signedIn }: { signedIn: boolean }) {
  useEffect(() => {
    if (!appPushAvailable()) return;
    if (!signedIn) {
      const token = appPush.savedToken();
      if (token) forgetAppPushToken(token).then(appPush.forgetToken, () => {});
      doneThisLaunch = false;
      return;
    }
    if (doneThisLaunch) return;
    doneThisLaunch = true;
    (async () => {
      // "denied" = turned off in iPhone Settings: respect it, don't ask again.
      if ((await appPush.permission()) === "denied") return;
      await saveAppPushToken(await appPush.register()); // asks the first time

    })().catch(() => {});
  }, [signedIn]);
  return null;
}
