package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.layout.HudLayoutManager;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** Built-in presets plus player-named layouts with local JSON import/export. */
public final class HudLayoutPresetScreen extends ScrollableClientScreen {
    private final Screen parent;
    private final boolean saveMode;
    private String status = "";
    private EditBox layoutName;

    public HudLayoutPresetScreen(Screen parent) { this(parent, false); }
    public HudLayoutPresetScreen(Screen parent, boolean saveMode) {
        super(Component.literal("Raichi HUD Layouts"));
        this.parent = parent;
        this.saveMode = saveMode;
    }

    @Override
    protected void init() {
        int contentW = Math.min(700, width - 32);
        int leftX = width / 2 - contentW / 2;
        int gap = 14;
        int colW = (contentW - gap) / 2;
        int rightX = leftX + colW + gap;
        gInitNameField(rightX + 4, 65, Math.max(40, colW - 102));

        addRenderableWidget(RaichiButton.create(Component.literal("SAVE CURRENT"), b -> {
            String name = layoutName.getValue().trim();
            if (name.isBlank()) { status = "Enter a layout name first"; return; }
            RaichiClient.CONFIG.saveHudLayout(name);
            status = "Saved “" + name + "”";
            rebuildWidgets();
        }).bounds(rightX + colW - 90, 65, 90, 20).build());

        addRenderableWidget(RaichiButton.create(Component.literal("IMPORT JSON FROM HUD LAYOUTS FOLDER"), b -> {
            try {
                int count = RaichiClient.CONFIG.importHudLayouts();
                status = count + (count == 1 ? " layout imported" : " layouts imported");
                rebuildWidgets();
            } catch (Exception error) { status = "Could not import layouts"; }
        }).bounds(rightX + 4, 91, colW - 8, 20).build());

        int y = 76;
        for (String layout : HudLayoutManager.layouts()) {
            final String name = layout;
            addRenderableWidget(RaichiButton.create(Component.literal(layout), b -> {
                RaichiClient.LAYOUTS.apply(RaichiClient.CONFIG, name);
                RaichiClient.SMART.writeSession("hud-layout:" + name.toLowerCase());
                status = name + " layout applied";
            }).bounds(leftX + 4, y, colW - 8, 23).build());
            y += 28;
        }

        int savedY = 121;
        List<String> savedNames = new ArrayList<>(RaichiClient.CONFIG.savedHudLayouts.keySet());
        savedNames.sort(String.CASE_INSENSITIVE_ORDER);
        int rows = savedNames.size();
        for (int i = 0; i < Math.min(rows, savedNames.size()); i++) {
            final String name = savedNames.get(i);
            int rowY = savedY + i * 25;
            addRenderableWidget(RaichiButton.create(Component.literal(name), b -> {
                if (RaichiClient.CONFIG.applyHudLayout(name)) status = "Applied “" + name + "”";
                else status = "That saved layout is unavailable";
            }).bounds(rightX + 4, rowY, Math.max(40, colW - 142), 21).build());
            addRenderableWidget(RaichiButton.create(Component.literal("EXPORT"), b -> {
                try {
                    Path path = RaichiClient.CONFIG.exportHudLayout(name);
                    status = path == null ? "Layout unavailable" : "Exported to config/hud-layouts";
                } catch (Exception error) { status = "Could not export layout"; }
            }).bounds(rightX + colW - 132, rowY, 58, 21).build());
            addRenderableWidget(RaichiButton.create(Component.literal("×"), b -> {
                RaichiClient.CONFIG.deleteHudLayout(name);
                status = "Deleted “" + name + "”";
                rebuildWidgets();
            }).bounds(rightX + colW - 69, rowY, 24, 21).build());
        }

        int bottomY = height - 48;
        addRenderableWidget(RaichiButton.create(Component.literal("OPEN HUD STUDIO"), b -> minecraft.setScreen(new HudEditorScreen(this)))
            .bounds(leftX + 4, bottomY, colW - 8, 22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("DONE"), b -> onClose())
            .bounds(rightX + 4, bottomY, colW - 8, 22).build());
    }

    private void gInitNameField(int x, int y, int w) {
        layoutName = new StudioEditBox(font, x, y, w, 20, Component.literal("Layout name"));
        layoutName.setMaxLength(32);
        layoutName.setHint(Component.literal("Name this layout"));
        layoutName.setFocused(saveMode);
        addRenderableWidget(layoutName);
    }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        SafeScreenRender.background(g, width, height);
        int contentW = Math.min(700, width - 32);
        int leftX = width / 2 - contentW / 2;
        int gap = 14;
        int colW = (contentW - gap) / 2;
        int rightX = leftX + colW + gap;
        StudioText.center(g, font, "HUD LAYOUTS", width / 2, 18, 0xFFFFFFFF);
        StudioText.center(g, font, "Presets, named layouts and portable JSON files", width / 2, 33, 0xFFB6A7FF);
        g.fill(leftX, 54, leftX + colW, height - 55, 0x88111722);
        g.fill(rightX, 54, rightX + colW, height - 55, 0x88111722);
        g.submitOutline(leftX, 54, colW, height - 109, 0x55434B5B);
        g.submitOutline(rightX, 54, colW, height - 109, 0x55434B5B);
        StudioText.draw(g, font, "BUILT-IN PRESETS", leftX + 8, 55, 0xFFBBAEFF, true);
        StudioText.draw(g, font, "YOUR LAYOUTS", rightX + 8, 55, 0xFFBBAEFF, true);
        if (RaichiClient.CONFIG.savedHudLayouts.isEmpty())
            StudioText.draw(g, font, "Save a layout above to keep it here.", rightX + 8, 119, 0xFF9099A9, false);
        if (!status.isBlank()) StudioText.center(g, font, status, width / 2, 43, 0xFFB9C0CE);
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override public void onClose() { minecraft.setScreen(parent); }
}
