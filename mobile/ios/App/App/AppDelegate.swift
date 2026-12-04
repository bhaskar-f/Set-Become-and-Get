import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

// The website's own screen, kept between the clock and the home indicator, with the iPhone's
// swipe-from-the-edge to go back. The page itself gets no extra insets: adding them left the
// bottom bar floating above the end of a page.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        guard let web = webView else { return }
        web.allowsBackForwardNavigationGestures = true

        let container = UIView()
        container.backgroundColor = UIColor(red: 243/255, green: 239/255, blue: 230/255, alpha: 1)
        // Continues the white of the bottom bar behind the home indicator.
        let underBar = UIView()
        underBar.backgroundColor = UIColor(red: 255/255, green: 253/255, blue: 248/255, alpha: 1)
        view = container
        for child in [web, underBar] {
            child.translatesAutoresizingMaskIntoConstraints = false
            container.addSubview(child)
        }
        let safe = container.safeAreaLayoutGuide
        let homeIndicator = UIApplication.shared.connectedScenes
            .compactMap { ($0 as? UIWindowScene)?.windows.first?.safeAreaInsets.bottom }.first ?? 0
        let bottomGap: CGFloat = homeIndicator > 0 ? 14 : 0
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            // The bar sits partly inside the home indicator's space: reserving all of it as well
            // as the bar's own padding left a wide empty strip. Phones without an indicator use none.
            web.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -bottomGap),
            web.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            underBar.topAnchor.constraint(equalTo: web.bottomAnchor),
            underBar.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            underBar.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            underBar.trailingAnchor.constraint(equalTo: container.trailingAnchor),
        ])
    }
}
