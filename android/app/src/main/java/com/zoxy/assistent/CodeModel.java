package com.zoxy.assistent;

import android.content.Context;
import java.io.*;
import java.net.*;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.IntConsumer;
import org.json.*;

/** A large coding model served by llama.cpp's llama-server on this device only. */
class CodeModel {
    final String name;
    private final String source;
    private final long size;
    private static final String LOCAL = "http://127.0.0.1:18089";
    private final String key = UUID.randomUUID().toString();
    private Process server;
    volatile boolean cancelled;

    CodeModel(String name) {
        this.name = name;
        boolean dex = name.equals("zoxydex");
        source = dex ? "https://huggingface.co/bartowski/Qwen2.5-Coder-3B-Instruct-GGUF/resolve/main/Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf" : "https://huggingface.co/bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf";
        size = dex ? 1929903360L : 986048800L;
    }

    void load(Context context, IntConsumer progress) throws Exception {
        if (server != null && server.isAlive()) return;
        File model = new File(context.getFilesDir(), name + ".gguf");
        if (model.length() != size) download(context, model, progress);
        server = new ProcessBuilder(context.getApplicationInfo().nativeLibraryDir + "/libllama_server.so",
                "-m", model.getPath(), "--host", "127.0.0.1", "--port", "18089", "-c", "4096", "--api-key", key)
                .redirectErrorStream(true).redirectOutput(new File(context.getFilesDir(), "server.log")).start();
        for (int i = 0; i < 360; i++) {
            Thread.sleep(500);
            if (!server.isAlive()) throw new IOException("The model engine stopped. The phone may not have enough memory");
            try {
                if (((HttpURLConnection) new URL(LOCAL + "/health").openConnection()).getResponseCode() == 200) return;
            } catch (IOException notReadyYet) { }
        }
        throw new IOException("The model engine did not start");
    }

    // An interrupted download continues where it stopped
    private void download(Context context, File model, IntConsumer progress) throws Exception {
        File part = new File(context.getFilesDir(), name + ".part");
        long done = part.length();
        if (done < size) {
            if (context.getFilesDir().getUsableSpace() < size - done + 100_000_000L) throw new IOException("Not enough free storage");
            HttpURLConnection c = (HttpURLConnection) new URL(source).openConnection();
            c.setReadTimeout(60000);
            if (done > 0) c.setRequestProperty("Range", "bytes=" + done + "-");
            if (c.getResponseCode() != 206) done = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part, done > 0)) {
                byte[] buf = new byte[65536];
                int last = -1;
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    done += n;
                    int percent = (int) (done * 100 / size);
                    if (percent != last) progress.accept(last = percent);
                }
            }
        }
        if (part.length() != size || !part.renameTo(model)) {
            if (part.length() > size) part.delete();
            throw new IOException("Download is incomplete. Choose the model again to continue");
        }
    }

    String ask(JSONArray messages, Consumer<String> onText) throws Exception {
        cancelled = false;
        HttpURLConnection c = (HttpURLConnection) new URL(LOCAL + "/v1/chat/completions").openConnection();
        c.setDoOutput(true);
        c.setReadTimeout(600000);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Authorization", "Bearer " + key);
        JSONObject body = new JSONObject().put("messages", messages).put("max_tokens", 2000).put("temperature", 0).put("stream", true);
        try (OutputStream out = c.getOutputStream()) { out.write(body.toString().getBytes("UTF-8")); }
        if (c.getResponseCode() != 200) throw new IOException("The model refused the request. Start a new chat");
        StringBuilder text = new StringBuilder();
        long shown = 0;
        try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            for (String line; !cancelled && (line = in.readLine()) != null; ) {
                if (!line.startsWith("data: {")) continue;
                JSONObject delta = new JSONObject(line.substring(6)).getJSONArray("choices").getJSONObject(0).optJSONObject("delta");
                if (delta == null || delta.isNull("content")) continue;
                text.append(delta.getString("content"));
                if (System.currentTimeMillis() - shown > 300) {
                    shown = System.currentTimeMillis();
                    onText.accept(text.toString());
                }
            }
        }
        c.disconnect();
        return text.length() == 0 ? "Stopped." : text.toString();
    }

    // waits, so the next model can use the port and memory
    void stop() {
        if (server == null) return;
        server.destroy();
        try { server.waitFor(5, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
    }
}
