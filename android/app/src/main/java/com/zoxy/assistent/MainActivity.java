package com.zoxy.assistent;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.widget.Toast;
import java.io.OutputStream;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
    private ValueCallback<Uri[]> picker;

    // Saves to Downloads, then opens the file if an app can
    // Frames can see this interface too, so calls need a key only the app page receives
    private final String key = java.util.UUID.randomUUID().toString();

    private volatile CodeModel max = new CodeModel("zoxymax");
    private final java.util.concurrent.ExecutorService worker = java.util.concurrent.Executors.newSingleThreadExecutor();
    private WebView page;

    private void tell(String type, String value) {
        runOnUiThread(() -> page.evaluateJavascript("window.zoxyMax&&window.zoxyMax('" + type + "'," + org.json.JSONObject.quote(value) + ")", null));
    }

    @JavascriptInterface
    public void maxLoad(String given, String which) {
        if (!key.equals(given)) return;
        runOnUiThread(() -> getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        worker.execute(() -> {
            try {
                if (!max.name.equals(which)) { max.stop(); max = new CodeModel(which); }
                max.load(this, p -> tell("progress", String.valueOf(p))); tell("done", ""); }
            catch (Exception e) { tell("error", String.valueOf(e.getMessage())); }
            runOnUiThread(() -> getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        });
    }

    @JavascriptInterface
    public void maxAsk(String given, String which, String messages) {
        if (!key.equals(given)) return;
        worker.execute(() -> {
            try { tell("done", max.ask(new org.json.JSONArray(messages), t -> tell("text", t))); }
            catch (Exception e) { tell("error", String.valueOf(e.getMessage())); }
        });
    }

    @JavascriptInterface
    public void maxStop(String given) {
        if (key.equals(given)) max.cancelled = true;
    }

    @Override
    protected void onDestroy() {
        max.stop();
        super.onDestroy();
    }

    // Sends code to the Terminal-Code app; it is only loaded there, the user presses Run
    @JavascriptInterface
    public void terminal(String given, String code, String language) {
        if (!key.equals(given)) return;
        Intent open = new Intent().setClassName("com.zoxy.terminalcode", "com.zoxy.terminalcode.MainActivity")
                .putExtra("code", code).putExtra("language", language);
        runOnUiThread(() -> {
            try { startActivity(open); }
            catch (Exception e) { Toast.makeText(this, "Install the Terminal-Code app first", Toast.LENGTH_LONG).show(); }
        });
    }

    @JavascriptInterface
    public void orientation(String given, String mode) {
        if (!key.equals(given)) return;
        int value = "landscape".equals(mode) ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                : "portrait".equals(mode) ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        runOnUiThread(() -> setRequestedOrientation(value));
    }

    @JavascriptInterface
    public void save(String given, String name, String data) {
        if (!key.equals(given)) return;
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase();
        String known = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        String mime = known != null ? known : "application/octet-stream";
        String message = "Saved to Downloads: " + name;
        Uri saved = null;
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, name);
            values.put(MediaStore.Downloads.MIME_TYPE, mime);
            saved = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            try (OutputStream out = getContentResolver().openOutputStream(saved)) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            }
        } catch (Exception e) {
            saved = null;
            message = "Could not save the file";
        }
        final Uri uri = saved;
        final String text = message;
        runOnUiThread(() -> {
            Toast.makeText(this, text, Toast.LENGTH_LONG).show();
            if (uri == null) return;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            } catch (Exception ignored) { }
        });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (picker != null) picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picker = null;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Serves bundled files over https, which WebGPU requires
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        WebView web = new WebView(this);
        page = web;
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(this, "ZoxyAndroid");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                startActivityForResult(params.createIntent(), 1);
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript("window.ZOXY_KEY='" + key + "'", null);
            }

            // Links to other sites open in the phone's browser
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if ("appassets.androidplatform.net".equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                WebResourceResponse response = loader.shouldInterceptRequest(r.getUrl());
                // Module scripts are refused without a JavaScript type
                if (response != null && String.valueOf(r.getUrl().getPath()).endsWith(".mjs")) response.setMimeType("text/javascript");
                return response;
            }
        });
        setContentView(web);
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }
}
