package in.raichi.client.launcher;

import com.google.gson.*;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.preset.PresetManager;
import net.fabricmc.loader.api.FabricLoader;
import java.nio.file.*;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Reads the non-secret launcher contract written into the selected instance. */
public final class LauncherContract {
    private static final Path PATH = FabricLoader.getInstance().getConfigDir().resolve("raichi-launcher.json");
    private final PresetManager presets = new PresetManager();
    private String adapter = "fabric-1.21.11";
    private String requestedVersion = "Automatic";
    private boolean valid;
    private final List<String> equippedCosmetics = new ArrayList<>();

    public void apply(ClientConfig config) {
        try {
            if (!Files.exists(PATH)) return;
            JsonObject o = JsonParser.parseString(Files.readString(PATH)).getAsJsonObject();
            if (!o.has("platformProtocol") || o.get("platformProtocol").getAsInt() != 3) return;
            if (o.has("adapter")) adapter = safe(o.get("adapter").getAsString(), 64);
            if (o.has("requestedVersion")) requestedVersion = safe(o.get("requestedVersion").getAsString(), 64);
            String preset = o.has("preset") ? safe(o.get("preset").getAsString(), 32) : "Balanced";
            equippedCosmetics.clear();
            if (o.has("cosmetics") && o.get("cosmetics").isJsonArray()) {
                for (JsonElement element : o.getAsJsonArray("cosmetics")) {
                    if (!element.isJsonPrimitive()) continue;
                    String id = safe(element.getAsString(), 96);
                    if (!id.isBlank() && !equippedCosmetics.contains(id)) equippedCosmetics.add(id);
                }
            }
            presets.apply(config, preset);
            if (o.has("hudLayout") && o.has("hudLayoutRevision")) {
                String layout = safe(o.get("hudLayout").getAsString(), 32);
                String profile = o.has("profileId") ? safe(o.get("profileId").getAsString(), 64) : "";
                String request = profile + ":" + o.get("hudLayoutRevision").getAsString();
                if (!layout.equalsIgnoreCase("Keep") && !request.equals(config.lastAppliedLauncherLayoutRequest)) {
                    new in.raichi.client.layout.HudLayoutManager().apply(config, layout);
                    config.lastAppliedLauncherLayoutRequest = request; config.save();
                }
            }
            valid = true;
        } catch (Exception ignored) { valid = false; }
    }

    public boolean valid() { return valid; }
    public String adapter() { return adapter; }
    public String requestedVersion() { return requestedVersion; }
    public List<String> equippedCosmetics() { return Collections.unmodifiableList(equippedCosmetics); }
    private static String safe(String value, int max) { if (value == null) return ""; String x=value.replaceAll("[\\r\\n\\t]"," ").trim(); return x.length()>max?x.substring(0,max):x; }
}
