package in.raichi.client.module;

import in.raichi.client.RaichiClient;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** Searchable premium module catalog used by the in-game Raichi Client menu. */
public final class ModuleManager {
    public static final String FAVORITES = "Favorites";
    public static final String RECENT = "Recent";

    private final List<Module> modules = List.of(
        new Module("positional_audio","Mumble Positional Link","Social","Opt-in standard local Windows Mumble Link positions; installed providers retain ownership"),
        new Module("native_music","Native Music","Creator","Installed/resource-pack music and explicit local OGG playback through Minecraft's sound engine"),
        new Module("native_theme","Native Menu Shade","Visual","Optional native menu shade and accent within existing screen ownership rules"),
        new Module("elytra_tools","Elytra Tools","World","Native Elytra wear, observed-use estimate, cosmetic wing spread and a deliberate hotbar equipment swap"),
        new Module("native_hotbar","Native Hotbar","Visual","Native hotbar position, scale, frame, background and selection accent"),
        new Module("flat_items","Flat Dropped Items","Visual","Native dropped inventory models face the camera as flat icons; pickup rules stay original"),
        new Module("shiny_potions","Potion Shine","Visual","Independent render-only potion glint without modifying inventory components"),
        new Module("enchantment_labels","Enchantment Quick Labels","Visual","Compact native enchantment abbreviations and levels over item decorations"),
        new Module("skin_layers","Extruded Skin Layers","Visual","Optional selected-skin outer pixels in three dimensions; classic/slim and transparent pixels"),
        new Module("damage_feedback","Observed Attack Damage","PvP","Numbers only after attributable local attack events and known before/after health"),
        new Module("kill_sound","Confirmed Kill Sound","PvP","A native sound after an own-attributed observed death; unknown attribution stays silent"),
        new Module("scene_color","Scene Color","Visual","World-only brightness, contrast, hue and saturation after native rendering"),
        new Module("scene_motion","Scene Motion","Visual","Optional bounded previous-world-frame composition; reduced motion releases history"),
        new Module("team_view","Nearby Team","World","Loaded, visible same-team players with observed distance/direction; no remote position service"),
        new Module("hurt_color","Hurt Model Tint","Visual","Optional base-model hurt color composed with original model tints; native layers remain original"),
        new Module("item_age","Observed Item Age","World","First-seen item age with an optional explicitly estimated lifetime label"),
        new Module("loot_markers","Visible Loot Markers","Visual","Depth-tested native item markers with rarity, range, fade and estimated-expiry warning"),
        new Module("movement_training","Movement Training","Movement","Manual practice sessions with observed hit/jump timing and bounded history"),
        new Module("jump_timing","Jump Timing","Movement","Early, same-tick or late feedback from your own observed hit and jump input"),
        new Module("training_stats","Training Stats","Movement","Session hit matches, timing error and on-tick streaks"),
        new Module("ground_trace","Ground Height Graph","Movement","Six seconds of your height above loaded nearby block collision shapes"),
        new Module("auto_perspective","Automatic Perspective","Movement","Temporary gliding, riding or swimming camera; manual perspective changes take priority"),
        new Module("fps", "FPS", "HUD", "Independent FPS readout with per-widget styling"),
        new Module("fps_average", "Average FPS", "Performance", "Average frame rate as its own movable readout"),
        new Module("fps_low", "1% Low FPS", "Performance", "Slowest one percent of frames, independently styled"),
        new Module("frame_time", "Frame Time", "Performance", "Average milliseconds per frame, independently styled"),
        new Module("tps", "TPS · Server Timing", "Performance", "Observed remote clock rate or an owned-server measurement; the source is always shown"),
        new Module("cps", "CPS", "PvP", "Left and right clicks per second"),
        new Module("cps_left", "Left CPS", "PvP", "Left clicks per second as a separate widget"),
        new Module("cps_right", "Right CPS", "PvP", "Right clicks per second as a separate widget"),
        new Module("coordinates", "Coordinates", "World", "One connected X/Y/Z line with Current, Overworld, Nether or End selection"),
        new Module("walking", "Movement", "Movement", "Idle, walking, sprinting, crouching, jumping, falling, flying, swimming, climbing, gliding and riding"),
        new Module("keystrokes", "Keystrokes", "PvP", "Compact WASD and mouse input HUD"),
        new Module("ping", "Ping", "HUD", "Multiplayer latency; local connection in singleplayer"),
        new Module("armor", "Armor HUD", "HUD", "Compact durability display that auto-hides when empty"),
        new Module("potions", "Potion HUD", "HUD", "Active status effects and remaining duration"),
        new Module("sprint", "Toggle Sprint", "Movement", "Optional toggle-sprint behavior; all status appears in Movement"),
        new Module("clock", "Clock", "Utility", "Local 12/24-hour clock"),
        new Module("direction", "Direction", "World", "Cardinal direction and yaw heading"),
        new Module("biome", "Biome", "World", "Current biome name"),
        new Module("speed", "Speed", "Movement", "Horizontal movement speed in blocks/sec"),
        new Module("session", "Session", "Utility", "Current play session duration"),
        new Module("memory", "Memory", "Performance", "JVM memory usage"),
        new Module("performance", "Performance Center", "Performance", "Average FPS, 1% low and frame pacing"),
        new Module("inventory", "Inventory HUD", "HUD", "Configurable hotbar/inventory preview"),
        new Module("action_bar", "Action Bar", "HUD", "Move and scale Minecraft action-bar messages"),
        new Module("waypoints", "Waypoints", "World", "Per-world/server waypoints with compact HUD"),
        new Module("light_overlay", "Light Overlay", "World", "Nearby low block-light standing-space overlay"),
        new Module("zoom", "Zoom", "Visual", "Smooth configurable FOV zoom"),
        new Module("crosshair", "Crosshair Studio", "Visual", "Custom crosshair with third-person behavior"),
        new Module("server_status", "Server Status", "Server", "Current server/profile identity"),
        new Module("replay_status", "Replay Integration", "Creator", "Replay Mod presence and creator workflow status"),
        new Module("voice_status", "Voice Integration", "Social", "Simple Voice Chat integration status"),
        new Module("stopwatch","Stopwatches & Timers","Utility","Named independent stopwatches and countdowns with completion notifications"),
        new Module("creator_status", "Creator Status", "Creator", "Capture, Replay and voice state"),
        new Module("reach","Reach Display","PvP","Distance of your last confirmed melee hit"),
        new Module("combo","Combo Counter","PvP","Confirmed melee hits within your configured interval"),
        new Module("totem_counter","Totem Uses","PvP","Observed player totem uses in this world or server"),
        new Module("item_counter","Item Counters","HUD","Independent arrow, pearl, totem and golden apple counts"),
        new Module("potion_counter","Healing Supplies","PvP","Healing potion and soup inventory counts"),
        new Module("cooldowns","Item Cooldowns","HUD","Active native cooldown groups for items in your inventory"),
        new Module("attack_cooldown","Attack Readiness","PvP","Current native melee cooldown readiness"),
        new Module("health","Health","HUD","Live health and maximum health values"),
        new Module("hunger","Hunger","HUD","Current food level"),
        new Module("saturation","Saturation","HUD","Client saturation value; server synchronization depends on installed integrations"),
        new Module("world_day","World Day","World","Day number from the current world time"),
        new Module("game_time","Game Time","World","Minecraft day-night clock"),
        new Module("pack_display","Resource Packs","Visual","Names of active resource packs, without changing their order or content"),
        new Module("target_info","Target Information","World","Block name or living target health at the crosshair"),
        new Module("arrow_count","Arrows","HUD","Independent arrows inventory counter"),
        new Module("pearl_count","Pearls","HUD","Independent pearls inventory counter"),
        new Module("totem_inventory_count","Carried Totems","HUD","Independent totems inventory counter"),
        new Module("golden_apple_count","Golden Apples","HUD","Independent golden apples inventory counter"),
        new Module("enchanted_apple_count","Enchanted Apples","HUD","Independent enchanted apples inventory counter"),
        new Module("healing_potion_count","Healing Potions","HUD","Independent healing potions inventory counter"),
        new Module("soup_count","Soups","HUD","Independent soups inventory counter"),
        new Module("fov","Field of View","Visual","Optional FOV multiplier and movement-effects control without changing your saved Minecraft options"),
        new Module("hurt_cam","Hurt Camera","Visual","Reduce native damage-camera rotation without changing damage or player state"),
        new Module("lighting","Lighting","Visual","Optional minimum light brightness; stored world lighting remains intact"),
        new Module("momentum","Momentum","Movement","Live horizontal and vertical velocity"),
        new Module("view_angles","View Angles","World","Live yaw and pitch as an independent widget"),
        new Module("height_limit","World Height","World","Actual minimum and maximum build height of this dimension"),
        new Module("scoreboard","Scoreboard","HUD","Style, drag and resize the original server scoreboard without rewriting its data"),
        new Module("tab","Player List","Visual","Native Tab list with own-name highlight, ordering and readable numeric ping"),
        new Module("bossbar","Boss Bars","HUD","Move and resize the native boss bars, retaining resource-pack sprites"),
        new Module("titles","Titles","HUD","Position and scale native titles while preserving their original timing"),
        new Module("nametag","Nametags","Visual","Clean player nametags with optional latency and third-person own-name display"),
        new Module("shader_pack_display","Shader Pack","Visual","Current Iris shader pack and enabled state, cached once per second"),
        new Module("rendered_chunks","Rendered Chunks","Performance","Actual sections rendered by Minecraft, independently placed"),
        new Module("minimap","Surface Minimap","World","A bounded surface map of loaded chunks; independent placement and appearance."),
        new Module("freelook","Freelook","Visual","Rotate the render camera independently while your player keeps facing forward."),
        new Module("snaplook","Snaplook","Visual","Hold a binding for a temporary camera angle; restores without rewriting controls."),
        new Module("world_visuals","World Appearance","World","Local sun/moon angle, weather and sky/fog presentation. Server state is retained."),
        new Module("chat_tools","Chat Tools","Utility","Optional timestamps, exact chat aliases and searchable session history."),
        new Module("inventory_tools","Inventory Tools","Utility","Highlight item search, lock player slots and protect selected items from dropping."),
        new Module("item_tooltips","Container Preview","Utility","Show known container contents in a compact item grid; preserve existing tooltip images."),
        new Module("cosmetics","Cosmetic Locker","Creator","Original local cape, wings, headwear, backpack and render-only emotes"),
        new Module("block_outline","Block Outline","Visual","Color, opacity and thickness of the original hovered-block shape"),
        new Module("chunk_borders","Chunk Borders","World","Depth-tested current-chunk and nearby section edges, with no chunk scan"),
        new Module("item_physics","Dropped Item Appearance","Visual","Local resting pose, airborne spin and item size, retaining original models"),
        new Module("particles","Particle Appearance","Visual","Independent native particle tint, size, opacity, visibility and bounded multiplicity"),
        new Module("tnt_countdown","TNT Countdown","World","Live fuse labels above visible TNT, without changing explosions"),
        new Module("hotbar_keys","Hotbar Key Labels","Visual","Your actual native slot bindings, with independent text settings"),
        new Module("audio_subtitles","Audio Subtitles","HUD","Move and style Minecraft's original directional audio subtitles"),
        new Module("hitboxes","Entity Hitboxes","Visual","Category colors, damage/target states, range and vectors for native F3+B boxes"),
        new Module("mob_size","Mob Render Size","Visual","Optional creature model scale composed with the original renderer; interaction bounds stay native"),
        new Module("worldedit_cui","WorldEdit Selection","World","Bounded server-supplied cuboid selection outlines; defer to an installed WorldEdit CUI provider"),
        new Module("world_markers","World Markers","World","Depth-tested outlines for saved waypoints in the current world/dimension"),
        new Module("held_items","Held Item Appearance","Visual","Per-item native first-person model size, placement, rotation and visibility; no combat changes"),
        new Module("shields","Shields","Visual","Independent first-person shield model visibility, size, offset and rotation; blocking stays native"),
        new Module("glint","Enchantment Glint","Visual","Native item glint visibility, strength and speed; original glint textures remain"),
        new Module("pack_organizer","Pack Organizer","Utility","Search and pin available packs, retain active priority and save explicit pack-order profiles"),
        new Module("name_privacy","Name Privacy","Utility","Local player-list and nametag aliases, without changing chat or server identity"),
        new Module("scrollable_tooltips","Scrollable Tooltips","Utility","Read overflowing original item descriptions with a bounded scroll offset; keep native text, images and resource-pack surfaces"),
        new Module("sound_changer","Sound Controls","Visual","Per-event volume, pitch and mute; retain native categories and mod sound IDs"),
        new Module("item_tracker","Item History","HUD","Observed pickup packets and locally predicted drops, without inventory polling"),
        new Module("damage_tint","Low Health Tint","Visual","Bounded low-health edge color, preserving native effects and health"),
        new Module("totem_animation","Totem Presentation","Visual","Size, position and motion of the original resource-pack totem model"),
        new Module("horse_stats","Mount Stats","World","Health, speed attribute and jump strength of your current horse mount"),
        new Module("legacy_animations","First-Person Animations","Visual","Optional classic attack-swing easing and immediate item-swap presentation"),
        new Module("log_care","Archived Log Care","Utility","Opt-in reversible care for old closed gzip logs; newest, live, debug and crash files stay intact"),
        new Module("toast_controls","Notifications","Utility","Original Minecraft toast types, position, timing, animation and sound"),
        new Module("idle_hud","HUD Auto-hide","Utility","Opt-in calm-state visibility for native health, food and hotbar groups; important changes wake them immediately"),
        new Module("compact_debug","Compact Debug","Utility","Choose a clear F3 panel from client-observed data; native profiler and chart controls remain"),
        new Module("auto_reconnect","Reconnect","Utility","Opt-in bounded retries for the last joined server, with visible Stop controls"),
        new Module("death_info","Death Locations","World","Your observed deaths, local coordinates and explicitly saved waypoints")
    );

    public List<Module> all() { return modules; }
    public Module get(String id) { return modules.stream().filter(m -> m.id().equals(id)).findFirst().orElse(null); }

    public List<String> categories() {
        return List.of(FAVORITES, RECENT, "All", "HUD", "PvP", "Movement", "World", "Visual", "Utility", "Performance", "Creator", "Social", "Server");
    }

    public List<Module> category(String category) {
        if (category == null || category.equalsIgnoreCase("All")) return modules;
        if (category.equalsIgnoreCase(FAVORITES)) {
            return modules.stream().filter(m -> RaichiClient.CONFIG.favorite(m.id())).toList();
        }
        if (category.equalsIgnoreCase(RECENT)) {
            List<Module> result = new ArrayList<>();
            for (String id : RaichiClient.CONFIG.recentModules) {
                Module m = get(id);
                if (m != null) result.add(m);
            }
            return result;
        }
        return modules.stream().filter(m -> m.category().equalsIgnoreCase(category)).toList();
    }

    public List<Module> search(String category, String query) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return category(category).stream()
            .filter(m -> q.isBlank() || m.name().toLowerCase(Locale.ROOT).contains(q)
                || m.description().toLowerCase(Locale.ROOT).contains(q)
                || m.category().toLowerCase(Locale.ROOT).contains(q))
            .sorted(Comparator.comparing((Module m) -> !RaichiClient.CONFIG.favorite(m.id()))
                .thenComparing(Module::name, String.CASE_INSENSITIVE_ORDER))
            .toList();
    }
}
