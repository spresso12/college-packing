import UIKit
import Capacitor
import CoreLocation
import UserNotifications
import WebKit

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Airport alerts: must be ready at launch, because iPhone may start the
        // app in the background just to say "you arrived at the airport", or
        // because the student tapped one of our notifications.
        AirportMonitor.shared.start()
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }

    // Ride notifications: Apple gives us this phone's push address ("device token").
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushRegistrar.shared.finish(token: deviceToken.map { String(format: "%02x", $0) }.joined(), error: nil)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        PushRegistrar.shared.finish(token: nil, error: error)
    }
}

// MARK: - Airport alerts
//
// "You're at San Francisco International Airport. Look for Stanford students
// heading back?" without the student planning anything.
//
// How: iPhone's built-in geofencing ("region monitoring"). We give iPhone a
// circle around each airport. iPhone itself notices when the phone enters one,
// even if OffCampus is closed, using very little battery. We never track where
// you go and nothing is sent to OffCampus: the notification is made on the
// phone. Tapping it opens Near me, where you choose to start looking.
//
// Needs location set to "Always" (Settings → OffCampus → Location), because
// the app is usually closed when you land. The text iPhone shows when asking is
// NSLocationAlwaysAndWhenInUseUsageDescription in Info.plist.

final class AirportMonitor: NSObject, CLLocationManagerDelegate, UNUserNotificationCenterDelegate {
    static let shared = AirportMonitor()

    struct Airport: Codable {
        let id: String
        let name: String
        let lat: Double
        let lng: Double
        let radius: Double // meters
    }

    private let manager = CLLocationManager()
    private let defaults = UserDefaults.standard
    private let regionPrefix = "oc-airport-"
    private weak var webView: WKWebView?
    private var pendingURL: URL?

    // Saved settings (kept on the phone only).
    private enum Key {
        static let on = "oc.airportAlerts.on"
        static let airports = "oc.airportAlerts.airports"
        static let home = "oc.airportAlerts.home"
        static let site = "oc.airportAlerts.site"
        static func last(_ id: String) -> String { "oc.airportAlerts.last.\(id)" }
    }

    /// Don't alert again for the same airport within this time (e.g. a layover).
    private let quietSeconds: TimeInterval = 6 * 3600

    private override init() {
        super.init()
        manager.delegate = self
    }

    /// Called at launch.
    func start() {
        UNUserNotificationCenter.current().delegate = self
    }

    /// The web view is ready: open a notification's page if one was tapped.
    func attach(_ webView: WKWebView?) {
        self.webView = webView
        if let url = pendingURL, let webView {
            pendingURL = nil
            webView.load(URLRequest(url: url))
        }
    }

    var isOn: Bool { defaults.bool(forKey: Key.on) }

    /// The site notifications open (the live site, or your laptop when testing).
    func remember(site: String) {
        defaults.set(site, forKey: Key.site)
    }

    func enable(airports: [Airport], home: String, site: String) {
        defaults.set(true, forKey: Key.on)
        defaults.set(try? JSONEncoder().encode(airports), forKey: Key.airports)
        defaults.set(home, forKey: Key.home)
        defaults.set(site, forKey: Key.site)

        // Ask to show notifications, then for "Always" location.
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
        manager.requestAlwaysAuthorization()
        watch(airports)
    }

    func disable() {
        defaults.set(false, forKey: Key.on)
        for region in manager.monitoredRegions where region.identifier.hasPrefix(regionPrefix) {
            manager.stopMonitoring(for: region)
        }
    }

    func status() -> [String: Any] {
        let location: String
        switch manager.authorizationStatus {
        case .authorizedAlways: location = "always"
        case .authorizedWhenInUse: location = "whenInUse"
        case .denied, .restricted: location = "denied"
        default: location = "notDetermined"
        }
        let watching = manager.monitoredRegions.filter { $0.identifier.hasPrefix(regionPrefix) }.count
        return ["on": isOn, "location": location, "airports": watching]
    }

    private func savedAirports() -> [Airport] {
        guard let data = defaults.data(forKey: Key.airports) else { return [] }
        return (try? JSONDecoder().decode([Airport].self, from: data)) ?? []
    }

    /// Replace our circles with one per airport (iPhone allows up to 20 per app).
    private func watch(_ airports: [Airport]) {
        for region in manager.monitoredRegions where region.identifier.hasPrefix(regionPrefix) {
            manager.stopMonitoring(for: region)
        }
        guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
        for airport in airports.prefix(20) {
            let region = CLCircularRegion(
                center: CLLocationCoordinate2D(latitude: airport.lat, longitude: airport.lng),
                radius: min(airport.radius, manager.maximumRegionMonitoringDistance),
                identifier: regionPrefix + airport.id
            )
            region.notifyOnEntry = true
            region.notifyOnExit = false
            manager.startMonitoring(for: region)
        }
    }

    // iPhone: "the phone just arrived at one of your circles".
    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) {
        guard isOn, region.identifier.hasPrefix(regionPrefix) else { return }
        let id = String(region.identifier.dropFirst(regionPrefix.count))
        guard let airport = savedAirports().first(where: { $0.id == id }) else { return }

        let now = Date().timeIntervalSince1970
        if now - defaults.double(forKey: Key.last(id)) < quietSeconds { return }
        defaults.set(now, forKey: Key.last(id))

        let home = defaults.string(forKey: Key.home) ?? "your school"
        let content = UNMutableNotificationContent()
        content.title = "You're at \(airport.name)"
        content.body = "Look for \(home) students at the airport heading back now?"
        content.sound = .default
        content.userInfo = ["path": "/nearby"]
        let request = UNNotificationRequest(identifier: regionPrefix + id + "-\(Int(now))", content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
    }

    func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
        print("Airport alerts: monitoring failed:", error.localizedDescription)
    }

    // Tapped the notification: open Near me.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        // Used by airport alerts AND ride notifications from our server.
        // Only a path on our own site ("/messages/123"), never another website.
        if let path = response.notification.request.content.userInfo["path"] as? String,
           path.hasPrefix("/"), !path.hasPrefix("//") {
            let site = defaults.string(forKey: Key.site) ?? "https://offcampusrides.com"
            if let url = URL(string: site + path) {
                DispatchQueue.main.async {
                    if let webView = self.webView {
                        webView.load(URLRequest(url: url))
                    } else {
                        self.pendingURL = url // the app is still starting
                    }
                }
            }
        }
        completionHandler()
    }

    // Show the alert even when the app is open.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound])
    }
}

/// Lets the website turn airport alerts on and off:
///   AirportAlerts.enable({ airports, home, site }), .disable(), .status()
/// (see src/lib/airport-alerts.ts).
@objc(AirportAlertsPlugin)
public class AirportAlertsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AirportAlertsPlugin"
    public let jsName = "AirportAlerts"
    public let pluginMethods: [CAPPluginMethod] = [
        .init(name: "enable", returnType: CAPPluginReturnPromise),
        .init(name: "disable", returnType: CAPPluginReturnPromise),
        .init(name: "status", returnType: CAPPluginReturnPromise),
    ]

    private func number(_ value: JSValue?) -> Double? {
        if let n = value as? NSNumber { return n.doubleValue }
        return value as? Double
    }

    @objc func enable(_ call: CAPPluginCall) {
        let airports: [AirportMonitor.Airport] = (call.getArray("airports") ?? []).compactMap { item in
            guard let obj = item as? JSObject,
                  let id = obj["id"] as? String,
                  let name = obj["name"] as? String,
                  let lat = number(obj["lat"]),
                  let lng = number(obj["lng"]) else { return nil }
            return AirportMonitor.Airport(id: id, name: name, lat: lat, lng: lng, radius: number(obj["radius"]) ?? 1500)
        }
        let home = call.getString("home") ?? "your school"
        let site = call.getString("site") ?? "https://offcampusrides.com"
        DispatchQueue.main.async {
            AirportMonitor.shared.enable(airports: airports, home: home, site: site)
            call.resolve(AirportMonitor.shared.status())
        }
    }

    @objc func disable(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            AirportMonitor.shared.disable()
            call.resolve(AirportMonitor.shared.status())
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(AirportMonitor.shared.status())
        }
    }
}

// MARK: - Ride notifications
//
// "Jordan sent a message", "Your ride leaves in 1 hour": sent by our server
// through Apple's push service (APNs, see src/lib/apns.ts), so they arrive even
// when OffCampus is closed.
//
// How: the app asks to show notifications, then asks Apple for this phone's
// push address (a "device token"). The website saves it to the student's
// account. Tapping a notification opens its page (see userNotificationCenter
// in AirportMonitor above, which handles taps for both features).

final class PushRegistrar {
    static let shared = PushRegistrar()
    private var waiting: [CAPPluginCall] = []

    /// Ask Apple for the push address. The answer arrives in AppDelegate.
    func register(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.waiting.append(call)
            UIApplication.shared.registerForRemoteNotifications()
            // If Apple never answers (no internet), don't leave the website waiting forever.
            DispatchQueue.main.asyncAfter(deadline: .now() + 20) {
                guard let index = self.waiting.firstIndex(where: { $0.callbackId == call.callbackId }) else { return }
                self.waiting.remove(at: index).reject("Timed out")
            }
        }
    }

    func finish(token: String?, error: Error?) {
        DispatchQueue.main.async {
            let calls = self.waiting
            self.waiting = []
            for call in calls {
                if let token {
                    // Test builds from Xcode use Apple's test push server ("sandbox").
                    #if DEBUG
                    call.resolve(["token": token, "sandbox": true])
                    #else
                    call.resolve(["token": token, "sandbox": false])
                    #endif
                } else {
                    call.reject(error?.localizedDescription ?? "Couldn't turn on notifications")
                }
            }
        }
    }
}

/// Lets the website turn ride notifications on:
///   AppPush.status() → { permission: "granted" | "denied" | "prompt" }
///   AppPush.register({ site }) → { token, sandbox }  (asks permission first if needed)
/// (see src/lib/app-push.ts).
@objc(AppPushPlugin)
public class AppPushPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppPushPlugin"
    public let jsName = "AppPush"
    public let pluginMethods: [CAPPluginMethod] = [
        .init(name: "status", returnType: CAPPluginReturnPromise),
        .init(name: "register", returnType: CAPPluginReturnPromise),
    ]

    @objc func status(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let permission: String
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral: permission = "granted"
            case .denied: permission = "denied"
            default: permission = "prompt"
            }
            call.resolve(["permission": permission])
        }
    }

    @objc func register(_ call: CAPPluginCall) {
        if let site = call.getString("site") {
            AirportMonitor.shared.remember(site: site)
        }
        // iPhone shows "OffCampus would like to send you notifications" the first time.
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            if granted {
                PushRegistrar.shared.register(call)
            } else {
                call.reject("denied")
            }
        }
    }
}
