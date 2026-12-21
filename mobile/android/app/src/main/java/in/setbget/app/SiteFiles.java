package in.setbget.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * The website's screens, carried inside the app, so the app opens straight away and works without the internet.
 *
 * The app is built with a copy of the site (assets/public/site, made by mobile/scripts/bundle-site.js) and its
 * app-manifest.json: every file with its SHA-256, the page addresses that show /index.html, and the site's headers
 * (from vercel.json, such as the tools pages' Content-Security-Policy). Requests for https://www.setbget.in are
 * answered from these files; anything not in the list (the data server is api.setbget.in, the large optional tool
 * engines, the reachability probe) goes to the network as before.
 *
 * Keeping it current: after each start the app reads the live app-manifest.json and downloads just the files whose
 * SHA-256 differs from the copy built into the app, checking each one. They are kept in files/site/BUILD/, and the
 * next start uses them. A file that fails or does not match is asked for again; until all have arrived, the app keeps
 * the screens it has.
 */
final class SiteFiles {
    private static final String TAG = "SiteFiles";
    static final String HOST = "www.setbget.in";
    private static final String ORIGIN = "https://" + HOST;
    private static final String BUNDLED = "public/site";
    private static final long MAX_MANIFEST = 2L * 1024 * 1024;
    private static final long MAX_FILE = 40L * 1024 * 1024;

    private static final class Header {
        final Pattern source;
        final Map<String, String> values;
        Header(Pattern source, Map<String, String> values) { this.source = source; this.values = values; }
    }

    /** One build of the site: its files and where each is read from. */
    static final class Site {
        final String build;
        final Map<String, String> files;
        final List<Pattern> pages;
        final List<Header> headers;
        /** Folder with the files that differ from the copy built into the app; null for that copy itself. */
        final File folder;
        Site(String build, Map<String, String> files, List<Pattern> pages, List<Header> headers, File folder) {
            this.build = build; this.files = files; this.pages = pages; this.headers = headers; this.folder = folder;
        }
    }

    private static volatile Site bundled;
    private static volatile Site current;
    private static volatile boolean updating;
    private static volatile long checkedAt;
    private static final long CHECK_EVERY = 60L * 60 * 1000;
    private static final long[] RETRY_AFTER = { 5000, 20000, 60000 };

    private SiteFiles() {}

    /** Reads the built-in list and, if one was downloaded and is complete, the newer one. Call once, at start. */
    static synchronized void init(Context context) {
        if (current != null) return;
        try {
            bundled = parse(new String(readAll(context.getAssets().open(BUNDLED + "/app-manifest.json", AssetManager.ACCESS_STREAMING), MAX_MANIFEST), StandardCharsets.UTF_8), null);
        } catch (Exception error) {
            // An app built without the site still works: everything comes from the network.
            Log.w(TAG, "No site inside the app", error);
            return;
        }
        current = bundled;
        try {
            File pointer = new File(root(context), "current");
            if (!pointer.isFile()) return;
            String build = new String(readAll(new FileInputStream(pointer), 64), StandardCharsets.UTF_8).trim();
            if (!build.matches("[a-f0-9]{8,64}")) return;
            File folder = new File(root(context), build);
            Site downloaded = parse(new String(readAll(new FileInputStream(new File(folder, "app-manifest.json")), MAX_MANIFEST), StandardCharsets.UTF_8), folder);
            for (Map.Entry<String, String> file : downloaded.files.entrySet())
                if (!file.getValue().equals(bundled.files.get(file.getKey())) && !new File(folder, name(file.getKey())).isFile()) return;
            current = downloaded;
        } catch (Exception error) {
            Log.w(TAG, "Using the site built into the app", error);
        }
    }

    /** The response for a GET of https://www.setbget.in{path}, or null to let it go to the network. */
    static WebResourceResponse answer(Context context, String path) {
        Site site = current;
        if (site == null) return null;
        String file = resolve(site, path);
        if (file == null) return null;
        try {
            InputStream body = site.folder != null && !site.files.get(file).equals(bundled.files.get(file))
                    ? new FileInputStream(new File(site.folder, name(file)))
                    : context.getAssets().open(BUNDLED + file, AssetManager.ACCESS_STREAMING);
            Map<String, String> headers = new LinkedHashMap<>();
            for (Header rule : site.headers) if (rule.source.matcher(path).matches()) headers.putAll(rule.values);
            // Never kept by the WebView: the next start may have newer files.
            headers.put("Cache-Control", "no-cache");
            String type = type(file);
            boolean text = type.startsWith("text/") || type.endsWith("javascript") || type.endsWith("json") || type.endsWith("xml") || type.endsWith("svg+xml");
            return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK", headers, body);
        } catch (IOException error) {
            return null;
        }
    }

    /** Which file answers a path: the file itself, a folder's index.html, or /index.html for the app's pages. */
    static String resolve(Site site, String path) {
        if (path == null || path.isEmpty()) path = "/";
        if (!path.startsWith("/") || path.contains("..") || path.contains("//")) return null;
        String file = path.endsWith("/") ? path + "index.html" : path;
        if (site.files.containsKey(file)) return file;
        if (path.substring(path.lastIndexOf('/') + 1).contains(".")) return null;
        if (!path.endsWith("/") && site.files.containsKey(path + "/index.html")) return path + "/index.html";
        for (Pattern page : site.pages) if (page.matcher(path).matches()) return site.files.containsKey("/index.html") ? "/index.html" : null;
        return null;
    }

    /**
     * Checks the live site for newer files and downloads them for the next start. Runs on its own thread, at most once
     * an hour after it worked. On a weak network it tries again a few times; files that arrived are kept, so each try
     * (and the next start) goes on from there.
     */
    static synchronized void updateLater(Context context) {
        if (bundled == null || updating) return;
        if (checkedAt != 0 && SystemClock.elapsedRealtime() - checkedAt < CHECK_EVERY) return;
        updating = true;
        Context app = context.getApplicationContext();
        Thread worker = new Thread(() -> {
            try {
                for (int attempt = 0; ; attempt++) {
                    try {
                        update(app);
                        checkedAt = SystemClock.elapsedRealtime();
                        return;
                    } catch (Exception error) {
                        Log.i(TAG, "The site was not updated this time: " + error);
                        if (attempt >= RETRY_AFTER.length) return;
                        Thread.sleep(RETRY_AFTER[attempt]);
                    }
                }
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
            } finally {
                updating = false;
            }
        }, "site-update");
        worker.setPriority(Thread.MIN_PRIORITY);
        worker.start();
    }

    private static void update(Context context) throws Exception {
        String text = new String(download("/app-manifest.json", MAX_MANIFEST), StandardCharsets.UTF_8);
        Site live = parse(text, null);
        Site now = current;
        if (now == null || live.build.equals(now.build)) return;
        File root = root(context);
        File folder = new File(root, live.build);
        File pointer = new File(root, "current");
        // Already here, waiting for the next start.
        if (folder.isDirectory() && pointer.isFile() && live.build.equals(new String(readAll(new FileInputStream(pointer), 200), StandardCharsets.UTF_8).trim())) return;
        File partial = new File(root, live.build + ".part");
        // An unfinished download of this same build is continued; one of an older build is not needed.
        File[] unfinished = root.listFiles();
        if (unfinished != null) for (File item : unfinished) if (item.isDirectory() && item.getName().endsWith(".part") && !item.equals(partial)) deleteTree(item);
        if (!partial.isDirectory() && !partial.mkdirs()) throw new IOException("no space");
        for (Map.Entry<String, String> file : live.files.entrySet()) {
            String path = file.getKey();
            String sha = file.getValue();
            if (sha.equals(bundled.files.get(path))) continue;
            File target = new File(partial, name(path));
            if (target.isFile() && sha.equals(sha256(readAll(new FileInputStream(target), MAX_FILE)))) continue;
            byte[] data;
            if (now.folder != null && sha.equals(now.files.get(path)) && !sha.equals(bundled.files.get(path)))
                data = readAll(new FileInputStream(new File(now.folder, name(path))), MAX_FILE);
            else
                data = download(path, MAX_FILE);
            if (!sha.equals(sha256(data))) throw new IOException(path + " changed while downloading");
            try (OutputStream out = new FileOutputStream(target)) { out.write(data); }
        }
        try (OutputStream out = new FileOutputStream(new File(partial, "app-manifest.json"))) { out.write(text.getBytes(StandardCharsets.UTF_8)); }
        deleteTree(folder);
        if (!partial.renameTo(folder)) throw new IOException("could not keep the files");
        File next = new File(root, "current.part");
        try (OutputStream out = new FileOutputStream(next)) { out.write(live.build.getBytes(StandardCharsets.UTF_8)); }
        if (!next.renameTo(pointer)) throw new IOException("could not switch");
        // Older downloads are not needed; the one in use stays until the next start.
        File[] old = root.listFiles();
        if (old != null) for (File item : old)
            if (item.isDirectory() && !item.getName().equals(live.build) && (now.folder == null || !item.equals(now.folder))) deleteTree(item);
        Log.i(TAG, "Site " + live.build + " is ready for the next start");
    }

    private static Site parse(String text, File folder) throws Exception {
        JSONObject json = new JSONObject(text);
        String build = json.getString("build");
        if (!build.matches("[a-f0-9]{8,64}")) throw new IOException("bad build id");
        JSONObject list = json.getJSONObject("files");
        Map<String, String> files = new HashMap<>();
        for (java.util.Iterator<String> keys = list.keys(); keys.hasNext(); ) {
            String path = keys.next();
            String sha = list.getString(path);
            if (!path.matches("/[\\w.\\-/@+]+") || path.contains("..") || !sha.matches("[a-f0-9]{64}")) throw new IOException("bad file " + path);
            files.put(path, sha);
        }
        List<Pattern> pages = new ArrayList<>();
        JSONArray rules = json.optJSONArray("pages");
        if (rules != null) for (int i = 0; i < rules.length(); i++) pages.add(page(rules.getString(i)));
        List<Header> headers = new ArrayList<>();
        JSONArray headerRules = json.optJSONArray("headers");
        if (headerRules != null) for (int i = 0; i < headerRules.length(); i++) {
            JSONObject rule = headerRules.getJSONObject(i);
            JSONObject values = rule.getJSONObject("headers");
            Map<String, String> map = new LinkedHashMap<>();
            for (java.util.Iterator<String> keys = values.keys(); keys.hasNext(); ) { String key = keys.next(); map.put(key, values.getString(key)); }
            headers.add(new Header(Pattern.compile("^" + rule.getString("source") + "$"), map));
        }
        return new Site(build, Collections.unmodifiableMap(files), pages, headers, folder);
    }

    /** A Vercel rewrite source (/jobs/:id, /services/:path*) as a pattern for paths. */
    static Pattern page(String source) {
        StringBuilder regex = new StringBuilder("^");
        for (String part : source.split("/")) {
            if (part.isEmpty()) continue;
            if (part.startsWith(":") && part.endsWith("*")) regex.append("(?:/[^/]+)*");
            else if (part.startsWith(":")) regex.append("/[^/]+");
            else regex.append('/').append(Pattern.quote(part));
        }
        return Pattern.compile(regex.append("/?$").toString());
    }

    private static byte[] download(String path, long max) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(ORIGIN + path).openConnection();
        connection.setUseCaches(false);
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setInstanceFollowRedirects(false);
        try {
            if (connection.getResponseCode() != 200) throw new IOException(path + ": " + connection.getResponseCode());
            return readAll(connection.getInputStream(), max);
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] readAll(InputStream in, long max) throws IOException {
        try (InputStream input = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[64 * 1024];
            int read;
            long total = 0;
            while ((read = input.read(buffer)) != -1) {
                total += read;
                if (total > max) throw new IOException("too large");
                out.write(buffer, 0, read);
            }
            return out.toByteArray();
        }
    }

    private static String sha256(byte[] data) throws Exception {
        StringBuilder hex = new StringBuilder();
        for (byte value : MessageDigest.getInstance("SHA-256").digest(data)) hex.append(String.format(Locale.ROOT, "%02x", value));
        return hex.toString();
    }

    /** A flat file name for a path, so a downloaded folder never has sub-folders to walk. */
    private static String name(String path) {
        return path.substring(1).replace("/", "~");
    }

    private static File root(Context context) {
        return new File(context.getFilesDir(), "site");
    }

    private static void deleteTree(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    private static String type(String file) {
        String extension = file.substring(file.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (extension) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": case "map": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "gif": return "image/gif";
            case "svg": return "image/svg+xml";
            case "ico": return "image/x-icon";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ttf": return "font/ttf";
            case "otf": return "font/otf";
            case "wasm": return "application/wasm";
            case "txt": return "text/plain";
            case "xml": return "application/xml";
            case "gz": return "application/gzip";
            default: return "application/octet-stream";
        }
    }
}
