import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        // The app may have been closed while the visitor was signing in.
        if let url = connectionOptions.urlContexts.first?.url { finishSignIn(url) }
        if let activity = connectionOptions.userActivities.first { openSiteLink(activity) }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
        if let url = URLContexts.first?.url { finishSignIn(url) }
    }

    // Back from signing in with the browser: hand the one-time code to the website.
    private func finishSignIn(_ url: URL) {
        guard url.scheme == "setbget", url.host == "signin" else { return }
        let code = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "code" }?.value ?? ""
        let valid = code.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil
        let address = "https://www.setbget.in/?" + (valid ? "appcode=\(code)" : "auth=failed")
        let screen = window?.rootViewController as? CAPBridgeViewController
        screen?.loadViewIfNeeded()
        screen?.webView?.load(URLRequest(url: URL(string: address)!))
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
        openSiteLink(userActivity)
    }

    // A www.setbget.in link opened from another app (a typing room shared on WhatsApp): show that page here.
    // iPhone sends these only once the app has the Associated Domains entitlement (needs an Apple Developer
    // team) and the site serves /.well-known/apple-app-site-association; until then links open in Safari.
    private func openSiteLink(_ activity: NSUserActivity) {
        guard activity.activityType == NSUserActivityTypeBrowsingWeb, let url = activity.webpageURL,
              url.scheme == "https", url.host == "www.setbget.in" else { return }
        let screen = window?.rootViewController as? CAPBridgeViewController
        screen?.loadViewIfNeeded()
        screen?.webView?.load(URLRequest(url: url))
    }
}
