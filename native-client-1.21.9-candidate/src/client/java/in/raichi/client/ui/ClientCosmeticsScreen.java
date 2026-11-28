package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Original Raichi cosmetic locker surfaced from the launcher's signed entitlement loadout. */
public final class ClientCosmeticsScreen extends Screen {
    private final Screen parent;
    private final List<CosmeticCard> catalog = new ArrayList<>();
    private int selected, listScroll;

    private record CosmeticCard(String id, String name, String category, String rarity, String mark) { }

    public ClientCosmeticsScreen(Screen parent) {
        super(Component.literal("Raichi Cosmetic Locker"));
        this.parent = parent;
        catalog.add(new CosmeticCard("cosmetic-midnight-cape", "Midnight Cape", "CAPE", "EPIC", "C"));
        catalog.add(new CosmeticCard("cosmetic-void-wings", "Void Wings", "WINGS", "LEGENDARY", "W"));
        catalog.add(new CosmeticCard("cosmetic-raichi-crown", "Raichi Crown", "HEADWEAR", "RARE", "R"));
        catalog.add(new CosmeticCard("cosmetic-purple-aura", "Purple Aura", "AURA", "EPIC", "A"));
        catalog.add(new CosmeticCard("cosmetic-cyber-halo", "Cyber Halo", "HEADWEAR", "EPIC", "H"));
        catalog.add(new CosmeticCard("cosmetic-raichi-companion", "Raichi Wisp", "COMPANION", "RARE", "P"));
        catalog.add(new CosmeticCard("cosmetic-nebula-backpack", "Nebula Pack", "BACK ITEM", "EPIC", "B"));
        catalog.add(new CosmeticCard("cosmetic-flux-emote", "Flux Emote", "EMOTE", "STANDARD", "E"));
        catalog.add(new CosmeticCard("cosmetic-void-blade", "Void Blade", "BACK ITEM", "LEGENDARY", "V"));
        catalog.add(new CosmeticCard("cosmetic-season-one-trail", "Season One Trail", "TRAIL", "SEASONAL", "T"));
    }

    @Override
    protected void init() {
        int panelW = Math.min(900, Math.max(280, width - 34));
        int panelH = Math.min(590, Math.max(180, height - 28));
        int x = width / 2 - panelW / 2, y = height / 2 - panelH / 2;
        addRenderableWidget(RaichiButton.create(Component.literal("BACK"), b -> onClose())
            .bounds(x + panelW - 76, y + 12, 62, 20).build());
    }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        g.fill(0, 0, width, height, StudioTheme.BACKDROP);
        int w = Math.min(900, Math.max(280, width - 34));
        int h = Math.min(590, Math.max(180, height - 28));
        int x = width / 2 - w / 2, y = height / 2 - h / 2;
        g.fill(x, y, x + w, y + h, StudioTheme.PANEL);
        g.submitOutline(x, y, w, h, 0x553D4656);
        g.fill(x, y, x + 3, y + h, StudioTheme.ACCENT);

        StudioText.draw(g, font, "COSMETIC LOCKER", x + 20, y + 18, 0xFFFFFFFF, true);
        StudioText.draw(g, font, "Launcher-signed ownership • profile-aware loadout • original Raichi catalog", x + 20, y + 34, 0xFF8992A2, false);

        int listX = x + 20, listY = y + 62, listW = Math.min(430, w / 2 - 30), rowH = 46;
        var equipped = RaichiClient.LAUNCHER.equippedCosmetics();
        int visibleRows = Math.max(1, (h - 80) / (rowH + 6));
        listScroll = Math.max(0, Math.min(Math.max(0, catalog.size() - visibleRows), listScroll));
        for (int i = listScroll; i < Math.min(catalog.size(), listScroll + visibleRows); i++) {
            CosmeticCard c = catalog.get(i);
            int ry = listY + (i - listScroll) * (rowH + 6);
            if (ry + rowH > y + h - 18) break;
            boolean active = i == selected;
            boolean owned = equipped.contains(c.id());
            boolean hover = mx >= listX && mx < listX + listW && my >= ry && my < ry + rowH;
            g.fill(listX, ry, listX + listW, ry + rowH, active ? 0xF02A2340 : hover ? 0xEE222833 : 0xE91A1F29);
            if (active) g.fill(listX, ry, listX + 3, ry + rowH, 0xFF9A7BFF);
            g.fill(listX + 9, ry + 8, listX + 39, ry + 38, owned ? 0xFF7956EE : 0xFF303744);
            StudioText.center(g, font, c.mark(), listX + 24, ry + 18, 0xFFFFFFFF);
            StudioText.draw(g, font, c.name(), listX + 48, ry + 8, 0xFFFFFFFF, true);
            StudioText.draw(g, font, c.category() + "  •  " + c.rarity(), listX + 48, ry + 24, 0xFF828B9B, false);
            String state = owned ? "EQUIPPED" : "PREVIEW";
            StudioText.draw(g, font, state, listX + listW - StudioText.width(font, state) - 9, ry + 8, owned ? 0xFF8EF0B6 : 0xFF7560C8, true);
        }

        CosmeticCard c = catalog.get(Math.max(0, Math.min(selected, catalog.size() - 1)));
        int px = x + w / 2 + 18, py = y + 70, pw = w - (px - x) - 20, ph = h - 106;
        g.fill(px, py, px + pw, py + ph, 0xDD141923);
        g.submitOutline(px, py, pw, ph, 0x3DFFFFFF);
        renderMannequin(g, px, py, pw, ph, c.category());
        StudioText.center(g, font, c.name(), px + pw / 2, py + ph - 50, 0xFFFFFFFF);
        StudioText.center(g, font, c.category() + "  •  " + c.rarity(), px + pw / 2, py + ph - 34, 0xFF9584D8);
        String ownedText = RaichiClient.LAUNCHER.equippedCosmetics().contains(c.id())
            ? "Equipped from Launcher Locker"
            : "Preview • equip verified items in Raichi Launcher → Store → Owned";
        StudioText.center(g, font, ownedText, px + pw / 2, py + ph - 18, StudioTheme.MUTED);

        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    private void renderMannequin(GuiGraphics g, int x, int y, int w, int h, String category) {
        int cx = x + w / 2, cy = y + h / 2 - 18;
        // silhouette
        g.fill(cx - 18, cy - 82, cx + 18, cy - 46, 0xFFB78A72);
        g.fill(cx - 22, cy - 44, cx + 22, cy + 18, 0xFF4B7EC9);
        g.fill(cx - 44, cy - 40, cx - 23, cy + 26, 0xFFB78A72);
        g.fill(cx + 23, cy - 40, cx + 44, cy + 26, 0xFFB78A72);
        g.fill(cx - 21, cy + 20, cx - 2, cy + 88, 0xFF293E77);
        g.fill(cx + 2, cy + 20, cx + 21, cy + 88, 0xFF293E77);

        String c = category.toUpperCase(Locale.ROOT);
        if (c.contains("WING")) {
            g.fill(cx - 92, cy - 46, cx - 26, cy + 18, 0x884A2E8A);
            g.fill(cx + 26, cy - 46, cx + 92, cy + 18, 0x884A2E8A);
            g.submitOutline(cx - 92, cy - 46, 66, 64, 0xAA9A7BFF);
            g.submitOutline(cx + 26, cy - 46, 66, 64, 0xAA9A7BFF);
        } else if (c.contains("CAPE")) {
            g.fill(cx - 27, cy - 44, cx + 27, cy + 54, 0xDD261B4D);
            g.fill(cx - 2, cy - 44, cx + 2, cy + 54, 0xFF9A7BFF);
        } else if (c.contains("HEAD")) {
            g.fill(cx - 24, cy - 96, cx + 24, cy - 84, 0xFF9A7BFF);
            g.fill(cx - 18, cy - 104, cx - 8, cy - 84, 0xFF7653E7);
            g.fill(cx + 8, cy - 104, cx + 18, cy - 84, 0xFF7653E7);
        } else if (c.contains("AURA")) {
            for (int i = 0; i < 6; i++) {
                int ox = (i % 2 == 0 ? -1 : 1) * (48 + i * 4);
                int oy = -58 + i * 24;
                g.fill(cx + ox - 3, cy + oy - 3, cx + ox + 4, cy + oy + 4, 0xAA9A7BFF);
            }
        } else if (c.contains("BACK")) {
            g.fill(cx - 32, cy - 42, cx + 32, cy + 42, 0xDD20273A);
            g.submitOutline(cx - 32, cy - 42, 64, 84, 0xAA9A7BFF);
        } else if (c.contains("COMPANION")) {
            g.fill(cx + 62, cy - 50, cx + 88, cy - 24, 0xFF7755E9);
            g.fill(cx + 68, cy - 44, cx + 73, cy - 39, 0xFFFFFFFF);
            g.fill(cx + 79, cy - 44, cx + 84, cy - 39, 0xFFFFFFFF);
        } else if (c.contains("EMOTE")) {
            StudioText.center(g, font, "✦ EMOTE PREVIEW ✦", cx, cy - 112, 0xFFB7A6FF);
        } else if (c.contains("TRAIL")) {
            for (int i = 0; i < 7; i++) {
                int ox = -70 + i * 22;
                int oy = 72 + (i % 2) * 8;
                g.fill(cx + ox - 3, cy + oy - 3, cx + ox + 4, cy + oy + 4, 0xAA9A7BFF);
            }
        }
    }

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        int w = Math.min(900, Math.max(280, width - 34));
        int h = Math.min(590, Math.max(180, height - 28));
        int x = width / 2 - w / 2, y = height / 2 - h / 2;
        int listX = x + 20, listY = y + 62, listW = Math.min(430, w / 2 - 30), rowH = 46;
        int visibleRows = Math.max(1, (h - 80) / (rowH + 6));
        listScroll = Math.max(0, Math.min(Math.max(0, catalog.size() - visibleRows), listScroll));
        for (int i = listScroll; i < Math.min(catalog.size(), listScroll + visibleRows); i++) {
            int ry = listY + (i - listScroll) * (rowH + 6);
            if (event.x() >= listX && event.x() < listX + listW && event.y() >= ry && event.y() < ry + rowH) {
                selected = i;
                return true;
            }
        }
        return super.mouseClicked(event, doubleClick);
    }

    @Override public boolean mouseScrolled(double x, double y, double horizontal, double vertical) {
        listScroll += vertical < 0 ? 1 : -1; listScroll = Math.max(0, listScroll); return true;
    }

    @Override public void onClose() { minecraft.setScreen(parent); }
}
