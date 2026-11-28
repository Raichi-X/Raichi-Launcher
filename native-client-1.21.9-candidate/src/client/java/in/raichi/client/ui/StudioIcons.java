package in.raichi.client.ui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.resources.ResourceLocation;
import java.util.HashMap;
import java.util.Map;
/** Licensed vectors rendered once at build time, with cached texture identifiers. */
public final class StudioIcons {
    private static final Map<String,ResourceLocation> TEXTURES=new HashMap<>();
    private static final Map<String,String> COLOR_ASSETS=Map.ofEntries(
        Map.entry("monitor","fluent-laptop"),Map.entry("layout-dashboard","fluent-apps-list-detail"),
        Map.entry("sliders-horizontal","fluent-options"),Map.entry("layers","fluent-library"),
        Map.entry("person-standing","fluent-person"),Map.entry("map-pin","fluent-location-ripple"),
        Map.entry("puzzle","fluent-puzzle-piece"),Map.entry("gauge","fluent-gauge"),
        Map.entry("activity","fluent-data-line"),Map.entry("signal","fluent-wifi"),
        Map.entry("shield","fluent-shield"),Map.entry("flask-conical","fluent-molecule"),
        Map.entry("timer","fluent-clock-alarm"),Map.entry("compass","fluent-globe"),Map.entry("map","fluent-globe"),
        Map.entry("move-right","fluent-fast-forward-circle"),Map.entry("clock-3","fluent-clock"),
        Map.entry("cpu","fluent-database"),Map.entry("backpack","fluent-toolbox"),
        Map.entry("message-square","fluent-chat"),Map.entry("flag","fluent-flag"),Map.entry("server","fluent-database"),
        Map.entry("video","fluent-video"),Map.entry("mic","fluent-mic"),Map.entry("clapperboard","fluent-camera"),
        Map.entry("settings-2","fluent-options"),Map.entry("sparkles","fluent-star"),Map.entry("grid-2x2","fluent-table")
    );
    private StudioIcons(){ }
    /** Color is our presentation; glyph outlines remain the licensed Lucide originals. */
    public static int accent(String name){return switch(name){
        case "CategoryHud"->0xFF8ABEFF;
        case "CategoryGameplay"->0xFF7EE0BD;
        case "CategoryVisuals"->0xFFFFBC94;
        case "CategoryClient"->0xFFC5A5FF;
        case "CategoryAll"->0xFFB6C9FF;
        default->switch(asset(name)){
            case "gauge","cpu","activity","signal","server"->0xFF7DD9EB;
            case "map-pin","compass","flag","grid-2x2","box"->0xFF8ABEFF;
            case "keyboard","mouse","mouse-pointer-2","person-standing","move-right"->0xFF7EE0BD;
            case "shield","backpack","flask-conical","sparkles"->0xFFFFC982;
            case "clapperboard","video","mic","message-square"->0xFFFFA9B9;
            default->0xFFC5A5FF;
        };
    };}
    private static String asset(String name){return switch(name){
        case "TeamView","team_view"->"person-standing";
        case "HurtColor","hurt_color"->"activity";
        case "VisibleItems","item_age","loot_markers"->"backpack";
        case "Training","movement_training","jump_timing","training_stats","ground_trace"->"activity";
        case "AutoPerspective","auto_perspective"->"compass";
        case "LogCare","log_care"->"settings-2";
        case "IdleHud","idle_hud"->"layout-dashboard";
        case "Notifications","toast_controls"->"message-square";
        case "Debug","compact_debug"->"monitor";
        case "Connection","auto_reconnect"->"server";
        case "Deaths","death_info"->"map-pin";
        case "CategoryHud"->"category-hud";
        case "CategoryGameplay"->"category-gameplay";
        case "CategoryVisuals"->"category-visuals";
        case "CategoryClient"->"category-client";
        case "CategoryAll"->"grid-2x2";
        case "Waypoints","Markers","world_markers"->"map-pin";case "Selections","worldedit_cui"->"box";
        case "HeldItems","held_items"->"box";
        case "Animations","legacy_animations"->"rotate-ccw";
        case "Shields","shields"->"shield";case "Glint","glint"->"sparkles";case "Packs","pack_organizer"->"layers";case "Privacy","name_privacy"->"lock";
        case "Tooltips","scrollable_tooltips"->"message-square";
        case "Hitboxes","hitboxes"->"box";
        case "MobSize","mob_size"->"person-standing";
        case "Sounds","sound_changer"->"mic";
        case "DamageTint","damage_tint"->"activity";
        case "Totems","totem_animation"->"shield";
        case "ItemHistory","item_tracker"->"backpack";
        case "AudioSubtitles","audio_subtitles"->"message-square";
        case "HotbarKeys","hotbar_keys"->"keyboard";
        case "TntCountdown","tnt_countdown"->"timer";
        case "Studio","Layout"->"monitor";
        case "Effects"->"flask-conical";
        case "Compass"->"compass";
        case "Scoreboard","PlayerList","Nametags"->"layout-dashboard";
        case "BossBars"->"shield";
        case "Titles"->"message-square";
        case "BlockOutline"->"crosshair";
        case "ChunkBorders"->"grid-2x2";
        case "DroppedItems"->"backpack";
        case "Widgets","Modules"->"layout-dashboard";
        case "Appearance","Properties"->"sliders-horizontal";
        case "Profiles"->"layers";
        case "Movement","walking"->"person-standing";
        case "Location","Coordinates","coordinates","biome"->"map-pin";
        case "Input","Bindings","keystrokes"->"keyboard";
        case "Cursors"->"mouse-pointer-2";
        case "Crosshair","crosshair"->"crosshair";
        case "Menus"->"layout-dashboard";
        case "Camera","freelook","snaplook"->"compass";
        case "World","world_visuals","minimap","block_outline","chunk_borders"->"map-pin";
        case "Chat","chat_tools"->"message-square";
        case "Inventory","inventory_tools","item_tooltips"->"backpack";
        case "Recording"->"clapperboard";
        case "Cosmetics","cosmetics"->"backpack";
        case "Particles","particles","item_physics"->"activity";
        case "Tools"->"puzzle";
        case "Compatibility"->"puzzle";
        case "Performance","fps","fps_average","fps_low","tps"->"gauge";
        case "frame_time","performance"->"activity";
        case "cps","cps_left","cps_right"->"mouse";
        case "Services","ping"->"signal";
        case "Equipment","armor"->"shield";
        case "potions"->"flask-conical";
        case "clock"->"clock-3";
        case "session","Timers","stopwatch","game_time","world_day"->"timer";
        case "reach"->"move-right";
        case "combo","attack_cooldown"->"activity";
        case "totem_counter"->"shield";
        case "arrow_count","pearl_count","totem_inventory_count","golden_apple_count","enchanted_apple_count","healing_potion_count","soup_count","item_counter"->"backpack";
        case "potion_counter","saturation","hunger"->"flask-conical";
        case "health"->"activity";
        case "cooldowns"->"clock-3";
        case "pack_display","shader_pack_display"->"layers";
        case "scoreboard","tab","nametag"->"layout-dashboard";
        case "bossbar"->"shield";
        case "titles"->"message-square";
        case "rendered_chunks","height_limit"->"grid-2x2";
        case "momentum"->"activity";
        case "view_angles","fov","hurt_cam","lighting"->"compass";
        case "target_info"->"crosshair";
        case "horse_stats"->"person-standing";
        case "direction"->"compass";
        case "speed"->"move-right";
        case "memory"->"cpu";
        case "inventory"->"backpack";
        case "action_bar"->"message-square";
        case "waypoints"->"flag";
        case "server_status"->"server";
        case "replay_status"->"video";
        case "Voice","voice_status"->"mic";
        case "creator_status"->"clapperboard";
        case "Save"->"save";
        case "Reset"->"rotate-ccw";
        case "Undo"->"undo-2";
        case "Redo"->"redo-2";
        case "Grid"->"grid-2x2";
        case "Snap"->"magnet";
        case "Copy"->"copy";
        case "Favorite"->"flag";
        case "Lock"->"lock";
        case "Unlock"->"lock-open";
        case "Search"->"search";
        case "Filter"->"list-filter";
        case "Sort"->"arrow-down-up";
        case "Back"->"arrow-left";
        case "Done"->"check";
        case "Resize"->"arrow-up-right";
        default->"settings-2";
    };}
    public static void draw(GuiGraphics g,String name,int x,int y,int color){draw(g,name,x,y,12,color);}
    public static boolean usesOriginalColors(String name){return asset(name).startsWith("category-")||COLOR_ASSETS.containsKey(asset(name));}
    public static void draw(GuiGraphics g,String name,int x,int y,int size,int color){
        if(size<1)return;
        String key=COLOR_ASSETS.getOrDefault(asset(name),asset(name));
        ResourceLocation id=TEXTURES.computeIfAbsent(key,asset->ResourceLocation.fromNamespaceAndPath("raichi","textures/ui/icons/"+asset+".png"));
        StudioText.smoothTexture(id);
        if(usesOriginalColors(name))color=(color&0xFF000000)|0xFFFFFF;
        g.blit(RenderPipelines.GUI_TEXTURED,id,x,y,0f,0f,size,size,96,96,96,96,color);
    }
}
