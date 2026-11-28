package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.options.controls.KeyBindsScreen;
import net.minecraft.network.chat.Component;

/** Generic module settings plus live preview and routes to specialized editors. */
public class ModuleSettingsScreen extends ScrollableClientScreen {
    protected final Screen parent;
    protected final String moduleId;

    public static Screen forModule(Screen parent, String id) {
        return switch (id) {
            case "native_music","positional_audio" -> new StudioSectionScreen(parent,"NativeMusic");
            case "native_theme" -> new StudioSectionScreen(parent,"NativeSurface");
            case "elytra_tools" -> new StudioSectionScreen(parent,"Elytra");
            case "native_hotbar","flat_items","shiny_potions","enchantment_labels" -> new StudioSectionScreen(parent,"ItemPresentation");
            case "skin_layers" -> new StudioSectionScreen(parent,"SkinLayers");
            case "damage_feedback","kill_sound" -> new StudioSectionScreen(parent,"AttackFeedback");
            case "scene_color","scene_motion" -> new StudioSectionScreen(parent,"Scene");
            case "hurt_color" -> new StudioSectionScreen(parent,"HurtColor");
            case "item_age","loot_markers" -> new StudioSectionScreen(parent,"VisibleItems");
            case "movement_training" -> new StudioSectionScreen(parent,"Training");
            case "auto_perspective" -> new StudioSectionScreen(parent,"AutoPerspective");
            case "log_care" -> new StudioSectionScreen(parent,"LogCare");
            case "idle_hud" -> new StudioSectionScreen(parent,"IdleHud");
            case "toast_controls" -> new StudioSectionScreen(parent,"Notifications");
            case "compact_debug" -> new StudioSectionScreen(parent,"Debug");
            case "auto_reconnect" -> new StudioSectionScreen(parent,"Connection");
            case "death_info" -> new StudioSectionScreen(parent,"Deaths");
            case "coordinates", "x_coordinate", "y_coordinate", "z_coordinate" -> new StudioSectionScreen(parent,"Coordinates",id);
            case "walking" -> new StudioSectionScreen(parent,"Movement",id);
            case "keystrokes", "cps", "cps_left", "cps_right" -> new StudioSectionScreen(parent,"Input",id);
            case "stopwatch" -> new StudioTimersScreen(parent);
            case "crosshair" -> new CrosshairStudioScreen(parent);
            case "inventory" -> new StudioSectionScreen(parent,"Module",id);
            case "action_bar" -> new StudioSectionScreen(parent,"Module",id);
            case "waypoints" -> new StudioSectionScreen(parent,"Module",id);
            case "light_overlay" -> new StudioSectionScreen(parent,"Module",id);
            case "replay_status" -> new StudioSectionScreen(parent,"Recording");
            case "voice_status" -> new StudioSectionScreen(parent,"Voice");
            case "cosmetics" -> new StudioSectionScreen(parent,"Cosmetics");
            case "block_outline", "chunk_borders", "item_physics" -> new StudioSectionScreen(parent,StudioNavigation.modulePage(id));
            case "performance", "memory" -> new StudioSectionScreen(parent,"Module",id);
            default -> new StudioSectionScreen(parent,StudioNavigation.modulePage(id),id);
        };
    }

    public ModuleSettingsScreen(Screen parent, String moduleId) {
        super(Component.literal("Raichi Module Settings"));
        this.parent = parent;
        this.moduleId = moduleId;
    }

    @Override
    protected void init() {
        int w = Math.min(270, width - 40), x = width / 2 - w / 2, y = 52;
        var placement = RaichiClient.CONFIG.placement(moduleId);

        addRenderableWidget(RaichiButton.create(enabledText(), b -> {
            RaichiClient.CONFIG.setEnabled(moduleId, !RaichiClient.CONFIG.enabled(moduleId));
            b.setMessage(enabledText());
        }).bounds(x, y, w, 22).build()); y += 28;

        addRenderableWidget(RaichiButton.create(favoriteText(), b -> {
            RaichiClient.CONFIG.toggleFavorite(moduleId);
            b.setMessage(favoriteText());
        }).bounds(x, y, w, 22).build()); y += 28;

        if (!"zoom".equals(moduleId)) {
            addRenderableWidget(RaichiButton.create(keyModeText(), b -> {
                String current = RaichiClient.CONFIG.keyModes.getOrDefault(moduleId, "TOGGLE");
                String next = current.equalsIgnoreCase("TOGGLE") ? "HOLD" : current.equalsIgnoreCase("HOLD") ? "PRESS" : "TOGGLE";
                RaichiClient.CONFIG.keyModes.put(moduleId, next);
                RaichiClient.CONFIG.save();
                b.setMessage(keyModeText());
            }).bounds(x, y, w, 22).build()); y += 28;
        }

        addRenderableWidget(RaichiButton.create(Component.literal("Set key in Minecraft Controls"), b -> minecraft.setScreen(new KeyBindsScreen(this, minecraft.options)))
            .bounds(x, y, w, 22).build()); y += 28;

        if (isHudModule()) {
            addRenderableWidget(RaichiButton.create(backgroundText(), b -> {
                placement.background = !placement.background; save(); b.setMessage(backgroundText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(shadowText(), b -> {
                placement.shadow = !placement.shadow; save(); b.setMessage(shadowText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(boldText(), b -> {
                placement.bold = !placement.bold; save(); b.setMessage(boldText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(scaleText(), b -> {
                placement.scale += 0.1;
                if (placement.scale > 1.6) placement.scale = 0.7;
                placement.scale = Math.round(placement.scale * 10.0) / 10.0;
                save(); b.setMessage(scaleText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(opacityText(), b -> {
                placement.opacity += 0.1;
                if (placement.opacity > 1.01) placement.opacity = 0.5;
                placement.opacity = Math.round(placement.opacity * 10.0) / 10.0;
                save(); b.setMessage(opacityText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(paddingText(), b -> {
                placement.padding += 1;
                if (placement.padding > 8) placement.padding = 2;
                save(); b.setMessage(paddingText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(spacingText(), b -> {
                placement.lineSpacing += 1;
                if (placement.lineSpacing > 4) placement.lineSpacing = 0;
                save(); b.setMessage(spacingText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(anchorText(), b -> {
                placement.anchor = nextAnchor(placement.anchor); save(); b.setMessage(anchorText());
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(Component.literal("Open in HUD Studio"), b -> minecraft.setScreen(new HudEditorScreen(parent, moduleId)))
                .bounds(x, y, w, 22).build()); y += 28;
        }

        if ("zoom".equals(moduleId)) {
            addRenderableWidget(RaichiButton.create(Component.literal("Zoom factor: " + String.format("%.0fx", RaichiClient.CONFIG.zoomFactor)), b -> {
                RaichiClient.CONFIG.zoomFactor++;
                if (RaichiClient.CONFIG.zoomFactor > 8) RaichiClient.CONFIG.zoomFactor = 2;
                save(); b.setMessage(Component.literal("Zoom factor: " + String.format("%.0fx", RaichiClient.CONFIG.zoomFactor)));
            }).bounds(x, y, w, 22).build()); y += 28;
            addRenderableWidget(RaichiButton.create(Component.literal("Smooth zoom: " + onOff(RaichiClient.CONFIG.smoothZoom)), b -> {
                RaichiClient.CONFIG.smoothZoom = !RaichiClient.CONFIG.smoothZoom;
                save(); b.setMessage(Component.literal("Smooth zoom: " + onOff(RaichiClient.CONFIG.smoothZoom)));
            }).bounds(x, y, w, 22).build()); y += 28;
        }

        if ("sprint".equals(moduleId)) {
            addRenderableWidget(RaichiButton.create(Component.literal("Toggle sprint: " + onOff(RaichiClient.CONFIG.toggleSprint)), b -> {
                RaichiClient.CONFIG.toggleSprint = !RaichiClient.CONFIG.toggleSprint;
                save(); b.setMessage(Component.literal("Toggle sprint: " + onOff(RaichiClient.CONFIG.toggleSprint)));
            }).bounds(x, y, w, 22).build()); y += 28;
        }

        addRenderableWidget(RaichiButton.create(Component.literal("Reset HUD placement"), b -> {
            RaichiClient.CONFIG.resetWidget(moduleId);
            rebuildWidgets();
        }).bounds(x, y + 4, w, 22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Done"), b -> onClose()).bounds(x, y + 32, w, 22).build());
    }

    private boolean isHudModule() { return RaichiClient.HUD.widget(moduleId) != null; }
    private Component enabledText() { return Component.literal("Enabled: " + onOff(RaichiClient.CONFIG.enabled(moduleId))); }
    private Component favoriteText() { return Component.literal((RaichiClient.CONFIG.favorite(moduleId) ? "★ " : "☆ ") + "Favorite"); }
    private Component backgroundText() { return Component.literal("Background: " + onOff(RaichiClient.CONFIG.placement(moduleId).background)); }
    private Component shadowText() { return Component.literal("Text shadow: " + onOff(RaichiClient.CONFIG.placement(moduleId).shadow)); }
    private Component boldText() { return Component.literal("Font weight: " + (RaichiClient.CONFIG.placement(moduleId).bold ? "BOLD" : "REGULAR")); }
    private Component scaleText() { return Component.literal("HUD size: " + String.format("%.1fx", RaichiClient.CONFIG.placement(moduleId).scale)); }
    private Component opacityText() { return Component.literal("Background opacity: " + (int)Math.round(RaichiClient.CONFIG.placement(moduleId).opacity * 100) + "%"); }
    private Component paddingText() { return Component.literal("Box padding: " + RaichiClient.CONFIG.placement(moduleId).padding); }
    private Component spacingText() { return Component.literal("Line spacing: " + RaichiClient.CONFIG.placement(moduleId).lineSpacing); }
    private Component anchorText() { return Component.literal("Anchor: " + pretty(RaichiClient.CONFIG.placement(moduleId).anchor)); }
    private Component keyModeText() { return Component.literal("Key mode: " + RaichiClient.CONFIG.keyModes.getOrDefault(moduleId, "TOGGLE")); }
    private static String onOff(boolean value) { return value ? "ON" : "OFF"; }

    private static String nextAnchor(String current) {
        String[] values = {"TOP_LEFT", "TOP_CENTER", "TOP_RIGHT", "BOTTOM_RIGHT", "BOTTOM_CENTER", "BOTTOM_LEFT"};
        String normalized = current == null ? "TOP_LEFT" : current;
        for (int i = 0; i < values.length; i++) if (values[i].equals(normalized)) return values[(i + 1) % values.length];
        return "TOP_LEFT";
    }

    private static String pretty(String value) { return value == null ? "Top left" : value.toLowerCase().replace('_', ' '); }
    private void save() {
        try { RaichiClient.CONFIG.save(); RaichiClient.CONFIG.touchModule(moduleId); }
        catch (Throwable error) { RaichiClient.reportError("module-settings-save", error); }
        try { RaichiClient.SMART.writeSession("module-settings:" + moduleId); }
        catch (Throwable error) { RaichiClient.reportError("module-settings-telemetry", error); }
    }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        SafeScreenRender.background(g, width, height);
        var module = RaichiClient.MODULES.get(moduleId);
        String title = module == null ? moduleId : module.name();
        StudioText.center(g, font, title.toUpperCase(), width / 2, 18, 0xFFFFFFFF);
        if (module != null) StudioText.center(g, font, module.description(), width / 2, 32, 0xFFAAAFC0);
        if (isHudModule()) {
            int boxW = Math.min(360, width - 36);
            RaichiClient.HUD.renderPreview(g, moduleId, width / 2 - boxW / 2, Math.max(52, height - 88), boxW, 62);
        }
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override public void onClose() { minecraft.setScreen(parent); }
}
