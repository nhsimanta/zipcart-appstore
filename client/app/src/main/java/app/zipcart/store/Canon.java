package app.zipcart.store;

import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;

/** সার্ভারের canon() (কী সাজানো JSON.stringify)-এর হুবহু প্রতিরূপ — স্বাক্ষরিত বার্তা এই বাইটেই সই হয়। */
final class Canon {
    private Canon() {}

    static String of(Object o) throws Exception {
        StringBuilder sb = new StringBuilder();
        write(sb, o);
        return sb.toString();
    }

    private static void write(StringBuilder sb, Object o) throws Exception {
        if (o == null || o == JSONObject.NULL) sb.append("null");
        else if (o instanceof JSONObject) {
            JSONObject j = (JSONObject) o;
            List<String> keys = new ArrayList<>();
            for (Iterator<String> it = j.keys(); it.hasNext(); ) keys.add(it.next());
            Collections.sort(keys); // UTF-16 ক্রম = JS-এর ডিফল্ট sort
            sb.append('{');
            for (int i = 0; i < keys.size(); i++) {
                if (i > 0) sb.append(',');
                str(sb, keys.get(i)); sb.append(':'); write(sb, j.get(keys.get(i)));
            }
            sb.append('}');
        } else if (o instanceof JSONArray) {
            JSONArray a = (JSONArray) o;
            sb.append('[');
            for (int i = 0; i < a.length(); i++) { if (i > 0) sb.append(','); write(sb, a.get(i)); }
            sb.append(']');
        } else if (o instanceof String) str(sb, (String) o);
        else if (o instanceof Boolean || o instanceof Integer || o instanceof Long) sb.append(o);
        else if (o instanceof Double) { double d = (Double) o; if (d == Math.rint(d) && Math.abs(d) < 1e15) sb.append((long) d); else sb.append(d); }
        else throw new IllegalArgumentException("অচেনা ধরন");
    }

    private static void str(StringBuilder sb, String s) {
        sb.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c)); else sb.append(c);
            }
        }
        sb.append('"');
    }
}
