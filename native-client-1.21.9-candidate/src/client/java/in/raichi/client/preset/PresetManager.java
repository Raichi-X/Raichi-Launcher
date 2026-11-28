package in.raichi.client.preset;

import in.raichi.client.config.ClientConfig;

import java.util.List;
import java.util.Locale;

/** Applies only Raichi-owned settings. It never edits third-party mods or Minecraft video settings. */
public final class PresetManager {
    public static List<String> presets() {
        return List.of("Balanced", "Performance", "Competitive", "Survival", "Minimal", "Creator", "Custom");
    }

    public boolean apply(ClientConfig c, String requested) {
        String preset = normalize(requested);
        if (preset.equalsIgnoreCase("Custom")) {
            c.preset = "Custom";
            c.lastAppliedLauncherPreset = "Custom";
            c.save();
            return true;
        }
        if (preset.equalsIgnoreCase(c.lastAppliedLauncherPreset)) {
            c.preset = preset;
            return false;
        }

        // Start from a quiet baseline. Profiles opt into only what they need.
        for (String id : ClientConfig.knownModules()) c.modules.put(id, false);
        switch (preset.toLowerCase(Locale.ROOT)) {
            case "performance" -> {
                set(c, true, "fps", "performance", "zoom", "crosshair");
                c.creatorMode = false; c.cleanCapture = false;
            }
            case "competitive" -> {
                set(c, true, "fps", "cps", "keystrokes", "ping", "armor", "potions", "walking", "zoom", "crosshair");
                c.creatorMode = false; c.cleanCapture = false;
            }
            case "survival" -> {
                set(c, true, "fps", "coordinates", "armor", "potions", "clock", "direction", "biome", "waypoints", "zoom", "crosshair");
                c.creatorMode = false; c.cleanCapture = false;
            }
            case "minimal" -> {
                set(c, true, "fps", "zoom", "crosshair");
                c.creatorMode = false; c.cleanCapture = false;
            }
            case "creator" -> {
                set(c, true, "fps", "coordinates", "clock", "session", "server_status", "replay_status", "voice_status", "creator_status");
                c.creatorMode = true; c.cleanCapture = false;
            }
            default -> {
                preset = "Balanced";
                set(c, true, "fps", "zoom", "crosshair");
                c.creatorMode = false; c.cleanCapture = false;
            }
        }
        c.preset = preset;
        c.lastAppliedLauncherPreset = preset;
        c.save();
        return true;
    }

    private static void set(ClientConfig c, boolean value, String... ids) {
        for (String id : ids) c.modules.put(id, value);
    }

    private static String normalize(String value) {
        if (value == null || value.isBlank() || value.equalsIgnoreCase("Automatic")) return "Balanced";
        for (String allowed : presets()) if (allowed.equalsIgnoreCase(value.trim())) return allowed;
        return "Balanced";
    }
}
