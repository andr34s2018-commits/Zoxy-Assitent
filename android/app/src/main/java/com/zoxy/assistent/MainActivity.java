package com.zoxy.assistent;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.concurrent.*;
import java.util.regex.*;
import org.json.*;

public class MainActivity extends Activity {
    private static final String[] NAMES = {"Zoxy Assitent", "Zoxy Code", "ZImages"};
    private static final int ACCENT = 0xFF6D4AFF, CARD = 0xFF191C33, BG = 0xFF0E1020;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final CodeModel coder = new CodeModel();
    private final Button[] tabs = new Button[3];
    private Models models;
    private SharedPreferences memory;
    private LinearLayout chat;
    private ScrollView scroll;
    private TextView status;
    private Button send;
    private int tab;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        models = new Models(name -> getAssets().open(name));
        memory = getSharedPreferences("memory", MODE_PRIVATE);
        LinearLayout root = column(), header = row(), pick = row(), bottom = row();
        TextView title = text("Zoxy Assistent");
        title.setTextSize(18);
        header.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        header.addView(button("Calc", v -> calculator()));
        header.addView(button("Terminal", v -> Terminal.open(this, "", "python")));
        header.addView(button("New", v -> { memory.edit().clear().apply(); chat.removeAllViews(); }));
        for (int i = 0; i < 3; i++) {
            int n = i;
            tabs[i] = button(NAMES[i], v -> select(n));
            pick.addView(tabs[i], new LinearLayout.LayoutParams(0, -2, 1));
        }
        status = text("");
        chat = column();
        scroll = new ScrollView(this);
        scroll.addView(chat);
        EditText input = field("Message Zoxy", 1);
        send = button("Send", v -> {
            String q = input.getText().toString().trim();
            if (q.isEmpty()) return;
            input.setText("");
            ask(q);
        });
        bottom.addView(input, new LinearLayout.LayoutParams(0, -2, 1));
        bottom.addView(send);
        root.addView(header);
        root.addView(pick);
        root.addView(status);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(bottom);
        setContentView(root);
        JSONArray turns = turns();
        for (int i = 0; i < turns.length(); i++) {
            JSONObject turn = turns.optJSONObject(i);
            bubble(turn.optString("q"), true);
            bubble(turn.optString("a"), false);
        }
        select(0);
    }

    @Override
    protected void onDestroy() {
        coder.stop();
        super.onDestroy();
    }

    private void select(int n) {
        tab = n;
        for (int i = 0; i < 3; i++) tabs[i].setAlpha(i == n ? 1f : 0.45f);
        status.setText(NAMES[n] + " ready");
        if (n != 1) return;
        send.setEnabled(false);
        worker.execute(() -> {
            String message = "Zoxy Code ready";
            try {
                coder.load(this, p -> runOnUiThread(() -> status.setText("Downloading Zoxy Code " + p + "%")));
            } catch (Exception e) {
                message = "Zoxy Code failed: " + e.getMessage();
            }
            String shown = message;
            runOnUiThread(() -> { status.setText(shown); send.setEnabled(true); });
        });
    }

    private JSONArray turns() {
        try { return new JSONArray(memory.getString("turns", "[]")); }
        catch (JSONException e) { return new JSONArray(); }
    }

    private void remember(String q, String a, String picture) {
        JSONArray turns = turns();
        try { turns.put(new JSONObject().put("q", q).put("a", a).put("tab", tab)); }
        catch (JSONException ignored) { }
        while (turns.length() > 30) turns.remove(0);
        SharedPreferences.Editor edit = memory.edit().putString("turns", turns.toString());
        if (picture != null) edit.putString("picture", picture);
        edit.apply();
    }

    private void ask(String asked) {
        bubble(asked, true);
        TextView reply = bubble("Working...", false);
        int mode = tab;
        send.setEnabled(false);
        worker.execute(() -> {
            String answer;
            try { answer = answer(asked, mode, reply); }
            catch (Exception e) { answer = "Something went wrong: " + e.getMessage(); }
            String text = answer;
            runOnUiThread(() -> {
                reply.setText(text);
                Matcher code = Pattern.compile("```([\\w+#]*)\\n([\\s\\S]*?)```").matcher(text);
                if (code.find()) chat.addView(button("Run in terminal", v -> Terminal.open(this, code.group(2), code.group(1))));
                send.setEnabled(true);
                scroll.post(() -> scroll.fullScroll(View.FOCUS_DOWN));
            });
        });
    }

    private String answer(String q, int mode, TextView reply) throws Exception {
        // memory: name, last message and picture follow-ups
        Matcher name = Pattern.compile("(?i)^(?:my name is|call me|nama saya) ([\\p{L}' -]{2,30})[.!]?$").matcher(q);
        if (name.find()) {
            memory.edit().putString("name", name.group(1)).apply();
            return save(q, "Nice to meet you, " + name.group(1) + ". I will remember your name.", null);
        }
        String low = q.toLowerCase(), user = memory.getString("name", null), picture = memory.getString("picture", null);
        if (low.matches(".*(what('s| is) my name|who am i).*")) return save(q, user == null ? "You have not told me your name yet." : "Your name is " + user + ".", null);
        JSONArray turns = turns();
        if (low.contains("what did i say")) return save(q, turns.length() == 0 ? "This is the start of our chat." : "You said: " + turns.getJSONObject(turns.length() - 1).getString("q"), null);
        String prompt = q;
        if (picture != null && low.matches("again|another( one)?")) prompt = "draw " + picture;
        if (picture != null && low.startsWith("add ")) prompt = "draw " + picture + " and " + q.substring(4);
        if (mode == 2 || !prompt.equals(q) && prompt.startsWith("draw") || low.matches("(please )?(draw|paint|gambar\\w*)\\b.*|.*\\b(image|picture) of\\b.*")) return draw(q, prompt, reply);
        if (low.startsWith("search ")) {
            String url = "https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=1&prop=extracts&exintro=1&explaintext=1&exsentences=3&gsrsearch=" + Uri.encode(q.substring(7));
            JSONObject pages = new JSONObject(Net.get(url)).getJSONObject("query").getJSONObject("pages");
            JSONObject page = pages.getJSONObject(pages.keys().next());
            return save(q, page.getString("title") + " (Wikipedia)\n" + page.getString("extract"), null);
        }
        String math = models.calculate(q);
        if (math != null) return save(q, "Calculator tool\n" + math, null);
        if (mode == 1) {
            JSONArray messages = new JSONArray().put(message("system", "You are Zoxy Code, a coding assistant. Reply in English with short, working code in a fenced code block." + (user == null ? "" : " The user's name is " + user + ".")));
            for (int i = Math.max(0, turns.length() - 2); i < turns.length(); i++) {
                JSONObject t = turns.getJSONObject(i);
                if (t.optInt("tab") != 1) continue;
                messages.put(message("user", clip(t.getString("q")))).put(message("assistant", clip(t.getString("a"))));
            }
            return save(q, coder.ask(messages.put(message("user", q))), null);
        }
        String known = models.known(q);
        return save(q, known != null ? known : models.chat(q), null);
    }

    private String draw(String q, String prompt, TextView reply) throws Exception {
        java.util.List<Integer> ids = models.pictures(prompt);
        if (ids.isEmpty()) return save(q, "ZImages does not know that. Try: a cat and a tree.", null);
        Bitmap all = Bitmap.createBitmap(256 * ids.size(), 256, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(all);
        StringBuilder words = new StringBuilder();
        for (int i = 0; i < ids.size(); i++) {
            Bitmap tile = Bitmap.createBitmap(models.paint(ids.get(i)), 64, 64, Bitmap.Config.ARGB_8888);
            canvas.drawBitmap(tile, null, new Rect(256 * i, 0, 256 * (i + 1), 256), new Paint(Paint.FILTER_BITMAP_FLAG));
            words.append(i > 0 ? " and " : "").append(models.pictureName(ids.get(i)));
        }
        runOnUiThread(() -> {
            ImageView view = new ImageView(this);
            view.setImageBitmap(all);
            view.setAdjustViewBounds(true);
            chat.addView(view);
            chat.addView(button("Download", v -> {
                ByteArrayOutputStream png = new ByteArrayOutputStream();
                all.compress(Bitmap.CompressFormat.PNG, 100, png);
                saveAndOpen("zimages.png", "image/png", png.toByteArray());
            }));
        });
        return save(q, "Made by ZImages: " + words, words.toString());
    }

    private String save(String q, String a, String picture) {
        remember(q, a, picture);
        return a;
    }
    private static String clip(String s) { return s.length() > 600 ? s.substring(0, 600) : s; }
    private static JSONObject message(String role, String content) throws JSONException { return new JSONObject().put("role", role).put("content", content); }

    void saveAndOpen(String name, String mime, byte[] data) {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, mime);
        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        try (OutputStream out = getContentResolver().openOutputStream(uri)) { out.write(data); }
        catch (IOException e) { return; }
        runOnUiThread(() -> {
            Toast.makeText(this, "Saved to Downloads: " + name, Toast.LENGTH_LONG).show();
            try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); }
            catch (ActivityNotFoundException ignored) { }
        });
    }

    private void calculator() {
        LinearLayout box = column();
        EditText sum = field("2x + 5 = 17", 1);
        TextView result = text("");
        GridLayout keys = new GridLayout(this);
        keys.setColumnCount(4);
        for (String key : "C ( ) ⌫ 7 8 9 ÷ 4 5 6 × 1 2 3 - 0 . ^ + x %_of sqrt( =".split(" ")) {
            keys.addView(button(key.replace('_', ' '), v -> {
                String s = sum.getText().toString();
                if (key.equals("=")) { String r = models.calculate(s); result.setText(r == null ? "Not a calculation" : r); return; }
                sum.setText(key.equals("C") ? "" : key.equals("⌫") ? s.substring(0, Math.max(0, s.length() - 1)) : s + key.replace('_', ' '));
            }));
        }
        box.addView(sum);
        box.addView(result);
        box.addView(keys);
        new AlertDialog.Builder(this).setTitle("Calculator").setView(box).setPositiveButton("Close", null).show();
    }

    // ---- small view helpers ----
    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }
    private GradientDrawable shape(int color) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(14));
        return d;
    }
    LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(8), dp(6), dp(8), dp(6));
        l.setBackgroundColor(BG);
        return l;
    }
    LinearLayout row() {
        LinearLayout l = new LinearLayout(this);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }
    TextView text(String s) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextColor(Color.WHITE);
        t.setPadding(dp(8), dp(4), dp(8), dp(4));
        return t;
    }
    EditText field(String hint, int lines) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setMinLines(lines);
        e.setMaxLines(Math.max(lines, 4));
        e.setTextColor(Color.WHITE);
        e.setHintTextColor(Color.GRAY);
        return e;
    }
    Button button(String label, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setTextSize(13);
        b.setBackground(shape(ACCENT));
        b.setOnClickListener(click);
        return b;
    }
    private TextView bubble(String s, boolean mine) {
        TextView t = text(s);
        t.setTextSize(16);
        t.setTextIsSelectable(true);
        t.setBackground(shape(mine ? ACCENT : CARD));
        t.setPadding(dp(14), dp(10), dp(14), dp(10));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
        p.gravity = mine ? Gravity.END : Gravity.START;
        p.setMargins(0, dp(5), 0, dp(5));
        chat.addView(t, p);
        return t;
    }
}
