package com.zoxy.terminalcode;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import org.json.JSONObject;

public class MainActivity extends Activity {
    // frames can see the interface too, so calls need a key only the app page receives
    private final String key = java.util.UUID.randomUUID().toString();
    private WebView web;
    private boolean ready;

    @JavascriptInterface
    public void orientation(String given, String mode) {
        if (!key.equals(given)) return;
        int value = "landscape".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                : "portrait".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        runOnUiThread(() -> setRequestedOrientation(value));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(this, "ZoxyAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                WebResourceResponse response = loader.shouldInterceptRequest(r.getUrl());
                if (response != null && String.valueOf(r.getUrl().getPath()).endsWith(".mjs")) response.setMimeType("text/javascript");
                return response;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript("window.ZOXY_KEY='" + key + "'", null);
                ready = true;
                openCode(getIntent());
            }
        });
        setContentView(web);
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (ready) openCode(intent);
    }

    // Code from another app is only put in the editor; it never runs by itself
    private void openCode(Intent intent) {
        String code = intent.getStringExtra("code"), language = intent.getStringExtra("language");
        if (code == null) return;
        web.evaluateJavascript("window.openCode(" + JSONObject.quote(code) + "," + JSONObject.quote(language == null ? "" : language) + ")", null);
    }
}
