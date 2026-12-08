import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        OffCampusBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// The screen that shows the OffCampus website, plus our own native pieces:
/// airport alerts and ride notifications (see AppDelegate.swift).
class OffCampusBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AirportAlertsPlugin())
        bridge?.registerPluginInstance(AppPushPlugin())
        AirportMonitor.shared.attach(webView)
    }
}
