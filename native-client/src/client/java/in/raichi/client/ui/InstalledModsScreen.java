package in.raichi.client.ui;

import in.raichi.client.compat.ModMenuBridge;
import net.fabricmc.loader.api.FabricLoader;
import net.fabricmc.loader.api.metadata.ModMetadata;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** An index and handoff, never a replacement for another mod's controls. */
public final class InstalledModsScreen extends Screen {
    private final Screen parent;
    private final List<ModMetadata> mods;
    private final List<RaichiButton> rows = new ArrayList<>();
    private List<ModMetadata> filtered;
    private StudioEditBox search;
    private RaichiButton previous, next;
    private int page, pageSize, left, panelWidth;

    public InstalledModsScreen(Screen parent) {
        super(Component.literal("Installed Mods"));
        this.parent = parent;
        mods = FabricLoader.getInstance().getAllMods().stream()
            .map(container -> container.getMetadata())
            .sorted(Comparator.comparing(ModMetadata::getName, String.CASE_INSENSITIVE_ORDER))
            .toList();
        filtered = mods;
    }
    @Override protected void init() {
        rows.clear();
        panelWidth = Math.max(180, Math.min(740, width - 24));
        left = (width - panelWidth) / 2;
        pageSize = Math.max(1, (height - 153) / 33);
        addRenderableWidget(RaichiButton.create(Component.literal("Done"), b -> onClose())
            .bounds(width - 60, 8, 48, 20).build());
        var open = RaichiButton.create(Component.literal("Open Mod Menu"), b -> ModMenuBridge.open(this))
            .bounds(left, 41, Math.min(145, panelWidth), 24).build();
        open.active = ModMenuBridge.available();
        addRenderableWidget(open);
        search = new StudioEditBox(font, left, 74, panelWidth, 24, Component.literal("Search installed mods"));
        search.setHint(StudioText.component("Search by name, ID or version…", false));
        search.setResponder(query -> {
            String needle = query.toLowerCase(Locale.ROOT).strip();
            filtered = mods.stream().filter(mod -> (mod.getName()+" "+mod.getId()+" "+mod.getVersion().getFriendlyString())
                .toLowerCase(Locale.ROOT).contains(needle)).toList();
            page = 0; refreshRows();
        });
        addRenderableWidget(search);
        previous = addRenderableWidget(RaichiButton.create(Component.literal("Previous"), b -> { page--; refreshRows(); })
            .bounds(left, height - 31, 80, 23).build());
        next = addRenderableWidget(RaichiButton.create(Component.literal("Next"), b -> { page++; refreshRows(); })
            .bounds(left + panelWidth - 80, height - 31, 80, 23).build());
        refreshRows();
    }
    private void refreshRows() {
        for (var row : rows) removeWidget(row);
        rows.clear();
        int pages = Math.max(1, (filtered.size() + pageSize - 1) / pageSize);
        page = Math.max(0, Math.min(pages - 1, page));
        if (previous != null) previous.active = page > 0;
        if (next != null) next.active = page + 1 < pages;
        for (int i = page * pageSize; i < Math.min(filtered.size(), (page + 1) * pageSize); i++) {
            var mod = filtered.get(i);
            var row = RaichiButton.create(Component.literal(mod.getName() + "  ·  " + mod.getVersion().getFriendlyString()),
                b -> minecraft.setScreen(new ModInfoScreen(this, mod)))
                .bounds(left, 108 + (i - page * pageSize) * 33, panelWidth, 27).build();
            rows.add(row); addRenderableWidget(row);
        }
    }
    @Override public void render(GuiGraphics g, int mx, int my, float dt) {
        g.fill(0, 0, width, height, StudioTheme.BACKDROP);
        StudioText.draw(g, font, "Installed Mods", left, 13, StudioTheme.TEXT, true);
        if (panelWidth > 320)
            StudioText.draw(g, font, "Original settings & interfaces", left + 157, 50, StudioTheme.MUTED, false);
        if (filtered.isEmpty()) StudioText.center(g, font, "No matching mods", width / 2, 123, StudioTheme.MUTED);
        int pages = Math.max(1, (filtered.size() + pageSize - 1) / pageSize);
        StudioText.center(g, font, (page + 1) + " / " + pages + "  ·  " + filtered.size() + " loaded", width / 2, height - 24, StudioTheme.MUTED);
        SafeScreenRender.widgets(this, g, mx, my, dt);
    }
    @Override public boolean mouseScrolled(double x, double y, double horizontal, double vertical) {
        if (vertical != 0 && y >= 108 && y < height - 35) {
            page += vertical > 0 ? -1 : 1; refreshRows(); return true;
        }
        return super.mouseScrolled(x, y, horizontal, vertical);
    }
    @Override public void onClose() { minecraft.setScreen(parent); }
}
