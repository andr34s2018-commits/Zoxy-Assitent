package com.zoxy.assistent;

import android.content.Context;
import java.io.*;
import java.net.*;
import java.util.UUID;
import java.util.function.IntConsumer;
import org.json.*;

/** Zoxy Code: LFM2.5-230M served by llama.cpp's llama-server on this device only. */
class CodeModel {
    private static final String URL_ = "https://huggingface.co/LiquidAI/LFM2.5-230M-GGUF/resolve/main/LFM2.5-230M-QAD-Q4_0.gguf";
    private static final String LOCAL = "http://127.0.0.1:18089";
    private final String key = UUID.randomUUID().toString();
    private Process server;

    void load(Context context, IntConsumer progress) throws Exception {
        if (server != null && server.isAlive()) return;
        File model = new File(context.getFilesDir(), "zoxycode.gguf");
        if (!model.exists()) {
            File part = new File(context.getFilesDir(), "zoxycode.part");
            HttpURLConnection c = (HttpURLConnection) new URL(URL_).openConnection();
            long total = c.getContentLengthLong(), done = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    done += n;
                    if (total > 0) progress.accept((int) (done * 100 / total));
                }
            }
            if (total > 0 && done != total) throw new IOException("Download was interrupted");
            if (!part.renameTo(model)) throw new IOException("Could not save the model");
        }
        File log = new File(context.getFilesDir(), "server.log");
        server = new ProcessBuilder(context.getApplicationInfo().nativeLibraryDir + "/libllama_server.so",
                "-m", model.getPath(), "--host", "127.0.0.1", "--port", "18089", "-c", "2048", "--api-key", key)
                .redirectErrorStream(true).redirectOutput(log).start();
        for (int i = 0; i < 120; i++) {
            Thread.sleep(500);
            if (!server.isAlive()) throw new IOException("The model engine stopped");
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(LOCAL + "/health").openConnection();
                if (c.getResponseCode() == 200) return;
            } catch (IOException notReadyYet) { }
        }
        throw new IOException("The model engine did not start");
    }

    String ask(JSONArray messages) throws Exception {
        JSONObject body = new JSONObject().put("messages", messages).put("max_tokens", 400).put("temperature", 0);
        String reply = Net.post(LOCAL + "/v1/chat/completions", body.toString(), "Bearer " + key);
        return new JSONObject(reply).getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content");
    }

    void stop() { if (server != null) server.destroy(); }
}
