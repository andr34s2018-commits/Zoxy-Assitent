package com.zoxy.assistent;

import android.app.Dialog;
import android.graphics.Typeface;
import android.widget.*;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import org.json.*;
import org.mozilla.javascript.*;

/** Native terminal: Python and JavaScript run on the device, compiled languages on wandbox.org. */
class Terminal {
    private static final String[] LANGS = {"python", "javascript", "rust", "c", "c++", "java", "go", "php", "ruby", "c#", "html", "css"};

    static void open(MainActivity app, String code, String language) {
        Dialog dialog = new Dialog(app, android.R.style.Theme_Material_NoActionBar);
        LinearLayout root = app.column();
        LinearLayout bar = app.row();
        Spinner lang = new Spinner(app);
        lang.setAdapter(new ArrayAdapter<>(app, android.R.layout.simple_spinner_dropdown_item, LANGS));
        String name = language.replaceAll("^py$", "python").replaceAll("^js$", "javascript").replaceAll("^cpp$", "c++").replaceAll("^rs$", "rust");
        for (int i = 0; i < LANGS.length; i++) if (LANGS[i].equals(name)) lang.setSelection(i);
        EditText source = app.field("Code", 8), stdin = app.field("Program input (optional)", 2);
        source.setTypeface(Typeface.MONOSPACE);
        source.setText(code);
        TextView output = app.text("");
        output.setTypeface(Typeface.MONOSPACE);
        output.setTextIsSelectable(true);
        bar.addView(lang, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(app.button("Run", v -> {
            String l = (String) lang.getSelectedItem(), src = source.getText().toString(), in = stdin.getText().toString();
            output.setText("Running...");
            new Thread(() -> {
                String result;
                try { result = run(app, l, src, in); }
                catch (Exception e) { result = "Error: " + e.getMessage(); }
                String shown = result.isEmpty() ? "(no output)" : result;
                app.runOnUiThread(() -> output.setText(shown));
            }).start();
        }));
        bar.addView(app.button("Close", v -> dialog.dismiss()));
        root.addView(bar);
        root.addView(source);
        root.addView(stdin);
        ScrollView scroll = new ScrollView(app);
        scroll.addView(output);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        dialog.setContentView(root);
        dialog.show();
    }

    private static String run(MainActivity app, String lang, String code, String stdin) throws Exception {
        if (lang.equals("python")) {
            synchronized (Terminal.class) {
                if (!Python.isStarted()) Python.start(new AndroidPlatform(app));
                return Python.getInstance().getModule("run").callAttr("run", code, stdin).toString();
            }
        }
        if (lang.equals("javascript")) return javascript(code);
        if (lang.equals("html") || lang.equals("css")) {
            app.saveAndOpen("zoxy." + lang, "text/" + lang, code.getBytes("UTF-8"));
            return "Saved to Downloads. A browser is needed to display HTML and CSS.";
        }
        String want = lang.equals("c") ? "C" : lang.equals("c++") ? "C++" : lang.equals("c#") ? "C#" : lang.equals("php") ? "PHP" : Character.toUpperCase(lang.charAt(0)) + lang.substring(1);
        JSONArray all = new JSONArray(Net.get("https://wandbox.org/api/list.json"));
        String compiler = null;
        for (int i = 0; i < all.length() && compiler == null; i++) {
            JSONObject c = all.getJSONObject(i);
            if (c.getString("language").equals(want) && !c.getString("name").contains("head")) compiler = c.getString("name");
        }
        if (lang.equals("java")) code = code.replaceAll("\\bpublic\\s+((final|abstract)\\s+)?class\\b", "$1class");
        JSONObject body = new JSONObject().put("compiler", compiler).put("code", code).put("stdin", stdin);
        JSONObject r = new JSONObject(Net.post("https://wandbox.org/api/compile.json", body.toString(), null));
        return "$ " + compiler + "\n" + r.optString("compiler_error") + r.optString("program_output") + r.optString("program_error") + "\n[exit " + r.optString("status", "?") + "]";
    }

    // Rhino in interpreter mode, stopped after 5 seconds; scripts get no access to Java classes
    private static String javascript(String code) {
        long end = System.currentTimeMillis() + 5000;
        ContextFactory factory = new ContextFactory() {
            @Override protected Context makeContext() {
                Context c = super.makeContext();
                c.setOptimizationLevel(-1);
                c.setLanguageVersion(Context.VERSION_ES6);
                c.setInstructionObserverThreshold(10000);
                c.setClassShutter(className -> false);
                return c;
            }
            @Override protected void observeInstructionCount(Context c, int count) {
                if (System.currentTimeMillis() > end) throw new Error("Stopped after 5 seconds");
            }
        };
        try {
            return factory.call(c -> {
                Scriptable scope = c.initSafeStandardObjects();
                c.evaluateString(scope, "var __o=[];var console={log:function(){__o.push(Array.prototype.slice.call(arguments).join(' '))}};", "setup", 1, null);
                c.evaluateString(scope, code, "main.js", 1, null);
                return Context.toString(c.evaluateString(scope, "__o.join('\\n')", "out", 1, null));
            }).toString();
        } catch (RuntimeException | Error e) {
            return String.valueOf(e.getMessage());
        }
    }
}
