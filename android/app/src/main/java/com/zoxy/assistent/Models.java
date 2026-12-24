package com.zoxy.assistent;

import java.io.*;
import java.nio.*;
import java.util.*;
import java.util.regex.*;
import org.json.*;

/** ZoxyAssitent, ZImages and the calculator in plain Java. */
public class Models {
    public interface Source { InputStream open(String name) throws Exception; }
    private final Source source;
    private JSONObject intents, gptMeta, imageMeta;
    private float[][] c, g, z;
    private final Map<String, float[]> gp = new HashMap<>();
    private final List<String> vocab = new ArrayList<>();

    public Models(Source source) { this.source = source; }

    private byte[] bytes(String name) throws Exception {
        try (InputStream in = source.open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }
    private JSONObject json(String name) throws Exception { return new JSONObject(new String(bytes(name), "UTF-8")); }

    // v times matrix w, plus bias
    private static float[] mul(float[] v, float[] w, float[] bias) {
        int m = w.length / v.length;
        float[] out = bias == null ? new float[m] : bias.clone();
        for (int i = 0; i < v.length; i++) {
            float a = v[i];
            if (a == 0) continue;
            for (int j = 0, o = i * m; j < m; j++) out[j] += a * w[o + j];
        }
        return out;
    }
    private static float[] flat(JSONArray a) throws JSONException {
        if (a.opt(0) instanceof JSONArray) {
            int m = a.getJSONArray(0).length();
            float[] out = new float[a.length() * m];
            for (int i = 0; i < a.length(); i++) for (int j = 0; j < m; j++) out[i * m + j] = (float) a.getJSONArray(i).getDouble(j);
            return out;
        }
        float[] out = new float[a.length()];
        for (int i = 0; i < out.length; i++) out[i] = (float) a.getDouble(i);
        return out;
    }
    private static float[] relu(float[] v) { for (int i = 0; i < v.length; i++) v[i] = Math.max(0, v[i]); return v; }

    // ---- prepared answers (same features as training/train.py) ----
    private static void feature(float[] x, String s, int weight) {
        int h = 0;
        for (char ch : s.toCharArray()) h = h * 31 + ch;
        x[Integer.remainderUnsigned(h, 1024)] += weight;
    }
    public String known(String text) throws Exception {
        if (intents == null) {
            intents = json("zoxyassitent.json");
            JSONArray w = intents.getJSONArray("W");
            c = new float[][] {flat(w.getJSONArray(0)), flat(w.getJSONArray(1)), flat(w.getJSONArray(2)), flat(w.getJSONArray(3))};
        }
        String s = text.toLowerCase().replaceAll("[^a-z0-9+#]+", " ").trim(), p = " " + s + " ";
        float[] x = new float[1024];
        for (String t : s.split(" ")) if (!t.isEmpty()) feature(x, "w:" + t, 2);
        for (int i = 0; i < p.length() - 2; i++) feature(x, p.substring(i, i + 3), 1);
        double norm = 0;
        for (float v : x) norm += v * v;
        for (int i = 0; i < x.length; i++) x[i] /= Math.sqrt(norm);
        float[] out = mul(relu(mul(x, c[0], c[1])), c[2], c[3]);
        int best = 0;
        double sum = 0;
        for (int i = 1; i < out.length; i++) if (out[i] > out[best]) best = i;
        for (float v : out) sum += Math.exp(v - out[best]);
        String answer = intents.getJSONArray("A").getString(best);
        return 1 / sum > 0.7 && !answer.isEmpty() ? answer : null;
    }

    // ---- small GPT ----
    private float[] norm(float[] x, String g, String b) {
        float mean = 0, var = 0;
        for (float v : x) mean += v / x.length;
        for (float v : x) var += (v - mean) * (v - mean) / x.length;
        float sd = (float) Math.sqrt(var + 1e-5);
        float[] out = new float[x.length], gain = gp.get(g), bias = gp.get(b);
        for (int i = 0; i < x.length; i++) out[i] = (x[i] - mean) / sd * gain[i] + bias[i];
        return out;
    }
    private float[] logits(List<Integer> ids) throws JSONException {
        int d = gptMeta.getInt("D"), heads = gptMeta.getInt("H"), n = d / heads, len = ids.size();
        float[] e = gp.get("E"), pos = gp.get("P");
        float[][] h = new float[len][d];
        for (int t = 0; t < len; t++) for (int i = 0; i < d; i++) h[t][i] = e[ids.get(t) * d + i] + pos[t * d + i];
        for (int l = 0; l < gptMeta.getInt("NL"); l++) {
            float[][] qkv = new float[len][];
            for (int t = 0; t < len; t++) qkv[t] = mul(norm(h[t], "g" + l, "b" + l), gp.get("qkv" + l), null);
            for (int t = 0; t < len; t++) {
                float[] ctx = new float[d];
                for (int a = 0; a < heads; a++) {
                    double[] score = new double[t + 1];
                    double top = -1e30, sum = 0;
                    for (int s = 0; s <= t; s++) {
                        for (int i = a * n; i < (a + 1) * n; i++) score[s] += qkv[t][i] * qkv[s][d + i];
                        score[s] /= Math.sqrt(n);
                        top = Math.max(top, score[s]);
                    }
                    for (int s = 0; s <= t; s++) sum += score[s] = Math.exp(score[s] - top);
                    for (int s = 0; s <= t; s++) for (int i = a * n; i < (a + 1) * n; i++) ctx[i] += score[s] / sum * qkv[s][2 * d + i];
                }
                float[] out = mul(ctx, gp.get("o" + l), null);
                for (int i = 0; i < d; i++) h[t][i] += out[i];
            }
            for (int t = 0; t < len; t++) {
                float[] mid = relu(mul(norm(h[t], "h" + l, "e" + l), gp.get("w" + l), gp.get("c" + l)));
                float[] out = mul(mid, gp.get("v" + l), gp.get("d" + l));
                for (int i = 0; i < d; i++) h[t][i] += out[i];
            }
        }
        float[] last = norm(h[len - 1], "g", "b"), z = new float[vocab.size()];
        for (int w = 0; w < z.length; w++) for (int i = 0; i < d; i++) z[w] += last[i] * e[w * d + i];
        return z;
    }
    public String chat(String text) throws Exception {
        if (gptMeta == null) {
            gptMeta = json("gpt.json");
            FloatBuffer data = ByteBuffer.wrap(bytes("gpt.bin")).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer();
            JSONArray shapes = gptMeta.getJSONArray("shapes"), words = gptMeta.getJSONArray("vocab");
            for (int k = 0; k < shapes.length(); k++) {
                JSONArray shape = shapes.getJSONArray(k).getJSONArray(1);
                int size = 1;
                for (int i = 0; i < shape.length(); i++) size *= shape.getInt(i);
                float[] a = new float[size];
                data.get(a);
                gp.put(shapes.getJSONArray(k).getString(0), a);
            }
            for (int i = 0; i < words.length(); i++) vocab.add(words.getString(i));
        }
        List<Integer> ids = new ArrayList<>(List.of(1));
        Matcher m = Pattern.compile("[a-z0-9']+|[.,!?]").matcher(text.toLowerCase());
        while (m.find() && ids.size() < 19) ids.add(vocab.indexOf(m.group()) > 0 ? vocab.indexOf(m.group()) : 4);
        ids.add(2);
        StringBuilder reply = new StringBuilder();
        while (ids.size() < gptMeta.getInt("L")) {
            float[] z = logits(ids);
            int best = 3;
            for (int i = 5; i < z.length; i++) if (z[i] > z[best]) best = i;
            if (best == 3) break;
            ids.add(best);
            String w = vocab.get(best);
            if (reply.length() > 0 && !w.matches("[.,!?]")) reply.append(' ');
            reply.append(w);
        }
        if (reply.length() == 0) return "I am not sure what to say.";
        return Character.toUpperCase(reply.charAt(0)) + reply.substring(1).replaceAll("\\bi\\b", "I");
    }

    // ---- ZImages ----
    private void loadImages() throws Exception {
        if (imageMeta != null) return;
        JSONObject meta = json("zimages.json");
        ShortBuffer data = ByteBuffer.wrap(bytes("zimages.bin")).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer();
        JSONArray shapes = meta.getJSONArray("shapes");
        z = new float[shapes.length()][];
        for (int k = 0; k < z.length; k++) {
            JSONArray shape = shapes.getJSONArray(k).getJSONArray(0);
            float scale = (float) shapes.getJSONArray(k).getDouble(1);
            int size = 1;
            for (int i = 0; i < shape.length(); i++) size *= shape.getInt(i);
            z[k] = new float[size];
            for (int i = 0; i < size; i++) z[k][i] = data.get() * scale;
        }
        imageMeta = meta;
    }
    private static final String[] ALIAS = "kucing:cat anjing:dog ikan:fish burung:bird gajah:elephant harimau:tiger pohon:tree bunga:flower apel:apple buah:apple fruit:apple pisang:banana mobil:car rumah:house pria:man wanita:woman anak:child bayi:baby human:adult person:adult orang:adult flower:sunflower".split(" ");

    public List<Integer> pictures(String text) throws Exception {
        loadImages();
        JSONArray names = imageMeta.getJSONArray("names");
        String clean = text.toLowerCase().replaceAll("\\b(please|draw|paint|generate|create|make|show|me|a|an|the|image|picture|of|tolong|gambar\\w*|buat\\w*)\\b", " ");
        List<Integer> found = new ArrayList<>();
        for (String part : clean.split(",|\\b(?:and|dan|with)\\b")) {
            List<String> queries = new ArrayList<>(List.of(part.trim()));
            for (String w : part.trim().split("\\s+")) queries.add(1, w);
            search:
            for (String q : queries) {
                for (String a : ALIAS) if (a.startsWith(q + ":")) q = a.substring(q.length() + 1);
                if (q.isEmpty()) continue;
                String one = q.replaceAll("s$", "");
                int best = -1, low = Integer.MAX_VALUE;
                for (int i = 0; i < names.length(); i++) {
                    JSONArray list = names.getJSONArray(i);
                    for (int j = 0; j < list.length(); j++) {
                        String n = list.getString(j);
                        int score = n.equals(q) || n.equals(one) ? 0 : (" " + n + " ").contains(" " + one + " ") ? n.length() : Integer.MAX_VALUE;
                        if (score < low) { low = score; best = i; }
                    }
                }
                if (best >= 0) { found.add(best); break search; }
            }
            if (found.size() == 3) break;
        }
        return found;
    }
    public String pictureName(int id) throws JSONException { return imageMeta.getJSONArray("names").getJSONArray(id).getString(0); }

    /** Returns 64x64 ARGB pixels. */
    public int[] paint(int id) throws Exception {
        loadImages();
        float[] e = Arrays.copyOfRange(z[0], id * 128, (id + 1) * 128);
        float[] rgb = mul(relu(mul(relu(mul(e, z[1], z[2])), z[3], z[4])), z[5], z[6]);
        int[] raw = new int[rgb.length], out = new int[4096];
        for (int i = 0; i < raw.length; i++) raw[i] = (int) (255 / (1 + Math.exp(-rgb[i])));
        for (int p = 0; p < 4096; p++) {
            int color = 0xFF000000;
            for (int ch = 0; ch < 3; ch++) {
                int v = raw[p * 3 + ch];
                if (p % 64 > 0 && p % 64 < 63 && p >= 64 && p < 4032) { // median filter against speckles
                    int[] near = new int[9];
                    for (int k = 0; k < 9; k++) near[k] = raw[(p + (k / 3 - 1) * 64 + k % 3 - 1) * 3 + ch];
                    Arrays.sort(near);
                    v = near[4];
                }
                color |= v << (16 - 8 * ch);
            }
            out[p] = color;
        }
        return out;
    }

    // ---- calculator ----
    private String[] t;
    private int i;
    private double x;
    private boolean is(String s) { return i < t.length && t[i].equals(s); }
    private double sum() { double v = term(); while (is("+") || is("-")) v = t[i++].equals("+") ? v + term() : v - term(); return v; }
    private double term() {
        double v = unary();
        while (true) {
            if (is("*")) { i++; v *= unary(); }
            else if (is("/")) { i++; v /= unary(); }
            else if (is("x") || is("(")) v *= unary();
            else return v;
        }
    }
    private double unary() {
        if (is("-")) { i++; return -unary(); }
        double v = atom();
        if (is("^")) { i++; return Math.pow(v, unary()); }
        return v;
    }
    private double atom() {
        String k = t[i++];
        if (k.equals("(")) { double v = sum(); if (!t[i++].equals(")")) throw new IllegalStateException(); return v; }
        if (k.equals("x")) return x;
        if (k.equals("pi")) return Math.PI;
        if (k.equals("sqrt")) return Math.sqrt(atom());
        return Double.parseDouble(k);
    }
    private double eval(String s, double at) {
        List<String> parts = new ArrayList<>();
        Matcher m = Pattern.compile("\\d+(\\.\\d+)?|[a-z]+|\\S").matcher(s);
        while (m.find()) parts.add(m.group());
        t = parts.toArray(new String[0]);
        i = 0;
        x = at;
        double v = sum();
        if (i != t.length) throw new IllegalStateException();
        return v;
    }
    private static String tidy(double v) { return new java.math.BigDecimal(v).round(new java.math.MathContext(12)).stripTrailingZeros().toPlainString(); }

    public String calculate(String question) {
        String s = question.toLowerCase().replaceAll("(\\d),(?=\\d{3}\\b)", "$1").replaceAll("square root of (\\d+(\\.\\d+)?)", "sqrt($1)")
            .replaceAll("plus|tambah", "+").replaceAll("minus|kurang", "-").replaceAll("times|multiplied by|kali|×", "*")
            .replaceAll("divided by|bagi|÷", "/").replaceAll("(%|percent) of", "/100*").replace("to the power of", "^").replace("squared", "^2")
            .replaceAll("(\\d)\\s*x\\s*(?=\\d)", "$1*").replaceAll("\\b(?!sqrt\\b|pi\\b|x\\b)[a-z']+", " ").replaceAll("[?:,]|\\.(?!\\d)|[=\\s]+$", " ").trim();
        if (!s.matches(".*\\d.*") || !s.matches(".*[+\\-*/^=(].*")) return null;
        try {
            String[] side = s.split("=");
            if (side.length == 1) return s + " = " + tidy(eval(s, 0));
            if (side.length != 2 || !s.contains("x")) return null;
            double c0 = f(side, 0), a = (f(side, 1) + f(side, -1)) / 2 - c0, b = (f(side, 1) - f(side, -1)) / 2;
            if (Math.abs(f(side, 3) - (9 * a + 3 * b + c0)) > 1e-7) return "I can only solve linear and quadratic equations.";
            if (Math.abs(a) < 1e-12) return "x = " + tidy(-c0 / b);
            double disc = b * b - 4 * a * c0;
            if (disc < 0) return "No real solution.";
            return "x = " + tidy((-b + Math.sqrt(disc)) / (2 * a)) + " or x = " + tidy((-b - Math.sqrt(disc)) / (2 * a));
        } catch (RuntimeException e) {
            return null;
        }
    }
    private double f(String[] side, double at) { return eval(side[0], at) - eval(side[1], at); }
}
