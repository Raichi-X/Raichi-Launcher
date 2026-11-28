package in.raichi.client.ui;

/** Page identities are shared by navigation, headings and narration. */
public final class StudioPages {
    private StudioPages(){ }
    public static String title(String page){return switch(page){case "Layout"->"HUD Studio";case "Properties"->"Widget properties";case "Compatibility"->"Mod compatibility";case "Input"->"Input & keystrokes";case "Profiles"->"HUD profiles";case "ServerProfiles"->"Server layouts";default->StudioNavigation.label(page);};}
    public static String description(String page){return switch(page){
        case "Scene"->"Optional world-only color and real previous-frame composition, with resize and disable cleanup.";
        case "AttackFeedback"->"Your attributable observed attacks. Unknown health and killer information stay unknown.";
        case "SkinLayers"->"Original selected-skin pixel extrusion, with classic/slim geometry and native fallback.";
        case "ItemPresentation"->"Native item models and data, with independent local item, enchantment and hotbar presentation.";
        case "Elytra"->"Observed wear, cosmetic wing spread and an explicit native equipment action. Flight rules stay original.";
        case "NativeMusic"->"Installed and local OGG tracks through Minecraft audio. Original category and master volumes stay in control.";
        case "NativeSurface"->"A scoped shade and accent for styled native menus, with the one-click vanilla fallback.";
        case "TeamView"->"Nearby loaded teammates you can actually see. Native scoreboard teams, with privacy and range limits.";
        case "HurtColor"->"Choose the local base-model tint during native hurt feedback. Original model texture and alpha remain.";
        case "VisibleItems"->"Style visible native drops. First-seen age and optional configured expiry estimates keep their source clear.";
        case "Training"->"Practise manually with your own observed client timing, loaded ground trace and session history.";
        case "AutoPerspective"->"Opt-in camera choices during gliding, riding and swimming. Your manual camera changes take priority.";
        case "LogCare"->"Review old closed logs and manage their recovery copies. Permanent removal needs your confirmation.";
        case "IdleHud"->"A calm native HUD when idle. Activity and important player conditions restore the original bars.";
        case "Notifications"->"Tune native toast categories, screen position, timing and sound. Original icons and content stay intact.";
        case "Debug"->"Choose your compact F3 fields. Client-observed data, privacy rules and original chart controls.";
        case "Connection"->"Opt-in retries for a previously joined server. Stop controls stay on the disconnect screen.";
        case "Deaths"->"Observed own-death locations, scoped to this player and world. Save a waypoint explicitly.";
        case "Waypoints"->"Name, position, color and visibility for each saved waypoint.";case "Selections"->"Native WorldEdit cuboid selection display, with bounded data and external-provider ownership.";case "Markers"->"World-space outlines for current-context waypoints. No chunk scans or teleport actions.";
        case "HeldItems"->"Style the original first-person item models globally or independently for held items.";
        case "Shields"->"Your original first-person shield, with local size, position, rotation and visibility controls.";
        case "Glint"->"Keep Minecraft's enchantment renderer. Change item visibility and native glint strength/speed.";
        case "Packs"->"Organize the available list. Active pack priority and required packs keep their original behavior.";
        case "Privacy"->"Local aliases for player-list labels and nametags. Chat and server identity are unchanged.";
        case "Tooltips"->"Scroll an overflowing original tooltip. Hold Shift while scrolling by default; native text and image components remain intact.";
        case "Hitboxes"->"Native F3+B debug boxes: independent category filters, colors, target/damage states and look vectors. Press F3+B in game to show them.";
        case "MobSize"->"Local creature model size, with independent hostile, friendly and ridden filters.";
        case "ItemHistory"->"Observed pickups and locally predicted drops, each with count and item name.";
        case "Sounds"->"Per-event sound settings with original resource-pack and mod sound IDs.";
        case "DamageTint"->"An optional low-health edge tint, with your threshold, color and intensity.";
        case "Totems"->"Presentation of the native totem model. The original timing and effects remain.";
        case "AudioSubtitles"->"Native sound captions, independent position, scale and appearance.";
        case "HotbarKeys"->"Your actual slot bindings, with independent label colors and size.";
        case "TntCountdown"->"A fuse label above visible TNT, with distance and warning colors.";
        case "Equipment"->"Armor, durability and your independent equipment display.";
        case "Effects"->"Your active effects, duration, icons and display format.";
        case "Compass"->"Orientation, angles and an independently styled compass.";
        case "Scoreboard"->"Scoreboard presentation, scale, labels and visibility.";
        case "PlayerList"->"Player-list appearance and its original server entries.";
        case "Nametags"->"Player labels, visibility and local presentation.";
        case "BossBars"->"Boss information with independent placement and styling.";
        case "Titles"->"Title and subtitle presentation, size and visibility.";
        case "BlockOutline"->"Target block color, opacity and line thickness.";
        case "ChunkBorders"->"Chunk and section guides, with independent line styling.";
        case "DroppedItems"->"Local item appearance, scale and airborne spin.";
        case "Voice"->"Voice integration, original microphone controls and independent HUD styling.";
        case "Recording"->"Replay controls, event markers, recordings and creator privacy.";
        case "Cosmetics"->"Your local cosmetic locker. Original collections and render-only emotes.";
        case "Menus"->"Minecraft presentation, original controls and a one-click vanilla fallback.";
        case "Camera"->"Freelook, temporary perspectives, FOV and camera motion.";
        case "Particles"->"Tune each native particle independently. Other particle providers keep control.";
        case "World"->"Local visual overrides. World/server time and weather stay authoritative.";
        case "Chat"->"Search this session, format chat and prepare your own quick messages.";
        case "Inventory"->"Find items, lock your slots and preview known container contents.";
        case "Tools"->"Target details and world-aware navigation, without automated gameplay.";
        case "Widgets"->"Your widget library. Enable, arrange and style each element.";
        case "Modules"->"Client features, favorites and their independent settings.";
        case "Layout"->"Drag, resize and style your HUD in real time.";
        case "Properties"->"Every change belongs to the selected widget.";
        case "Appearance"->"One coordinated theme. Independent overrides where you need them.";
        case "Profiles"->"Start with a preset. Keep every element editable.";
        case "Timers"->"Named stopwatches and countdowns, each with its own controls.";
        case "ServerProfiles"->"Save a HUD for each server or world, with optional automatic switching.";
        case "Movement"->"One movement indicator, with your preferred falling threshold.";
        case "Coordinates"->"Connected XYZ, with dimension conversion and number formats.";
        case "Input"->"Your actual bindings, live key tiles and click counters.";
        case "Cursors"->"Choose a pointer that responds to each control.";
        case "Crosshair"->"A reticle of your own. Size, color, outline and shape.";
        default->"Keep external mods in control of their own interface.";
    };}
}
