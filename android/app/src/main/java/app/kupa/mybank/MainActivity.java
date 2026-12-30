package app.kupa.mybank;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Insets;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.graphics.BitmapFactory;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.content.ClipData;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;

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
    private final ConcurrentLinkedQueue<String> inbox = new ConcurrentLinkedQueue<>(); // pictures waiting for the page, as data URLs

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.wood));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        if (BuildConfig.DEBUG) web.setLayerType(View.LAYER_TYPE_SOFTWARE, null); // the build machine's emulator has no dependable graphics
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
            /** The phone may close the page when memory runs out. Everything saved is on the phone, so just open it again. */
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                android.util.Log.w("MyBank", "page closed by the phone, crash: " + d.didCrash());
                if (v == web) { ((FrameLayout) v.getParent()).removeView(v); v.destroy(); recreate(); }
                return true;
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
                String want = String.join(",", p.getAcceptTypes());
                boolean image = want.contains("image"), many = p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(!image ? "*/*" : want.contains("pdf") ? "*/*" : "image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, many);
                if (image && want.contains("pdf")) pick.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/pdf"});
                if (BuildConfig.DEBUG && many) pick.setClassName(MainActivity.this, "app.kupa.mybank.TestPick"); // answers like Samsung's gallery
                Intent choose = many ? pick : Intent.createChooser(pick, image ? "קבלה" : "קובץ גיבוי");
                photo = null;
                if (image && !many && Build.VERSION.SDK_INT >= 29) try {
                    ContentValues c = new ContentValues();
                    c.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    photo = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c);
                    Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    if (p.isCaptureEnabled()) try { startActivityForResult(camera, PICK); return true; } catch (RuntimeException e) { /* no camera app: offer the files instead */ }
                    choose.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
                } catch (RuntimeException e) { photo = null; }
                try { startActivityForResult(choose, PICK); } catch (RuntimeException e) { picking = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Phone(), "Phone");
        web.loadUrl(HOME);
        if (state == null) shared(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); shared(i); }

    /** Receipts sent here with "share" in another app */
    @SuppressWarnings("deprecation")
    private void shared(Intent i) {
        if (i == null || i.getAction() == null || !i.getAction().startsWith(Intent.ACTION_SEND) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        List<Uri> l = new ArrayList<>();
        if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) { ArrayList<Uri> a = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (a != null) l.addAll(a); }
        else { Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) l.add(u); }
        i.setAction(Intent.ACTION_MAIN);
        new Thread(() -> {
            for (Uri u : l.subList(0, Math.min(20, l.size()))) try {
                if (!"content".equals(u.getScheme())) continue; // only what the other app really handed over
                String t = getContentResolver().getType(u);
                File f = File.createTempFile("receipt", null, getCacheDir());
                try {
                    try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(f)) { byte[] b = new byte[65536]; long all = 0; for (int n; (n = in.read(b)) > 0; ) { all += n; if (all > 60_000_000L) throw new Exception("too large"); o.write(b, 0, n); } }
                    inbox.add("application/pdf".equals(t) ? pdf(f) : picture(f));
                } finally { f.delete(); }
            } catch (Exception | OutOfMemoryError e) { android.util.Log.w("MyBank", "shared file skipped: " + e); }
            tell("window.phoneShared && phoneShared()");
        }).start();
    }

    private static String url(Bitmap b) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, 90, o); b.recycle();
        return "data:image/jpeg;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
    }

    private static String picture(File f) throws Exception {
        if (Build.VERSION.SDK_INT >= 28) return url(ImageDecoder.decodeBitmap(ImageDecoder.createSource(f), (d, info, s) -> {
            d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            double k = Math.min(1, Math.sqrt(9e6 / ((double) info.getSize().getWidth() * info.getSize().getHeight())));
            d.setTargetSize(Math.max(1, (int) (info.getSize().getWidth() * k)), Math.max(1, (int) (info.getSize().getHeight() * k)));
        }));
        BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true; BitmapFactory.decodeFile(f.getPath(), o);
        int n = 1; while ((long) o.outWidth * o.outHeight / (n * n) > 9_000_000L) n *= 2;
        o.inJustDecodeBounds = false; o.inSampleSize = n;
        return url(BitmapFactory.decodeFile(f.getPath(), o));
    }

    /** The first page, and the last one under it when the bill is longer: that is where the total is */
    private static String pdf(File f) throws Exception {
        try (PdfRenderer r = new PdfRenderer(ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY))) {
            int[] pages = r.getPageCount() > 1 ? new int[]{0, r.getPageCount() - 1} : new int[]{0};
            Bitmap[] b = new Bitmap[pages.length]; int h = 0, w = 1400;
            for (int i = 0; i < b.length; i++) try (PdfRenderer.Page p = r.openPage(pages[i])) {
                b[i] = Bitmap.createBitmap(w, Math.max(1, Math.min(4000, w * p.getHeight() / p.getWidth())), Bitmap.Config.ARGB_8888); b[i].eraseColor(Color.WHITE);
                p.render(b[i], null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY); h += b[i].getHeight();
            }
            Bitmap all = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(all); int y = 0;
            for (Bitmap x : b) { c.drawBitmap(x, 0, y, null); y += x.getHeight(); x.recycle(); }
            return url(all);
        }
    }

    private void tell(String js) { runOnUiThread(() -> web.evaluateJavascript(js, null)); }

    @Override
    protected void onActivityResult(int what, int result, Intent data) {
        super.onActivityResult(what, result, data);
        if (what == PICK && picking != null) {
            List<Uri> l = new ArrayList<>();
            ClipData clip = result == RESULT_OK && data != null ? data.getClipData() : null;
            if (clip != null) for (int n = 0; n < clip.getItemCount(); n++) if (clip.getItemAt(n).getUri() != null) l.add(clip.getItemAt(n).getUri()); // Samsung's gallery answers this way even for one picture
            if (!l.isEmpty()) { /* have them */ }
            else if (result == RESULT_OK && data != null && data.getData() != null) l.add(data.getData());
            else if (result == RESULT_OK && photo != null) l.add(photo);
            if (photo != null && !l.contains(photo)) getContentResolver().delete(photo, null, null); // no empty picture left behind
            picking.onReceiveValue(l.isEmpty() ? null : l.toArray(new Uri[0]));
            if (l.isEmpty() && result == RESULT_OK) tell("window.phoneSay && phoneSay('התמונה לא הגיעה מהגלריה. נסה לשתף אותה ל־MB')");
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

        /** The next waiting picture, or nothing */
        @JavascriptInterface public String take() { String s = inbox.poll(); return s == null ? "" : s; }

        /** Turns a PDF into a picture, which then waits in take() */
        @JavascriptInterface public void pdf(String base64) { turn(base64, "pdf"); }

        /** The same for a picture the page cannot open by itself, such as HEIC */
        @JavascriptInterface public void image(String base64) { turn(base64, "image"); }

        private void turn(String base64, String what) {
            new Thread(() -> {
                boolean ok = false; File f = null;
                try { f = File.createTempFile("receipt", null, getCacheDir()); try (OutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(base64, Base64.DEFAULT)); } inbox.add("pdf".equals(what) ? MainActivity.pdf(f) : picture(f)); ok = true; }
                catch (Exception | OutOfMemoryError e) { ok = false; } finally { if (f != null) f.delete(); }
                tell("phoneBack('" + what + "'," + ok + ")");
            }).start();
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
