package in.raichi.client.config;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParser;
import net.fabricmc.loader.api.FabricLoader;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Persistent Raichi Client configuration.
 *
 * Schema 12 is the independent-widget HUD presentation contract shared by the launcher,
 * in-game menu, HUD Studio and server-aware profiles. New fields are always
 * defaulted defensively so older player configs migrate without being reset.
 */
public final class ClientConfig {
    public String mumbleLinkName="MumbleLink";
    public String nativeMusicTrack="minecraft:music.menu",nativeMusicName="Local music";
    public double nativeMusicVolume=.5,nativeMenuShadeAmount=.45;
    public boolean nativeMusicLoop=false;
    public int nativeMenuShadeArgb=0xFF111218,nativeMenuAccentArgb=0xFFB694FF;
    public boolean elytraWearEstimate=true;
    public double elytraWingSpread=1;
    public boolean shinyPotionGlint=true;
    public double enchantmentLabelScale=.45,nativeHotbarScale=1,nativeHotbarX=0,nativeHotbarY=0;
    public int enchantmentLabelLimit=2,enchantmentLabelArgb=0xFFE1D5FF,nativeHotbarTint=0xFFFFFFFF,nativeHotbarAccent=0xFFD5BEFF,nativeHotbarBackground=0xC0161820,nativeHotbarBorder=0xFF64616F;
    public String nativeHotbarStyle="NATIVE";
    public double skinLayerThickness=.25;
    public boolean skinLayerHead=true,skinLayerBody=true,skinLayerArms=true,skinLayerLegs=true,skinLayerHideArmor=true;
    public boolean attackFeedbackMobs=true,attackFeedbackNames=true;
    public double attackFeedbackSeconds=3,killSoundVolume=.3;
    public String killSoundId="minecraft:entity.experience_orb.pickup";
    public double sceneBrightness=1,sceneContrast=1,sceneSaturation=1,sceneHue=0,sceneMotionAmount=.25;
    public double teamViewDistance=32;
    public int teamViewLimit=5,teamViewArgb=0xFF7EE0BD;
    public boolean teamViewShowDistance=true,teamViewShowDirection=true,teamViewOverrideColor=false,teamViewNametags=false;
    public int hurtColorArgb=0xFFFF8BA7;
    public double hurtColorAmount=.65;
    public boolean hurtColorSelf=true,hurtColorPlayers=true,hurtColorCreatures=true;
    public boolean itemAgeCrouch=false,itemAgeEstimate=false,itemAgeFlash=true,itemAgeDynamicFlash=true;
    public int itemAgeAssumedSeconds=300,itemAgeWarningSeconds=20,itemAgeFlashTicks=30,itemAgeMinimumFlashTicks=10;
    public int itemAgeArgb=0xFFE7DFFF,lootArgb=0xFFB69CFF,lootNameArgb=0xFFE7DFFF;
    public boolean lootShowName=true,lootNameCrouch=true,lootRarity=true,lootFade=true;
    public String lootShape="LINE",lootMinimumRarity="ALL";
    public double lootOpacity=.65,lootHeight=1.5,lootRadius=.08,lootOffsetY=.1,lootLineWidth=1.5,lootDistance=32,lootFadeStart=24;
    public int trainingWindowTicks=5;
    public double trainingFeedbackSeconds=2;
    public boolean trainingIncludeMobs=true;
    public int trainingEarlyArgb=0xFFFFC982,trainingOnTickArgb=0xFF7EE0BD,trainingLateArgb=0xFFFFA9B9;
    public boolean autoPerspectiveGliding=true,autoPerspectiveRiding=false,autoPerspectiveSwimming=false;
    public String autoPerspectiveTarget="THIRD_PERSON_BACK";
    public int logCareAge=30,logCareMinimum=10;
    public String logCareUnit="DAYS";
    public boolean logCareNotify=true;
    public boolean idleHudSeparate=true,idleHudHealthArmor=false,idleHudFoodAir=false,idleHudHotbarXp=true,idleHudAnimation=true;
    public double idleHudDelaySeconds=5,idleHudAnimationSeconds=.22;
    public boolean toastAdvancements=true,toastRecipes=true,toastTutorials=true,toastSystem=true,toastMusic=true,toastSound=true,toastSmoothAnimation=true;
    public String toastAnchor="TOP_RIGHT",toastMotion="SIDE";
    public boolean toastPlayAnimation=true,toastBackground=true,reconnectIncreasingDelay=true;
    public double toastRecipeCycleMillis=1000;
    public double toastDisplayMultiplier=1,toastAnimationMillis=450;
    public int toastVisibleSlots=5,toastMargin=8;
    public List<String> compactDebugFields=new ArrayList<>(in.raichi.client.debug.CompactDebugModel.DEFAULT_FIELDS);
    public double compactDebugScale=1,compactDebugOpacity=.8;
    public String compactDebugSide="LEFT";
    public boolean compactDebugHelp=true,compactDebugAnimation=true,compactDebugKeepHud;
    public boolean compactDebugAlphaAnimation=true,compactDebugPositionAnimation=true;
    public boolean compactDebugDefaultPie;
    public double reconnectInitialSeconds=3,reconnectIncrementSeconds=2,reconnectMaximumSeconds=30;
    public int reconnectAttempts=5;
    public boolean deathChatMessage=true,deathScreenCoordinates=true;
    public List<in.raichi.client.tools.DeathMemory.Entry> deathRecords=new ArrayList<>();
    public static final int CURRENT_SCHEMA = 30;
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Path PATH = FabricLoader.getInstance().getConfigDir().resolve("raichi-client.json");

    // Optional native event/effect presentation; no gameplay or provider replacement.
    public Map<String,in.raichi.client.visual.SoundRule> soundRules=new LinkedHashMap<>();
    public boolean itemTrackerPickups=true,itemTrackerDrops=true,itemTrackerMerge=true;
    public int itemTrackerLimit=4;
    public double itemTrackerSeconds=8;
    public double damageTintThreshold=.35,damageTintOpacity=.24,damageTintWidth=.16;
    public int damageTintArgb=0xFFFF657D;
    public boolean damageTintAbsorption=true;
    public boolean totemShowModel=true,totemAnimationRotate=true,totemAnimationBob=true;
    public double totemAnimationScale=1,totemOffsetX=0,totemOffsetY=0;

    public Map<String,in.raichi.client.visual.HitboxRule> hitboxRules=new LinkedHashMap<>();
    public double hitboxDistance=64;
    public double mobScale=1;
    public boolean mobScaleHostile=true,mobScaleCreatures=true,mobScaleRidden=false;
    public boolean tooltipScrollShift=true,tooltipScrollIndicator=true;
    public double tooltipScrollSpeed=18;
    public boolean shieldVisible=true,shieldLeft=true,shieldRight=true,shieldBlockingOnly=false,glintVisible=true;
    public double shieldScale=1,shieldOffsetX=0,shieldOffsetY=0,shieldOffsetZ=0,shieldRoll=0;
    public String packSearch="",packSort="ORIGINAL",packFavorites="",inventorySwapBindings="";
    public Map<String,List<String>> packLayouts=new LinkedHashMap<>();
    public String privacyAlias="Player";
    public boolean privacyOwn=true,privacyOthers=false,privacyTab=true,privacyNametags=true;
    public int selectionArgb=0xFFB69CFF;
    public double selectionOpacity=.8,selectionRenderDistance=128;
    public boolean selectionMultiEnabled=false;
    public int selectionHistoryLimit=4;
    public boolean selectionFillEnabled=false;
    public int selectionFillArgb=0xFFB69CFF;
    public double selectionFillOpacity=.16;
    public int selectionCurveSegments=48;
    public boolean selectionShowPoints=true;
    public in.raichi.client.visual.ItemViewStyle heldItemStyle=new in.raichi.client.visual.ItemViewStyle();
    public Map<String,in.raichi.client.visual.ItemViewStyle> heldItemOverrides=new LinkedHashMap<>();
    public int schema = CURRENT_SCHEMA;
    private transient boolean defaultsReady;
    private transient long defaultsPasses;
    private transient boolean saveFailed;
    public String preset = "Balanced";
    public String hudProfile = "Premium";
    public String lastAppliedLauncherPreset = "";
    public String lastAppliedLauncherLayoutRequest = "";

    // Checkpoint r19: optional presentation and explicit player tools.
    public double snaplookYaw=180, snaplookPitch=0;
    public boolean worldTimeOverride=false,worldSkyOverride=false,worldFogOverride=false;
    public int worldVisualTime=6000,worldSkyArgb=0xFF8FB6E8,worldFogArgb=0xFFBAC9EC;
    public String worldWeather="SERVER";
    public double worldFogDistance=1;
    public int blockOutlineArgb=0xFFAE91FF,chunkBorderArgb=0xFFA68BFA;
    public double blockOutlineOpacity=.85,blockOutlineWidth=1.25,chunkBorderOpacity=.6,chunkBorderWidth=1.5;
    public boolean chunkSectionBands=true;
    public int chunkGridRadius=0,chunkBandRange=1;
    public boolean chunkAllSections=false,blockOutlineFill=false,worldTimeLighting=true;
    public int blockFillArgb=0xFFAE91FF;
    public double blockFillOpacity=.16;
    public String itemPhysicsMode="PHYSICS";
    public String legacyAnimationStyle="VANILLA";
    public boolean legacyInstantItemSwap=false;
    public boolean itemPhysicsTilt=true,itemPhysicsWater=true;
    public double itemPhysicsSpin=1,droppedItemScale=1;
    public Map<String,in.raichi.client.visual.ParticleRule> particleRules=new LinkedHashMap<>();
    public double tntLabelDistance=48,tntWarningSeconds=1,hotbarKeyScale=.65;
    public int tntLabelArgb=0xFFE7DFFF,tntWarningArgb=0xFFFFA99F,hotbarKeyArgb=0xFFBDB5CF,hotbarSelectedArgb=0xFFE4CEFF,hotbarKeyOffset=2;
    public int minimapSize=99;
    public boolean chatTimestamps=true;
    public String chatAliases="",chatTemplates="",inventoryLockedSlots="",inventoryProtectedItems="";
    public boolean inventoryDropGuard=true,targetDetails=false;
    public boolean serverTimingShowTarget=true,serverTimingShowWork=true;

    public Map<String, Boolean> modules = new LinkedHashMap<>();
    public Map<String, HudPlacement> hud = new LinkedHashMap<>();
    /** Named, player-authored HUD layouts stored independently from server profiles. */
    public Map<String, HudSavedLayout> savedHudLayouts = new LinkedHashMap<>();
    /** Legacy numeric key map retained for launcher/backward compatibility. */
    public Map<String, Integer> keybinds = new LinkedHashMap<>();
    /** Per-module key behavior: TOGGLE / HOLD / PRESS. */
    public Map<String, String> keyModes = new LinkedHashMap<>();
    public Set<String> favoriteModules = new LinkedHashSet<>();
    public List<String> recentModules = new ArrayList<>();
    public Map<String, ServerProfile> serverProfiles = new LinkedHashMap<>();
    public List<ClientTimer> timers=new ArrayList<>();

    public boolean autoServerProfiles = true;
    public boolean streamerMode = false;
    public boolean creatorMode = false;
    public boolean cleanCapture = false;
    public boolean reducedMotion = false;
    /** Restrains visual effects only; never changes view distance or other mods. */
    public boolean hudEffectsPerformanceMode = false;
    public boolean hudGridEnabled = true;
    public boolean hudSnapEnabled = true;
    public HudPlacement globalHudAppearance = in.raichi.client.hud.HudAppearance.reference();
    public boolean highContrast = false;
    public boolean largeText = false;
    public boolean hideCoordinatesInStreamer = true;
    public boolean hideServerInStreamer = true;
    public double uiScale = 1.0;

    // Global defaults remain available to older clients; new edits are per widget.
    public double hudGlobalScale = 1.0;
    /** Legacy grouping switch; new layouts always render readouts independently. */
    public boolean hudSmartInfoPanel = false;
    public int hudBackgroundArgb = 0xB0141822;
    public int hudAccentArgb = 0xFF9A7BFF;
    public boolean hudAccentBar = false;

    public double zoomFactor = 4.0;
    public boolean smoothZoom = true;
    public boolean zoomSensitivity = true;
    public boolean toggleSprint = false;
    public boolean armorPercent = true;
    public String armorDisplay = "ITEMS";
    public String armorOrientation = "HORIZONTAL";
    public boolean armorBars = true;
    public boolean armorShowEmpty = false;
    /** Legacy setting retained for reading older files; ITEMS never renders item names. */
    public boolean armorShowNames = false;
    public boolean armorHelmet = true;
    public boolean armorChest = true;
    public boolean armorLeggings = true;
    public boolean armorBoots = true;
    public boolean armorMainHand;
    public boolean armorOffHand;
    public boolean armorItemCounts = true;
    public boolean armorProtection;
    public boolean potionIcons = true;
    public boolean potionTimers = true;
    public boolean potionNames = true;
    public boolean potionLevels = true;
    public boolean potionBeneficial = true;
    public boolean potionHarmful = true;
    public boolean potionNeutral = true;
    public String potionSort = "NAME";
    public String potionTimerFormat = "CLOCK";
    public boolean potionEffectColor;
    public int potionLimit = 16;
    public int potionWarningSeconds = 10;
    public String directionDisplay = "STRIP";
    public boolean clock24Hour = true;

    // Coordinates 2.0
    public String coordinatePrimaryDimension = "CURRENT";
    public String coordinateComparisonDimension = "AUTO";
    public boolean coordinatesComparison = true;
    public boolean coordinatesCompact = true;
    public boolean coordinatesShowX = true;
    public boolean coordinatesShowY = true;
    public boolean coordinatesShowZ = true;

    // Crosshair Studio
    public String crosshairStyle = "VANILLA";
    public String crosshairThirdPersonMode = "HIDE";
    public int crosshairSize = 5;
    public int crosshairGap = 3;
    public int crosshairThickness = 1;
    public int crosshairArgb = 0xFFFFFFFF;
    public double crosshairOpacity = 1.0;
    public boolean crosshairOutline = true;
    public boolean crosshairDot = false;
    public String crosshairPattern = in.raichi.client.ui.CrosshairPattern.initial();
    public int crosshairPixelScale = 1;
    public String crosshairColorMode = "STATIC";
    public int crosshairEnemyArgb = 0xFFF18B9D;
    public int crosshairFriendlyArgb = 0xFF79DCC5;
    public String crosshairScaleMode = "1X";
    public boolean crosshairIndependentDimensions;
    public int crosshairWidth = 5;
    public int crosshairHeight = 5;
    public boolean crosshairDynamicBow;
    public boolean crosshairDynamicAttack;
    public boolean crosshairElytraMarker;
    public boolean crosshairFireworkIndicator;
    public boolean crosshairResizeStretch;

    // Original Minecraft HUD presentation. Each feature is opt-in and reversible.
    public boolean nativeHudCleanFont=true;
    public boolean scoreboardNumbers;
    public double tabScale=1;
    public int tabOffsetX;
    public int tabOffsetY;
    public boolean tabHideHeader;
    public boolean tabHideFooter;
    public boolean tabHeads=true;
    public boolean tabToggleKey;
    public boolean tabOwnFirst;
    public boolean tabHighlightOwn;
    public String tabPingMode="BARS";
    public boolean tabHideHighPing;
    public boolean tabDynamicPingColor=true;
    public int tabPingArgb=0xFF79DCC5;
    public boolean nametagOwnThirdPerson;
    public boolean nametagHideF1=true;
    public boolean nametagHide;
    public boolean nametagIncludeMobs;
    public boolean nametagPing;
    public boolean nametagHideOwnWithPassenger;
    public boolean nametagShadow;
    public boolean nametagReplaceOwnColor;
    public int nametagOwnArgb=0xFFC2A6FF;
    public double nametagScale=1;
    public double nametagBackgroundOpacity=.25;

    // HUD caching. High-frequency widgets bypass the static cache.
    public boolean hudCacheEnabled = true;
    public int hudCacheStaticMs = 250;
    public int hudCacheSlowMs = 1000;

    // Inventory HUD
    public int inventoryRows = 1;
    public boolean inventoryHideEmpty = true;
    public boolean inventoryShowCounts = true;

    // Action bar relocation
    public boolean actionBarCustomPosition = false;
    public double actionBarScale = 1.0;

    // Waypoints
    public List<Waypoint> waypoints = new ArrayList<>();
    public String activeWaypointId = "";
    public int waypointArgb = 0xFFB69CFF;
    public boolean waypointShowCoordinates = true;
    public boolean waypointShowDirection = true;

    // Light Overlay
    public int lightOverlayRadius = 6;
    public int lightOverlayThreshold = 7;
    public int lightOverlayCellSize = 4;

    // Optional integrations
    public boolean replayIntegrationEnabled = true;
    public boolean voiceIntegrationEnabled = true;
    public boolean premiumGameButtons = true;
    /** Native screens retain their own styling unless the player explicitly opts in. */
    public boolean styleVanillaMenus = true;
    /** Presentation override; individual modules/layouts remain saved unchanged. */
    public boolean vanillaLook = false;
    public double fallingThresholdBlocks = 3.0;
    public boolean movementHideIdle;
    public String speedUnits="BLOCKS";
    public boolean coordinatesDimensionLabel=true;
    public String recordingMarkerName="Raichi marker";
    public String cosmeticsDesign="ECLIPSE",cosmeticsHead="NONE";
    // An initial launcher loadout must not prevent the normal first-run HUD defaults.
    public boolean launcherCosmeticsPending,launcherCosmeticsEnabled;
    public boolean cosmeticsCape=true,cosmeticsReplaceCape,cosmeticsWings,cosmeticsBackpack;
    public boolean cosmeticsHideWithElytra=true,cosmeticsAnimate=true,cosmeticsEmotes=true;
    public double cosmeticsScale=1,cosmeticsPreviewYaw=25,cosmeticsPreviewPitch;
    public Map<String,in.raichi.client.cosmetic.CosmeticLooks.Look> cosmeticLooks=new LinkedHashMap<>();
    public double menuPointerScale=1;
    public String crosshairSavedDesigns="";
    public double comboTimeoutSeconds=1.5;
    public boolean combatIncludeMobs;
    public boolean counterArrows=true;
    public boolean counterPearls=true;
    public boolean counterTotems=true;
    public boolean counterGoldenApples=true;
    public boolean counterEnchantedApples=true;
    public boolean counterHideZero;
    public boolean comboShowLongest=true;
    public List<String> trackedItemIds=new ArrayList<>();
    public int crosshairFireworkOffsetX=14;
    public int crosshairFireworkOffsetY=14;
    public String crosshairFireworkAlignment="RIGHT";
    public double fovMultiplier=1;
    public boolean fovMovementEffects=true;
    public double hurtCamStrength=1;
    public double minimumLight=.35;
    public String menuPointerStyle = "SYSTEM";
    public int previousRenderDistance = -1;
    public int previousSimulationDistance = -1;
    public boolean comfortableDistancePreset;
    public boolean zoomDefaultConflictReviewed = false;

    public static final class HudPlacement {
        public int x;
        public int y;
        public double scale = 1.0;
        public String anchor = "TOP_LEFT";
        public boolean locked = false;
        public boolean hidden = false;
        public String visibilityMode = "ALWAYS";
        public boolean background = true;
        public boolean shadow = false;
        public boolean cardShadow = true;
        public boolean bold = true;
        public double opacity = 0.38;
        /** Optional card-only GPU blur. Zero avoids all framebuffer-copy work. */
        public int backgroundBlur = 0;
        public int padding = 5;
        public int lineSpacing = 1;
        public double textOpacity = 1.0;
        /** Zero inherits the legacy global background color. */
        public int backgroundArgb = 0;
        public int textArgb = 0xFFFFFFFF;
        /** CUSTOM keeps the chosen value color; SMART colors recognized live metrics by status. */
        public String valueColorMode = "CUSTOM";
        public boolean separateLabelStyle = true;
        public int labelArgb = 0xFFB7ABF5;
        public boolean labelBold = false;
        public int borderArgb = 0xFF9A7BFF;
        public int cornerRadius = 4;
        public boolean outline = false;
        /** PIXEL uses Minecraft's font; UNIFORM uses bundled Inter. */
        public String fontFamily = "UNIFORM";
        /** Null retains the legacy bold flag when upgrading an existing layout. */
        public String fontWeight;
        public String labelWeight;
        public double textSize = 1;
        public String textAlignment = "LEFT";
        public double borderOpacity = 1;
        public boolean iconVisible = false;
        public boolean labelVisible = true;
        public String labelStyle = "PREFIX";
        public String numberFormat = "BLOCK";
        public int shadowArgb = 0xFF000000;
        public double shadowOpacity = .22;
        public int shadowRadius = 4;
        public int shadowOffset = 1;
        public boolean appearanceOverride = true;

        public HudPlacement() { }
        public HudPlacement(int x, int y) { this.x = x; this.y = y; }
        public HudPlacement copy() {
            HudPlacement p = new HudPlacement(x, y);
            p.scale = scale; p.anchor = anchor; p.locked = locked; p.hidden = hidden;p.visibilityMode=visibilityMode;
            p.background = background; p.shadow = shadow; p.cardShadow = cardShadow; p.bold = bold; p.opacity = opacity; p.padding = padding;
            p.backgroundBlur=backgroundBlur;
            p.lineSpacing = lineSpacing; p.textOpacity = textOpacity;
            p.backgroundArgb = backgroundArgb; p.textArgb = textArgb; p.valueColorMode=valueColorMode; p.borderArgb = borderArgb;
            p.separateLabelStyle = separateLabelStyle; p.labelArgb = labelArgb; p.labelBold = labelBold;
            p.cornerRadius = cornerRadius; p.outline = outline; p.fontFamily = fontFamily;
            p.fontWeight=fontWeight;p.labelWeight=labelWeight;p.textSize=textSize;p.textAlignment=textAlignment;
            p.borderOpacity=borderOpacity;p.iconVisible=iconVisible;p.shadowArgb=shadowArgb;p.shadowOpacity=shadowOpacity;p.shadowRadius=shadowRadius;p.shadowOffset=shadowOffset;
            p.appearanceOverride=appearanceOverride;
            p.labelVisible=labelVisible;p.labelStyle=labelStyle;
            p.numberFormat=numberFormat;
            return p;
        }
    }

    public static final class HudSavedLayout {
        public String name = "Layout";
        public String profile = "Custom";
        public Map<String, Boolean> modules = new LinkedHashMap<>();
        public Map<String, HudPlacement> hud = new LinkedHashMap<>();
        // Nullable so layouts from older releases retain the player's current theme.
        public HudPlacement globalAppearance;
        /** Null is a HUD-only layout, including all older exported layouts. */
        public ClientProfileSettings clientSettings;
        public HudSavedLayout() { }
        public HudSavedLayout copy() {
            HudSavedLayout c = new HudSavedLayout();
            c.name = name; c.profile = profile;c.globalAppearance=globalAppearance==null?null:globalAppearance.copy();
            c.clientSettings=clientSettings==null?null:clientSettings.copy();
            if (modules != null) c.modules.putAll(modules);
            if (hud != null) hud.forEach((id, placement) -> {
                if (id != null && placement != null) c.hud.put(id, placement.copy());
            });
            return c;
        }
    }

    public static final class ServerProfile {
        public String name = "Server";
        public String hudProfile = "Premium";
        public String performancePreset = "Balanced";
        public ClientProfileSettings clientSettings;
        public Map<String, Boolean> modules = new LinkedHashMap<>();
        public Map<String, HudPlacement> hud = new LinkedHashMap<>();
        public HudPlacement globalAppearance;
        public boolean voice = true;
        public boolean allowBridge = true;
    }

    public static final class Waypoint {
        public String id = UUID.randomUUID().toString();
        public String legacySourceId = "";
        public String name = "Waypoint";
        public double x;
        public double y;
        public double z;
        public String dimension = "OVERWORLD";
        public String serverKey = "singleplayer";
        public int argb = 0xFFB69CFF;
        public boolean enabled = true;
    }

    public static ClientConfig load() {
        ClientConfig c = null;
        try {
            if (Files.exists(PATH)) {
                String json = Files.readString(PATH);
                c = GSON.fromJson(json, ClientConfig.class);
                // Gson retains field initializers for fields omitted from legacy JSON.
                // Because schema defaulted to CURRENT_SCHEMA, configs written before the
                // schema field existed skipped every HUD migration and kept the old wall.
                if (c != null && !JsonParser.parseString(json).getAsJsonObject().has("schema"))
                    c.schema = 0;
            }
        } catch (Exception ignored) { }
        if (c == null) c = new ClientConfig();
        c.ensureDefaults();
        c.save();
        return c;
    }

    public static List<String> knownModules() {
        return List.of(
            "positional_audio","native_music","native_theme","elytra_tools","native_hotbar","flat_items","shiny_potions","enchantment_labels","skin_layers","damage_feedback","kill_sound","scene_color","scene_motion",
            "team_view",
            "hurt_color",
            "item_age","loot_markers","movement_training","jump_timing","training_stats","ground_trace","auto_perspective","log_care","toast_controls","idle_hud","compact_debug","auto_reconnect","death_info","info_panel", "fps", "fps_average", "fps_low", "frame_time", "tps", "cps", "cps_left", "cps_right", "coordinates", "x_coordinate", "y_coordinate", "z_coordinate", "walking", "sprint_status", "crouch_status",
            "keystrokes", "ping", "armor", "potions", "sprint", "clock",
            "direction", "biome", "speed", "session", "memory", "performance", "inventory", "action_bar",
            "waypoints", "light_overlay", "zoom", "crosshair", "server_status", "replay_status", "voice_status",
            "creator_status", "stopwatch", "reach", "combo", "totem_counter", "item_counter", "potion_counter", "cooldowns", "attack_cooldown", "health", "hunger", "saturation", "world_day", "game_time", "pack_display", "target_info", "horse_stats", "freelook", "snaplook", "world_visuals", "chat_tools", "inventory_tools", "item_tooltips", "minimap", "cosmetics", "arrow_count", "pearl_count", "totem_inventory_count", "golden_apple_count", "enchanted_apple_count", "healing_potion_count", "soup_count", "scoreboard", "tab", "bossbar", "titles", "nametag", "shader_pack_display", "rendered_chunks", "momentum", "view_angles", "height_limit", "fov", "hurt_cam", "lighting", "block_outline", "chunk_borders", "item_physics", "particles", "tnt_countdown", "hotbar_keys", "audio_subtitles", "sound_changer", "item_tracker", "damage_tint", "totem_animation", "mob_size", "hitboxes", "scrollable_tooltips", "shields", "glint", "pack_organizer", "name_privacy", "worldedit_cui", "world_markers", "held_items", "legacy_animations"
        );
    }

    private void ensureDefaults() {
        if(mumbleLinkName==null||!mumbleLinkName.matches("[A-Za-z0-9._-]{1,64}"))mumbleLinkName="MumbleLink";
        sceneBrightness=Double.isFinite(sceneBrightness)?Math.clamp(sceneBrightness,0,2):1;sceneContrast=Double.isFinite(sceneContrast)?Math.clamp(sceneContrast,0,2):1;sceneSaturation=Double.isFinite(sceneSaturation)?Math.clamp(sceneSaturation,0,2):1;sceneHue=Double.isFinite(sceneHue)?Math.clamp(sceneHue,-180,180):0;sceneMotionAmount=Double.isFinite(sceneMotionAmount)?Math.clamp(sceneMotionAmount,0,.8):.25;
        skinLayerThickness=Double.isFinite(skinLayerThickness)?Math.clamp(skinLayerThickness,.05,.65):.25;
        attackFeedbackSeconds=Double.isFinite(attackFeedbackSeconds)?Math.clamp(attackFeedbackSeconds,.5,10):3;killSoundVolume=Double.isFinite(killSoundVolume)?Math.clamp(killSoundVolume,0,1):.3;
        if(!in.raichi.client.visual.AttackFeedback.SOUNDS.contains(killSoundId))killSoundId=in.raichi.client.visual.AttackFeedback.SOUNDS.getFirst();
        enchantmentLabelLimit=Math.clamp(enchantmentLabelLimit,1,3);enchantmentLabelScale=Double.isFinite(enchantmentLabelScale)?Math.clamp(enchantmentLabelScale,.35,.65):.45;
        nativeHotbarScale=Double.isFinite(nativeHotbarScale)?Math.clamp(nativeHotbarScale,.5,1.5):1;nativeHotbarX=Double.isFinite(nativeHotbarX)?Math.clamp(nativeHotbarX,-300,300):0;nativeHotbarY=Double.isFinite(nativeHotbarY)?Math.clamp(nativeHotbarY,-200,0):0;
        if(!Set.of("NATIVE","FLAT","OUTLINE").contains(nativeHotbarStyle==null?"":nativeHotbarStyle))nativeHotbarStyle="NATIVE";
        elytraWingSpread=Double.isFinite(elytraWingSpread)?Math.clamp(elytraWingSpread,.5,1.5):1;
        nativeMusicVolume=Double.isFinite(nativeMusicVolume)?Math.clamp(nativeMusicVolume,0,1):.5;nativeMenuShadeAmount=Double.isFinite(nativeMenuShadeAmount)?Math.clamp(nativeMenuShadeAmount,0,.8):.45;
        if(nativeMusicTrack==null||nativeMusicTrack.length()>160||net.minecraft.resources.ResourceLocation.tryParse(nativeMusicTrack)==null)nativeMusicTrack="minecraft:music.menu";
        if(nativeMusicName==null||nativeMusicName.isBlank())nativeMusicName="Local music";nativeMusicName=nativeMusicName.codePoints().filter(cp->!Character.isISOControl(cp)).limit(100).collect(StringBuilder::new,StringBuilder::appendCodePoint,StringBuilder::append).toString();
        var logCare=new in.raichi.client.tools.LogRetentionPolicy.Settings(logCareAge,logCareUnit,logCareMinimum,logCareNotify);
        logCareAge=logCare.ageAmount();logCareUnit=logCare.ageUnit();logCareMinimum=logCare.minimum();
        var idleHud=new in.raichi.client.tools.IdleHudPolicy.Settings(false,idleHudSeparate,idleHudHealthArmor,idleHudFoodAir,idleHudHotbarXp,idleHudDelaySeconds,idleHudAnimationSeconds,idleHudAnimation);
        idleHudDelaySeconds=idleHud.delaySeconds();idleHudAnimationSeconds=idleHud.animationSeconds();
        toastAnchor=in.raichi.client.tools.ToastLayout.anchor(toastAnchor).name();
        toastMotion=in.raichi.client.tools.ToastLayout.motion(toastMotion).name();
        toastRecipeCycleMillis=Double.isFinite(toastRecipeCycleMillis)?Math.clamp(toastRecipeCycleMillis,100,5000):1000;
        toastDisplayMultiplier=in.raichi.client.tools.ToastLayout.multiplier(toastDisplayMultiplier);
        toastAnimationMillis=in.raichi.client.tools.ToastLayout.duration(toastAnimationMillis);
        toastVisibleSlots=Math.clamp(toastVisibleSlots,1,5);toastMargin=Math.clamp(toastMargin,0,32);
        in.raichi.client.debug.CompactDebug.normalize(this);
        var recovery=new in.raichi.client.tools.RecoverySchedule.Settings(reconnectInitialSeconds,reconnectIncrementSeconds,reconnectMaximumSeconds,reconnectAttempts);
        reconnectInitialSeconds=recovery.initialSeconds();reconnectIncrementSeconds=recovery.incrementSeconds();reconnectMaximumSeconds=recovery.maximumSeconds();reconnectAttempts=recovery.maxAttempts();
        in.raichi.client.tools.DeathMemory.normalize(this);
        defaultsPasses++;
        int loadedSchema = schema;
        if (modules == null) modules = new LinkedHashMap<>();
        if (hud == null) hud = new LinkedHashMap<>();
        if (keybinds == null) keybinds = new LinkedHashMap<>();
        if (keyModes == null) keyModes = new LinkedHashMap<>();
        if (favoriteModules == null) favoriteModules = new LinkedHashSet<>();
        if (recentModules == null) recentModules = new ArrayList<>();
        if (serverProfiles == null) serverProfiles = new LinkedHashMap<>();
        if (savedHudLayouts == null) savedHudLayouts = new LinkedHashMap<>();
        if (waypoints == null) waypoints = new ArrayList<>();
        if(timers==null)timers=new ArrayList<>();
        timers.removeIf(java.util.Objects::isNull);while(timers.size()>16)timers.removeLast();
        var timerIds=new java.util.HashSet<String>();var timerSlots=new java.util.HashSet<Integer>();
        for(var timer:timers){timer.validate();if(!timerIds.add(timer.id)){timer.id=java.util.UUID.randomUUID().toString();timerIds.add(timer.id);}if(timer.keySlot<1||timer.keySlot>16||!timerSlots.add(timer.keySlot)){timer.keySlot=0;}}
        for(var timer:timers)if(timer.keySlot==0)for(int slot=1;slot<=16;slot++)if(timerSlots.add(slot)){timer.keySlot=slot;break;}

        // Clean premium default: only the information that is useful every second.
        // Everything else remains one click away in the client menu/HUD Studio.
        in.raichi.client.visual.SoundAppearance.normalize(this,!detachedDefaults);
        in.raichi.client.visual.HitboxAppearance.normalize(this);
        in.raichi.client.tools.PackOrganizer.normalize(this);
        in.raichi.client.visual.HeldItemAppearance.normalize(this);
        shieldScale=Double.isFinite(shieldScale)?Math.clamp(shieldScale,.25,1.5):1;
        shieldOffsetX=Double.isFinite(shieldOffsetX)?Math.clamp(shieldOffsetX,-1.5,1.5):0;
        shieldOffsetY=Double.isFinite(shieldOffsetY)?Math.clamp(shieldOffsetY,-1.5,1.5):0;
        shieldOffsetZ=Double.isFinite(shieldOffsetZ)?Math.clamp(shieldOffsetZ,-1.5,1.5):0;
        shieldRoll=Double.isFinite(shieldRoll)?Math.clamp(shieldRoll,-45,45):0;
        privacyAlias=privacyAlias==null?"Player":privacyAlias.replaceAll("\\p{Cntrl}", "").strip();
        if(privacyAlias.isBlank())privacyAlias="Player";else if(privacyAlias.length()>32)privacyAlias=privacyAlias.substring(0,32);
        inventorySwapBindings=inventorySwapBindings==null?"":inventorySwapBindings.substring(0,Math.min(512,inventorySwapBindings.length()));
        selectionOpacity=Double.isFinite(selectionOpacity)?Math.clamp(selectionOpacity,.1,1):.8;
        selectionFillOpacity=Double.isFinite(selectionFillOpacity)?Math.clamp(selectionFillOpacity,.04,.45):.16;
        selectionCurveSegments=Math.clamp(selectionCurveSegments,16,96);
        selectionRenderDistance=Double.isFinite(selectionRenderDistance)?Math.clamp(selectionRenderDistance,16,256):128;
        selectionHistoryLimit=Math.clamp(selectionHistoryLimit,1,8);
        legacyAnimationStyle=java.util.Set.of("VANILLA","CLASSIC","SOFT","SHARP").contains(legacyAnimationStyle)?legacyAnimationStyle:"VANILLA";
        tooltipScrollSpeed=Double.isFinite(tooltipScrollSpeed)?Math.clamp(tooltipScrollSpeed,4,96):18;
        mobScale=Double.isFinite(mobScale)?Math.clamp(mobScale,.25,2.5):1;
        itemTrackerLimit=Math.clamp(itemTrackerLimit,1,8);
        itemTrackerSeconds=Double.isFinite(itemTrackerSeconds)?Math.clamp(itemTrackerSeconds,2,30):8;
        damageTintThreshold=Double.isFinite(damageTintThreshold)?Math.clamp(damageTintThreshold,.1,1):.35;
        damageTintOpacity=Double.isFinite(damageTintOpacity)?Math.clamp(damageTintOpacity,0,.65):.24;
        damageTintWidth=Double.isFinite(damageTintWidth)?Math.clamp(damageTintWidth,.05,.3):.16;
        totemAnimationScale=Double.isFinite(totemAnimationScale)?Math.clamp(totemAnimationScale,.25,1.5):1;
        totemOffsetX=Double.isFinite(totemOffsetX)?Math.clamp(totemOffsetX,-2,2):0;
        totemOffsetY=Double.isFinite(totemOffsetY)?Math.clamp(totemOffsetY,-2,2):0;
        minimapSize=Math.clamp(minimapSize,66,198);
        tntLabelDistance=Double.isFinite(tntLabelDistance)?Math.clamp(tntLabelDistance,8,96):48;
        tntWarningSeconds=Double.isFinite(tntWarningSeconds)?Math.clamp(tntWarningSeconds,0,4):1;
        hotbarKeyScale=Double.isFinite(hotbarKeyScale)?Math.clamp(hotbarKeyScale,.4,1.2):.65;
        hotbarKeyOffset=Math.clamp(hotbarKeyOffset,-8,8);
        itemAgeAssumedSeconds=Math.clamp(itemAgeAssumedSeconds,30,1200);itemAgeWarningSeconds=Math.clamp(itemAgeWarningSeconds,1,120);itemAgeFlashTicks=Math.clamp(itemAgeFlashTicks,10,100);itemAgeMinimumFlashTicks=Math.clamp(itemAgeMinimumFlashTicks,10,itemAgeFlashTicks);
        if(!Set.of("LINE","OUTLINE","SOLID").contains(lootShape==null?"":lootShape))lootShape="LINE";
        if(!Set.of("ALL","UNCOMMON","RARE","EPIC").contains(lootMinimumRarity==null?"":lootMinimumRarity))lootMinimumRarity="ALL";
        lootOpacity=Double.isFinite(lootOpacity)?Math.clamp(lootOpacity,0,1):.65;lootHeight=Double.isFinite(lootHeight)?Math.clamp(lootHeight,.2,6):1.5;
        lootRadius=Double.isFinite(lootRadius)?Math.clamp(lootRadius,.03,.4):.08;lootOffsetY=Double.isFinite(lootOffsetY)?Math.clamp(lootOffsetY,0,1):.1;lootLineWidth=Double.isFinite(lootLineWidth)?Math.clamp(lootLineWidth,1,4):1.5;
        lootDistance=Double.isFinite(lootDistance)?Math.clamp(lootDistance,4,64):32;lootFadeStart=Double.isFinite(lootFadeStart)?Math.clamp(lootFadeStart,0,lootDistance):24;
        teamViewDistance=Double.isFinite(teamViewDistance)?Math.clamp(teamViewDistance,4,64):32;teamViewLimit=Math.clamp(teamViewLimit,1,8);
        hurtColorAmount=Double.isFinite(hurtColorAmount)?Math.clamp(hurtColorAmount,0,1):.65;
        trainingWindowTicks=Math.clamp(trainingWindowTicks,1,20);
        trainingFeedbackSeconds=Double.isFinite(trainingFeedbackSeconds)?Math.clamp(trainingFeedbackSeconds,.5,5):2;
        if(!Set.of("FIRST_PERSON","THIRD_PERSON_BACK","THIRD_PERSON_FRONT").contains(autoPerspectiveTarget==null?"":autoPerspectiveTarget))autoPerspectiveTarget="THIRD_PERSON_BACK";
        snaplookYaw=Double.isFinite(snaplookYaw)?Math.clamp(snaplookYaw,-180,180):180;
        snaplookPitch=Double.isFinite(snaplookPitch)?Math.clamp(snaplookPitch,-90,90):0;
        worldVisualTime=Math.clamp(worldVisualTime,0,23999);
        blockOutlineOpacity=Double.isFinite(blockOutlineOpacity)?Math.clamp(blockOutlineOpacity,0,1):.85;
        chunkBorderOpacity=Double.isFinite(chunkBorderOpacity)?Math.clamp(chunkBorderOpacity,0,1):.6;
        blockOutlineWidth=Double.isFinite(blockOutlineWidth)?Math.clamp(blockOutlineWidth,.5,4):1.25;
        chunkBorderWidth=Double.isFinite(chunkBorderWidth)?Math.clamp(chunkBorderWidth,.5,4):1.5;
        itemPhysicsSpin=Double.isFinite(itemPhysicsSpin)?Math.clamp(itemPhysicsSpin,0,3):1;
        droppedItemScale=Double.isFinite(droppedItemScale)?Math.clamp(droppedItemScale,.5,2):1;
        chunkGridRadius=Math.clamp(chunkGridRadius,0,2);chunkBandRange=Math.clamp(chunkBandRange,0,4);
        blockFillOpacity=Double.isFinite(blockFillOpacity)?Math.clamp(blockFillOpacity,0,.75):.16;
        if(!List.of("PHYSICS","SPIN","STATIC").contains(itemPhysicsMode))itemPhysicsMode="PHYSICS";
        if(particleRules==null)particleRules=new LinkedHashMap<>();
        particleRules.entrySet().removeIf(e->!in.raichi.client.visual.ParticleAppearance.IDS.contains(e.getKey())||e.getValue()==null);
        for(String id:in.raichi.client.visual.ParticleAppearance.IDS){var rule=particleRules.computeIfAbsent(id,k->new in.raichi.client.visual.ParticleRule());rule.normalize();}
        worldFogDistance=Double.isFinite(worldFogDistance)?Math.clamp(worldFogDistance,.25,2):1;
        if(worldWeather==null||!List.of("SERVER","CLEAR","RAIN","THUNDER").contains(worldWeather))worldWeather="SERVER";
        if(chatAliases==null)chatAliases="";if(chatAliases.length()>2048)chatAliases=chatAliases.substring(0,2048);
        if(chatTemplates==null)chatTemplates="";if(chatTemplates.length()>2048)chatTemplates=chatTemplates.substring(0,2048);
        if(inventoryLockedSlots==null)inventoryLockedSlots="";if(inventoryLockedSlots.length()>128)inventoryLockedSlots=inventoryLockedSlots.substring(0,128);
        if(inventoryProtectedItems==null)inventoryProtectedItems="";if(inventoryProtectedItems.length()>2048)inventoryProtectedItems=inventoryProtectedItems.substring(0,2048);
        keyModes.putIfAbsent("freelook","HOLD");keyModes.putIfAbsent("snaplook","HOLD");
        boolean freshModules = modules.isEmpty();
        for (String id : knownModules()) modules.putIfAbsent(id, false);
        if (freshModules) {
            // Start with one independent readout; players can enable every other widget individually.
            modules.put("info_panel", false);
            modules.put("fps", true);
            modules.put("ping", false);
            modules.put("coordinates", false);
            modules.put("x_coordinate", false);
            modules.put("y_coordinate", false);
            modules.put("z_coordinate", false);
            modules.put("walking", false);
            modules.put("sprint_status", false);
            modules.put("cps", false);
            modules.put("armor", false);
            modules.put("potions", false);
            modules.put("performance", false);
            modules.put("zoom", true);
            modules.put("crosshair", true);
        }

        // Schema 6 introduced grouped HUD data; schema 7 compacted the original
        // telemetry wall; schema 8 reset older module selections; schema 9 styled
        // cards; schema 10 reapplies the quiet HUD defaults to preview-era configs.
        if (loadedSchema == 9) migrateSchema9To10();
        else if (loadedSchema == 8) { migrateSchema8To9(); migrateSchema9To10(); }
        else if (loadedSchema == 7) { migrateSchema7To8(); migrateSchema8To9(); migrateSchema9To10(); }
        else if (loadedSchema == 6) { migrateSchema6To7(); migrateSchema7To8(); migrateSchema8To9(); migrateSchema9To10(); }
        else if (loadedSchema == 5) { migrateSchema5To6(); migrateSchema6To7(); migrateSchema7To8(); migrateSchema8To9(); migrateSchema9To10(); }
        else if ((loadedSchema > 0 && loadedSchema < 5) || (loadedSchema <= 0 && !freshModules)) {
            migratePreV5To6(); migrateSchema6To7(); migrateSchema7To8(); migrateSchema8To9(); migrateSchema9To10();
        }
        if (loadedSchema < 11) migrateSchema10To11();
        if (loadedSchema < 12) migrateSchema11To12();
        if(loadedSchema<15)migrateStockAppearance();
        if(loadedSchema<25)migrateFactoryTypography();
        if(loadedSchema<30){
            if(!vanillaLook)styleVanillaMenus=true;
            migratePreviewAppearance();
        }
        armorDisplay="ITEMS";
        armorShowNames=false;
        if(!List.of("HORIZONTAL","VERTICAL").contains(armorOrientation))armorOrientation="HORIZONTAL";
        if(!List.of("STRIP","TEXT").contains(directionDisplay))directionDisplay="STRIP";
        if(!List.of("NAME","DURATION","CATEGORY").contains(potionSort))potionSort="NAME";
        if(!List.of("CLOCK","SECONDS").contains(potionTimerFormat))potionTimerFormat="CLOCK";
        potionLimit=Math.max(1,Math.min(32,potionLimit));
        potionWarningSeconds=Math.max(0,Math.min(60,potionWarningSeconds));

        for (String id : knownModules()) keyModes.putIfAbsent(id, "TOGGLE");
        keyModes.put("zoom", "HOLD");

        defaults("info_panel", 10, 10, "TOP_LEFT", .82);
        defaults("fps", 12, 12, "TOP_RIGHT", 1.0);
        defaults("fps_average", 12, 37, "TOP_RIGHT", 1.0);
        defaults("fps_low", 12, 62, "TOP_RIGHT", 1.0);
        defaults("frame_time", 12, 87, "TOP_RIGHT", 1.0);
        defaults("tps", 12, 112, "TOP_RIGHT", 1.0);
        defaults("cps_left", 12, 37, "TOP_LEFT", 1.0);
        defaults("cps_right", 12, 62, "TOP_LEFT", 1.0);
        defaults("coordinates", 10, 28, "TOP_LEFT", .76);
        defaults("x_coordinate", 10, 30, "TOP_LEFT", .90);
        defaults("y_coordinate", 10, 48, "TOP_LEFT", .90);
        defaults("z_coordinate", 10, 66, "TOP_LEFT", .90);
        defaults("walking", 0, 70, "TOP_CENTER", .95);
        defaults("jump_timing",0,-70,"MIDDLE_CENTER",1);
        defaults("training_stats",12,90,"TOP_LEFT",1);
        defaults("ground_trace",12,-70,"BOTTOM_LEFT",1);
        defaults("team_view",-12,110,"TOP_RIGHT",1);
        defaults("damage_feedback",12,145,"TOP_LEFT",.8);
        defaults("elytra_tools",12,195,"TOP_LEFT",.8);
        defaults("sprint_status", 0, 36, "TOP_CENTER", .95);
        defaults("crouch_status", 0, 62, "TOP_CENTER", .95);
        defaults("cps", 10, 55, "TOP_LEFT", .76);
        defaults("keystrokes", 10, 10, "BOTTOM_LEFT", .78);
        defaults("ping", 10, 10, "TOP_RIGHT", .76);
        defaults("armor", 10, 170, "TOP_RIGHT", .76);
        defaults("potions", 10, 102, "TOP_LEFT", .74);
        defaults("sprint", 8, 8, "BOTTOM_RIGHT", .80);
        defaults("clock", 8, 27, "BOTTOM_RIGHT", .78);
        defaults("direction", 0, 12, "TOP_CENTER", .78);
        defaults("biome", 8, 66, "BOTTOM_RIGHT", .76);
        defaults("speed", 8, 85, "BOTTOM_RIGHT", .76);
        defaults("session", 8, 104, "BOTTOM_RIGHT", .76);
        defaults("memory", 8, 123, "BOTTOM_RIGHT", .74);
        defaults("performance", 8, 142, "BOTTOM_RIGHT", .72);
        defaults("inventory", 0, 74, "BOTTOM_CENTER", .78);
        defaults("action_bar", 0, 50, "BOTTOM_CENTER", .90);
        defaults("waypoints", 0, 8, "TOP_CENTER", .82);
        defaults("server_status", 0, 28, "TOP_CENTER", .76);
        defaults("replay_status", 8, 8, "TOP_RIGHT", .74);
        defaults("voice_status", 8, 27, "TOP_RIGHT", .74);
        defaults("stopwatch",12,125,"TOP_LEFT",.85);
        defaults("creator_status", 0, 47, "TOP_CENTER", .74);

        
        defaults("reach",12,125,"TOP_LEFT",.85);
        defaults("combo",12,150,"TOP_LEFT",.85);
        defaults("totem_counter",12,175,"TOP_LEFT",.85);
        defaults("item_counter",12,200,"TOP_LEFT",.85);
        defaults("potion_counter",12,225,"TOP_LEFT",.85);
        defaults("cooldowns",162,125,"TOP_LEFT",.85);
        defaults("attack_cooldown",162,150,"TOP_LEFT",.85);
        defaults("health",162,175,"TOP_LEFT",.85);
        defaults("hunger",162,200,"TOP_LEFT",.85);
        defaults("saturation",162,225,"TOP_LEFT",.85);
        defaults("world_day",312,125,"TOP_LEFT",.85);
        defaults("game_time",312,150,"TOP_LEFT",.85);
        defaults("pack_display",312,175,"TOP_LEFT",.85);
        defaults("target_info",312,200,"TOP_LEFT",.85);
        defaults("horse_stats",312,225,"TOP_LEFT",.85);
        defaults("item_tracker",8,150,"TOP_RIGHT",1);
        defaults("audio_subtitles",8,40,"BOTTOM_RIGHT",1);
        defaults("minimap",12,100,"BOTTOM_LEFT",1);
        defaults("arrow_count",12,250,"TOP_LEFT",.85);
        defaults("pearl_count",12,275,"TOP_LEFT",.85);
        defaults("totem_inventory_count",12,300,"TOP_LEFT",.85);
        defaults("golden_apple_count",12,325,"TOP_LEFT",.85);
        defaults("enchanted_apple_count",12,350,"TOP_LEFT",.85);
        defaults("healing_potion_count",162,250,"TOP_LEFT",.85);
        defaults("soup_count",162,275,"TOP_LEFT",.85);

        defaults("scoreboard",12,0,"MIDDLE_RIGHT",1);
        defaults("bossbar",0,8,"TOP_CENTER",1);
        defaults("titles",0,0,"MIDDLE_CENTER",1);
        defaults("tab",0,8,"TOP_CENTER",1);
        if(loadedSchema<18){var playerList=hud.get("tab");if(playerList!=null&&playerList.x==0&&playerList.y==0&&"TOP_CENTER".equals(playerList.anchor)){playerList.x=tabOffsetX;playerList.y=8+tabOffsetY;playerList.scale=Double.isFinite(tabScale)?clamp(tabScale,.35,2.5):1;}}
        defaults("nametag",0,0,"TOP_LEFT",1);
        defaults("shader_pack_display",12,300,"TOP_LEFT",.85);
        defaults("rendered_chunks",12,325,"TOP_LEFT",.85);
        defaults("momentum",162,300,"TOP_LEFT",.85);
        defaults("view_angles",162,325,"TOP_LEFT",.85);
        defaults("height_limit",162,350,"TOP_LEFT",.85);
        if(trackedItemIds==null)trackedItemIds=new ArrayList<>();
        trackedItemIds=new ArrayList<>(trackedItemIds.stream().filter(java.util.Objects::nonNull).map(String::strip).filter(id->id.length()<=128&&net.minecraft.resources.ResourceLocation.tryParse(id)!=null).distinct().limit(16).toList());
        fovMultiplier=Double.isFinite(fovMultiplier)?clamp(fovMultiplier,.5,1.5):1;
        hurtCamStrength=Double.isFinite(hurtCamStrength)?clamp(hurtCamStrength,0,1):1;
        minimumLight=Double.isFinite(minimumLight)?clamp(minimumLight,0,1):.35;
        crosshairFireworkOffsetX=clamp(crosshairFireworkOffsetX,-120,120);crosshairFireworkOffsetY=clamp(crosshairFireworkOffsetY,-120,120);
        if(!List.of("LEFT","RIGHT").contains(crosshairFireworkAlignment))crosshairFireworkAlignment="RIGHT";
        tabScale=Double.isFinite(tabScale)?clamp(tabScale,.35,2):1;
        tabOffsetX=clamp(tabOffsetX,-500,500);tabOffsetY=clamp(tabOffsetY,-200,500);
        if(!List.of("BARS","NUMBER","HIDDEN").contains(tabPingMode))tabPingMode="BARS";
        nametagScale=Double.isFinite(nametagScale)?clamp(nametagScale,.5,2):1;
        nametagBackgroundOpacity=Double.isFinite(nametagBackgroundOpacity)?clamp(nametagBackgroundOpacity,0,1):.25;
        comboTimeoutSeconds=Double.isFinite(comboTimeoutSeconds)?clamp(comboTimeoutSeconds,.5,5):1.5;
        recordingMarkerName=recordingMarkerName==null?"Raichi marker":recordingMarkerName.substring(0,Math.min(80,recordingMarkerName.length()));
        if(cosmeticLooks==null)cosmeticLooks=new LinkedHashMap<>();
        cosmeticLooks.entrySet().removeIf(e->!List.of("1","2","3").contains(e.getKey())||e.getValue()==null);
        if(!in.raichi.client.cosmetic.Cosmetics.DESIGNS.contains(cosmeticsDesign))cosmeticsDesign="ECLIPSE";
        if(!in.raichi.client.cosmetic.Cosmetics.HEADS.contains(cosmeticsHead))cosmeticsHead="NONE";
        cosmeticsScale=Double.isFinite(cosmeticsScale)?clamp(cosmeticsScale,.65,1.4):1;
        cosmeticsPreviewYaw=Double.isFinite(cosmeticsPreviewYaw)?clamp(cosmeticsPreviewYaw,-180,180):25;
        cosmeticsPreviewPitch=Double.isFinite(cosmeticsPreviewPitch)?clamp(cosmeticsPreviewPitch,-35,35):0;
        menuPointerScale=Double.isFinite(menuPointerScale)?clamp(menuPointerScale,.75,2):1;
        if(!List.of("BLOCKS","KMH").contains(speedUnits))speedUnits="BLOCKS";
        if(crosshairSavedDesigns==null||crosshairSavedDesigns.length()>65536)crosshairSavedDesigns="";
        fallingThresholdBlocks = Double.isFinite(fallingThresholdBlocks) ? clamp(fallingThresholdBlocks, 1, 10) : 3;
        if (menuPointerStyle == null || !List.of("SYSTEM","BLACK","LIGHT","COMPACT","OUTLINE","CONTRAST","PURPLE").contains(menuPointerStyle)) menuPointerStyle = "SYSTEM";
        if (loadedSchema < 13) {
            mergeMovement(modules,hud);
            mergeCoordinates(modules,hud);
            for (var layout : savedHudLayouts.values()) if(layout!=null)mergeMovement(layout.modules,layout.hud);
            for (var profile : serverProfiles.values()) if(profile!=null)mergeMovement(profile.modules,profile.hud);
            for (var layout : savedHudLayouts.values()) if(layout!=null)mergeCoordinates(layout.modules,layout.hud);
            for (var profile : serverProfiles.values()) if(profile!=null)mergeCoordinates(profile.modules,profile.hud);
        }
        uiScale = clamp(uiScale, .75, 1.75);
        hudGlobalScale = clamp(hudGlobalScale, .55, 1.35);
        zoomFactor = clamp(zoomFactor, 1.25, 8.0);
        crosshairSize = clamp(crosshairSize, 1, 16);
        crosshairGap = clamp(crosshairGap, 0, 12);
        crosshairThickness = clamp(crosshairThickness, 1, 6);
        crosshairOpacity = Double.isFinite(crosshairOpacity) ? clamp(crosshairOpacity, 0, 1.0) : 1.0;
        crosshairPattern = in.raichi.client.ui.CrosshairPattern.normalized(crosshairPattern);
        crosshairPixelScale = clamp(crosshairPixelScale, 1, 3);
        if(loadedSchema<16&&crosshairPixelScale>1)crosshairScaleMode=crosshairPixelScale+"X";
        if(!in.raichi.client.ui.CrosshairCode.SCALES.contains(crosshairScaleMode))crosshairScaleMode="1X";
        crosshairWidth=clamp(crosshairWidth,1,16);crosshairHeight=clamp(crosshairHeight,1,16);
        if (!in.raichi.client.ui.CrosshairCode.COLOR_MODES.contains(crosshairColorMode)) crosshairColorMode = "STATIC";
        crosshairStyle = crosshairStyle == null ? "VANILLA" : crosshairStyle.toUpperCase(Locale.ROOT);
        if (!in.raichi.client.ui.CrosshairCode.STYLES.contains(crosshairStyle)) crosshairStyle = "VANILLA";
        crosshairThirdPersonMode = crosshairThirdPersonMode == null ? "HIDE" : crosshairThirdPersonMode.toUpperCase(Locale.ROOT);
        if (!in.raichi.client.ui.CrosshairCode.THIRD_PERSON.contains(crosshairThirdPersonMode)) crosshairThirdPersonMode = "HIDE";
        hudCacheStaticMs = clamp(hudCacheStaticMs, 50, 2000);
        hudCacheSlowMs = clamp(hudCacheSlowMs, 250, 5000);
        inventoryRows = clamp(inventoryRows, 1, 3);
        actionBarScale = clamp(actionBarScale, .5, 2.0);
        lightOverlayRadius = clamp(lightOverlayRadius, 2, 12);
        lightOverlayThreshold = clamp(lightOverlayThreshold, 0, 15);
        lightOverlayCellSize = clamp(lightOverlayCellSize, 2, 10);

        if (coordinatePrimaryDimension == null || coordinatePrimaryDimension.isBlank()) coordinatePrimaryDimension = "CURRENT";
        if (coordinateComparisonDimension == null || coordinateComparisonDimension.isBlank()) coordinateComparisonDimension = "AUTO";
        if (crosshairStyle == null || crosshairStyle.isBlank()) crosshairStyle = "VANILLA";
        if (crosshairThirdPersonMode == null || crosshairThirdPersonMode.isBlank()) crosshairThirdPersonMode = "HIDE";
        if (hudProfile == null || hudProfile.isBlank()) hudProfile = "Premium";
        if (preset == null || preset.isBlank()) preset = "Balanced";
        hudSmartInfoPanel = false;
        if (savedHudLayouts == null) savedHudLayouts = new LinkedHashMap<>();
        if(launcherCosmeticsPending){modules.put("cosmetics",launcherCosmeticsEnabled);launcherCosmeticsPending=false;launcherCosmeticsEnabled=false;}
        schema = CURRENT_SCHEMA;
        defaultsReady = true;
        if(globalHudAppearance==null)globalHudAppearance=in.raichi.client.hud.HudAppearance.reference();
    }

    private void migrateFactoryTypography(){
        if(factoryGeistAppearance(globalHudAppearance))upgradeFactoryTypography(globalHudAppearance);
        for(var p:hud.values())if(factoryGeistAppearance(p))upgradeFactoryTypography(p);
    }
    private void migratePreviewAppearance(){
        if(previewAppearance(globalHudAppearance))globalHudAppearance=in.raichi.client.hud.HudAppearance.reference();
        for(var p:hud.values())if(previewAppearance(p))in.raichi.client.hud.HudAppearance.copy(in.raichi.client.hud.HudAppearance.reference(),p);
    }
    private static boolean previewAppearance(HudPlacement p){
        return p!=null&&"DM_SANS".equals(p.fontFamily)&&"SEMIBOLD".equals(p.fontWeight)&&"MEDIUM".equals(p.labelWeight)
            &&p.textArgb==0xFFF2F3F7&&p.labelArgb==0xFFB8BDCA&&p.textSize==1.1&&p.padding==7&&p.cornerRadius==5
            &&p.backgroundArgb==0xFF13151B&&p.opacity==.62&&p.outline&&p.borderArgb==0xFF969DAC&&p.borderOpacity==.18&&!p.shadow&&p.cardShadow;
    }
    private static boolean factoryGeistAppearance(HudPlacement p){
        return p!=null&&"GEIST".equals(p.fontFamily)&&"BOLD".equals(p.fontWeight)
            &&"MEDIUM".equals(p.labelWeight)&&p.textSize==1.1&&p.padding==7
            &&p.cornerRadius==6&&p.backgroundArgb==0xFF121219&&p.opacity==.56
            &&p.borderArgb==0xFFB59AD9&&p.borderOpacity==.2;
    }
    private static void upgradeFactoryTypography(HudPlacement p){
        p.fontFamily="UNIFORM";p.fontWeight="SEMIBOLD";p.textSize=1.3;
        if(p.labelArgb==0xFFBCACDF)p.labelArgb=0xFFAA85FF;
    }

    private void migrateStockAppearance(){
        if(globalHudAppearance==null||stockAppearance(globalHudAppearance))
            globalHudAppearance=in.raichi.client.hud.HudAppearance.reference();
        // Only the old factory style is upgraded. Player-authored fonts, colors,
        // spacing and saved profiles keep their deliberate appearance.
        for(var entry:hud.entrySet())if(stockAppearance(entry.getValue())){
            var p=entry.getValue();in.raichi.client.hud.HudAppearance.copy(in.raichi.client.hud.HudAppearance.reference(),p);
        }
    }
    private static boolean stockAppearance(HudPlacement p){
        return p!=null&&"UNIFORM".equals(p.fontFamily)&&p.fontWeight==null&&p.labelWeight==null
            &&p.padding==5&&p.cornerRadius==4&&!p.iconVisible&&p.textArgb==0xFFFFFFFF
            &&p.backgroundArgb==0&&p.borderArgb==0xFF9A7BFF&&p.textSize==1
            &&List.of(0xFFB7ABF5,0xFF91D9BC,0xFF9CCBEC,0xFFE2C18B).contains(p.labelArgb);
    }

    private static void mergeMovement(Map<String,Boolean> modules,Map<String,HudPlacement> placements) {
        if(modules==null)return;
        boolean crouch=Boolean.TRUE.equals(modules.get("crouch_status")),sprint=Boolean.TRUE.equals(modules.get("sprint_status"));
        if((crouch||sprint)&&!Boolean.TRUE.equals(modules.get("walking"))) {
            modules.put("walking",true);
            if(placements!=null) {
                var previous=placements.get(crouch?"crouch_status":"sprint_status");
                if(previous!=null)placements.put("walking",previous.copy());
            }
        }
        modules.put("crouch_status",false);modules.put("sprint_status",false);
        // Retain their old placements for recoverability; there is one movement readout.
    }

    private static void mergeCoordinates(Map<String,Boolean> modules,Map<String,HudPlacement> placements) {
        if(modules==null)return;
        String enabled=null;
        for(String id:List.of("x_coordinate","y_coordinate","z_coordinate"))if(Boolean.TRUE.equals(modules.get(id))) {enabled=id;break;}
        if(enabled!=null&&!Boolean.TRUE.equals(modules.get("coordinates"))) {
            modules.put("coordinates",true);
            if(placements!=null&&placements.get(enabled)!=null)placements.put("coordinates",placements.get(enabled).copy());
        }
        for(String id:List.of("x_coordinate","y_coordinate","z_coordinate"))modules.put(id,false);
    }

    private void migrateSchema5To6() {
        hudSmartInfoPanel = true;
        modules.put("info_panel", true);

        // Reuse the player's top-left telemetry position when possible so the new
        // compact panel appears where their old HUD lived instead of jumping away.
        if (!hud.containsKey("info_panel")) {
            HudPlacement source = hud.get("coordinates");
            if (source == null) source = hud.get("fps");
            HudPlacement panel = source == null ? new HudPlacement(10, 10) : source.copy();
            panel.scale = clamp(panel.scale <= 0 ? .82 : panel.scale, .55, 1.6);
            panel.anchor = panel.anchor == null || panel.anchor.isBlank() ? "TOP_LEFT" : panel.anchor;
            panel.hidden = false;
            hud.put("info_panel", panel);
        }

        if (hudProfile == null || hudProfile.isBlank()) hudProfile = "Premium";
        if (crosshairThirdPersonMode == null || crosshairThirdPersonMode.isBlank()) crosshairThirdPersonMode = "HIDE";
    }

    private void migratePreV5To6() {
        // Older configs did not have the full premium placement contract. Preserve
        // module choices where possible and only introduce safe defaults for fields
        // that did not exist yet.
        hudSmartInfoPanel = true;
        modules.put("info_panel", true);
        if (hudProfile == null || hudProfile.isBlank()) hudProfile = "Premium";
        if (crosshairStyle == null || crosshairStyle.isBlank()) crosshairStyle = "VANILLA";
        if (crosshairThirdPersonMode == null || crosshairThirdPersonMode.isBlank()) crosshairThirdPersonMode = "HIDE";
    }

    private void migrateSchema6To7() {
        // The previous premium build could leave every telemetry child visible on
        // existing installations. Keep the useful signals but collapse them into the
        // compact Info Panel so an upgrade immediately looks like the new client.
        hudSmartInfoPanel = true;
        hudProfile = "Premium";
        modules.put("info_panel", true);
        modules.put("fps", true);
        modules.put("ping", true);
        modules.put("coordinates", false);
        modules.put("cps", false);
        modules.put("armor", false);
        modules.put("potions", false);
        modules.put("performance", false);

        HudPlacement panel = hud.get("info_panel");
        if (panel == null) {
            HudPlacement source = hud.get("fps");
            panel = source == null ? new HudPlacement(10, 10) : source.copy();
            hud.put("info_panel", panel);
        }
        panel.scale = clamp(panel.scale <= 0 ? .82 : panel.scale, .65, .95);
        panel.anchor = panel.anchor == null || panel.anchor.isBlank() ? "TOP_LEFT" : panel.anchor;
        panel.hidden = false;
        panel.background = true;
        panel.padding = clamp(panel.padding, 3, 6);
        panel.lineSpacing = clamp(panel.lineSpacing, 0, 2);
    }

    private void migrateSchema7To8() {
        // Older saved profiles could still load a wall of independent widgets.
        // Start upgraded installs with one compact FPS/ping pill; every widget can
        // still be enabled again from HUD Studio.
        setCompactModules(modules);
        for (ServerProfile profile : serverProfiles.values()) {
            if (profile == null) continue;
            if (profile.modules == null) profile.modules = new LinkedHashMap<>();
            setCompactModules(profile.modules);
            if (profile.hud == null) profile.hud = new LinkedHashMap<>();
            compactPanel(profile.hud);
        }

        hudSmartInfoPanel = true;
        hudProfile = "Premium";
        // Re-apply the profile selected in the launcher using the new quiet presets.
        lastAppliedLauncherPreset = "";

        HudPlacement panel = hud.get("info_panel");
        if (panel == null) {
            HudPlacement source = hud.get("fps");
            panel = source == null ? new HudPlacement(10, 10) : source.copy();
            hud.put("info_panel", panel);
        }
        panel.scale = .72;
        panel.anchor = "TOP_LEFT";
        panel.hidden = false;
        panel.background = true;
        panel.padding = 4;
        panel.lineSpacing = 1;
    }

    private static void setCompactModules(Map<String, Boolean> target) {
        for (String id : knownModules()) target.put(id, false);
        target.put("info_panel", true);
        target.put("fps", true);
        target.put("ping", true);
        target.put("zoom", true);
        target.put("crosshair", true);
    }

    private void migrateSchema8To9() {
        // Rebuild the noisy legacy HUD as one compact, styled FPS/ping card. The
        // same migration is applied to saved server profiles so changing worlds
        // cannot bring the old full-screen stack back.
        setCompactModules(modules);
        for (ServerProfile profile : serverProfiles.values()) {
            if (profile == null) continue;
            if (profile.modules == null) profile.modules = new LinkedHashMap<>();
            setCompactModules(profile.modules);
            if (profile.hud == null) profile.hud = new LinkedHashMap<>();
            compactPanel(profile.hud);
        }

        hudSmartInfoPanel = true;
        hudProfile = "Premium";
        lastAppliedLauncherPreset = "";
        hudGlobalScale = clamp(hudGlobalScale, .55, 1.0);
        hudAccentBar = true;

        for (HudPlacement placement : hud.values()) {
            if (placement == null) continue;
            placement.scale = clamp(placement.scale <= 0 ? .78 : placement.scale, .55, 1.15);
            placement.opacity = clamp(placement.opacity <= 0 ? .84 : placement.opacity, .55, .92);
            placement.padding = clamp(placement.padding, 3, 6);
            placement.lineSpacing = clamp(placement.lineSpacing, 0, 2);
            placement.background = true;
            placement.bold = false;
        }

        HudPlacement panel = hud.get("info_panel");
        if (panel == null) {
            panel = new HudPlacement(10, 10);
            hud.put("info_panel", panel);
        }
        panel.x = 10;
        panel.y = 10;
        panel.scale = .78;
        panel.anchor = "TOP_LEFT";
        panel.hidden = false;
        panel.background = true;
        panel.shadow = true;
        panel.bold = false;
        panel.opacity = .84;
        panel.padding = 5;
        panel.lineSpacing = 0;
        panel.textOpacity = 1.0;
    }

    private void migrateSchema9To10() {
        // Some preview builds already wrote schema 9 while retaining a dense HUD.
        // Reapply the clean one-line preset once, including per-server layouts, so
        // those installs do not keep the full-screen stack after updating.
        setCompactModules(modules);
        for (ServerProfile profile : serverProfiles.values()) {
            if (profile == null) continue;
            if (profile.modules == null) profile.modules = new LinkedHashMap<>();
            setCompactModules(profile.modules);
            if (profile.hud == null) profile.hud = new LinkedHashMap<>();
            compactPanel(profile.hud);
        }

        hudSmartInfoPanel = true;
        hudProfile = "Premium";
        lastAppliedLauncherPreset = "";
        hudGlobalScale = 0.8;

        compactPanel(hud);
    }

    private void migrateSchema10To11() {
        // The old Info Panel swallowed the individual FPS/coordinate modules. Turn
        // it off, split coordinates into separate axes, and replace the old dense HUD
        // with one readable FPS widget. Players can add the remaining widgets back
        // independently from HUD Studio.
        hudSmartInfoPanel = false;
        modules.put("info_panel", false);
        splitLegacyCoordinates(modules, hud);
        applyCleanHudDefault(modules);
        for (ServerProfile profile : serverProfiles.values()) {
            if (profile == null) continue;
            if (profile.modules == null) profile.modules = new LinkedHashMap<>();
            if (profile.hud == null) profile.hud = new LinkedHashMap<>();
            profile.modules.put("info_panel", false);
            splitLegacyCoordinates(profile.modules, profile.hud);
            applyCleanHudDefault(profile.modules);
        }
        for (HudPlacement placement : hud.values()) applyStyleDefaults(placement);
        for (ServerProfile profile : serverProfiles.values()) {
            if (profile == null || profile.hud == null) continue;
            for (HudPlacement placement : profile.hud.values()) applyStyleDefaults(placement);
        }
        hudGlobalScale = clamp(hudGlobalScale, .55, 1.0);
    }

    private void migrateSchema11To12() {
        // Schema 11 was an interim independent-widget build that could still retain
        // the old multi-widget telemetry wall. Establish the intended clean starting
        // point once for current installs while preserving each widget's placement
        // and style for when the player turns it back on.
        applyCleanHudDefault(modules);
        for (ServerProfile profile : serverProfiles.values()) {
            if (profile != null && profile.modules != null) applyCleanHudDefault(profile.modules);
        }
        hudGlobalScale = clamp(hudGlobalScale, .55, 1.0);
        for (HudPlacement p : hud.values()) applyStyleDefaults(p);
        for (ServerProfile profile : serverProfiles.values()) if (profile != null && profile.hud != null)
            for (HudPlacement p : profile.hud.values()) applyStyleDefaults(p);
    }

    private static void applyCleanHudDefault(Map<String, Boolean> target) {
        for (String id : List.of("info_panel", "fps", "cps", "coordinates", "x_coordinate", "y_coordinate", "z_coordinate",
            "walking", "sprint_status", "crouch_status", "keystrokes", "ping", "armor", "potions", "clock", "direction", "biome", "speed",
            "session", "memory", "performance", "tps", "inventory", "action_bar", "waypoints", "server_status", "replay_status",
            "voice_status", "creator_status")) target.put(id, false);
        target.put("fps", true);
    }

    private static void splitLegacyCoordinates(Map<String, Boolean> targetModules, Map<String, HudPlacement> targetHud) {
        boolean wasEnabled = targetModules.getOrDefault("coordinates", false);
        targetModules.put("coordinates", false);
        if (wasEnabled) {
            targetModules.put("x_coordinate", true);
            targetModules.put("y_coordinate", true);
            targetModules.put("z_coordinate", true);
        }
        HudPlacement original = targetHud.get("coordinates");
        if (original == null) return;
        String anchor = original.anchor == null ? "TOP_LEFT" : original.anchor.toUpperCase(Locale.ROOT);
        for (int i = 0; i < 3; i++) {
            String id = switch (i) { case 0 -> "x_coordinate"; case 1 -> "y_coordinate"; default -> "z_coordinate"; };
            HudPlacement axis = targetHud.computeIfAbsent(id, ignored -> original.copy());
            axis.x = original.x;
            axis.y = original.y + (anchor.startsWith("BOTTOM") ? (2 - i) * 18 : i * 18);
            axis.anchor = original.anchor;
            applyStyleDefaults(axis);
        }
    }

    private static void applyStyleDefaults(HudPlacement placement) {
        if (placement == null) return;
        placement.fontFamily = "UNIFORM";
        placement.bold = true;
        placement.scale = clamp(placement.scale <= 0 ? .78 : placement.scale, .45, 1.45);
        placement.cornerRadius = clamp(placement.cornerRadius, 0, 12);
        placement.padding = clamp(placement.padding, 0, 16);
        placement.opacity = clamp(placement.opacity, 0.0, 1.0);
        placement.textOpacity = clamp(placement.textOpacity, 0.0, 1.0);
    }

    private static void compactPanel(Map<String, HudPlacement> placements) {
        HudPlacement panel = placements.computeIfAbsent("info_panel", ignored -> new HudPlacement(8, 8));
        panel.x = 8;
        panel.y = 8;
        panel.scale = 0.7;
        panel.anchor = "TOP_LEFT";
        panel.locked = false;
        panel.hidden = false;
        panel.background = true;
        panel.shadow = true;
        panel.bold = false;
        panel.opacity = 0.78;
        panel.padding = 3;
        panel.lineSpacing = 0;
        panel.textOpacity = 1.0;
    }

    private void defaults(String id, int x, int y, String anchor, double scale) {
        HudPlacement p = hud.get(id);
        if (p == null) {
            p = new HudPlacement(x, y);
            in.raichi.client.hud.HudAppearance.copy(in.raichi.client.hud.HudAppearance.reference(),p);
            p.appearanceOverride=false;
            p.anchor = anchor;
            p.scale = scale;
            hud.put(id, p);
        } else {
            if(p.anchor==null||p.anchor.isBlank())p.anchor=anchor;
            p.anchor=in.raichi.client.hud.HudGeometry.anchor(p.anchor);
            p.scale=Double.isFinite(p.scale)?clamp(p.scale<=0?scale:p.scale,.35,2.5):scale;
            p.opacity = clamp(p.opacity, 0.0, 1.0);
            p.padding = clamp(p.padding, 0, 16);
            p.lineSpacing = clamp(p.lineSpacing, 0, 8);
            p.textOpacity = clamp(p.textOpacity, 0.0, 1.0);
            p.cornerRadius = clamp(p.cornerRadius, 0, 12);
            if (p.fontFamily == null || p.fontFamily.isBlank()) p.fontFamily = "UNIFORM";
            p.textSize=Double.isFinite(p.textSize)?clamp(p.textSize,.6,2):1;
            p.backgroundBlur=Math.max(0,Math.min(12,p.backgroundBlur));
            p.borderOpacity=Double.isFinite(p.borderOpacity)?clamp(p.borderOpacity,0,1):1;
            p.shadowOpacity=Double.isFinite(p.shadowOpacity)?clamp(p.shadowOpacity,0,1):.22;
            p.shadowRadius=clamp(p.shadowRadius,0,12);p.shadowOffset=clamp(p.shadowOffset,-8,8);
            if(p.textAlignment==null||!List.of("LEFT","CENTER","RIGHT").contains(p.textAlignment))p.textAlignment="LEFT";
            if(p.labelStyle==null||!List.of("PREFIX","SUFFIX").contains(p.labelStyle))p.labelStyle="PREFIX";
            if(p.visibilityMode==null||!in.raichi.client.hud.HudVisibility.MODES.contains(p.visibilityMode))p.visibilityMode="ALWAYS";
            if(p.numberFormat==null||!List.of("BLOCK","DECIMAL_1","DECIMAL_2").contains(p.numberFormat))p.numberFormat="BLOCK";
            if(p.valueColorMode==null||!List.of("CUSTOM","SMART").contains(p.valueColorMode))p.valueColorMode="CUSTOM";
            if(p.fontWeight!=null&&!List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD").contains(p.fontWeight))p.fontWeight=null;
            if(p.labelWeight!=null&&!List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD").contains(p.labelWeight))p.labelWeight=null;
        }
    }

    private transient boolean detachedDefaults;
    /** A detached normalized baseline. Does not read or write files or publish live caches. */
    public static ClientConfig defaultSettings(){var defaults=new ClientConfig();defaults.detachedDefaults=true;defaults.ensureDefaults();return defaults;}
    private void ensureReady() { if(!defaultsReady||schema!=CURRENT_SCHEMA||modules==null||hud==null)ensureDefaults(); }
    public boolean enabled(String id) { ensureReady(); return modules.getOrDefault(id, false); }
    public void setEnabled(String id, boolean value) { ensureDefaults(); modules.put(id, value); touchModule(id); save(); }
    public HudPlacement placement(String id) {
        ensureReady();HudPlacement p=hud.get(id);if(p!=null)return p;
        ensureDefaults();return hud.computeIfAbsent(id,k->new HudPlacement(8,8));
    }

    /** Refresh only inherited appearances. Geometry/data are deliberately separate. */
    public void refreshGlobalHudAppearance(){
        if(globalHudAppearance==null)globalHudAppearance=new HudPlacement();
        for(var p:hud.values())if(p!=null&&!p.appearanceOverride)in.raichi.client.hud.HudAppearance.copy(globalHudAppearance,p);
    }

    public boolean favorite(String id) { ensureReady(); return favoriteModules.contains(id); }
    public void toggleFavorite(String id) {
        ensureDefaults();
        if (!favoriteModules.remove(id)) favoriteModules.add(id);
        touchModule(id);
        save();
    }

    public void touchModule(String id) {
        ensureDefaults();
        recentModules.remove(id);
        recentModules.add(0, id);
        while (recentModules.size() > 10) recentModules.remove(recentModules.size() - 1);
    }

    public void resetWidget(String id) {
        hud.remove(id);
        ensureDefaults();
        save();
    }

    public void resetHud() {
        hud.clear();
        hudProfile = "Premium";
        ensureDefaults();
        save();
    }

    public void saveHudLayout(String requestedName) {
        saveClientLayout(requestedName,false);
    }

    public void saveClientLayout(String requestedName,boolean completeClient) {
        ensureDefaults();
        String name = cleanLayoutName(requestedName);
        if (name.isBlank()) return;
        HudSavedLayout layout = new HudSavedLayout();
        layout.name = name;
        layout.profile = hudProfile == null ? "Custom" : hudProfile;
        layout.modules.putAll(modules);layout.globalAppearance=globalHudAppearance.copy();
        if(completeClient)layout.clientSettings=ClientProfileSettings.capture(this);
        hud.forEach((id, placement) -> {
            if (id != null && placement != null) layout.hud.put(id, placement.copy());
        });
        savedHudLayouts.put(name, layout);
        save();
    }

    public boolean applyHudLayout(String name) {
        ensureDefaults();
        HudSavedLayout layout = savedHudLayouts.get(name);
        if (layout == null) return false;
        // A HUD layout must not switch unrelated gameplay modules such as zoom/sprint.
        var widgetIds=in.raichi.client.RaichiClient.HUD.widgets().stream().map(in.raichi.client.hud.HudManager.Widget::id).toList();
        if(layout.clientSettings!=null){
            if(layout.modules!=null)layout.modules.forEach((id,enabled)->{if(in.raichi.client.RaichiClient.MODULES.get(id)!=null)modules.put(id,Boolean.TRUE.equals(enabled));});
            layout.clientSettings.apply(this);
        }else for(String id:widgetIds)modules.put(id,layout.modules!=null&&Boolean.TRUE.equals(layout.modules.get(id)));
        modules.put("info_panel", false);
        if(layout.globalAppearance!=null)globalHudAppearance=layout.globalAppearance.copy();
        hud.clear();
        if (layout.hud != null) layout.hud.forEach((id, placement) -> {
            if (id != null && placement != null) hud.put(id, placement.copy());
        });
        hudProfile = layout.profile == null || layout.profile.isBlank() ? "Custom" : layout.profile;
        ensureDefaults();
        save();
        return true;
    }

    /** Revalidates imported preferences rather than relying on the normal fast-path cache. */
    public void refreshDefaults(){defaultsReady=false;ensureDefaults();}

    public void applyServerLayout(ServerProfile profile){
        if(profile==null)return;
        if(profile.clientSettings!=null)profile.clientSettings.apply(this);
        if(profile.globalAppearance!=null)globalHudAppearance=profile.globalAppearance.copy();
        hudProfile=profile.hudProfile;preset=profile.performancePreset;
        if(profile.modules!=null)profile.modules.forEach((id,enabled)->{if(in.raichi.client.RaichiClient.MODULES.get(id)!=null)modules.put(id,Boolean.TRUE.equals(enabled));});
        if(profile.hud!=null){hud.clear();profile.hud.forEach((id,p)->{if(id!=null&&p!=null)hud.put(id,p.copy());});}
        refreshDefaults();save();
    }

    /** Duplicate and rename only the saved layout; the current HUD never changes. */
    public String duplicateHudLayout(String source){
        ensureDefaults();var layout=savedHudLayouts.get(source);if(layout==null)return null;
        String stem=source.length()>22?source.substring(0,22):source;
        String candidate=stem+" copy";int index=2;
        while(savedHudLayouts.containsKey(candidate))candidate=stem+" copy "+index++;
        var copy=layout.copy();copy.name=candidate;savedHudLayouts.put(candidate,copy);save();return candidate;
    }
    public boolean renameHudLayout(String source,String requested){
        ensureDefaults();String name=cleanLayoutName(requested);var layout=savedHudLayouts.get(source);
        if(layout==null||name.isBlank()||!name.equals(source)&&savedHudLayouts.containsKey(name))return false;
        if(name.equals(source))return true;
        var copy=layout.copy();copy.name=name;savedHudLayouts.remove(source);savedHudLayouts.put(name,copy);save();return true;
    }
    public boolean deleteHudLayout(String name) {
        ensureDefaults();
        if (savedHudLayouts.remove(name) == null) return false;
        save();
        return true;
    }

    public Path exportHudLayout(String name) throws IOException {
        ensureDefaults();
        HudSavedLayout layout = savedHudLayouts.get(name);
        if (layout == null) return null;
        Path directory = PATH.getParent().resolve("hud-layouts");
        Files.createDirectories(directory);
        String fileName = cleanLayoutName(name).replaceAll("[^A-Za-z0-9._-]", "_");
        if (fileName.isBlank()) fileName = "layout";
        Path file = directory.resolve(fileName + ".json");
        Files.writeString(file, GSON.toJson(layout));
        return file;
    }

    public int importHudLayouts() throws IOException {
        Path directory = PATH.getParent().resolve("hud-layouts");
        Files.createDirectories(directory);
        int imported = 0;
        try (var files = Files.list(directory)) {
            for (Path file : files.filter(p -> p.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".json")).limit(100).toList()) {
                if (Files.size(file) > 1_048_576) continue;
                try {
                    HudSavedLayout layout = GSON.fromJson(Files.readString(file), HudSavedLayout.class);
                    if (layout == null || layout.modules == null || layout.hud == null) continue;
                    layout.name = cleanLayoutName(layout.name == null || layout.name.isBlank()
                        ? file.getFileName().toString().replaceFirst("(?i)\\.json$", "") : layout.name);
                    if (layout.name.isBlank()) continue;
                    HudSavedLayout copy = layout.copy();
                    copy.modules.put("info_panel", false);
                    var incoming=copy.copy();incoming.name="";
                    boolean duplicate=savedHudLayouts.values().stream().anyMatch(saved->{var normalized=saved.copy();normalized.name="";return GSON.toJson(normalized).equals(GSON.toJson(incoming));});
                    if(duplicate)continue;
                    String stem=copy.name.length()>21?copy.name.substring(0,21):copy.name;
                    int suffix=1;while(savedHudLayouts.containsKey(copy.name))copy.name=stem+" import "+suffix++;
                    savedHudLayouts.put(copy.name, copy);
                    imported++;
                } catch (RuntimeException ignored) { }
            }
        }
        if (imported > 0) save();
        return imported;
    }

    private static String cleanLayoutName(String value) {
        if (value == null) return "";
        String cleaned = value.trim().replaceAll("[\\p{Cntrl}]", "");
        return cleaned.length() > 32 ? cleaned.substring(0, 32) : cleaned;
    }

    public void save() {
        Path temporary = null;
        try {
            ensureDefaults();
            Files.createDirectories(PATH.getParent());
            // Write completely before replacing the previous valid configuration.
            temporary = Files.createTempFile(PATH.getParent(), "raichi-client-", ".pending");
            Files.writeString(temporary, GSON.toJson(this));
            try { Files.move(temporary, PATH, java.nio.file.StandardCopyOption.ATOMIC_MOVE, java.nio.file.StandardCopyOption.REPLACE_EXISTING); }
            catch (java.nio.file.AtomicMoveNotSupportedException unsupported) { Files.move(temporary, PATH, java.nio.file.StandardCopyOption.REPLACE_EXISTING); }
            saveFailed = false;
        } catch (IOException | RuntimeException error) { saveFailed = true; }
        finally { if (temporary != null) try { Files.deleteIfExists(temporary); } catch (IOException ignored) { } }
    }
    public boolean saveFailed() { return saveFailed; }

    private static int clamp(int value, int min, int max) { return Math.max(min, Math.min(max, value)); }
    private static double clamp(double value, double min, double max) { return Math.max(min, Math.min(max, value)); }
}
