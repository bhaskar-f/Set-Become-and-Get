package in.setbget.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // The phone's Back button goes to the previous page, and leaves the app only from the first one.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge().getWebView().canGoBack()) getBridge().getWebView().goBack();
                else finish();
            }
        });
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
