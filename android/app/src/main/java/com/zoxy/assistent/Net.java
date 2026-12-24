package com.zoxy.assistent;

import java.io.*;
import java.net.*;
import java.util.Scanner;

class Net {
    static String get(String url) throws IOException { return read((HttpURLConnection) new URL(url).openConnection()); }

    static String post(String url, String json, String auth) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setDoOutput(true);
        c.setReadTimeout(180000);
        c.setRequestProperty("Content-Type", "application/json");
        if (auth != null) c.setRequestProperty("Authorization", auth);
        try (OutputStream out = c.getOutputStream()) { out.write(json.getBytes("UTF-8")); }
        return read(c);
    }

    private static String read(HttpURLConnection c) throws IOException {
        c.setRequestProperty("User-Agent", "ZoxyAssistent/10.1");
        if (c.getResponseCode() >= 300) throw new IOException("Server answered " + c.getResponseCode());
        try (Scanner s = new Scanner(c.getInputStream(), "UTF-8").useDelimiter("\\A")) { return s.hasNext() ? s.next() : ""; }
    }
}
