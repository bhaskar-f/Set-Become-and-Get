package in.setbget.app;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Files that other apps hand to this one ("Open with" and Share). They are copied into the app's own cache
 * and shown to the website running in the WebView at https://www.setbget.in/__opened/TOKEN/..., which this
 * class answers itself, so no byte of the file goes to the network. The token is new for every hand-over and
 * is given only to the page that the app opens, so no other page can read the files.
 */
final class OpenedFiles {
    static final String HOST = "www.setbget.in";
    static final String PREFIX = "/__opened/";
    private static final int MAX_FILES = 20;
    private static final long MAX_TOTAL = 250L * 1024 * 1024;

    private static final class Item {
        final String name;
        final String type;
        final File file;
        Item(String name, String type, File file) { this.name = name; this.type = type; this.file = file; }
    }

    private static final Object LOCK = new Object();
    private static final List<Item> ITEMS = new ArrayList<>();
    private static String token = "";

    private OpenedFiles() {}

    /** The uris to read: content:// only. A file:// uri could name this app's private files, so it is refused. */
    static List<Uri> urisIn(Context context, Intent intent) {
        List<Uri> uris = new ArrayList<>();
        if (intent == null) return uris;
        String action = intent.getAction();
        if (!Intent.ACTION_VIEW.equals(action) && !Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return uris;
        List<Uri> found = new ArrayList<>();
        if (intent.getData() != null) found.add(intent.getData());
        ClipData clip = intent.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) if (clip.getItemAt(i).getUri() != null) found.add(clip.getItemAt(i).getUri());
        for (Uri uri : found) {
            if (!"content".equals(uri.getScheme())) continue;
            // Not this app's own provider either: it would let another app ask for the app's private files.
            String authority = uri.getAuthority();
            if (authority != null && authority.startsWith(context.getPackageName())) continue;
            if (!uris.contains(uri)) uris.add(uri);
            if (uris.size() >= MAX_FILES) break;
        }
        return uris;
    }

    /** Copies the files into the cache. Runs off the main thread. Returns the new token, or null if nothing could be read. */
    static String receive(Context context, List<Uri> uris) {
        File folder = new File(context.getCacheDir(), "opened");
        clear(context);
        if (!folder.mkdirs() && !folder.isDirectory()) return null;
        List<Item> copied = new ArrayList<>();
        long total = 0;
        int number = 0;
        for (Uri uri : uris) {
            File target = new File(folder, "f" + (number++));
            String name = "file";
            try {
                try (Cursor cursor = context.getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                    if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) name = cleanName(cursor.getString(0));
                }
                String type = context.getContentResolver().getType(uri);
                if (type == null || type.equals("application/octet-stream")) type = typeFromName(name);
                try (InputStream in = context.getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(target)) {
                    if (in == null) continue;
                    byte[] buffer = new byte[64 * 1024];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        total += read;
                        if (total > MAX_TOTAL) throw new IOException("too large");
                        out.write(buffer, 0, read);
                    }
                }
                copied.add(new Item(name, type, target));
            } catch (IOException | SecurityException | IllegalArgumentException error) {
                // This one could not be read; the others are still offered.
                //noinspection ResultOfMethodCallIgnored
                target.delete();
                if (total > MAX_TOTAL) break;
            }
        }
        if (copied.isEmpty()) return null;
        byte[] random = new byte[16];
        new SecureRandom().nextBytes(random);
        StringBuilder text = new StringBuilder();
        for (byte value : random) text.append(String.format(Locale.ROOT, "%02x", value));
        synchronized (LOCK) {
            ITEMS.clear();
            ITEMS.addAll(copied);
            token = text.toString();
            return token;
        }
    }

    /** Deletes the copies (at launch, and when the website says it has them). */
    static void clear(Context context) {
        synchronized (LOCK) {
            ITEMS.clear();
            token = "";
        }
        File[] old = new File(context.getCacheDir(), "opened").listFiles();
        if (old == null) return;
        for (File file : old) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    /** Answers /__opened/TOKEN/index.json, /__opened/TOKEN/N (the file) and /__opened/TOKEN/done (delete the copies). Null for anything else. */
    static WebResourceResponse answer(Context context, String path) {
        if (path == null || !path.startsWith(PREFIX)) return null;
        String[] parts = path.substring(PREFIX.length()).split("/");
        if (parts.length != 2) return refuse(404);
        synchronized (LOCK) {
            if (token.isEmpty() || !token.equals(parts[0])) return refuse(403);
            try {
                if (parts[1].equals("index.json")) {
                    JSONArray list = new JSONArray();
                    for (Item item : ITEMS) list.put(new JSONObject().put("name", item.name).put("type", item.type).put("size", item.file.length()));
                    return reply("application/json", "utf-8", new ByteArrayInputStream(new JSONObject().put("files", list).toString().getBytes(StandardCharsets.UTF_8)), -1);
                }
                if (parts[1].equals("done")) {
                    // Clear after answering, outside the lock.
                    new Thread(() -> clear(context)).start();
                    return reply("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]), 0);
                }
                int index = Integer.parseInt(parts[1]);
                if (index < 0 || index >= ITEMS.size()) return refuse(404);
                Item item = ITEMS.get(index);
                return reply(item.type, null, new FileInputStream(item.file), item.file.length());
            } catch (Exception error) {
                return refuse(404);
            }
        }
    }

    private static WebResourceResponse reply(String type, String encoding, InputStream body, long length) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        if (length >= 0) headers.put("Content-Length", String.valueOf(length));
        return new WebResourceResponse(type, encoding, 200, "OK", headers, body);
    }

    private static WebResourceResponse refuse(int status) {
        return new WebResourceResponse("text/plain", "utf-8", status, status == 403 ? "Forbidden" : "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    /** A file name with no folders, and nothing that is not printable. */
    static String cleanName(String raw) {
        String name = raw == null ? "" : raw.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}]", "").trim();
        if (name.length() > 150) name = name.substring(name.length() - 150);
        return name.isEmpty() ? "file" : name;
    }

    private static String typeFromName(String name) {
        int dot = name.lastIndexOf('.');
        String extension = dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
        return type == null ? "application/octet-stream" : type;
    }
}
