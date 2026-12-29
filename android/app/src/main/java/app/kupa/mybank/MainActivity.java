package app.kupa.mybank;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.OutputStream;

/**
 * Shows the app's own page and gives it what only a phone app has: reminders on time, fingerprint, saving files, the camera.
 * The page keeps itself on the phone after the first opening, and brings its own updates.
 */
public class MainActivity extends Activity {
    private static final String HOST = "moyal1459-creator.github.io", HOME = "https://" + HOST + "/kupa/";
    private static final int PICK = 1, SAVE = 2, NOTIFY = 3;
    private WebView web;
    private ValueCallback<Uri[]> picking;
    private Uri photo;
    private byte[] saving;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.wood));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);
        // clear of the status bar, the navigation bar, the camera hole and the keyboard
        frame.setOnApplyWindowInsetsListener((v, all) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = all.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(all.getSystemWindowInsetLeft(), all.getSystemWindowInsetTop(), all.getSystemWindowInsetRight(), all.getSystemWindowInsetBottom());
            return all.consumeSystemWindowInsets();
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                return !("https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/kupa/")); // only its own pages
            }
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadDataWithBaseURL(null, "<html dir=rtl><meta name=viewport content='width=device-width'><body style='background:#24130b;color:#efcf8b;font:20px sans-serif;text-align:center;padding:30vh 24px 0'>בפתיחה הראשונה צריך חיבור לאינטרנט.<br><br><a href='" + HOME + "' style='color:#f2ce79'>לנסות שוב</a>", "text/html", "utf-8", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = done;
                boolean image = p.getAcceptTypes().length > 0 && p.getAcceptTypes()[0].startsWith("image");
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(image ? "image/*" : "*/*");
                Intent choose = Intent.createChooser(pick, image ? "קבלה" : "קובץ גיבוי");
                photo = null;
                if (image && Build.VERSION.SDK_INT >= 29) try {
                    ContentValues c = new ContentValues();
                    c.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    photo = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c);
                    choose.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)});
                } catch (RuntimeException e) { photo = null; }
                try { startActivityForResult(choose, PICK); } catch (RuntimeException e) { picking = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Phone(), "Phone");
        web.loadUrl(HOME);
    }

    private void tell(String js) { runOnUiThread(() -> web.evaluateJavascript(js, null)); }

    @Override
    protected void onActivityResult(int what, int result, Intent data) {
        super.onActivityResult(what, result, data);
        if (what == PICK && picking != null) {
            Uri chosen = result != RESULT_OK ? null : data != null && data.getData() != null ? data.getData() : photo;
            if (photo != null && !photo.equals(chosen)) getContentResolver().delete(photo, null, null); // no empty picture left behind
            picking.onReceiveValue(chosen == null ? null : new Uri[]{chosen});
            picking = null; photo = null;
        }
        if (what == SAVE) {
            boolean ok = false;
            if (result == RESULT_OK && data != null && data.getData() != null && saving != null)
                try (OutputStream o = getContentResolver().openOutputStream(data.getData(), "wt")) { o.write(saving); ok = true; } catch (Exception e) { ok = false; }
            saving = null;
            tell("phoneBack('save'," + ok + ")");
        }
    }

    @Override
    public void onRequestPermissionsResult(int what, String[] names, int[] results) {
        if (what == NOTIFY) tell("phoneBack('notify'," + allowed() + ")");
    }

    private boolean allowed() { return getSystemService(NotificationManager.class).areNotificationsEnabled(); }

    /** What the page may ask of the phone. Every answer comes back through phoneBack(name, value). */
    private class Phone {
        @JavascriptInterface public boolean canNotify() { return allowed(); }

        @JavascriptInterface public void askNotify() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
                else tell("phoneBack('notify'," + allowed() + ")");
            });
        }

        @JavascriptInterface public void notifyNow(String key, String text) { Reminders.show(MainActivity.this, key, text); }

        @JavascriptInterface public void schedule(String list) { Reminders.set(MainActivity.this, list); }

        @JavascriptInterface public void save(String name, String type, String base64) {
            byte[] b = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> {
                saving = b;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE); }
                catch (RuntimeException e) { saving = null; tell("phoneBack('save',false)"); }
            });
        }

        @JavascriptInterface public boolean hasFinger() {
            if (Build.VERSION.SDK_INT < 29) return false;
            BiometricManager m = getSystemService(BiometricManager.class);
            return m != null && (Build.VERSION.SDK_INT >= 30 ? m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) : m.canAuthenticate()) == BiometricManager.BIOMETRIC_SUCCESS;
        }

        @JavascriptInterface public void finger() {
            if (Build.VERSION.SDK_INT < 29) { tell("phoneBack('finger',false)"); return; }
            runOnUiThread(() -> new BiometricPrompt.Builder(MainActivity.this).setTitle("My Bank").setDescription("כניסה בטביעת אצבע")
                .setNegativeButton("להקיש קוד", getMainExecutor(), (d, w) -> tell("phoneBack('finger',false)")).build()
                .authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { tell("phoneBack('finger',true)"); }
                    @Override public void onAuthenticationError(int code, CharSequence text) { tell("phoneBack('finger',false)"); }
                }));
        }
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
