package id.web.enco.ckg;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "EncoNative",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications"),
        @Permission(
            strings = { Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE },
            alias = "storage"
        )
    }
)
public class EncoNativePlugin extends Plugin {

    private static final String ASIK_ORIGIN = "https://sehatindonesiaku.kemkes.go.id";
    private static final String ASIK_BOOT_URL = ASIK_ORIGIN + "/ckg-pelayanan";

    private WebView silentAsikWebView = null;
    private volatile boolean silentPageReady = false;
    private volatile boolean silentLoadingStarted = false;
    private final List<Runnable> readyCallbacks = new ArrayList<>();
    private final Map<String, PluginCall> pendingFetches = new ConcurrentHashMap<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean askedNotificationPermission = false;

    @PluginMethod
    public void getCookies(PluginCall call) {
        String url = call.getString("url", ASIK_ORIGIN + "/");
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.flush();
            String raw = cm.getCookie(url);
            JSObject cookiesObj = new JSObject();
            if (raw != null && !raw.isEmpty()) {
                String[] parts = raw.split(";");
                for (String part : parts) {
                    String trimmed = part.trim();
                    int eq = trimmed.indexOf('=');
                    if (eq > 0) {
                        String key = trimmed.substring(0, eq).trim();
                        String val = trimmed.substring(eq + 1).trim();
                        if (!key.isEmpty()) {
                            cookiesObj.put(key, val);
                        }
                    }
                }
            }
            JSObject ret = new JSObject();
            ret.put("raw", raw != null ? raw : "");
            ret.put("cookies", cookiesObj);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Gagal membaca CookieManager: " + err.getMessage(), err);
        }
    }

    @PluginMethod
    public void setCookie(PluginCall call) {
        String url = call.getString("url", ASIK_ORIGIN + "/");
        String cookieString = call.getString("cookieString", "");
        String key = call.getString("key", "");
        String value = call.getString("value", "");
        String path = call.getString("path", "/");
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            String finalHeader = !cookieString.isEmpty()
                ? cookieString
                : (!key.isEmpty() ? (key + "=" + value + "; Path=" + path + "; Secure") : "");
            if (!finalHeader.isEmpty()) {
                cm.setCookie(url, finalHeader);
                cm.flush();
            }
            call.resolve();
        } catch (Exception err) {
            call.reject("Gagal menyetel cookie: " + err.getMessage(), err);
        }
    }

    @PluginMethod
    public void clearCookies(PluginCall call) {
        String url = call.getString("url", ASIK_ORIGIN + "/");
        try {
            CookieManager cm = CookieManager.getInstance();
            String raw = cm.getCookie(url);
            if (raw != null && !raw.isEmpty()) {
                String[] parts = raw.split(";");
                for (String part : parts) {
                    String trimmed = part.trim();
                    int eq = trimmed.indexOf('=');
                    if (eq > 0) {
                        String key = trimmed.substring(0, eq).trim();
                        if (!key.isEmpty()) {
                            cm.setCookie(url, key + "=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/");
                        }
                    }
                }
                cm.flush();
            }
            call.resolve();
        } catch (Exception err) {
            call.reject("Gagal menghapus cookie: " + err.getMessage(), err);
        }
    }

    private final class WebFetchBridge {
        @JavascriptInterface
        public void onResult(String reqId, String jsonPayload) {
            PluginCall call = pendingFetches.remove(reqId);
            if (call == null) return;
            try {
                CookieManager.getInstance().flush();
            } catch (Exception ignored) {}
            try {
                JSObject obj = new JSObject(jsonPayload);
                call.resolve(obj);
            } catch (Exception err) {
                call.reject("Gagal parsing respons WebView ASIK: " + err.getMessage(), err);
            }
        }
    }

    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    private void ensureSilentWebViewReady(Runnable onReady, Runnable onTimeoutOrError) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            onTimeoutOrError.run();
            return;
        }

        if (silentAsikWebView != null && silentPageReady) {
            onReady.run();
            return;
        }

        final boolean[] settled = { false };
        final Runnable wrappedReady = () -> {
            if (settled[0]) return;
            settled[0] = true;
            onReady.run();
        };
        readyCallbacks.add(wrappedReady);

        final Runnable timeoutGuard = () -> {
            if (settled[0]) return;
            settled[0] = true;
            readyCallbacks.remove(wrappedReady);
            onTimeoutOrError.run();
        };
        mainHandler.postDelayed(timeoutGuard, 15000);

        if (silentAsikWebView == null) {
            silentPageReady = false;
            silentLoadingStarted = false;

            WebView wv = new WebView(activity);
            wv.setVisibility(View.INVISIBLE);
            wv.setFocusable(false);
            wv.setFocusableInTouchMode(false);

            WebSettings ws = wv.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setLoadsImagesAutomatically(false);
            ws.setBlockNetworkImage(true);
            try {
                String baseUa = getBridge() != null && getBridge().getWebView() != null
                    ? getBridge().getWebView().getSettings().getUserAgentString()
                    : null;
                if (baseUa != null && !baseUa.isEmpty()) {
                    ws.setUserAgentString(baseUa);
                }
            } catch (Exception ignored) {}

            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(wv, true);

            wv.addJavascriptInterface(new WebFetchBridge(), "EncoAndroidFetchBridge");
            wv.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String loadedUrl) {
                    super.onPageFinished(view, loadedUrl);
                    if (loadedUrl != null && loadedUrl.startsWith(ASIK_ORIGIN)) {
                        silentPageReady = true;
                        List<Runnable> pending = new ArrayList<>(readyCallbacks);
                        readyCallbacks.clear();
                        for (Runnable r : pending) {
                            try {
                                r.run();
                            } catch (Exception ignored) {}
                        }
                    }
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    super.onReceivedError(view, request, error);
                    if (request != null && request.isForMainFrame()) {
                        silentPageReady = false;
                        silentLoadingStarted = false;
                    }
                }
            });

            ViewGroup decor = (ViewGroup) activity.getWindow().getDecorView();
            decor.addView(wv, new ViewGroup.LayoutParams(1, 1));
            silentAsikWebView = wv;
        }

        if (!silentLoadingStarted) {
            silentLoadingStarted = true;
            try {
                CookieManager.getInstance().flush();
            } catch (Exception ignored) {}
            silentAsikWebView.loadUrl(ASIK_BOOT_URL);
        }
    }

    @PluginMethod
    public void asikWebFetch(PluginCall call) {
        final String url = call.getString("url", "");
        final String method = call.getString("method", "GET");
        final JSObject headers = call.getObject("headers", new JSObject());
        final String body = call.getString("body", null);
        final int timeoutMs = Math.max(5000, call.getInt("timeoutMs", 25000));

        URL parsedAsik;
        try {
            parsedAsik = new URL(url);
        } catch (Exception e) {
            call.reject("URL tidak valid.");
            return;
        }
        if (!"https".equalsIgnoreCase(parsedAsik.getProtocol())
            || !"sehatindonesiaku.kemkes.go.id".equalsIgnoreCase(parsedAsik.getHost())) {
            call.reject("URL harus berada di origin " + ASIK_ORIGIN);
            return;
        }

        mainHandler.post(() -> {
            ensureSilentWebViewReady(
                () -> executeFetchInSilentWebView(call, url, method, headers, body, timeoutMs),
                () -> call.reject("Timeout menyiapkan WebView same-origin ASIK.")
            );
        });
    }

    private void executeFetchInSilentWebView(
        PluginCall call,
        String url,
        String method,
        JSObject headers,
        String body,
        int timeoutMs
    ) {
        if (silentAsikWebView == null) {
            call.reject("WebView ASIK tidak tersedia.");
            return;
        }

        final String reqId = UUID.randomUUID().toString();
        pendingFetches.put(reqId, call);

        mainHandler.postDelayed(() -> {
            PluginCall expired = pendingFetches.remove(reqId);
            if (expired != null) {
                expired.reject("Timeout fetch WebView ASIK > " + (timeoutMs / 1000) + " dtk");
            }
        }, timeoutMs + 2000L);

        JSObject cleanHeaders = new JSObject();
        if (headers != null) {
            Iterator<String> keys = headers.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                String lower = k.toLowerCase();
                // Jangan kirim header terlarang browser di window.fetch same-origin
                if (
                    lower.equals("user-agent") ||
                    lower.equals("origin") ||
                    lower.equals("referer") ||
                    lower.equals("cookie") ||
                    lower.equals("host") ||
                    lower.startsWith("sec-")
                ) {
                    continue;
                }
                String v = headers.getString(k);
                if (v != null) cleanHeaders.put(k, v);
            }
        }

        String relUrl = url.startsWith(ASIK_ORIGIN) ? url.substring(ASIK_ORIGIN.length()) : url;
        if (relUrl.isEmpty()) relUrl = "/";
        if (relUrl.startsWith("//") || !relUrl.startsWith("/")) {
            call.reject("Path URL ASIK tidak valid.");
            return;
        }

        String script = "(async function(){"
            + "const reqId=" + JSONObject.quote(reqId) + ";"
            + "try{"
            + "const opts={method:" + JSONObject.quote(method) + ",credentials:'include',cache:'no-store',headers:" + cleanHeaders.toString() + "};"
            + (body != null && !"GET".equalsIgnoreCase(method) && !"HEAD".equalsIgnoreCase(method)
                ? ("opts.body=" + JSONObject.quote(body) + ";")
                : "")
            + "const ctrl=new AbortController();"
            + "const t=setTimeout(()=>ctrl.abort()," + timeoutMs + ");"
            + "opts.signal=ctrl.signal;"
            + "const r=await fetch(" + JSONObject.quote(relUrl) + ",opts);"
            + "clearTimeout(t);"
            + "const hdrs={};"
            + "r.headers.forEach((v,k)=>{hdrs[k]=v;});"
            + "const txt=await r.text();"
            + "window.EncoAndroidFetchBridge.onResult(reqId,JSON.stringify({ok:r.ok,status:r.status,statusText:r.statusText||'',url:r.url||'',headers:hdrs,body:txt}));"
            + "}catch(e){"
            + "window.EncoAndroidFetchBridge.onResult(reqId,JSON.stringify({ok:false,status:0,statusText:'',url:'',headers:{},body:'',error:String(e&&e.message||e)}));"
            + "}"
            + "})();";

        silentAsikWebView.evaluateJavascript(script, null);
    }

    @PluginMethod
    public void releaseAsikWebView(PluginCall call) {
        mainHandler.post(() -> {
            destroySilentWebView();
            call.resolve();
        });
    }

    @PluginMethod
    public void startBackgroundService(PluginCall call) {
        String title = call.getString("title", "ENCO Aktif di Background");
        String text = call.getString("text", "Otomasi entry CKG tetap berjalan di latar belakang.");
        int progress = call.getInt("progress", -1);
        int max = call.getInt("max", 0);
        mainHandler.post(() -> {
            try {
                Context ctx = getContext();
                Activity act = getActivity();
                if (Build.VERSION.SDK_INT >= 33 && !askedNotificationPermission && act != null) {
                    if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                        askedNotificationPermission = true;
                        ActivityCompat.requestPermissions(act, new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4101);
                    }
                }
                Intent svcIntent = new Intent(ctx, EncoBackgroundService.class);
                svcIntent.setAction(EncoBackgroundService.ACTION_START);
                svcIntent.putExtra(EncoBackgroundService.EXTRA_TITLE, title);
                svcIntent.putExtra(EncoBackgroundService.EXTRA_TEXT, text);
                svcIntent.putExtra(EncoBackgroundService.EXTRA_PROGRESS, progress);
                svcIntent.putExtra(EncoBackgroundService.EXTRA_MAX, max);
                ContextCompat.startForegroundService(ctx, svcIntent);
                EncoBackgroundService.isServiceRunning = true;
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception err) {
                call.reject("Gagal menjalankan background service: " + err.getMessage(), err);
            }
        });
    }

    @PluginMethod
    public void showEntrySummaryNotification(PluginCall call) {
        final String title = call.getString("title", "Proses Entry Selesai");
        final String text = call.getString("text", "");
        mainHandler.post(() -> {
            try {
                Context ctx = getContext().getApplicationContext();
                if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    call.resolve();
                    return;
                }
                NotificationManager manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager == null) {
                    call.resolve();
                    return;
                }
                final String channelId = "enco_entry_summary";
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    NotificationChannel ch = new NotificationChannel(
                        channelId,
                        "Status Selesai Entry ENCO",
                        NotificationManager.IMPORTANCE_DEFAULT
                    );
                    ch.setDescription("Menampilkan ringkasan ketika otomasi entry selesai.");
                    manager.createNotificationChannel(ch);
                }
                Intent launchIntent = new Intent(ctx, MainActivity.class);
                launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
                    : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getActivity(ctx, 4303, launchIntent, piFlags);

                Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(ctx, channelId)
                    : new Notification.Builder(ctx);
                builder
                    .setContentTitle(title)
                    .setContentText(text)
                    .setStyle(new Notification.BigTextStyle().bigText(text))
                    .setSmallIcon(ctx.getApplicationInfo().icon)
                    .setAutoCancel(true)
                    .setOngoing(false)
                    .setContentIntent(pi);

                manager.notify(4303, builder.build());
                call.resolve();
            } catch (Exception err) {
                call.resolve();
            }
        });
    }

    @PluginMethod
    public void stopBackgroundService(PluginCall call) {
        mainHandler.post(() -> {
            try {
                Context ctx = getContext();
                EncoBackgroundService.isServiceRunning = false;
                Intent svcIntent = new Intent(ctx, EncoBackgroundService.class);
                svcIntent.setAction(EncoBackgroundService.ACTION_STOP);
                ctx.stopService(svcIntent);
            } catch (Exception ignored) {}
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void minimizeApp(PluginCall call) {
        mainHandler.post(() -> {
            Activity act = getActivity();
            if (act != null) {
                act.moveTaskToBack(true);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        mainHandler.post(() -> {
            EncoBackgroundService.suppressAutoStartOnLeave = true;
            EncoBackgroundService.isServiceRunning = false;
            try {
                Context ctx = getContext();
                Intent svcIntent = new Intent(ctx, EncoBackgroundService.class);
                ctx.stopService(svcIntent);
            } catch (Exception ignored) {}
            destroySilentWebView();
            Activity act = getActivity();
            if (act != null) {
                act.finishAndRemoveTask();
            }
            call.resolve();
        });
    }

    private boolean isAllowedUpdateUrl(String raw) {
        try {
            URL parsed = new URL(raw);
            String scheme = parsed.getProtocol() != null ? parsed.getProtocol().toLowerCase() : "";
            String host = parsed.getHost() != null ? parsed.getHost().toLowerCase() : "";
            if ("https".equals(scheme) && (
                "apk.tokozie.web.id".equals(host) ||
                "apk.enco.web.id".equals(host) ||
                "github.com".equals(host) ||
                "objects.githubusercontent.com".equals(host) ||
                "release-assets.githubusercontent.com".equals(host)
            )) return true;
            if ("http".equals(scheme) && "127.0.0.1".equals(host)) return true;
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void fetchUpdateManifest(PluginCall call) {
        final String urlStr = call.getString("url", "").trim();
        if (!isAllowedUpdateUrl(urlStr)) {
            call.reject("URL manifest update tidak valid.");
            return;
        }
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String currentUrl = urlStr;
                for (int hop = 0; hop < 4; hop++) {
                    URL u = new URL(currentUrl);
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(5000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestProperty("Cache-Control", "no-cache");
                    conn.setRequestProperty("User-Agent", "ENCO-Android-Updater");
                    int code = conn.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (loc == null || loc.isEmpty()) break;
                        String nextUrl = new URL(u, loc).toString();
                        if (!isAllowedUpdateUrl(nextUrl)) {
                            call.reject("Redirect update tidak diizinkan.");
                            return;
                        }
                        currentUrl = nextUrl;
                        continue;
                    }
                    break;
                }
                int status = conn != null ? conn.getResponseCode() : 0;
                if (status < 200 || status >= 300 || conn == null) {
                    JSObject ret = new JSObject();
                    ret.put("ok", false);
                    ret.put("status", status);
                    call.resolve(ret);
                    return;
                }
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int total = 0;
                try (InputStream is = conn.getInputStream()) {
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        total += n;
                        if (total > 512 * 1024) throw new IllegalStateException("Manifest terlalu besar.");
                        baos.write(buf, 0, n);
                    }
                }
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("status", status);
                ret.put("body", new String(baos.toByteArray(), StandardCharsets.UTF_8));
                call.resolve(ret);
            } catch (Exception err) {
                call.reject("Gagal mengambil info update: " + err.getMessage(), err);
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private JSObject buildPermissionsSnapshot(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        boolean notifEnabled = nm == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N || nm.areNotificationsEnabled();
        boolean notifGranted = Build.VERSION.SDK_INT >= 33
            ? (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED && notifEnabled)
            : notifEnabled;
        boolean storageGranted = Build.VERSION.SDK_INT >= 33
            ? true
            : (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED);
        boolean canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ctx.getPackageManager().canRequestPackageInstalls();

        JSObject ret = new JSObject();
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        ret.put("notificationsGranted", notifGranted);
        ret.put("storageGranted", storageGranted);
        ret.put("canInstallPackages", canInstall);
        return ret;
    }

    @PluginMethod
    public void getStartupPermissionsStatus(PluginCall call) {
        call.resolve(buildPermissionsSnapshot(getContext()));
    }

    @PluginMethod
    public void requestStartupPermissions(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 33) {
            if (getPermissionState("notifications") != PermissionState.GRANTED) {
                requestPermissionForAlias("notifications", call, "onStartupPermissionsResult");
                return;
            }
            call.resolve(buildPermissionsSnapshot(ctx));
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "onStartupPermissionsResult");
            return;
        }
        call.resolve(buildPermissionsSnapshot(ctx));
    }

    @PermissionCallback
    private void onStartupPermissionsResult(PluginCall call) {
        call.resolve(buildPermissionsSnapshot(getContext()));
    }

    @PluginMethod
    public void openInstallUnknownAppsSettings(PluginCall call) {
        mainHandler.post(() -> {
            try {
                Context ctx = getContext();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                    );
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(permIntent);
                }
                call.resolve();
            } catch (Exception err) {
                call.reject("Gagal membuka pengaturan izin pasang APK: " + err.getMessage(), err);
            }
        });
    }

    @PluginMethod
    public void showAnnouncementNotification(PluginCall call) {
        final String annId = call.getString("id", "ann-default");
        final String title = call.getString("title", "Pengumuman ENCO");
        final String message = call.getString("message", "");
        mainHandler.post(() -> {
            try {
                Context ctx = getContext().getApplicationContext();
                if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    JSObject ret = new JSObject();
                    ret.put("ok", false);
                    ret.put("reason", "permission_denied");
                    call.resolve(ret);
                    return;
                }
                NotificationManager manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager == null) {
                    JSObject ret = new JSObject();
                    ret.put("ok", false);
                    call.resolve(ret);
                    return;
                }
                final String channelId = "enco_announcements";
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    NotificationChannel ch = new NotificationChannel(
                        channelId,
                        "Pengumuman Superadmin ENCO",
                        NotificationManager.IMPORTANCE_HIGH
                    );
                    ch.setDescription("Notifikasi pengumuman resmi dari Superadmin ENCO.");
                    ch.setShowBadge(true);
                    manager.createNotificationChannel(ch);
                }
                Intent launchIntent = new Intent(ctx, MainActivity.class);
                launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                launchIntent.putExtra("enco_open_notifications", true);
                int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
                    : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getActivity(ctx, 4301, launchIntent, piFlags);

                Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(ctx, channelId)
                    : new Notification.Builder(ctx);
                builder
                    .setContentTitle(title)
                    .setContentText(message)
                    .setStyle(new Notification.BigTextStyle().bigText(message))
                    .setSmallIcon(ctx.getApplicationInfo().icon)
                    .setAutoCancel(true)
                    .setContentIntent(pi);

                int notifId = Math.abs(annId.hashCode()) % 50000 + 5000;
                manager.notify(notifId, builder.build());
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception err) {
                call.reject("Gagal menampilkan notifikasi: " + err.getMessage(), err);
            }
        });
    }

    private String computeAndroidHwid(Context ctx) {
        try {
            String androidId = Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.ANDROID_ID);
            String raw = (androidId != null ? androidId : "")
                + "|" + (Build.MANUFACTURER != null ? Build.MANUFACTURER : "")
                + "|" + (Build.MODEL != null ? Build.MODEL : "")
                + "|" + (Build.BOARD != null ? Build.BOARD : "")
                + "|" + (Build.HARDWARE != null ? Build.HARDWARE : "");
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] dig = md.digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder("AND-");
            for (int i = 0; i < 10 && i < dig.length; i++) {
                sb.append(String.format("%02X", dig[i]));
            }
            return sb.toString();
        } catch (Exception ignored) {
            return "AND-" + UUID.randomUUID().toString().replace("-", "").substring(0, 20).toUpperCase();
        }
    }

    private String formatAndroidDeviceName() {
        String mfg = Build.MANUFACTURER != null ? Build.MANUFACTURER.trim() : "";
        String mdl = Build.MODEL != null ? Build.MODEL.trim() : "";
        String prettyMfg = mfg.isEmpty() ? "" : (Character.toUpperCase(mfg.charAt(0)) + mfg.substring(1));
        String combined;
        if (!mdl.isEmpty() && !prettyMfg.isEmpty() && mdl.toLowerCase().startsWith(prettyMfg.toLowerCase())) {
            combined = mdl;
        } else if (!prettyMfg.isEmpty() && !mdl.isEmpty()) {
            combined = prettyMfg + " " + mdl;
        } else {
            combined = !mdl.isEmpty() ? mdl : (!prettyMfg.isEmpty() ? prettyMfg : "Android Device");
        }
        String rel = Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE.trim() : "";
        return rel.isEmpty() ? combined : (combined + " (Android " + rel + ")");
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            String pkgName = ctx.getPackageName();
            PackageInfo pInfo = ctx.getPackageManager().getPackageInfo(pkgName, 0);
            JSObject ret = new JSObject();
            ret.put("packageName", pkgName);
            ret.put("versionName", pInfo.versionName != null ? pInfo.versionName : "1.0.0");
            ret.put("versionCode", PackageInfoCompat.getLongVersionCode(pInfo));
            ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
            ret.put("brand", Build.BRAND != null ? Build.BRAND : "");
            ret.put("model", Build.MODEL != null ? Build.MODEL : "");
            ret.put("androidVersion", Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE : "");
            ret.put("deviceName", formatAndroidDeviceName());
            ret.put("hwid", computeAndroidHwid(ctx));
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Gagal membaca info aplikasi: " + err.getMessage(), err);
        }
    }

    private void emitApkUpdateProgress(String phase, int percent, long downloadedBytes, long totalBytes, String message) {
        try {
            JSObject detail = new JSObject();
            detail.put("phase", phase);
            detail.put("percent", percent);
            detail.put("downloadedBytes", downloadedBytes);
            detail.put("totalBytes", totalBytes);
            detail.put("message", message != null ? message : "");
            final String js = "window.dispatchEvent(new CustomEvent('enco-apk-update-progress',{detail:" + detail.toString() + "}));";
            mainHandler.post(() -> {
                if (getBridge() != null) {
                    getBridge().eval(js, null);
                }
            });
        } catch (Exception ignored) {}
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String urlStr = call.getString("url", "").trim();
        final String expectedSha256 = call.getString("sha256", "").trim().toLowerCase();
        if (!isAllowedUpdateUrl(urlStr)) {
            call.reject("URL APK tidak valid (wajib HTTPS apk.tokozie.web.id).");
            return;
        }

        final Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            HttpURLConnection conn = null;
            File partFile = new File(ctx.getCacheDir(), "enco-update.apk.part");
            File finalFile = new File(ctx.getCacheDir(), "enco-update.apk");
            try {
                emitApkUpdateProgress("downloading", 0, 0, -1, "Menghubungkan ke server R2...");
                String currentUrl = urlStr;
                for (int hop = 0; hop < 5; hop++) {
                    URL u = new URL(currentUrl);
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive, */*");
                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP || code == 307 || code == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (loc == null || loc.isEmpty()) break;
                        String nextUrl = new URL(u, loc).toString();
                        if (!isAllowedUpdateUrl(nextUrl)) {
                            call.reject("Redirect update tidak diizinkan.");
                            return;
                        }
                        currentUrl = nextUrl;
                        continue;
                    }
                    break;
                }

                if (conn == null) {
                    call.reject("Gagal membuka koneksi unduhan.");
                    return;
                }

                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    call.reject("Server R2 mengembalikan HTTP " + status);
                    return;
                }

                long total = conn.getContentLengthLong();
                if (partFile.exists()) partFile.delete();

                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                byte[] buf = new byte[16384];
                long downloaded = 0;
                long lastEmitMs = 0;
                int lastPct = -1;

                try (InputStream is = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(partFile)) {
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        fos.write(buf, 0, n);
                        digest.update(buf, 0, n);
                        downloaded += n;
                        long now = System.currentTimeMillis();
                        int pct = total > 0 ? (int) Math.min(99, (downloaded * 100L) / total) : -1;
                        if (now - lastEmitMs >= 150 || (pct >= 0 && pct != lastPct && pct % 2 == 0)) {
                            lastEmitMs = now;
                            lastPct = pct;
                            String label = pct >= 0
                                ? ("Mengunduh pembaruan... " + pct + "%")
                                : ("Mengunduh pembaruan... " + (downloaded / 1024) + " KB");
                            emitApkUpdateProgress("downloading", Math.max(0, pct), downloaded, total, label);
                        }
                    }
                    fos.getFD().sync();
                }

                byte[] hashBytes = digest.digest();
                StringBuilder hex = new StringBuilder();
                for (byte b : hashBytes) {
                    hex.append(String.format("%02x", b));
                }
                String actualSha256 = hex.toString().toLowerCase();

                if (!expectedSha256.isEmpty() && !expectedSha256.equals(actualSha256)) {
                    partFile.delete();
                    call.reject("Verifikasi SHA-256 gagal. File unduhan tidak cocok.");
                    return;
                }

                if (finalFile.exists()) finalFile.delete();
                if (!partFile.renameTo(finalFile)) {
                    call.reject("Gagal menyimpan file APK pembaruan.");
                    return;
                }

                emitApkUpdateProgress("ready", 100, downloaded, total, "Menyiapkan pemasangan APK...");
                mainHandler.post(() -> launchApkInstaller(ctx, finalFile, call));
            } catch (Exception err) {
                try { if (partFile.exists()) partFile.delete(); } catch (Exception ignored) {}
                call.reject("Gagal mengunduh update: " + err.getMessage(), err);
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
            }
        }).start();
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        File finalFile = new File(ctx.getCacheDir(), "enco-update.apk");
        if (!finalFile.exists()) {
            call.reject("File APK update belum tersedia. Silakan unduh ulang.");
            return;
        }
        mainHandler.post(() -> launchApkInstaller(ctx, finalFile, call));
    }

    private void launchApkInstaller(Context ctx, File apkFile, PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(permIntent);
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("needsPermission", true);
                call.resolve(ret);
                return;
            }

            Uri apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(installIntent);

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("startedInstaller", true);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Gagal membuka installer Android: " + err.getMessage(), err);
        }
    }

    private void destroySilentWebView() {
        silentPageReady = false;
        silentLoadingStarted = false;
        readyCallbacks.clear();
        if (silentAsikWebView != null) {
            try {
                ViewGroup parent = (ViewGroup) silentAsikWebView.getParent();
                if (parent != null) parent.removeView(silentAsikWebView);
                silentAsikWebView.stopLoading();
                silentAsikWebView.destroy();
            } catch (Exception ignored) {}
            silentAsikWebView = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        pendingFetches.clear();
        mainHandler.post(this::destroySilentWebView);
    }
}
