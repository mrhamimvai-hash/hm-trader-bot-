package com.finalrush.game;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;

/** Shows the game, which is packed inside the app, on the whole screen. Only the login page leaves the app, for the phone's own browser, and comes back with a code. */
public class MainActivity extends Activity {
    private static final String HOME = "https://final-rush.local/";
    private WebView web;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) try { // draw beside the camera hole too (the field is newer than this SDK)
            WindowManager.LayoutParams p = getWindow().getAttributes();
            WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(p, 1);
            getWindow().setAttributes(p);
        } catch (Exception e) { /* the game still works, only with a black edge */ }
        web = new WebView(this);
        web.setBackgroundColor(0xff0a0d0b);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return answer(r.getUrl().toString()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith(HOME)) return false;
                if (url.matches("https://[a-z0-9.-]+/login\\.html\\?.*")) try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (ActivityNotFoundException e) { /* a phone without a browser */ }
                return true;
            }
        });
        setContentView(web);
        String code = state == null ? code(getIntent()) : null;
        web.loadUrl(HOME + "index.html" + (code == null ? "" : "#login=" + code));
    }

    /** the one-time code in finalrush://login#login=..., or null; only plain letters and digits get into the page */
    private static String code(Intent i) {
        Uri u = i == null || !Intent.ACTION_VIEW.equals(i.getAction()) ? null : i.getData();
        String f = u == null || !"finalrush".equals(u.getScheme()) ? null : u.getFragment();
        return f != null && f.matches("login=[A-Za-z0-9_-]{20,90}") ? f.substring(6) : null;
    }

    /** back from the browser while the game is still open */
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String code = code(i);
        if (code != null) web.evaluateJavascript("window.__login && __login('" + code + "')", null);
    }

    private WebResourceResponse answer(String url) {
        if (!url.startsWith(HOME)) return null;
        String path = url.substring(HOME.length()).split("[?#]")[0];
        try { return new WebResourceResponse(type(path), path.endsWith(".html") || path.endsWith(".js") || path.endsWith(".css") ? "utf-8" : null, getAssets().open("game/" + path)); }
        catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0])); }
    }

    private static String type(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1);
        if (e.equals("html")) return "text/html";
        if (e.equals("js")) return "text/javascript";
        if (e.equals("css")) return "text/css";
        if (e.equals("json")) return "application/json";
        if (e.equals("webp")) return "image/webp";
        if (e.equals("mp3")) return "audio/mpeg";
        if (e.equals("png")) return "image/png";
        if (e.equals("woff2")) return "font/woff2";
        if (e.equals("woff")) return "font/woff";
        return "application/octet-stream";
    }

    @Override public void onWindowFocusChanged(boolean on) {
        super.onWindowFocusChanged(on);
        if (on) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    /** the phone's back button: the page closes what is open; in the lobby the app goes to the background */
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.__back && __back())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String used) { if (!"true".equals(used)) moveTaskToBack(true); }
        });
    }
}
