package in.raichi.client.ui;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import java.util.List;
import java.util.function.Consumer;
/** Four primary destinations. Detail pages live in focused hubs, never a second rail. */
public final class StudioNavigation {
    public static final String[] PAGES={"Layout","Widgets","Modules","Properties","Appearance","Profiles","Timers","Movement","Coordinates","Input","Bindings","Cursors","Crosshair","Menus","Camera","Training","AutoPerspective","VisibleItems","HurtColor","World","Waypoints","Selections","Markers","Particles","BlockOutline","ChunkBorders","DroppedItems","Animations","Equipment","Effects","Compass","Scoreboard","PlayerList","Nametags","BossBars","Titles","Chat","Inventory","Tools","Connection","Deaths","Recording","Voice","Cosmetics","Compatibility","AudioSubtitles","HotbarKeys","TntCountdown","ItemHistory","Sounds","DamageTint","Totems","MobSize","Hitboxes","Tooltips","HeldItems","Shields","Glint","Packs","Privacy","Debug","Notifications","IdleHud","LogCare"};
    private static final List<String> CATEGORIES=List.of("HUD","Gameplay","Visuals","Client","All features");
    private static final java.util.Map<String,List<String>> CATEGORY_PAGES=java.util.Map.of(
        "HUD",List.of("Layout","Widgets","Properties","Equipment","Effects","Compass","Coordinates","Scoreboard","PlayerList","BossBars","Titles","AudioSubtitles","HotbarKeys","ItemHistory","Nametags"),
        "Gameplay",List.of("AttackFeedback","TeamView","Movement","Input","Crosshair","Camera","Training","AutoPerspective","Timers","Inventory","Tools","Connection","Deaths","Waypoints","TntCountdown","Tooltips"),
        "Visuals",List.of("Scene","SkinLayers","ItemPresentation","Elytra","HurtColor","VisibleItems","World","Particles","BlockOutline","ChunkBorders","DroppedItems","Animations","HeldItems","Shields","Glint","DamageTint","Totems","MobSize","Hitboxes","Selections","Markers"),
        "Client",List.of("NativeMusic","NativeSurface","Appearance","Profiles","Bindings","Menus","Cursors","Chat","Recording","Voice","Cosmetics","Packs","Privacy","Compatibility","Sounds","Modules","ServerProfiles","Debug","Notifications","IdleHud","LogCare")
    );
    private static String current="HUD";
    private static final StudioMotion.Tween selectionPosition=new StudioMotion.Tween(92);
    private static boolean selectionReady;
    private StudioNavigation(){ }
    public static List<String> categories(){return CATEGORIES;}
    public static String currentCategory(){return current;}
    public static List<String> categoryPages(String category){return CATEGORY_PAGES.getOrDefault(category,List.of());}
    public static String categoryForPage(String page){
        if(CATEGORIES.contains(page))return page;
        if(page==null||page.equals("Module"))return current;
        return CATEGORIES.stream().filter(category->categoryPages(category).contains(page)).findFirst().orElse("Client");
    }
    public static String categoryForModule(String id){
        if(id==null)return current;
        if(in.raichi.client.RaichiClient.HUD.widget(id)!=null)return "HUD";
        String page=modulePage(id);
        if(!page.equals("Module"))return categoryForPage(page);
        return switch(id){case "sprint","zoom","freelook","snaplook","fov","hurt_cam","inventory_tools","item_tooltips","light_overlay"->"Gameplay";case "lighting","world_visuals"->"Visuals";default->"Client";};
    }
    public static String categoryIcon(String category){return switch(category){case "HUD"->"CategoryHud";case "Gameplay"->"CategoryGameplay";case "Visuals"->"CategoryVisuals";case "All features"->"CategoryAll";default->"CategoryClient";};}
    public static String categoryDescription(String category){return switch(category){
        case "All features"->"Every module and settings page, together in one searchable library.";
        case "HUD"->"Arrange what you see. Refine every element.";
        case "Gameplay"->"Comfortable controls and useful tools for play.";
        case "Visuals"->"Shape the world, items and motion around you.";
        default->"Your appearance, profiles and client preferences.";
    };}
    public static String modulePage(String id){return switch(id){case "item_age","loot_markers"->"VisibleItems";case "movement_training"->"Training";case "auto_perspective"->"AutoPerspective";case "log_care"->"LogCare";case "idle_hud"->"IdleHud";case "toast_controls"->"Notifications";case "compact_debug"->"Debug";case "auto_reconnect"->"Connection";case "death_info"->"Deaths";
        case "scene_color","scene_motion"->"Scene";case "damage_feedback","kill_sound"->"AttackFeedback";case "skin_layers"->"SkinLayers";case "native_hotbar","flat_items","shiny_potions","enchantment_labels"->"ItemPresentation";case "elytra_tools"->"Elytra";case "native_music","positional_audio"->"NativeMusic";case "native_theme"->"NativeSurface";
        case "team_view"->"TeamView";case "hurt_color"->"HurtColor";
        case "armor"->"Equipment";case "potions"->"Effects";case "direction"->"Compass";
        case "scoreboard"->"Scoreboard";case "tab"->"PlayerList";case "nametag"->"Nametags";
        case "bossbar"->"BossBars";case "titles"->"Titles";case "block_outline"->"BlockOutline";
        case "chunk_borders"->"ChunkBorders";case "item_physics"->"DroppedItems";
        case "replay_status"->"Recording";case "voice_status"->"Voice";case "cosmetics"->"Cosmetics";
        case "audio_subtitles"->"AudioSubtitles";case "hotbar_keys"->"HotbarKeys";case "tnt_countdown"->"TntCountdown";
        case "item_tracker"->"ItemHistory";case "sound_changer"->"Sounds";case "damage_tint"->"DamageTint";case "totem_animation"->"Totems";
        case "mob_size"->"MobSize";
        case "waypoints"->"Waypoints";case "worldedit_cui"->"Selections";case "world_markers"->"Markers";
        case "held_items"->"HeldItems";
        case "shields"->"Shields";case "glint"->"Glint";case "pack_organizer"->"Packs";case "name_privacy"->"Privacy";
        case "scrollable_tooltips"->"Tooltips";case "legacy_animations"->"Animations";
        case "hitboxes"->"Hitboxes";
        default->"Module";};}
    public static String pageModule(String page){return switch(page){
        case "Equipment"->"armor";case "Effects"->"potions";case "Compass"->"direction";
        case "Scoreboard"->"scoreboard";case "PlayerList"->"tab";case "Nametags"->"nametag";
        case "BossBars"->"bossbar";case "Titles"->"titles";
        case "AudioSubtitles"->"audio_subtitles";case "HotbarKeys"->"hotbar_keys";case "TntCountdown"->"tnt_countdown";case "ItemHistory"->"item_tracker";case "Sounds"->"sound_changer";case "DamageTint"->"damage_tint";case "Totems"->"totem_animation";case "MobSize"->"mob_size";case "Hitboxes"->"hitboxes";case "Tooltips"->"scrollable_tooltips";case "HeldItems"->"held_items";case "Animations"->"legacy_animations";case "Shields"->"shields";case "Glint"->"glint";case "Packs"->"pack_organizer";case "Privacy"->"name_privacy";case "Waypoints"->"waypoints";case "Selections"->"worldedit_cui";case "Markers"->"world_markers";default->null;};}
    public static String label(String page){return switch(page){
        case "Scene"->"Scene composition";case "AttackFeedback"->"Attack feedback";case "SkinLayers"->"Extruded skin layers";case "ItemPresentation"->"Item and hotbar presentation";case "Elytra"->"Elytra tools";case "NativeMusic"->"Native music";case "NativeSurface"->"Native menu shade";
        case "TeamView"->"Nearby team";
        case "HurtColor"->"Hurt model tint";
        case "VisibleItems"->"Visible loot";
        case "Training"->"Movement training";case "AutoPerspective"->"Automatic perspective";
        case "LogCare"->"Log care";case "IdleHud"->"HUD auto-hide";
        case "Debug"->"Compact debug";
        case "Layout"->"HUD Studio";case "Properties"->"Widget style";case "Compatibility"->"Installed mods";
        case "BlockOutline"->"Block outline";case "ChunkBorders"->"Chunk borders";case "DroppedItems"->"Dropped items";
        case "AudioSubtitles"->"Audio subtitles";case "HotbarKeys"->"Hotbar keys";case "TntCountdown"->"TNT countdown";
        case "Selections"->"WorldEdit selection";case "Markers"->"World markers";
        case "HeldItems"->"Held items";case "Animations"->"First-person animations";
        case "Packs"->"Pack organizer";case "Privacy"->"Name privacy";
        case "Tooltips"->"Long tooltips";
        case "Hitboxes"->"Entity hitboxes";
        case "MobSize"->"Mob render size";
        case "ItemHistory"->"Item history";case "Sounds"->"Sound controls";case "DamageTint"->"Low health tint";case "Totems"->"Totem presentation";
        case "PlayerList"->"Player list";case "BossBars"->"Boss bars";default->page;};}
    public static void chrome(GuiGraphics g,Font font){
        boolean instant=in.raichi.client.RaichiClient.CONFIG.reducedMotion||in.raichi.client.RaichiClient.CONFIG.hudEffectsPerformanceMode;
        int target=92+CATEGORIES.indexOf(current)*52;
        if(!selectionReady){selectionPosition.jump(target);selectionReady=true;}
        int y=(int)Math.round(selectionPosition.sample(target,System.nanoTime(),180_000_000L,instant));
        StudioGraphics.glassPanel(g,12,y,StudioScreen.RAIL-24,50,9,StudioTheme.SELECTED,true);
        StudioGraphics.selectionHalo(g,12,y,StudioScreen.RAIL-24,50,9,.55);
        StudioText.rounded(g,12,y+6,3,38,2,StudioTheme.ACCENT);
    }
    public static void add(StudioScreen owner,Screen parent,int width,String active,Consumer<RaichiButton> add){
        owner.beginNavigation();
        current=categoryForPage(active);
        int w=StudioScreen.RAIL-24;
        for(int i=0;i<CATEGORIES.size();i++){
            String category=CATEGORIES.get(i);
            var button=RaichiButton.create(Component.literal(category),b->Minecraft.getInstance().setScreen(new StudioHubScreen(StudioHubScreen.entryParent(parent),category)))
                .bounds(-StudioScreen.RAIL+12,92+i*52,w,50).variant(RaichiButton.Variant.NAV).build();
            button.setIcon(categoryIcon(category));button.setSelected(category.equals(current));button.setNavigationBackdrop(false);add.accept(button);
        }
    }
    public static Screen open(Screen parent,String page){
        if(CATEGORIES.contains(page))return new StudioHubScreen(StudioHubScreen.entryParent(parent),page);
        if(page.equals("Widgets"))return new StudioWidgetsScreen(parent);
        if(page.equals("Profiles"))return new StudioProfilesScreen(parent);
        if(page.equals("Modules"))return new StudioModulesScreen(parent);
        if(page.equals("Crosshair"))return new CrosshairStudioScreen(parent);
        if(page.equals("Timers"))return new StudioTimersScreen(parent);
        if(page.equals("Bindings"))return new StudioBindingsScreen(parent);
        String module=pageModule(page);
        if(module!=null)return new StudioSectionScreen(parent,page,module);
        return page.equals("Layout")||page.equals("Properties")?new HudEditorScreen(parent,null,page):new StudioSectionScreen(parent,page);
    }
}

