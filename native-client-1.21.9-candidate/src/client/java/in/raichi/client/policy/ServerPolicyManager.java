package in.raichi.client.policy;

import com.google.gson.*;
import net.fabricmc.loader.api.FabricLoader;
import java.nio.file.*;
import java.util.*;

/**
 * Data-only server policy. Policies may temporarily disable Raichi-owned modules.
 * They cannot enable modules, execute code, touch user mods, or expose credentials.
 */
public final class ServerPolicyManager {
    private static final Path PATH = FabricLoader.getInstance().getConfigDir().resolve("raichi").resolve("server-policy.json");
    private String serverKey = "";
    private String message = "No server policy";
    private Set<String> disabled = Set.of();
    private long nextRead;

    public void tick(String currentServerKey) {
        long now = System.currentTimeMillis();
        if (now < nextRead && Objects.equals(serverKey, currentServerKey)) return;
        nextRead = now + 2000L;
        serverKey = currentServerKey == null ? "" : currentServerKey;
        read();
    }

    private void read() {
        disabled = Set.of();
        message = "No server policy";
        if (serverKey.isBlank() || serverKey.equals("menu") || serverKey.startsWith("singleplayer")) return;
        try {
            if (!Files.exists(PATH)) return;
            JsonObject o = JsonParser.parseString(Files.readString(PATH)).getAsJsonObject();
            if (!o.has("protocol") || o.get("protocol").getAsInt() != 3) return;
            String target = o.has("serverKey") ? normalize(o.get("serverKey").getAsString()) : "";
            if (!target.equals(normalize(serverKey))) return;
            LinkedHashSet<String> blocked = new LinkedHashSet<>();
            if (o.has("disabledModules") && o.get("disabledModules").isJsonArray()) {
                for (JsonElement e : o.getAsJsonArray("disabledModules")) {
                    String id = e.getAsString().toLowerCase(Locale.ROOT);
                    if (in.raichi.client.config.ClientConfig.knownModules().contains(id)) blocked.add(id);
                }
            }
            disabled = Collections.unmodifiableSet(blocked);
            message = o.has("message") ? sanitize(o.get("message").getAsString()) : (blocked.isEmpty() ? "Policy active" : "Policy disabled " + blocked.size() + " module(s)");
        } catch (Exception ignored) {
            disabled = Set.of();
            message = "Policy file ignored: invalid data";
        }
    }

    public boolean allowed(String moduleId) { return !disabled.contains(moduleId); }
    public boolean active() { return !disabled.isEmpty() || !"No server policy".equals(message); }
    public Set<String> disabledModules() { return disabled; }
    public String summary() { return message; }
    private static String normalize(String s) { return s == null ? "" : s.toLowerCase(Locale.ROOT).trim().replaceAll(":\\d+$", ""); }
    private static String sanitize(String s) { if (s == null) return "Policy active"; String x = s.replaceAll("[\\r\\n\\t]", " ").trim(); return x.length() > 120 ? x.substring(0, 120) : x; }
}
