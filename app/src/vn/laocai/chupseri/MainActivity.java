package vn.laocai.chupseri;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import org.json.JSONObject;

public class MainActivity extends Activity {
    static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    static final String APK = "application/vnd.android.package-archive";
    static final String HOST = "appassets.androidplatform.net";
    private static final int REQ_CAM = 1, REQ_FILE = 2, REQ_STORE = 3;
    private WebView web;
    private PermissionRequest pendingCam;
    private ValueCallback<Uri[]> pendingFile;
    private File photoFile, writing;
    private OutputStream out;
    private volatile JSONObject update; // bản mới đã kiểm tra số phiên bản
    private volatile boolean busy;
    private boolean waitPermission;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("tel:")) { // chỉ mở bàn phím số, người dùng tự bấm gọi
                    try { startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse(url))); } catch (Exception e) { js("toast", "Máy này không gọi điện được"); }
                    return true;
                }
                if (url.startsWith("https://docs.google.com/spreadsheets/")) { // bảng tổng hợp: mở bằng Google Trang tính hoặc trình duyệt
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { js("toast", "Không mở được. Hãy cài Google Trang tính hoặc Chrome"); }
                    return true;
                }
                return !HOST.equals(Uri.parse(url).getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(new Runnable() { public void run() { askCamera(r); } });
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) { return choose(cb, p); }
        });
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Mọi tài nguyên lấy từ trong APK; địa chỉ khác đều bị chặn. */
    private WebResourceResponse serve(Uri u) {
        if (!"https".equals(u.getScheme()) && !"http".equals(u.getScheme())) return null;
        try {
            if (!HOST.equals(u.getHost())) throw new java.io.IOException();
            String p = u.getPath().substring(1);
            InputStream in = getAssets().open(p);
            String m = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".json") ? "application/json"
                    : p.endsWith(".wasm") ? "application/wasm" : p.endsWith(".css") ? "text/css" : p.endsWith(".png") ? "image/png" : "application/octet-stream";
            return new WebResourceResponse(m, m.startsWith("text") || m.endsWith("json") ? "utf-8" : null, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private void askCamera(PermissionRequest r) {
        if (r.getOrigin() == null || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
        boolean video = false;
        for (String x : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) video = true;
        if (!video) { r.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else { pendingCam = r; requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM); }
    }

    private boolean choose(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
        if (pendingFile != null) pendingFile.onReceiveValue(null);
        pendingFile = cb; photoFile = null;
        Intent i;
        boolean image = p.getAcceptTypes() != null && p.getAcceptTypes().length > 0 && p.getAcceptTypes()[0].startsWith("image");
        if (p.isCaptureEnabled()) {
            // Khai báo quyền CAMERA thì phải được cấp mới gọi được ứng dụng camera của máy
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                pendingFile = null; cb.onReceiveValue(null);
                requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM);
                return true;
            }
            photoFile = new File(FileProvider.dir(this), "chup.jpg");
            photoFile.delete();
            Uri u = FileProvider.uri(photoFile);
            i = new Intent("android.media.action.IMAGE_CAPTURE");
            i.putExtra("output", u);
            i.setClipData(ClipData.newRawUri("", u));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } else {
            i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType(image ? "image/*" : "*/*");
            if (p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        try { startActivityForResult(i, REQ_FILE); }
        catch (Exception e) { pendingFile = null; cb.onReceiveValue(null); js("toast", "Máy không có ứng dụng phù hợp để mở"); }
        return true;
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        super.onActivityResult(req, res, d);
        if (req != REQ_FILE || pendingFile == null) return;
        Uri[] r = null;
        if (res == RESULT_OK) {
            if (photoFile != null && photoFile.length() > 0) r = new Uri[]{FileProvider.uri(photoFile)};
            else if (d != null && d.getClipData() != null && d.getClipData().getItemCount() > 0) {
                r = new Uri[d.getClipData().getItemCount()];
                for (int k = 0; k < r.length; k++) r[k] = d.getClipData().getItemAt(k).getUri();
            } else if (d != null && d.getData() != null) r = new Uri[]{d.getData()};
        }
        pendingFile.onReceiveValue(r); pendingFile = null;
    }

    @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
        boolean ok = g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
        if (req == REQ_CAM) {
            if (pendingCam != null) {
                if (ok) pendingCam.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else pendingCam.deny();
                pendingCam = null;
            } else js("toast", ok ? "Đã cấp quyền camera, bấm chụp lại" : "Chưa có quyền camera");
        }
        if (req == REQ_STORE) js("toast", ok ? "Đã cấp quyền lưu, bấm lưu lại" : "Chưa có quyền lưu tệp");
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.goBack?goBack():false", new ValueCallback<String>() {
            public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }
    @Override protected void onPause() { super.onPause(); js("appPaused", ""); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); js("appResumed", "");
        if (waitPermission) { waitPermission = false; if (mayInstall()) install(); else js("updateState", "err:Chưa cho phép cài ứng dụng từ nguồn này"); } }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    private void js(final String fn, final String arg) {
        runOnUiThread(new Runnable() { public void run() {
            web.evaluateJavascript("window." + fn + "&&" + fn + "(" + JSONObject.quote(arg) + ")", null);
        } });
    }

    private int myCode() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return Integer.MAX_VALUE; } }
    private File apkFile() { return new File(FileProvider.dir(this), "cap-nhat.apk"); }

    private boolean mayInstall() {
        if (Build.VERSION.SDK_INT < 26) return true;
        try { return ((Boolean) PackageManager.class.getMethod("canRequestPackageInstalls").invoke(getPackageManager())).booleanValue(); } catch (Exception e) { return true; }
    }
    private void install() {
        try {
            if (!mayInstall()) {
                waitPermission = true;
                startActivity(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + getPackageName())));
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(FileProvider.uri(apkFile()), APK);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) { waitPermission = false; js("updateState", "err:Không mở được trình cài đặt"); }
    }

    /** Nhận tệp từ giao diện theo từng khúc base64 để không tràn bộ nhớ. */
    class Bridge {
        @JavascriptInterface public String version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
        @JavascriptInterface public boolean freeNetwork() {
            android.net.ConnectivityManager m = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            return m != null && !m.isActiveNetworkMetered();
        }
        /** Trả lời qua updateInfo: JSON khi có bản mới, "" khi đang dùng bản mới nhất, "err:..." khi không kiểm tra được. */
        @JavascriptInterface public void checkUpdate() {
            new Thread(new Runnable() { public void run() {
                try {
                    JSONObject o = new JSONObject(Updater.info());
                    if (o.getInt("versionCode") <= myCode()) { update = null; if (!busy) apkFile().delete(); js("updateInfo", ""); return; }
                    if (!Updater.pathOk(o.getString("path"))) throw new Exception("thông tin bản mới không hợp lệ");
                    update = o; js("updateInfo", o.toString());
                } catch (Exception e) { js("updateInfo", "err:" + e.getMessage()); }
            } }).start();
        }
        @JavascriptInterface public void downloadUpdate() {
            final JSONObject o = update; if (o == null || busy) return; busy = true;
            new Thread(new Runnable() { public void run() {
                try {
                    Updater.download(o.getString("path"), o.getString("sha256"), apkFile(), new Updater.Progress() { public void at(int k) { js("updateState", String.valueOf(k)); } });
                    js("updateState", "ready");
                } catch (Exception e) { js("updateState", "err:" + e.getMessage()); }
                busy = false;
            } }).start();
        }
        @JavascriptInterface public void installUpdate() { runOnUiThread(new Runnable() { public void run() { install(); } }); }
        @JavascriptInterface public void awake(final boolean on) { runOnUiThread(new Runnable() { public void run() { web.setKeepScreenOn(on); } }); }
        @JavascriptInterface public String begin(String name) {
            try {
                File[] old = FileProvider.dir(MainActivity.this).listFiles();
                if (old != null) for (File f : old) if (f.getName().endsWith(".xlsx") && System.currentTimeMillis() - f.lastModified() > 86400000L) f.delete();
                writing = new File(FileProvider.dir(MainActivity.this), name.replaceAll("[^A-Za-z0-9._-]", "-"));
                out = new FileOutputStream(writing); return "";
            } catch (Exception e) { return String.valueOf(e.getMessage()); }
        }
        @JavascriptInterface public String append(String b64) {
            try { out.write(Base64.decode(b64, Base64.DEFAULT)); return ""; } catch (Exception e) { return String.valueOf(e.getMessage()); }
        }
        /** Mở tệp vừa nhận bằng ứng dụng đọc Excel trên máy. */
        @JavascriptInterface public String openIt() {
            try { out.close(); } catch (Exception e) { return String.valueOf(e.getMessage()); }
            final File f = writing;
            runOnUiThread(new Runnable() { public void run() {
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(FileProvider.uri(f), XLSX);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivity(i); } catch (Exception e) { js("toast", "Máy chưa có ứng dụng đọc Excel. Hãy cài Google Trang tính hoặc Microsoft Excel"); }
            } });
            return "";
        }
        @JavascriptInterface public String finish(boolean share) {
            try {
                out.close();
                if (share) { share(writing); return ""; }
                return save(writing);
            } catch (Exception e) { return "LOI:" + e.getMessage(); }
        }
    }

    private void share(final File f) {
        runOnUiThread(new Runnable() { public void run() {
            Uri u = FileProvider.uri(f);
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType(XLSX); i.putExtra(Intent.EXTRA_STREAM, u); i.setClipData(ClipData.newRawUri("", u));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent c = Intent.createChooser(i, "Gửi tệp Excel");
            c.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(c);
        } });
    }

    private String save(File f) throws Exception {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put("_display_name", f.getName()); v.put("mime_type", XLSX); v.put("relative_path", "Download/ChupSeri");
            Uri u = getContentResolver().insert(Uri.parse("content://media/external/downloads"), v);
            if (u == null) throw new Exception("không tạo được tệp");
            copy(f, getContentResolver().openOutputStream(u));
        } else {
            if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(new Runnable() { public void run() { requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORE); } });
                return "CHO";
            }
            File d = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "ChupSeri");
            d.mkdirs(); copy(f, new FileOutputStream(new File(d, f.getName())));
        }
        return "Download/ChupSeri/" + f.getName();
    }
    private static void copy(File f, OutputStream o) throws Exception {
        InputStream in = new FileInputStream(f);
        try { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); } finally { in.close(); o.close(); }
    }
}
