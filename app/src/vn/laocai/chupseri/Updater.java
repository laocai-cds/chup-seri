package vn.laocai.chupseri;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Tải thông tin và tệp bản mới. Chỉ nhận tệp nằm trong thư mục phien-ban của kho chup-seri. */
class Updater {
    static final String BASE = "https://raw.githubusercontent.com/laocai-cds/chup-seri/main/phien-ban/";
    static final String INFO = BASE + "moi-nhat.json";
    static final int MAX = 60 * 1024 * 1024;
    interface Progress { void at(int percent); }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(false); c.setUseCaches(false);
        if (c.getResponseCode() != 200) { int n = c.getResponseCode(); c.disconnect(); throw new IOException("máy chủ trả lỗi " + n); }
        return c;
    }
    static String info() throws IOException {
        HttpURLConnection c = open(INFO);
        try {
            InputStream in = c.getInputStream(); ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[4096]; int n;
            while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 65536) throw new IOException("thông tin bản mới không hợp lệ"); }
            return o.toString("UTF-8");
        } finally { c.disconnect(); }
    }
    /** Đường dẫn dạng "1.2.0/ChupSeri.apk"; không cho phép trỏ ra ngoài thư mục. */
    static boolean pathOk(String p) { return p != null && p.matches("[0-9]+(\\.[0-9]+)*/ChupSeri\\.apk"); }

    static void download(String path, String sha, File to, Progress p) throws Exception {
        if (!pathOk(path) || sha == null || !sha.matches("[0-9a-f]{64}")) throw new IOException("thông tin bản mới không hợp lệ");
        if (to.exists() && sha.equals(hash(to))) { p.at(100); return; }
        File tmp = new File(to.getPath() + ".tam");
        HttpURLConnection c = open(BASE + path);
        try {
            int total = c.getContentLength(), last = -1; long done = 0; byte[] b = new byte[65536]; int n;
            InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(tmp);
            try {
                while ((n = in.read(b)) > 0) {
                    o.write(b, 0, n); done += n; if (done > MAX) throw new IOException("tệp quá lớn");
                    int k = total > 0 ? (int) (done * 100 / total) : 0; if (k != last) p.at(last = k);
                }
            } finally { o.close(); }
        } finally { c.disconnect(); }
        if (!sha.equals(hash(tmp))) { tmp.delete(); throw new IOException("tệp tải về bị lỗi, hãy thử lại"); }
        to.delete(); if (!tmp.renameTo(to)) throw new IOException("không ghi được tệp");
    }
    static String hash(File f) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256"); InputStream in = new FileInputStream(f);
        try { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) d.update(b, 0, n); } finally { in.close(); }
        StringBuilder s = new StringBuilder(); for (byte x : d.digest()) s.append(String.format("%02x", x & 255)); return s.toString();
    }
}
