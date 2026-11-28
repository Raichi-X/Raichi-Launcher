package in.raichi.client.integration;

import net.fabricmc.loader.api.FabricLoader;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Lightweight optional-mod detection. No third-party API classes are linked. */
public final class IntegrationManager {
    private final Map<String, Boolean> status = new LinkedHashMap<>();

    public void refresh() {
        var loader = FabricLoader.getInstance();
        status.clear();
        status.put("voicechat", loader.isModLoaded("voicechat"));
        status.put("replaymod", loader.isModLoaded("replaymod"));
        status.put("sodium", loader.isModLoaded("sodium"));
        status.put("iris", loader.isModLoaded("iris"));
        status.put("lithium", loader.isModLoaded("lithium"));
        status.put("modmenu", loader.isModLoaded("modmenu"));
    }

    public boolean loaded(String id) { return status.getOrDefault(id, false); }
    public Map<String, Boolean> snapshot() { return Collections.unmodifiableMap(new LinkedHashMap<>(status)); }
    public String creatorSummary() { return "Replay " + mark("replaymod") + " · Voice " + mark("voicechat") + " · Iris " + mark("iris"); }
    public String performanceSummary() { return "Sodium " + mark("sodium") + " · Lithium " + mark("lithium") + " · Iris " + mark("iris"); }
    public String replaySummary() { return loaded("replaymod") ? "Replay Mod detected — Raichi creator hooks ready" : "Replay Mod not detected"; }
    public String voiceSummary() { return in.raichi.client.creator.VoiceBridge.summary(); }
    private String mark(String id) { return loaded(id) ? "ON" : "—"; }
}
