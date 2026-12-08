// The iPhone app (Capacitor). It's a thin native shell that shows the live
// OffCampus website, so every update you deploy reaches the app instantly
// (no App Store review needed for normal changes).
//
// Before building the app, set APP_URL to your deployed site, e.g.
//   APP_URL=https://offcampus.app npx cap sync ios
// To try it in the iPhone Simulator against your laptop's dev server:
//   APP_URL=http://localhost:3000 npx cap sync ios
// See IOS_APP_STORE.md for the full steps.
import type { CapacitorConfig } from "@capacitor/cli";

const url = process.env.APP_URL ?? "https://offcampus.example.com";

const config: CapacitorConfig = {
  appId: "app.offcampus.ios", // must match the Bundle ID in Xcode and App Store Connect
  appName: "OffCampus",
  webDir: "mobile/www", // offline fallback page
  server: {
    url,
    // Only our own site opens inside the app. Other links (Uber, Lyft,
    // Venmo, maps) open in their own apps or Safari.
    allowNavigation: [new URL(url).host],
    // Testing on the Simulator against your laptop (APP_URL=http://localhost:3000)
    // needs plain http to be allowed. The real app always uses https.
    cleartext: url.startsWith("http://"),
  },
  ios: {
    contentInset: "never", // the site handles the notch itself (safe-area padding)
    backgroundColor: "#8C1515",
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
