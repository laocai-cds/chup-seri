package vn.laocai.chupseri;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;

/** Chia sẻ đúng một thư mục cache/share cho ứng dụng khác (Zalo, Gmail, camera). */
public class FileProvider extends ContentProvider {
    static File dir(Context c) { File d = new File(c.getCacheDir(), "share"); d.mkdirs(); return d; }
    static Uri uri(File f) { return new Uri.Builder().scheme("content").authority("vn.laocai.chupseri.files").appendPath(f.getName()).build(); }

    private File file(Uri u) throws FileNotFoundException {
        String n = u.getLastPathSegment();
        if (n == null || n.contains("/") || n.contains("..")) throw new FileNotFoundException();
        return new File(dir(getContext()), n);
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) {
        String n = String.valueOf(u.getLastPathSegment());
        return n.endsWith(".xlsx") ? MainActivity.XLSX : n.endsWith(".apk") ? MainActivity.APK : n.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
    }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        try {
            File f = file(u);
            String[] cols = p != null ? p : new String[]{"_display_name", "_size"};
            Object[] row = new Object[cols.length];
            for (int i = 0; i < cols.length; i++) {
                if ("_display_name".equals(cols[i])) row[i] = f.getName();
                else if ("_size".equals(cols[i])) row[i] = Long.valueOf(f.length());
            }
            MatrixCursor c = new MatrixCursor(cols, 1); c.addRow(row); return c;
        } catch (FileNotFoundException e) { return null; }
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
