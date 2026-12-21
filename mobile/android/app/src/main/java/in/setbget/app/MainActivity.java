package in.setbget.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends BridgeActivity {
    // Capacitor hands over the starting intent while it starts up; it is acted on at the end of onCreate instead,
    // after the first page is asked for, so a link or file is not replaced by the home page.
    private boolean ready;
    // One file hand-over at a time, in order: two at once would delete each other's copies.
    private final ExecutorService reader = Executors.newSingleThreadExecutor();

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SaveFilePlugin.class);
        // The site's screens are inside the app (SiteFiles); read their list before the first page asks for one.
        SiteFiles.init(getApplicationContext());
        super.onCreate(savedInstanceState);
        // The phone's Back button goes to the previous page, and leaves the app only from the first one.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge().getWebView().canGoBack()) getBridge().getWebView().goBack();
                else finish();
            }
        });
        // Files that other apps hand over ("Open with", Share) are answered here, on the device, and never go to the network.
        getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse mine = fromPhone(request);
                return mine != null ? mine : super.shouldInterceptRequest(view, request);
            }
        });
        // The site's offline helper (service worker) asks for files too: it gets the same answers.
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                WebResourceResponse mine = fromPhone(request);
                return mine != null ? mine : getBridge().getLocalServer().shouldInterceptRequest(request);
            }
        });
        // The first page may have been asked for before the answers above were in place: ask again, from the phone.
        // Started with a file: go to the tools page while it is copied, not the home page. The home page sends people who
        // chose "Work with files" on to the tools by itself, which could replace the file's page on a slow start.
        boolean again = savedInstanceState != null || (getIntent() != null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0);
        boolean withFile = !again && !OpenedFiles.urisIn(this, getIntent()).isEmpty();
        getBridge().getWebView().loadUrl(withFile ? "https://www.setbget.in/tools/" : getBridge().getAppUrl());
        SiteFiles.updateLater(this);
        // Copies of files from an earlier visit are not kept.
        if (savedInstanceState == null) OpenedFiles.clear(this);
        ready = true;
        // When Android closed the app in the background it starts again with its first intent, which was already acted on
        // (a new one comes through onNewIntent). The same goes for a start from the list of recent apps.
        if (!again) openIntent(getIntent());
    }

    // An app left open for days looks for newer screens too, not only when it starts.
    @Override
    public void onResume() {
        super.onResume();
        if (ready) SiteFiles.updateLater(this);
    }

    @Override
    public void onDestroy() {
        reader.shutdown();
        super.onDestroy();
    }

    // Opened files, and the site's own screens, are answered on the phone; anything else goes to the network.
    private WebResourceResponse fromPhone(WebResourceRequest request) {
        Uri url = request.getUrl();
        if (!"GET".equals(request.getMethod()) || !"https".equals(url.getScheme()) || !SiteFiles.HOST.equals(url.getHost())) return null;
        String path = url.getPath();
        if (path != null && path.startsWith(OpenedFiles.PREFIX)) return OpenedFiles.answer(getApplicationContext(), path);
        return SiteFiles.answer(getApplicationContext(), path);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (ready) openIntent(intent);
    }

    private void openIntent(Intent intent) {
        finishSignIn(intent);
        openSiteLink(intent);
        openFiles(intent);
    }

    // A file opened from another app ("Open with" or Share): copy it into the app, then show the page that suggests tools for it.
    private void openFiles(Intent intent) {
        List<Uri> uris = OpenedFiles.urisIn(this, intent);
        if (uris.isEmpty()) return;
        intent.setData(null);
        intent.setClipData(null);
        final android.content.Context app = getApplicationContext();
        reader.execute(() -> {
            String token = OpenedFiles.receive(app, uris);
            runOnUiThread(() -> getBridge().getWebView().loadUrl("https://www.setbget.in/tools/open/#t=" + (token == null ? "none" : token)));
        });
    }

    // A www.setbget.in link opened from another app (a typing room shared on WhatsApp): show that page here.
    private void openSiteLink(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"https".equals(data.getScheme()) || !"www.setbget.in".equals(data.getHost())) return;
        getBridge().getWebView().loadUrl(data.toString());
        intent.setData(null);
    }

    // Back from signing in with the browser: hand the one-time code to the website.
    private void finishSignIn(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"setbget".equals(data.getScheme()) || !"signin".equals(data.getHost())) return;
        String code = data.getQueryParameter("code");
        boolean valid = code != null && code.matches("[a-f0-9]{64}");
        getBridge().getWebView().loadUrl("https://www.setbget.in/?" + (valid ? "appcode=" + code : "auth=failed"));
        intent.setData(null);
    }
}
