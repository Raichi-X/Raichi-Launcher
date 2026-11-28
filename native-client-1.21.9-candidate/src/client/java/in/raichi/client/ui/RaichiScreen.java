package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.module.Module;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Renderable;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

import java.util.List;
import java.util.Locale;
import java.util.ArrayList;

/**
 * Crash-contained premium Raichi Client hub.
 *
 * The screen deliberately renders only from Minecraft + local Raichi config/module data.
 * Optional SMART/performance/server services are never queried from the render loop, so
 * opening Right Shift cannot be taken down by an integration that is still warming up.
 */
public final class RaichiScreen extends Screen {
    private static final String[] PRIMARY_CATEGORIES = {
        "All", "Favorites", "Recent", "HUD", "PvP", "Movement", "World", "Visual", "Performance", "Utility"
    };

    private final Screen parent;
    private EditBox search;
    private String category = "All";
    private int scrollRows;
    private int categoryScroll;
    private String renderFailure;
    private final List<RaichiButton> categoryButtons = new ArrayList<>();

    private int shellX, shellY, shellW, shellH, sidebarW, moduleTop;

    public RaichiScreen(Screen parent) {
        super(Component.literal("Raichi Client"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        try {
            clearWidgets();
            categoryButtons.clear();
            layout();
            buildWidgets();
            renderFailure = null;
        } catch (Throwable error) {
            renderFailure = error.getClass().getSimpleName();
            RaichiClient.reportError("client-menu-init", error);
            buildEmergencyClose();
        }
    }

    private void layout() {
        shellW = Math.min(940, Math.max(280, width - 34));
        shellH = Math.min(610, Math.max(180, height - 28));
        shellX = width / 2 - shellW / 2;
        shellY = height / 2 - shellH / 2;
        sidebarW = shellW >= 760 ? 154 : 126;
    }

    private void buildWidgets() {
        int contentX = shellX + sidebarW + 18;
        int contentW = shellW - sidebarW - 36;
        boolean compact = contentW < 580;
        moduleTop = shellY + (compact ? 110 : 84);

        search = new StudioEditBox(font, contentX, shellY + 48, compact ? contentW : contentW - 332, 24, Component.literal("Search modules"));
        search.setHint(Component.literal("Search modules…"));
        search.setResponder(v -> scrollRows = 0);
        addRenderableWidget(search);

        int actionW = compact ? (contentW - 12) / 3 : 102;
        addRenderableWidget(RaichiButton.create(Component.literal("HUD STUDIO"), b -> safeSetScreen(new HudEditorScreen(this)))
            .bounds(compact ? contentX : contentX + contentW - 324, shellY + (compact ? 77 : 48), actionW, 24).build());
        addRenderableWidget(RaichiButton.create(Component.literal("COSMETICS"), b -> safeSetScreen(new ClientCosmeticsScreen(this)))
            .bounds(compact ? contentX + actionW + 6 : contentX + contentW - 216, shellY + (compact ? 77 : 48), actionW, 24).build());
        addRenderableWidget(RaichiButton.create(Component.literal("INSTALLED MODS"), b -> safeSetScreen(new InstalledModsScreen(this)))
            .bounds(compact ? contentX + (actionW + 6) * 2 : contentX + contentW - 108, shellY + (compact ? 77 : 48), actionW, 24).build());

        int y = shellY + 82;
        int buttonW = sidebarW - 18;
        for (String cat : PRIMARY_CATEGORIES) {
            String selected = cat;
            RaichiButton categoryButton = RaichiButton.create(Component.literal(cat.toUpperCase(Locale.ROOT)), b -> {
                category = selected;
                scrollRows = 0;
                updateCategorySelection();
            }).variant(RaichiButton.Variant.NAV).bounds(shellX + 9, y, buttonW, 20).build();
            categoryButton.setSelected(cat.equalsIgnoreCase(category));
            categoryButton.setIcon(cat);
            categoryButtons.add(categoryButton);
            addRenderableWidget(categoryButton);
            y += 23;
        }
        positionCategories();

        int footerY = shellY + shellH - 32;
        int vanillaWidth = Math.min(170, Math.max(100, contentW - 84));
        RaichiButton vanillaButton=RaichiButton.create(Component.literal("Vanilla look"), b -> {
            RaichiClient.CONFIG.vanillaLook = !RaichiClient.CONFIG.vanillaLook;
            RaichiClient.CONFIG.save();
        }).bounds(contentX, footerY, vanillaWidth, 20).build();vanillaButton.setToggle(()->RaichiClient.CONFIG.vanillaLook);addRenderableWidget(vanillaButton);
        int railActionWidth = (sidebarW - 22) / 2;
        addRenderableWidget(RaichiButton.create(Component.literal("PROFILES"), b -> safeSetScreen(new ClientPresetScreen(this)))
            .bounds(shellX + 9, footerY, railActionWidth, 20).build());
        addRenderableWidget(RaichiButton.create(Component.literal("SETTINGS"), b -> safeSetScreen(new RaichiSettingsScreen(this)))
            .bounds(shellX + 13 + railActionWidth, footerY, railActionWidth, 20).build());
        addRenderableWidget(RaichiButton.create(Component.literal("DONE"), b -> onClose())
            .bounds(shellX + shellW - 74, footerY, 64, 20).build());
    }

    private void updateCategorySelection() {
        for (int i = 0; i < categoryButtons.size(); i++)
            categoryButtons.get(i).setSelected(PRIMARY_CATEGORIES[i].equalsIgnoreCase(category));
    }

    private void positionCategories() {
        int count = Math.max(1, (shellH - 125) / 23);
        categoryScroll = Math.max(0, Math.min(PRIMARY_CATEGORIES.length - Math.min(count, PRIMARY_CATEGORIES.length), categoryScroll));
        for (int i = 0; i < categoryButtons.size(); i++) {
            categoryButtons.get(i).setY(shellY + 82 + (i - categoryScroll) * 23);
            categoryButtons.get(i).visible = i >= categoryScroll && i < categoryScroll + count;
        }
    }

    private void buildEmergencyClose() {
        try {
            clearWidgets();
            int w = Math.min(220, Math.max(120, width - 40));
            addRenderableWidget(RaichiButton.create(Component.literal("Close Raichi Client"), b -> onClose())
                .bounds(width / 2 - w / 2, height / 2 + 30, w, 22).build());
        } catch (Throwable ignored) { }
    }

    private void safeSetScreen(Screen screen) {
        try { minecraft.setScreen(screen); }
        catch (Throwable error) {
            RaichiClient.reportError("client-menu-navigation", error);
            try { minecraft.setScreen(new SafeClientMenuScreen(parent, error)); } catch (Throwable ignored) { }
        }
    }

    private List<Module> visibleModules() {
        try { return RaichiClient.MODULES.search(category, search == null ? "" : search.getValue()); }
        catch (Throwable error) {
            RaichiClient.reportError("client-menu-module-query", error);
            return List.of();
        }
    }

    private static boolean allowed(String id) {
        try { return RaichiClient.POLICY.allowed(id); }
        catch (Throwable error) { RaichiClient.reportError("client-menu-policy", error); return true; }
    }

    private static boolean enabled(String id) {
        try { return RaichiClient.CONFIG.enabled(id); }
        catch (Throwable error) { RaichiClient.reportError("client-menu-config-read", error); return false; }
    }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        g.fill(0, 0, width, height, StudioTheme.BACKDROP);
        try {
            renderShell(g, mx, my);
            renderWidgets(g, mx, my, delta);
            renderFailure = null;
        } catch (Throwable error) {
            if (renderFailure == null) RaichiClient.reportError("client-menu-render", error);
            renderFailure = error.getClass().getSimpleName();
            renderSafeMode(g);
            renderWidgets(g, mx, my, delta);
        }
    }

    /**
     * Render controls without Screen.render(), whose default path asks Minecraft
     * for a blurred background. Fabric/SpruceUI may already have blurred this frame,
     * which caused the Right Shift menu to crash with "Can only blur once per frame".
     */
    private void renderWidgets(GuiGraphics g, int mx, int my, float delta) {
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    private void renderShell(GuiGraphics g, int mx, int my) {
        // Outer glass shell.
        g.fill(shellX, shellY, shellX + shellW, shellY + shellH, StudioTheme.PANEL);
        g.submitOutline(shellX, shellY, shellW, shellH, 0x553D4656);
        g.fill(shellX, shellY, shellX + 3, shellY + shellH, StudioTheme.ACCENT);

        // Left navigation rail.
        g.fill(shellX + 3, shellY, shellX + sidebarW, shellY + shellH, StudioTheme.HEADER);
        g.fill(shellX + sidebarW, shellY, shellX + sidebarW + 1, shellY + shellH, 0x2DFFFFFF);
        g.fill(shellX + 13, shellY + 13, shellX + 39, shellY + 39, StudioTheme.PRIMARY);
        StudioText.center(g, font, "R", shellX + 26, shellY + 22, 0xFFFFFFFF);
        StudioText.draw(g, font, "RAICHI", shellX + 47, shellY + 16, 0xFFFFFFFF, true);
        StudioText.draw(g, font, "CLIENT", shellX + 47, shellY + 28, StudioTheme.MUTED, false);
        if ((shellH - 125) / 23 < PRIMARY_CATEGORIES.length)
            StudioText.draw(g, font, "Scroll for categories", shellX + 9, shellY + 62, StudioTheme.MUTED, false);

        // Main heading.
        int contentX = shellX + sidebarW + 18;
        int contentW = shellW - sidebarW - 36;
        StudioText.draw(g, font, "MODS", contentX, shellY + 16, 0xFFFFFFFF, true);
        String context = fit(RaichiClient.CONFIG.preset + "  •  " + RaichiClient.LAUNCHER.adapter(), Math.max(8, (contentW - 44) / 6));
        StudioText.draw(g, font, context, contentX + contentW - StudioText.width(font, context), shellY + 18, StudioTheme.MUTED, false);
        StudioText.draw(g, font, contentW < 430 ? "Click toggle · right click settings" : "Left click toggle  •  Right click settings  •  Middle click favorite", contentX, shellY + 31, StudioTheme.MUTED, false);

        renderModuleGrid(g, mx, my, contentX, contentW);
    }

    private void renderModuleGrid(GuiGraphics g, int mx, int my, int contentX, int contentW) {
        List<Module> modules = visibleModules();
        int top = moduleTop;
        int bottom = shellY + shellH - 44;
        int gap = 8;
        int cols = contentW >= 680 ? 3 : contentW >= 340 ? 2 : 1;
        int cardW = (contentW - gap * (cols - 1)) / cols;
        int cardH = 56;
        int visibleRows = Math.max(1, (bottom - top) / (cardH + gap));
        int totalRows = (modules.size() + cols - 1) / cols;
        int maxScroll = Math.max(0, totalRows - visibleRows);
        scrollRows = Math.max(0, Math.min(scrollRows, maxScroll));
        int first = scrollRows * cols;
        int last = Math.min(modules.size(), first + visibleRows * cols);

        for (int i = first; i < last; i++) {
            Module m = modules.get(i);
            int local = i - first;
            int col = local % cols, row = local / cols;
            int x = contentX + col * (cardW + gap), y = top + row * (cardH + gap);
            boolean isEnabled = enabled(m.id());
            boolean isAllowed = allowed(m.id());
            boolean favorite = false;
            try { favorite = RaichiClient.CONFIG.favorite(m.id()); } catch (Throwable ignored) { }
            boolean hover = mx >= x && mx < x + cardW && my >= y && my < y + cardH;

            int bg = hover ? StudioTheme.RAISED : StudioTheme.PANEL;
            if (isEnabled && isAllowed) bg = hover ? StudioTheme.SELECTED : StudioTheme.SELECTED;
            StudioText.rounded(g,x,y,cardW,cardH,7,bg);
            StudioText.roundedOutline(g,x,y,cardW,cardH,7,isEnabled && isAllowed ? 0x709D82FF : 0x2DFFFFFF);

            // Original category icons; no unexplained initials.
            StudioText.rounded(g,x+8,y+8,30,30,6,isEnabled && isAllowed ? StudioTheme.SELECTED : StudioTheme.RAISED);
            g.pose().pushMatrix();try{g.pose().translate(x+15,y+15);g.pose().scale(1.4f,1.4f);StudioIcons.draw(g,m.category(),0,0,isEnabled?0xFFD5C8FF:0xFFA7BAD4);}finally{g.pose().popMatrix();}

            String title = fit((favorite ? "★ " : "") + m.name(), Math.max(6, (cardW - 85) / 6));
            StudioText.draw(g, font, title, x + 46, y + 9, isAllowed ? 0xFFFFFFFF : 0xFF8A8F99, true);
            String desc = fit(m.description(), Math.max(16, (cardW - 60) / 6));
            StudioText.draw(g, font, desc, x + 46, y + 27, 0xFF929AAA, false);

            String state = !isAllowed ? "POLICY" : isEnabled ? "ON" : "OFF";
            int color = !isAllowed ? 0xFFFF8D92 : isEnabled ? 0xFF8CF0B1 : 0xFF697282;
            StudioText.draw(g, font, state, x + cardW - StudioText.width(font, state) - 9, y + 9, color, true);
            StudioText.draw(g, font, m.category().toUpperCase(Locale.ROOT), x + 9, y + cardH - 11, 0xFF697282, false);
        }

        if (modules.isEmpty())
            StudioText.center(g, font, "No modules match this view", contentX + contentW / 2, top + 36, StudioTheme.MUTED);
        if (maxScroll > 0) {
            String page = (scrollRows + 1) + " / " + (maxScroll + 1);
            StudioText.draw(g, font, page, contentX + contentW - StudioText.width(font, page), bottom + 7, 0xFF6F7787, false);
        }
    }

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        try {
            int contentX = shellX + sidebarW + 18;
            int contentW = shellW - sidebarW - 36;
            int top = moduleTop;
            int bottom = shellY + shellH - 44;
            if (event.y() >= top && event.y() < bottom) {
                List<Module> modules = visibleModules();
                int gap = 8;
                int cols = contentW >= 680 ? 3 : contentW >= 340 ? 2 : 1;
                int cardW = (contentW - gap * (cols - 1)) / cols;
                int cardH = 56;
                int visibleRows = Math.max(1, (bottom - top) / (cardH + gap));
                int first = scrollRows * cols;
                int last = Math.min(modules.size(), first + visibleRows * cols);
                for (int i = first; i < last; i++) {
                    int local = i - first, col = local % cols, row = local / cols;
                    int x = contentX + col * (cardW + gap), y = top + row * (cardH + gap);
                    if (event.x() < x || event.x() >= x + cardW || event.y() < y || event.y() >= y + cardH) continue;
                    Module m = modules.get(i);
                    try { RaichiClient.CONFIG.touchModule(m.id()); } catch (Throwable ignored) { }
                    if (event.button() == 0) {
                        if (allowed(m.id())) RaichiClient.CONFIG.setEnabled(m.id(), !enabled(m.id()));
                        return true;
                    }
                    if (event.button() == 1) {
                        safeSetScreen(ModuleSettingsScreen.forModule(this, m.id()));
                        return true;
                    }
                    if (event.button() == 2) {
                        RaichiClient.CONFIG.toggleFavorite(m.id());
                        return true;
                    }
                }
            }
        } catch (Throwable error) {
            RaichiClient.reportError("client-menu-click", error);
            return true;
        }
        return super.mouseClicked(event, doubleClick);
    }

    @Override
    public boolean mouseScrolled(double x, double y, double horizontalAmount, double verticalAmount) {
        if (x >= shellX && x < shellX + sidebarW && y >= shellY + 82 && y < shellY + shellH - 38) {
            categoryScroll -= (int)Math.round(verticalAmount); positionCategories(); return true;
        }
        if (verticalAmount != 0) {
            scrollRows -= (int)Math.round(verticalAmount);
            scrollRows = Math.max(0, scrollRows);
            return true;
        }
        return super.mouseScrolled(x, y, horizontalAmount, verticalAmount);
    }

    public int pointerShape(double mx,double my){
        int x=shellX+sidebarW+18,w=shellW-sidebarW-36,bottom=shellY+shellH-44;
        if(my<moduleTop||my>=bottom)return 0;
        int columns=w>=680?3:w>=340?2:1,cardW=(w-8*(columns-1))/columns;
        int rows=Math.max(1,(bottom-moduleTop)/64),first=scrollRows*columns;
        var modules=visibleModules();
        for(int i=first;i<Math.min(modules.size(),first+rows*columns);i++){
            int local=i-first,cx=x+(local%columns)*(cardW+8),cy=moduleTop+(local/columns)*64;
            if(mx>=cx&&mx<cx+cardW&&my>=cy&&my<cy+56)return allowed(modules.get(i).id())?org.lwjgl.glfw.GLFW.GLFW_HAND_CURSOR:org.lwjgl.glfw.GLFW.GLFW_NOT_ALLOWED_CURSOR;
        }return 0;
    }

    private void renderSafeMode(GuiGraphics g) {
        int w = Math.min(460, Math.max(240, width - 36)), x = width / 2 - w / 2, y = height / 2 - 58;
        g.fill(x, y, x + w, y + 116, 0xF3121720);
        g.submitOutline(x, y, w, 116, 0xFF9A7BFF);
        StudioText.center(g, font, "RAICHI CLIENT SAFE MODE", width / 2, y + 16, 0xFFFFFFFF);
        StudioText.center(g, font, "The menu caught an error instead of closing Minecraft.", width / 2, y + 39, 0xFFB9BDD0);
        StudioText.center(g, font, "latest.log: " + renderFailure, width / 2, y + 57, 0xFF8F97AA);
        StudioText.center(g, font, "Press Esc to return to the game.", width / 2, y + 78, 0xFFB9BDD0);
    }

    private static String fit(String s, int max) {
        if (s == null) return "";
        if (s.length() <= max) return s;
        return s.substring(0, Math.max(1, max - 1)) + "…";
    }

    @Override
    public void onClose() {
        try { minecraft.setScreen(parent); }
        catch (Throwable error) { RaichiClient.reportError("client-menu-close", error); }
    }
}
