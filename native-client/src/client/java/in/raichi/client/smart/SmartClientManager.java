package in.raichi.client.smart;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/** Server/world-aware profile selection and launcher/server bridge state. */
public final class SmartClientManager {
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Path DIR = FabricLoader.getInstance().getConfigDir().resolve("raichi");

    private String serverKey = "menu";
    private String displayServer = "Menu";
    private long joinedAt;
    private long nextHeartbeat;
    private long nextBridgeRead;
    private Map<String, String> bridgeData = new LinkedHashMap<>();
    private String lastRawKey="",lastNormalizedKey="";
    private java.lang.ref.WeakReference<Object> saveServer=new java.lang.ref.WeakReference<>(null);
    private String saveKey="singleplayer",legacySaveKey="singleplayer";

    public void tick(Minecraft mc) {
        String next = detect(mc);
        if (!Objects.equals(next, serverKey)) {
            serverKey = next;
            displayServer = label(mc, next);
            joinedAt = System.currentTimeMillis();
            applyServerProfile();
            RaichiClient.POLICY.tick(serverKey);
            writeSession("server-change");
        } else {
            RaichiClient.POLICY.tick(serverKey);
        }
        long now = System.currentTimeMillis();
        if (now >= nextHeartbeat) {
            nextHeartbeat = now + 5000L;
            writeSession("heartbeat");
        }
        // A disk-backed bridge is slow data, not a 20 Hz input. Avoid repeatedly
        // reading/parsing the same JSON on the Minecraft tick thread.
        if(now>=nextBridgeRead) { nextBridgeRead=now+1000L; readBridge(); }
    }

    private String detect(Minecraft mc) {
        if (mc.getConnection() == null) return "menu";
        if (mc.hasSingleplayerServer()) return singleplayerKey(mc);
        var info = mc.getCurrentServer();
        if (info == null || info.ip == null) return "multiplayer";
        return normalize(info.ip);
    }

    /** Cache the actual save-folder identity. Display names can change or be duplicated. */
    private String singleplayerKey(Minecraft mc) {
        try {
            var server = mc.getSingleplayerServer();
            if (server != null) {
                if(saveServer.get()==server)return saveKey;
                String worldName = server.getWorldData().getLevelName();
                legacySaveKey=worldName==null||worldName.isBlank()?"singleplayer":"singleplayer:"+normalize(worldName);
                String folder=server.getWorldPath(net.minecraft.world.level.storage.LevelResource.ROOT).toAbsolutePath().normalize().getFileName().toString().toLowerCase(Locale.ROOT);
                saveKey="singleplayer-folder:"+java.util.UUID.nameUUIDFromBytes(folder.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                saveServer=new java.lang.ref.WeakReference<>(server);
                return saveKey;
            }
        } catch (Exception ignored) { }
        return "singleplayer";
    }
    public String legacyServerKey(){return serverKey.startsWith("singleplayer-folder:")?legacySaveKey:serverKey;}

    private String label(Minecraft mc, String key) {
        if (key.startsWith("singleplayer")) {
            if (RaichiClient.CONFIG.streamerMode) return "Singleplayer";
            try {
                var server = mc.getSingleplayerServer();
                if (server != null) return server.getWorldData().getLevelName();
            } catch (Exception ignored) { }
            return "Singleplayer";
        }
        if (key.equals("menu")) return "Menu";
        var info = mc.getCurrentServer();
        return info == null ? key : (RaichiClient.CONFIG.streamerMode ? "Multiplayer server" : info.name);
    }

    private String normalize(String value) {
        String raw=value==null?"":value;
        if(raw.equals(lastRawKey))return lastNormalizedKey;
        lastRawKey=raw;
        return lastNormalizedKey=raw.toLowerCase(Locale.ROOT).trim()
            .replaceAll(":\\d+$", "")
            .replaceAll("[^a-z0-9._-]+", "-");
    }

    private void applyServerProfile() {
        if (!RaichiClient.CONFIG.autoServerProfiles) return;
        ClientConfig.ServerProfile p = RaichiClient.CONFIG.serverProfiles.get(serverKey);
        // Retain old layout preferences as a starting point, without relocating or
        // deleting their original entries. Saving creates this save's own profile.
        if(p==null&&serverKey.startsWith("singleplayer-folder:"))p=RaichiClient.CONFIG.serverProfiles.get(legacySaveKey);
        if (p == null) return;
        RaichiClient.CONFIG.applyServerLayout(p);
    }

    public boolean saveCurrentServerProfile() {
        return saveCurrentServerProfile(false);
    }

    public boolean saveCurrentServerProfile(boolean completeClient) {
        if (serverKey.equals("menu") || serverKey.isBlank()) return false;
        ClientConfig.ServerProfile p = new ClientConfig.ServerProfile();
        p.name = displayServer;
        p.hudProfile = RaichiClient.CONFIG.hudProfile;
        p.globalAppearance=RaichiClient.CONFIG.globalHudAppearance.copy();
        p.performancePreset = RaichiClient.CONFIG.preset;
        if(completeClient)p.clientSettings=in.raichi.client.config.ClientProfileSettings.capture(RaichiClient.CONFIG);
        p.modules = new LinkedHashMap<>(RaichiClient.CONFIG.modules);
        p.hud = new LinkedHashMap<>();
        RaichiClient.CONFIG.hud.forEach((k, v) -> {
            if (v != null) p.hud.put(k, v.copy());
        });
        RaichiClient.CONFIG.serverProfiles.put(serverKey, p);
        RaichiClient.CONFIG.save();
        return true;
    }

    public String currentServerKey() { return serverKey; }
    public String serverLabel() { return displayServer; }
    public String bridge(String key) { return bridgeData.getOrDefault(key, ""); }

    public void acceptLiveBridge(String json) {
        try {
            if (json == null || json.length() > 16384) return;
            JsonObject o = JsonParser.parseString(json).getAsJsonObject();
            if (!o.has("protocol") || o.get("protocol").getAsInt() != 3) return;
            Map<String, String> next = new LinkedHashMap<>();
            if (o.has("data") && o.get("data").isJsonObject()) {
                for (var e : o.getAsJsonObject("data").entrySet()) {
                    if (!RaichiClient.PLATFORM.allowedBridgeDataKey(e.getKey())) continue;
                    if (RaichiClient.CONFIG.streamerMode && (e.getKey().equalsIgnoreCase("player") || e.getKey().equalsIgnoreCase("server"))) continue;
                    next.put(e.getKey(), e.getValue().isJsonPrimitive() ? e.getValue().getAsString() : e.getValue().toString());
                }
            }
            bridgeData = next;
            if (o.has("serverName") && !RaichiClient.CONFIG.streamerMode) displayServer = o.get("serverName").getAsString();
            writeSession("live-bridge");
        } catch (Exception ignored) { }
    }

    public void writeSession(String reason) {
        try {
            var advice = RaichiClient.ADVISOR.evaluate(RaichiClient.PERF);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("protocol", 3);
            m.put("platformAdapter", RaichiClient.PLATFORM.adapterId());
            m.put("addons", RaichiClient.PLATFORM.addonCount());
            m.put("rejectedAddons", RaichiClient.PLATFORM.rejectedAddonCount());
            m.put("compatibility", RaichiClient.PLATFORM.compatibilitySummary());
            m.put("reason", reason);
            m.put("serverKey", serverKey);
            m.put("serverLabel", displayServer);
            m.put("joinedAt", joinedAt);
            m.put("timestamp", Instant.now().toString());
            m.put("preset", RaichiClient.CONFIG.preset);
            m.put("hudProfile", RaichiClient.CONFIG.hudProfile);
            m.put("fps", Minecraft.getInstance().getFps());
            m.put("averageFps", RaichiClient.PERF.averageFps());
            m.put("onePercentLow", RaichiClient.PERF.onePercentLow());
            m.put("p95FrameMs", RaichiClient.PERF.p95FrameMs());
            m.put("stutters", RaichiClient.PERF.stutterCount());
            m.put("hudAverageMicros",RaichiClient.PERF.hudAverageMicros());
            m.put("hudMaximumMicros",RaichiClient.PERF.hudMaximumMicros());
            m.put("renderDistance",Minecraft.getInstance().options.renderDistance().get());
            m.put("simulationDistance",Minecraft.getInstance().options.simulationDistance().get());
            m.put("usedMemoryMb", RaichiClient.PERF.usedMemoryMb());
            m.put("maxMemoryMb", RaichiClient.PERF.maxMemoryMb());
            m.put("performanceStatus", advice.status());
            m.put("performanceAdvice", advice.message());
            m.put("policy", RaichiClient.POLICY.summary());
            m.put("policyDisabledModules", RaichiClient.POLICY.disabledModules());
            m.put("integrations", RaichiClient.INTEGRATIONS.snapshot());
            m.put("creatorMode", RaichiClient.CONFIG.creatorMode);
            m.put("streamerMode", RaichiClient.CONFIG.streamerMode);
            m.put("cleanCapture", RaichiClient.CONFIG.cleanCapture);
            in.raichi.client.sync.AsyncStateWriter.submit(DIR.resolve("client-session.json"),m);
        } catch (Exception ignored) { }
    }

    private void readBridge() {
        try {
            Path p = DIR.resolve("server-bridge.json");
            if (!Files.exists(p)) { bridgeData = Map.of(); return; }
            JsonObject o = JsonParser.parseString(Files.readString(p)).getAsJsonObject();
            if (!o.has("protocol") || o.get("protocol").getAsInt() != 3) return;
            if (o.has("serverKey") && !serverKey.equals(normalize(o.get("serverKey").getAsString()))) return;
            Map<String, String> next = new LinkedHashMap<>();
            if (o.has("data") && o.get("data").isJsonObject()) {
                for (var e : o.getAsJsonObject("data").entrySet()) {
                    if (!RaichiClient.PLATFORM.allowedBridgeDataKey(e.getKey())) continue;
                    if (RaichiClient.CONFIG.streamerMode && (e.getKey().equalsIgnoreCase("player") || e.getKey().equalsIgnoreCase("server"))) continue;
                    next.put(e.getKey(), e.getValue().isJsonPrimitive() ? e.getValue().getAsString() : e.getValue().toString());
                }
            }
            bridgeData = next;
        } catch (Exception ignored) { }
    }
}
