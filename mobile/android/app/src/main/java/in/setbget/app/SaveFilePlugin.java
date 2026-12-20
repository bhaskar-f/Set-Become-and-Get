package in.setbget.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

/**
 * Saves a file that a tool finished to the phone's Downloads, or opens the share sheet with it. A web view ignores
 * download links, so the page hands the file over in pieces: begin, append (many times), then save or share.
 * The file goes from the page to the phone and never to the network.
 */
@CapacitorPlugin(name = "SaveFile")
public class SaveFilePlugin extends Plugin {
    private String id;
    private String name;
    private String type;
    private File file;

    private File folder() { return new File(getContext().getCacheDir(), "finished"); }

    /** A plain file name: no folders, no control or reserved characters. */
    static String cleanName(String asked) {
        String clean = asked == null ? "" : asked.replaceAll("[\\p{Cntrl}\\\\/:*?\"<>|]+", "-").trim().replaceAll("^\\.+", "");
        if (clean.length() > 120) {
            int dot = clean.lastIndexOf('.');
            String ending = dot > 0 && clean.length() - dot <= 8 ? clean.substring(dot) : "";
            clean = clean.substring(0, 120 - ending.length()) + ending;
        }
        return clean.isEmpty() ? "file" : clean;
    }

    @PluginMethod
    public synchronized void begin(PluginCall call) {
        // One file at a time; the copy from last time is not kept.
        File folder = folder();
        File[] old = folder.listFiles();
        if (old != null) for (File item : old) item.delete();
        if (!folder.isDirectory() && !folder.mkdirs()) { call.reject("no-space"); return; }
        id = UUID.randomUUID().toString();
        name = cleanName(call.getString("name"));
        String asked = call.getString("type", "");
        type = asked.matches("[\\w.+-]+/[\\w.+-]+") ? asked : "application/octet-stream";
        file = new File(folder, name);
        try { new FileOutputStream(file).close(); } catch (IOException error) { call.reject("no-space"); return; }
        call.resolve(new JSObject().put("id", id));
    }

    private boolean current(PluginCall call) {
        if (id != null && id.equals(call.getString("id"))) return true;
        call.reject("unknown-file");
        return false;
    }

    @PluginMethod
    public synchronized void append(PluginCall call) {
        if (!current(call)) return;
        try (OutputStream out = new FileOutputStream(file, true)) {
            out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException error) {
            call.reject("write-failed");
        }
    }

    @PluginMethod
    public synchronized void save(PluginCall call) {
        if (!current(call)) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            // Before Android 10 an app needs a permission to write to Downloads; the system's own "save as" screen does not.
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name);
            startActivityForResult(call, intent, "placeChosen");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, type);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri target = null;
        try {
            target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (target == null) throw new IOException("no target");
            copyTo(target);
            ContentValues ready = new ContentValues();
            ready.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(target, ready, null, null);
            call.resolve(new JSObject().put("saved", true).put("name", name));
        } catch (IOException | RuntimeException error) {
            if (target != null) resolver.delete(target, null, null);
            call.reject("write-failed");
        }
    }

    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri target = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (target == null) { call.resolve(new JSObject().put("saved", false)); return; }
        try {
            copyTo(target);
            call.resolve(new JSObject().put("saved", true).put("name", name));
        } catch (IOException | RuntimeException error) {
            call.reject("write-failed");
        }
    }

    private void copyTo(Uri target) throws IOException {
        try (InputStream in = new FileInputStream(file); OutputStream out = getContext().getContentResolver().openOutputStream(target)) {
            if (out == null) throw new IOException("no output");
            byte[] buffer = new byte[64 * 1024];
            for (int read; (read = in.read(buffer)) > 0; ) out.write(buffer, 0, read);
        }
    }

    @PluginMethod
    public synchronized void share(PluginCall call) {
        if (!current(call)) return;
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
        Intent intent = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.setClipData(ClipData.newRawUri(null, uri));
        getActivity().startActivity(Intent.createChooser(intent, null));
        call.resolve();
    }
}
