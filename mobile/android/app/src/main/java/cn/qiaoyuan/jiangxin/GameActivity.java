package cn.qiaoyuan.jiangxin;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.*;
import java.util.Locale;

public class GameActivity extends Activity {
    private WebView game;
    private static final String HOST = "appassets.androidplatform.net";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        game = new WebView(this);
        game.setBackgroundColor(0xff171a1b);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String path = r.getUrl().getPath();
                if ("https".equals(r.getUrl().getScheme()) && HOST.equals(r.getUrl().getHost()) &&
                    path != null && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..")) {
                    String file = path.substring(1);
                    try { return new WebResourceResponse(mime(file), null, getAssets().open(file)); }
                    catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        setContentView(game);
        game.loadUrl("https://" + HOST + "/index.html");
    }
    private static String mime(String file) {
        String name = file.toLowerCase(Locale.US);
        if(name.endsWith(".js")) return "text/javascript";
        if(name.endsWith(".html")) return "text/html";
        if(name.endsWith(".css")) return "text/css";
        if(name.endsWith(".jpg")) return "image/jpeg";
        if(name.endsWith(".png")) return "image/png";
        if(name.endsWith(".glb")) return "model/gltf-binary";
        if(name.endsWith(".gltf")) return "model/gltf+json";
        if(name.endsWith(".json")) return "application/json";
        if(name.endsWith(".bin")) return "application/octet-stream";
        if(name.endsWith(".wasm")) return "application/wasm";
        return "application/manifest+json";
    }
    @Override public void onBackPressed() {
        game.evaluateJavascript("Boolean(document.body.classList.contains('playing') && window.__QIAO_MINIGAME)", value -> {
            if ("true".equals(value)) game.evaluateJavascript("window.wx.exitMiniProgram()",null);
            else finish();
        });
    }
    @Override protected void onPause() { game.evaluateJavascript("window.qiaoVisible && qiaoVisible(false)",null); game.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if(game!=null){game.onResume();game.evaluateJavascript("window.qiaoVisible && qiaoVisible(true)",null);} }
    @Override protected void onDestroy(){game.destroy();super.onDestroy();}
}
