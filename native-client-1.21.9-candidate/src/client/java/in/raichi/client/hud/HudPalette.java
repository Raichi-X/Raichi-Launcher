package in.raichi.client.hud;

/** Restrained accent families; values stay bright and labels remain secondary. */
public final class HudPalette {
    private HudPalette() { }
    public static int accent(String id) {
        if (id == null) return 0xFFB7ABF5;
        return switch (id) {
            case "arrow_count","pearl_count","totem_inventory_count","golden_apple_count","enchanted_apple_count","healing_potion_count","soup_count","health","hunger","saturation","walking", "sprint_status", "crouch_status", "speed", "keystrokes", "armor", "potions" -> 0xFF91D9BC;
            case "world_day","game_time","target_info","horse_stats","coordinates", "x_coordinate", "y_coordinate", "z_coordinate", "direction", "biome", "waypoints" -> 0xFF9CCBEC;
            case "ping", "server_status", "voice_status", "replay_status" -> 0xFFE2C18B;
            default -> 0xFFB7ABF5;
        };
    }
}
