package in.setbget.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.List;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SaveFilePlugin.class);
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
                Uri url = request.getUrl();
                if ("GET".equals(request.getMethod()) && "https".equals(url.getScheme()) && OpenedFiles.HOST.equals(url.getHost())) {
                    WebResourceResponse mine = OpenedFiles.answer(getApplicationContext(), url.getPath());
                    if (mine != null) return mine;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
        // Copies of files from an earlier visit are not kept.
        if (savedInstanceState == null) OpenedFiles.clear(this);
        openIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openIntent(intent);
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
        new Thread(() -> {
            String token = OpenedFiles.receive(app, uris);
            runOnUiThread(() -> getBridge().getWebView().loadUrl("https://www.setbget.in/tools/open/#t=" + (token == null ? "none" : token)));
        }).start();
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
