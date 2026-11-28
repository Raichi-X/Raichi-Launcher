package in.raichi.client;

import com.mojang.blaze3d.platform.InputConstants;
import in.raichi.client.actionbar.ActionBarManager;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.creator.CreatorModeManager;
import in.raichi.client.hud.HudManager;
import in.raichi.client.integration.IntegrationManager;
import in.raichi.client.launcher.LauncherContract;
import in.raichi.client.layout.HudLayoutManager;
import in.raichi.client.light.LightOverlayManager;
import in.raichi.client.module.ModuleManager;
import in.raichi.client.network.ServerBridgeTransport;
import in.raichi.client.performance.PerformanceAdvisor;
import in.raichi.client.performance.PerformanceMonitor;
import in.raichi.client.platform.ClientPlatform;
import in.raichi.client.policy.ServerPolicyManager;
import in.raichi.client.smart.SmartClientManager;
import in.raichi.client.ui.HudEditorScreen;
import in.raichi.client.ui.RaichiScreen;
import in.raichi.client.ui.SafeClientMenuScreen;
import in.raichi.client.ui.StudioSectionScreen;
import in.raichi.client.waypoint.WaypointManager;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.resources.ResourceLocation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/** Main Fabric 1.21.11 Raichi Client entrypoint. */
public final class RaichiClient implements ClientModInitializer {
    private static boolean suppressVanillaCrosshair;
    public static boolean suppressVanillaCrosshair(){return suppressVanillaCrosshair;}
    private static final Logger LOGGER = LoggerFactory.getLogger("RaichiClient");
    public static final ClientConfig CONFIG = ClientConfig.load();
    public static final LauncherContract LAUNCHER = new LauncherContract();
    public static final ModuleManager MODULES = new ModuleManager();
    public static final PerformanceMonitor PERF = new PerformanceMonitor();
    public static final PerformanceAdvisor ADVISOR = new PerformanceAdvisor();
    public static final IntegrationManager INTEGRATIONS = new IntegrationManager();
    public static final ServerPolicyManager POLICY = new ServerPolicyManager();
    public static final ServerBridgeTransport SERVER_BRIDGE = new ServerBridgeTransport();
    public static final CreatorModeManager CREATOR = new CreatorModeManager();
    public static final HudManager HUD = new HudManager();
    public static final SmartClientManager SMART = new SmartClientManager();
    public static final ClientPlatform PLATFORM = new ClientPlatform();
    public static final HudLayoutManager LAYOUTS = new HudLayoutManager();
    public static final WaypointManager WAYPOINTS = new WaypointManager();
    public static final LightOverlayManager LIGHT = new LightOverlayManager();
    public static final ActionBarManager ACTION_BAR = new ActionBarManager();

    private static final in.raichi.client.hud.ClickCounter LEFT = new in.raichi.client.hud.ClickCounter(), RIGHT = new in.raichi.client.hud.ClickCounter();
    public static final in.raichi.client.hud.MotionTracker MOTION = new in.raichi.client.hud.MotionTracker();
    public static final Map<String, KeyMapping> MODULE_KEYBINDS = new LinkedHashMap<>();
    public static KeyMapping inventoryLockKey,recordingMarkerKey,emoteKey,waypointPickerKey;
    public static final Map<String,KeyMapping> CHAT_KEYBINDS=new LinkedHashMap<>();
    public static final Map<String, KeyMapping> TIMER_KEYBINDS = new LinkedHashMap<>();
    private static final Set<String> HELD_MODULES = new LinkedHashSet<>();
    private static final Map<String, Boolean> MODULE_KEY_DOWN = new LinkedHashMap<>();

    private static KeyMapping menuKey;
    private static KeyMapping hudEditorKey;
    private static KeyMapping zoomKey;
    private static boolean zooming;
    private static Double originalSensitivity;
    private static float zoomProgress;
    private static long lastZoomSampleNanos = System.nanoTime();
    private static long lastMenuToggleNanos;
    private static RaichiClient instance;
    private static boolean readinessLogged;
    private static boolean zoomDefaultReviewed;

    @Override
    public void onInitializeClient() {
        instance = this;
        LAUNCHER.apply(CONFIG);
        net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.AFTER_INIT.register((client, screen, scaledWidth, scaledHeight) -> {
            net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.afterRender(screen).register((shown,graphics,mx,my,delta)-> {
                try { in.raichi.client.ui.MenuPointer.render(client,shown,mx,my); }
                catch(Throwable error) { reportError("menu-pointer",error); }
            });
            if (screen instanceof net.minecraft.client.gui.screens.TitleScreen) markReady("title screen initialized");
        });
        INTEGRATIONS.refresh();
        PLATFORM.initialize();
        SERVER_BRIDGE.initialize();
        in.raichi.client.network.ServerTickTelemetry.initialize();
        in.raichi.client.tools.SelectionTools.initialize();
        net.fabricmc.fabric.api.resource.ResourceManagerHelper.get(net.minecraft.server.packs.PackType.CLIENT_RESOURCES).registerReloadListener(new net.fabricmc.fabric.api.resource.SimpleSynchronousResourceReloadListener(){
            @Override public ResourceLocation getFabricId(){return ResourceLocation.fromNamespaceAndPath("raichi-client","local-visual-cache");}
            @Override public void onResourceManagerReload(net.minecraft.server.packs.resources.ResourceManager manager){in.raichi.client.cosmetic.SkinVoxelLayer.clear();in.raichi.client.visual.SceneComposition.resourceReload();}
        });

        var category = KeyMapping.Category.register(ResourceLocation.fromNamespaceAndPath("raichi-client", "main"));
        in.raichi.client.debug.DebugControls.initialize(category);
        menuKey = KeyBindingHelper.registerKeyBinding(new KeyMapping(
            "key.raichi.menu", InputConstants.Type.KEYSYM, InputConstants.KEY_RSHIFT, category));
        hudEditorKey = KeyBindingHelper.registerKeyBinding(new KeyMapping(
            "key.raichi.hud_editor", InputConstants.Type.KEYSYM, InputConstants.KEY_GRAVE, category));
        zoomKey = KeyBindingHelper.registerKeyBinding(new KeyMapping(
            "key.raichi.zoom", InputConstants.Type.KEYSYM, InputConstants.KEY_C, category));

        for (var module : MODULES.all()) {
            if (module.id().equals("zoom")) continue; // Zoom owns C by default; still configurable in Controls.
            KeyMapping mapping = KeyBindingHelper.registerKeyBinding(new KeyMapping(
                "key.raichi.module." + module.id(), InputConstants.Type.KEYSYM, InputConstants.UNKNOWN.getValue(), category));
            MODULE_KEYBINDS.put(module.id(), mapping);
            MODULE_KEY_DOWN.put(module.id(), false);
        }

        for(int slot=1;slot<=16;slot++)TIMER_KEYBINDS.put("timer_slot_"+slot,KeyBindingHelper.registerKeyBinding(new KeyMapping("key.raichi.timer."+slot,InputConstants.Type.KEYSYM,InputConstants.UNKNOWN.getValue(),category)));

        recordingMarkerKey=KeyBindingHelper.registerKeyBinding(new KeyMapping("key.raichi.recording_marker",InputConstants.Type.KEYSYM,InputConstants.UNKNOWN.getValue(),category));
        emoteKey=KeyBindingHelper.registerKeyBinding(new KeyMapping("key.raichi.emote",InputConstants.Type.KEYSYM,InputConstants.UNKNOWN.getValue(),category));
        waypointPickerKey=KeyBindingHelper.registerKeyBinding(new KeyMapping("key.raichi.waypoint_picker",InputConstants.Type.KEYSYM,InputConstants.UNKNOWN.getValue(),category));
        inventoryLockKey=KeyBindingHelper.registerKeyBinding(new KeyMapping("key.raichi.inventory_lock",InputConstants.Type.KEYSYM,InputConstants.UNKNOWN.getValue(),category));
        for(int i=0;i<8;i++)CHAT_KEYBINDS.put("chat_template_"+i,KeyBindingHelper.registerKeyBinding(new KeyMapping("key.raichi.chat_template."+(i+1),InputConstants.Type.KEYSYM,InputConstants.UNKNOWN.getValue(),category)));
        net.fabricmc.fabric.api.client.rendering.v1.TooltipComponentCallback.EVENT.register(component->component instanceof in.raichi.client.tools.ContainerPreview preview?new in.raichi.client.tools.ContainerPreview.View(preview):null);
        HudElementRegistry.addLast(ResourceLocation.fromNamespaceAndPath("raichi-client", "hud"), this::renderHud);
        HudElementRegistry.replaceElement(VanillaHudElements.CROSSHAIR, original -> (graphics, tracker) -> {
            Minecraft mc = Minecraft.getInstance();
            if (!presentationEnabled("crosshair") || mc.options.hideGui || mc.player == null || mc.gameMode == null) {
                original.render(graphics, tracker);
                return;
            }
            boolean firstPerson = mc.options.getCameraType().isFirstPerson();
            String style = CONFIG.crosshairStyle == null ? "VANILLA" : CONFIG.crosshairStyle;
            String third = CONFIG.crosshairThirdPersonMode == null ? "HIDE" : CONFIG.crosshairThirdPersonMode;
            if (firstPerson) {
                if (style.equalsIgnoreCase("VANILLA")) {original.render(graphics, tracker);renderCustomCrosshair(graphics);}
                else {
                    // Preserve attack indicators and other mods hooked into the
                    // original crosshair pass. Suppress only its vanilla plus sprite.
                    suppressVanillaCrosshair=true;
                    try { original.render(graphics,tracker); }
                    finally { suppressVanillaCrosshair=false; }
                    renderCustomCrosshair(graphics);
                }
            } else {
                // Always execute the original pass: mods can add indicators here.
                // HIDE changes only Minecraft's plus sprite, never the whole element.
                suppressVanillaCrosshair = !third.equalsIgnoreCase("VANILLA");
                try { original.render(graphics, tracker); }
                finally { suppressVanillaCrosshair = false; }
                if (third.equalsIgnoreCase("CUSTOM")) renderCustomCrosshair(graphics);
            }
        });

        ClientTickEvents.END_CLIENT_TICK.register(this::tick);
        net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientLifecycleEvents.CLIENT_STOPPING.register(mc->{in.raichi.client.creator.PositionalAudio.close();in.raichi.client.visual.SceneComposition.release();in.raichi.client.cosmetic.SkinVoxelLayer.clear();in.raichi.client.creator.NativeMusic.stop();in.raichi.client.ui.MenuPointer.close(mc);in.raichi.client.tools.SurfaceMinimap.close();in.raichi.client.tools.LogCareManager.close();});
    }

    public static boolean effectiveEnabled(String id) {
        return (CONFIG.enabled(id) || HELD_MODULES.contains(id)) && POLICY.allowed(id);
    }

    /** Vanilla UI changes presentation only; bindings, tools and policies retain ownership. */
    public static boolean presentationEnabled(String id) { return !CONFIG.vanillaLook && effectiveEnabled(id); }

    private static void markReady(String stage) {
        if (!readinessLogged) { readinessLogged = true; LOGGER.info("RAICHI_GAME_READY: {}", stage); }
    }

    public static final in.raichi.client.hud.ClientHudTelemetry HUD_TELEMETRY=new in.raichi.client.hud.ClientHudTelemetry();

    private void tick(Minecraft mc) {
        safeServiceTick("launcher-profiles",()->in.raichi.client.launcher.ProfileSwitchBridge.tick(mc));
        safeServiceTick("voice-public-status",()->in.raichi.client.creator.VoiceBridge.tick(mc));
        safeServiceTick("hud-telemetry",()->HUD_TELEMETRY.tick(mc));
        safeServiceTick("client-timers",()->in.raichi.client.hud.ClientTimers.tick(mc));
        safeServiceTick("native-tab-input",()->in.raichi.client.hud.NativeTabInput.tick(mc));
        if (mc.player != null && mc.level != null) markReady("world initialized");
        safeServiceTick("zoom-default-conflict", () -> reviewZoomDefault(mc));
        // Right Shift and HUD Studio are handled before every optional subsystem.
        // A broken bridge/performance/server integration must never prevent the menu
        // from opening or crash the entire client tick.
        try {
            while (menuKey != null && menuKey.consumeClick()) if(mc.player!=null)openClientMenuSafe(mc);
            while (hudEditorKey != null && hudEditorKey.consumeClick()) if(mc.player!=null)toggleHudEditorSafe(mc);
        } catch (Throwable error) {
            reportError("menu-key-tick", error);
        }

        safeServiceTick("recording-integration",()->{
            in.raichi.client.creator.RecordingBridge.tick(mc);
            while(recordingMarkerKey.consumeClick())if(mc.player!=null&&mc.screen==null)mc.gui.setOverlayMessage(net.minecraft.network.chat.Component.literal(in.raichi.client.creator.RecordingBridge.marker(CONFIG.recordingMarkerName)),false);
            while(emoteKey.consumeClick())if(mc.player!=null&&mc.screen==null)mc.setScreen(new in.raichi.client.ui.EmoteWheelScreen());
            in.raichi.client.cosmetic.Cosmetics.tick(mc);
        });
        safeServiceTick("platform-tick", PLATFORM::tick);
        safeServiceTick("menu-pointer-tick", () -> in.raichi.client.ui.MenuPointer.tick(mc));
        safeServiceTick("smart-tick", () -> SMART.tick(mc));
        safeServiceTick("compact-debug-context",()->in.raichi.client.debug.CompactDebug.observeContext(mc));
        safeServiceTick("compact-debug-controls",()->in.raichi.client.debug.DebugControls.tick(mc));
        safeServiceTick("archived-log-care",()->in.raichi.client.tools.LogCareManager.tick(mc));
        safeServiceTick("connection-recovery",()->in.raichi.client.tools.RecoveryCoordinator.tick(mc));
        safeServiceTick("own-death-history",()->in.raichi.client.tools.DeathMemory.tick(mc));
        safeServiceTick("light-tick", () -> LIGHT.tick(mc));
        safeServiceTick("world-selection", () -> in.raichi.client.tools.SelectionTools.tick(mc));
        safeServiceTick("waypoint-picker", () -> { while(waypointPickerKey!=null&&waypointPickerKey.consumeClick())if(mc.player!=null&&mc.screen==null)mc.setScreen(new in.raichi.client.ui.WaypointPickerScreen(null)); });
        safeServiceTick("server-bridge-tick", () -> SERVER_BRIDGE.tick(safeServerKey()));
        safeServiceTick("module-keybind-tick", () -> handleModuleKeybinds(mc));
        safeServiceTick("surface-minimap",()->in.raichi.client.tools.SurfaceMinimap.tick(mc));
        safeServiceTick("camera-tools",()->in.raichi.client.tools.CameraTools.tick(mc));
        safeServiceTick("auto-perspective",()->in.raichi.client.training.AutoPerspective.tick(mc));
        safeServiceTick("movement-training",()->in.raichi.client.training.MovementTraining.tick(mc));
        safeServiceTick("native-music",in.raichi.client.creator.NativeMusic::tick);
        safeServiceTick("positional-audio-lifecycle",()->{if(mc.level==null||mc.player==null||!effectiveEnabled("positional_audio"))in.raichi.client.creator.PositionalAudio.close();});
        safeServiceTick("elytra-tools",()->in.raichi.client.tools.ElytraTools.tick(mc));
        safeServiceTick("attack-feedback",()->in.raichi.client.visual.AttackFeedback.tick(mc));
        safeServiceTick("scene-lifecycle",()->{if(mc.level==null||mc.screen!=null||!mc.isWindowActive()||!presentationEnabled("scene_color")&&!presentationEnabled("scene_motion"))in.raichi.client.visual.SceneComposition.release();});
        safeServiceTick("chat-tools",()->{
            in.raichi.client.tools.ChatTools.tick(mc);
            int slot=0;for(var key:CHAT_KEYBINDS.values()){
                while(key.consumeClick())if(mc.screen==null&&mc.player!=null&&effectiveEnabled("chat_tools")){
                    String text=in.raichi.client.tools.ChatTools.template(slot);
                    // Explicit user binding opens a prefilled composer. Enter remains
                    // Minecraft's send/command confirmation and signature path.
                    if(!text.isBlank())mc.setScreen(new net.minecraft.client.gui.screens.ChatScreen(text,false));
                }
                slot++;
            }
        });
        safeServiceTick("input-metrics-tick", () -> sampleInputMetrics(mc));
        safeServiceTick("zoom-tick", () -> handleZoom(mc));
        safeServiceTick("sprint-tick", () -> {
            if (effectiveEnabled("sprint") && CONFIG.toggleSprint && mc.player != null && mc.options.keyUp.isDown() && !mc.player.isCrouching())
                mc.player.setSprinting(true);
        });
    }

    private static void safeServiceTick(String scope, Runnable action) {
        try { action.run(); }
        catch (Throwable error) { reportError(scope, error); }
    }

    private static String safeServerKey() {
        try { return SMART.currentServerKey(); }
        catch (Throwable error) { reportError("server-key", error); return "unknown"; }
    }

    private void sampleInputMetrics(Minecraft mc) {
        if (mc.player == null) { MOTION.reset(); return; }
        MOTION.sample(mc.player, mc.player.getX(), mc.player.getY(), mc.player.getZ(), mc.isPaused(), mc.player.onGround(), mc.options.keyJump.isDown());
    }

    public static void recordMouseClick(int button) {
        Minecraft mc = Minecraft.getInstance();
        if (mc.player == null || mc.screen != null || !mc.mouseHandler.isMouseGrabbed()) return;
        if (button == 0) LEFT.press(System.nanoTime());
        else if (button == 1) RIGHT.press(System.nanoTime());
    }

    private void openClientMenuSafe(Minecraft mc) {
        long now = System.nanoTime();
        if (now - lastMenuToggleNanos < 120_000_000L) return; // key-repeat/debounce guard
        lastMenuToggleNanos = now;

        if (mc.screen instanceof RaichiScreen || mc.screen instanceof in.raichi.client.ui.StudioScreen || mc.screen instanceof SafeClientMenuScreen) {
            try { mc.screen.onClose(); }
            catch (Throwable closeError) {
                reportError("client-menu-close", closeError);
                try { mc.setScreen(null); } catch (Throwable ignored) { }
            }
            return;
        }

        var parent = mc.screen;
        try {
            mc.setScreen(new in.raichi.client.ui.StudioHubScreen(parent,"HUD"));
        } catch (Throwable error) {
            reportError("client-menu-open", error);
            try {
                mc.setScreen(new SafeClientMenuScreen(parent, error));
            } catch (Throwable fallbackError) {
                reportError("client-menu-fallback", fallbackError);
                try { mc.setScreen(parent); } catch (Throwable ignored) { }
            }
        }
    }

    public static Map<String,KeyMapping> clientKeyMappings(){
        var result=new LinkedHashMap<String,KeyMapping>();
        if(menuKey!=null)result.put("studio",menuKey);
        if(hudEditorKey!=null)result.put("editor",hudEditorKey);
        if(zoomKey!=null)result.put("zoom",zoomKey);
        result.putAll(in.raichi.client.debug.DebugControls.bindings());
        result.putAll(MODULE_KEYBINDS);result.putAll(TIMER_KEYBINDS);result.putAll(CHAT_KEYBINDS);if(inventoryLockKey!=null)result.put("inventory_lock",inventoryLockKey);result.put("recording_marker",recordingMarkerKey);result.put("emote",emoteKey);result.put("waypoint_picker",waypointPickerKey);return java.util.Collections.unmodifiableMap(result);
    }
    private void openHudEditorSafe(Minecraft mc) {
        Screen parent = mc.screen;
        try { mc.setScreen(new HudEditorScreen(parent)); LOGGER.info("RAICHI_STUDIO_OPEN: layout"); }
        catch (Throwable error) {
            reportError("hud-editor-open", error);
            try { mc.setScreen(new SafeClientMenuScreen(parent, error)); }
            catch (Throwable fallbackError) {
                reportError("hud-editor-fallback", fallbackError);
                try { mc.setScreen(parent); } catch (Throwable ignored) { }
            }
        }
    }

    private void toggleHudEditorSafe(Minecraft mc) {
        long now = System.nanoTime();
        if (now - lastMenuToggleNanos < 120_000_000L) return;
        lastMenuToggleNanos = now;
        if (mc.screen instanceof in.raichi.client.ui.StudioScreen editor) {
            LOGGER.info("RAICHI_STUDIO_CLOSE: shortcut");
            try { editor.onClose(); }
            catch (Throwable error) {
                reportError("hud-editor-close", error);
                try { mc.setScreen(null); } catch (Throwable ignored) { }
            }
            return;
        }
        openHudEditorSafe(mc);
    }

    public static void reportError(String scope, Throwable error) {
        LOGGER.error("Raichi Client {} failed", scope, error);
        try { SMART.writeSession(scope + "-failed:" + error.getClass().getSimpleName()); } catch (Throwable ignored) { }
    }

    private void handleModuleKeybinds(Minecraft mc) {
        // Settings, chat and mod screens own keyboard input. Release held actions.
        if (mc.screen != null) {
            HELD_MODULES.clear();
            MODULE_KEYBINDS.forEach((id, key) -> MODULE_KEY_DOWN.put(id, key.isDown()));
            return;
        }
        for (Map.Entry<String, KeyMapping> entry : MODULE_KEYBINDS.entrySet()) {
            String id = entry.getKey();
            KeyMapping key = entry.getValue();
            String mode = CONFIG.keyModes.getOrDefault(id, "TOGGLE").toUpperCase();
            boolean down = key.isDown();
            boolean previous = MODULE_KEY_DOWN.getOrDefault(id, false);

            if (mode.equals("HOLD")) {
                if (down) HELD_MODULES.add(id); else HELD_MODULES.remove(id);
            } else if (down && !previous) {
                if (mode.equals("PRESS")) handlePressAction(id, mc);
                else CONFIG.setEnabled(id, !CONFIG.enabled(id));
            }
            MODULE_KEY_DOWN.put(id, down);
        }
    }

    private void handlePressAction(String id, Minecraft mc) {
        switch (id) {
            case "waypoints" -> WAYPOINTS.next(mc);
            case "creator_status" -> { CONFIG.cleanCapture = !CONFIG.cleanCapture; CONFIG.save(); }
            default -> CONFIG.setEnabled(id, !CONFIG.enabled(id));
        }
        CONFIG.touchModule(id);
        SMART.writeSession("module-key:" + id);
    }

    private void handleZoom(Minecraft mc) {
        boolean want = zoomRequested(mc);
        if (want && !zooming) {
            originalSensitivity = mc.options.sensitivity().get();
            zooming = true;
            if (CONFIG.zoomSensitivity && originalSensitivity != null) {
                mc.options.sensitivity().set(Math.max(0.01,
                    originalSensitivity / Math.sqrt(Math.max(1.0, CONFIG.zoomFactor))));
            }
        } else if (!want && zooming) {
            // Sensitivity must return immediately on key-up. Visual easing continues
            // independently in zoomProgress(), so the camera never feels "stuck".
            if (originalSensitivity != null) mc.options.sensitivity().set(originalSensitivity);
            originalSensitivity = null;
            zooming = false;
        }
    }

    private static boolean zoomRequested(Minecraft mc) {
        return zoomKey != null && effectiveEnabled("zoom") && zoomKey.isDown()
            && mc != null && mc.player != null && !CONFIG.cleanCapture;
    }

    private static void reviewZoomDefault(Minecraft mc) {
        if (zoomDefaultReviewed || CONFIG.zoomDefaultConflictReviewed || mc.options == null || zoomKey == null) return;
        zoomDefaultReviewed = true;
        CONFIG.zoomDefaultConflictReviewed = true;
        var bound = KeyBindingHelper.getBoundKeyOf(zoomKey);
        if (!bound.getName().equals("key.keyboard.c")) { CONFIG.save(); return; }
        boolean used = java.util.Arrays.stream(mc.options.keyMappings).anyMatch(key -> key != zoomKey && KeyBindingHelper.getBoundKeyOf(key).equals(bound));
        if (!used) { CONFIG.save(); return; }
        var candidate = InputConstants.UNKNOWN;
        for (int code : new int[]{InputConstants.KEY_V, InputConstants.KEY_Z}) {
            var key = InputConstants.Type.KEYSYM.getOrCreate(code);
            if (java.util.Arrays.stream(mc.options.keyMappings).noneMatch(mapping -> mapping != zoomKey && KeyBindingHelper.getBoundKeyOf(mapping).equals(key))) { candidate=key; break; }
        }
        zoomKey.setKey(candidate);
        KeyMapping.resetMapping();
        mc.options.save();
        CONFIG.save();
        LOGGER.info("Raichi default Zoom conflicted with an existing control; only Zoom was rebound to {}",candidate.getName());
    }

    /** Frame-time interpolation avoids the old 20-TPS stair-step zoom animation. */
    public static float zoomProgress() {
        Minecraft mc = Minecraft.getInstance();
        boolean want = zoomRequested(mc);
        float target = want ? 1.0f : 0.0f;
        long now = System.nanoTime();
        double dt = Math.max(0.0, Math.min(0.10, (now - lastZoomSampleNanos) / 1_000_000_000.0));
        lastZoomSampleNanos = now;

        if (!CONFIG.smoothZoom || CONFIG.reducedMotion) {
            zoomProgress = target;
        } else {
            double rate = want ? 15.0 : 18.0;
            float alpha = (float) (1.0 - Math.exp(-rate * dt));
            zoomProgress += (target - zoomProgress) * alpha;
            if (Math.abs(target - zoomProgress) < 0.001f) zoomProgress = target;
        }
        return zoomProgress;
    }
    public static double zoomFactor() { return Math.max(1.0, CONFIG.zoomFactor); }

    public static int leftCps() { return LEFT.count(System.nanoTime()); }
    public static int rightCps() { return RIGHT.count(System.nanoTime()); }

    private void renderHud(GuiGraphics graphics, net.minecraft.client.DeltaTracker tracker) {
        var mc = Minecraft.getInstance();
        if (!mc.options.hideGui && !(mc.screen instanceof in.raichi.client.ui.StudioScreen) && !(mc.screen instanceof in.raichi.client.ui.HudLayoutPresetScreen) && !(mc.screen instanceof RaichiScreen)) {
            long started=System.nanoTime();
            try { in.raichi.client.visual.DamageTint.render(graphics); HUD.render(graphics,false); }
            finally { if(mc.isWindowActive()&&!mc.isPaused()&&mc.screen==null)PERF.recordHudNanos(System.nanoTime()-started); }
        }
    }

    public static boolean matchesHudStudioKey(net.minecraft.client.input.KeyEvent event) {
        return (menuKey != null && menuKey.matches(event)) || (hudEditorKey != null && hudEditorKey.matches(event));
    }

    public static boolean canHandleStudioShortcut(net.minecraft.client.input.KeyEvent event) {
        var mc = Minecraft.getInstance();
        if (instance == null || mc.player == null || !matchesHudStudioKey(event)) return false;
        if (mc.screen != null && !(mc.screen instanceof in.raichi.client.ui.StudioScreen) && !(mc.screen instanceof RaichiScreen)
            && !(mc.screen instanceof in.raichi.client.ui.InstalledModsScreen)
            && !(mc.screen instanceof net.minecraft.client.gui.screens.PauseScreen)
            && !(mc.screen instanceof SafeClientMenuScreen)) return false;
        return true;
    }

    public static boolean handleStudioShortcut(net.minecraft.client.input.KeyEvent event) {
        if (!canHandleStudioShortcut(event)) return false;
        // Fabric can queue the same mapping before our keyboard injection runs.
        // Consume only our two mappings so the next client tick cannot toggle twice.
        while (menuKey != null && menuKey.consumeClick()) { }
        while (hudEditorKey != null && hudEditorKey.consumeClick()) { }
        try {
            if(menuKey!=null&&menuKey.matches(event))instance.openClientMenuSafe(Minecraft.getInstance());
            else instance.toggleHudEditorSafe(Minecraft.getInstance());
        }
        catch (Throwable error) { reportError("studio-shortcut", error); }
        return true;
    }

    private static void renderCustomCrosshair(GuiGraphics g) {
        in.raichi.client.ui.CrosshairRenderer.drawGame(g,g.guiWidth()/2,g.guiHeight()/2);
    }

    private static void drawCross(GuiGraphics g, int cx, int cy, int size, int gap, int thickness, int color, boolean outline) {
        int low = thickness / 2;
        int high = thickness - low;
        if (outline) {
            int o = 0xCC000000;
            g.fill(cx-gap-size-1, cy-low-1, cx-gap+1, cy+high+1, o);
            g.fill(cx+gap-1, cy-low-1, cx+gap+size+1, cy+high+1, o);
            g.fill(cx-low-1, cy-gap-size-1, cx+high+1, cy-gap+1, o);
            g.fill(cx-low-1, cy+gap-1, cx+high+1, cy+gap+size+1, o);
        }
        g.fill(cx-gap-size, cy-low, cx-gap, cy+high, color);
        g.fill(cx+gap, cy-low, cx+gap+size, cy+high, color);
        g.fill(cx-low, cy-gap-size, cx+high, cy-gap, color);
        g.fill(cx-low, cy+gap, cx+high, cy+gap+size, color);
    }

    private static int applyOpacity(int argb, double opacity) {
        int a = (int) Math.round(255 * Math.max(0.0, Math.min(1.0, opacity)));
        return (a << 24) | (argb & 0x00FFFFFF);
    }
}
