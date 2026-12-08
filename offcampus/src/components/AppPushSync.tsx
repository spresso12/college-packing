"use client";
// Runs on every page inside the iPhone app (renders nothing):
// - signed in, notifications allowed: tells our server this phone's push
//   address. Apple can change it, so we refresh it each time the app opens.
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
    if (doneThisLaunch || appPush.turnedOff()) return;
    doneThisLaunch = true;
    (async () => {
      // Only if the student already said yes: we never pop the question up here.
      if ((await appPush.permission()) !== "granted") return;
      await saveAppPushToken(await appPush.register());
    })().catch(() => {});
  }, [signedIn]);
  return null;
}
