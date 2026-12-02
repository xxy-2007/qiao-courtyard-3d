import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    let game = GameController()
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = game
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
    func applicationWillResignActive(_ application: UIApplication) { game.visible(false) }
    func applicationDidBecomeActive(_ application: UIApplication) { game.visible(true) }
}

final class GameController: UIViewController, WKNavigationDelegate {
    private let browser = WKWebView(frame: .zero)
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override func loadView() {
        browser.scrollView.isScrollEnabled = false
        browser.scrollView.contentInsetAdjustmentBehavior = .never
        browser.navigationDelegate = self
        view = browser
    }
    override func viewDidLoad() { super.viewDidLoad(); openGame() }
    private func openGame() {
        guard let root = Bundle.main.resourceURL?.appendingPathComponent("web") else { return }
        browser.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
    }
    func visible(_ on: Bool) {
        browser.evaluateJavaScript("window.qiaoVisible && qiaoVisible(" + (on ? "true" : "false") + ")")
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { openGame() }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
    }
}
