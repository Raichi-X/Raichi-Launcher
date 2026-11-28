package in.raichi.client.hud;

import java.util.List;

/** One presentation map for live HUD icons, editor groups and library samples. */
public final class WidgetPresentation {
    public static final List<String> GROUPS=List.of("Performance","Location","Movement","Input","Equipment","Services");
    private WidgetPresentation(){ }
    public static String category(String id){return switch(id){
        case "damage_feedback"->"Input";
        case "elytra_tools"->"Equipment";
        case "fps","fps_average","fps_low","frame_time","tps","memory","performance"->"Performance";
        case "coordinates","x_coordinate","y_coordinate","z_coordinate","direction","biome","waypoints"->"Location";
        case "walking","speed","sprint_status","crouch_status","jump_timing","training_stats","ground_trace"->"Movement";
        case "keystrokes","cps","cps_left","cps_right"->"Input";
        case "armor","potions","inventory","scoreboard","bossbar","titles","tab"->"Equipment";
        case "rendered_chunks"->"Performance";
        case "momentum"->"Movement";
        case "view_angles","height_limit","team_view"->"Location";
        
        case "minimap","world_day","game_time","target_info"->"Location";
        case "audio_subtitles","item_tracker"->"Equipment";
        case "horse_stats"->"Movement";
        case "reach","combo","totem_counter","attack_cooldown"->"Input";
        case "arrow_count","pearl_count","totem_inventory_count","golden_apple_count","enchanted_apple_count","healing_potion_count","soup_count","item_counter","potion_counter","cooldowns","health","hunger","saturation"->"Equipment";
        default->"Services";
    };}
    /** Demonstration data only: live integration availability is never inferred here. */
    public static List<String> sample(String id){return switch(id){
        case "damage_feedback"->List.of("Observed damage 5.0 · sample target","Sample before/after health observation");
        case "elytra_tools"->List.of("Elytra 344 / 432 · sample","Wear estimate · sample only");
        case "team_view"->List.of("Nearby team · sample","Teammate 12 m · NE","Builder 24 m · S");
        case "jump_timing"->List.of("Same observed tick","Observed client timing · sample");
        case "training_stats"->List.of("Training · sample","Hits 12 · paired 10","On tick 6 · best streak 3","Mean error 0.60 ticks");
        case "ground_trace"->List.of("Ground height · sample");
        case "momentum"->List.of("Horizontal 5.60 b/s","Vertical 0.00 b/s");
        case "view_angles"->List.of("Yaw 45.0°","Pitch -12.0°");
        case "height_limit"->List.of("World height -64 / 319");
        case "tab"->List.of("PLAYERS","RaichiPlayer      34 ms","SurvivalPlayer   48 ms","Builder          62 ms");
        case "scoreboard"->List.of("SURVIVAL","World Plains","Players 12","Time 14:25");
        case "bossbar"->List.of("Ender Dragon", "━━━━━━━━━━━━━━");
        case "titles"->List.of("Checkpoint reached","The adventure continues");
        case "shader_pack_display"->List.of("Shader pack Complementary");
        case "rendered_chunks"->List.of("Rendered chunks 246 / 1024");
        case "fps"->List.of("FPS 144");
        case "fps_average"->List.of("Average FPS 144");
        case "fps_low"->List.of("1% low 103");
        case "frame_time"->List.of("Frame 6.9 ms");
        case "tps"->List.of("Observed 19.8 tick/s · sample","Announced target 20.0 tick/s · sample");
        case "cps"->List.of("CPS 8 | 0");
        case "cps_left"->List.of("L CPS 8");
        case "cps_right"->List.of("R CPS 0");
        case "ping"->List.of("Ping 24 ms");
        case "coordinates"->List.of("X 120  Y 64  Z -240");
        case "x_coordinate"->List.of("X 120");
        case "y_coordinate"->List.of("Y 64");
        case "z_coordinate"->List.of("Z -240");
        case "walking","sprint_status"->List.of("Sprinting");
        case "crouch_status"->List.of("Crouching");
        case "clock"->List.of("18:50");
        case "direction"->List.of("Direction NE · 45°");
        case "biome"->List.of("Biome Snowy Plains");
        case "speed"->List.of("Speed 5.6 b/s");
        case "stopwatch"->List.of("Stopwatch Practice · 0:12:30","Timer Break · 0:04:00");
        case "session"->List.of("Session 0:24:08");
        case "memory"->List.of("Memory 2140/4096MB");
        case "performance"->List.of("Performance · STABLE","144 FPS avg · 103 1% low","P95 8.4ms · RAM 2140/4096MB");
        case "waypoints"->List.of("WP Home · 128m · NE","120 64 -240");
        case "armor"->List.of("Armor 82% · 95% · 73% · 88%");
        case "potions"->List.of("Speed II 1:24","Strength 0:48");
        case "inventory"->List.of("Inventory 24 / 36 slots");
        case "action_bar"->List.of("Checkpoint reached");
        case "keystrokes"->List.of("W","A  S  D");
        case "server_status"->List.of("Server Survival");
        case "replay_status"->List.of("Replay available");
        case "voice_status"->List.of("Voice available");
        case "creator_status"->List.of("Creator · Streamer mode");
        
        case "reach"->List.of("Reach 2.83 m");
        case "combo"->List.of("Combo 4");
        case "item_tracker"->List.of("+ 12 Oak Log","- 1 Cobblestone");
        case "totem_counter"->List.of("Totem uses You · 2");
        case "item_counter"->List.of("Arrows 64","Pearls 12","Totems 2");
        case "potion_counter"->List.of("Healing potions 6","Soups 8");
        case "cooldowns"->List.of("Ender Pearl 45%");
        case "attack_cooldown"->List.of("Attack ready 100%");
        case "health"->List.of("Health 20.0 / 20.0");
        case "hunger"->List.of("Hunger 18 / 20");
        case "saturation"->List.of("Saturation 12.0");
        case "world_day"->List.of("World day 128");
        case "game_time"->List.of("Game time 14:25");
        case "pack_display"->List.of("Resource pack Faithful");
        case "minimap"->List.of("Surface map");
        case "target_info"->List.of("Looking at Oak Log");
        case "arrow_count"->List.of("Arrows 64");
        case "pearl_count"->List.of("Pearls 12");
        case "totem_inventory_count"->List.of("Totems 2");
        case "golden_apple_count"->List.of("Golden apples 8");
        case "enchanted_apple_count"->List.of("Enchanted apples 1");
        case "healing_potion_count"->List.of("Healing potions 6");
        case "soup_count"->List.of("Soups 3");
        case "audio_subtitles"->List.of("Footsteps    >","Water flows  <","Block broken >");
        case "horse_stats"->List.of("Mount Horse","Health 25.0 / 25.0","Speed 0.24","Jump strength 0.72");
        default->List.of();
    };}
}
