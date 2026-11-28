package in.raichi.client.next;

import com.mojang.blaze3d.platform.InputConstants;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Properties;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.Hud;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Lightweight HUD for the new rendering API. Uses public Fabric callbacks. */
public final class RaichiHud implements ClientModInitializer {
    private static final Logger LOGGER = LoggerFactory.getLogger("Raichi");
    private static final EquipmentSlot[] ARMOR_SLOTS = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};
    private Path settingsFile;
    private boolean fps = true;
    private boolean coordinates = true;
    private boolean armor = true;
    private boolean effects = true;
    private int backgroundOpacity = 75;
    private boolean ready;

    @Override
    public void onInitializeClient() {
        settingsFile = FabricLoader.getInstance().getConfigDir().resolve("raichi-client/hud-26.properties");
        load();
        var category = KeyMapping.Category.register(Identifier.fromNamespaceAndPath("raichi", "client"));
        var menu = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.raichi.menu",
            InputConstants.KEY_RSHIFT, category));
        var alternate = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.raichi.menu_alternate",
            InputConstants.KEY_F9, category));
        HudElementRegistry.addLast(Identifier.fromNamespaceAndPath("raichi", "hud"), (graphics, tracker) -> render(graphics));
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            LocalSkin.tick(client);
            if (!ready && client.gui.overlay() == null && client.gui.screen() instanceof TitleScreen) {
                ready = true;
                LOGGER.info("RAICHI_GAME_READY: title screen initialized");
            }
            boolean pressed = false;
            while (menu.consumeClick()) pressed = true;
            while (alternate.consumeClick()) pressed = true;
            if (!pressed || client.gui.overlay() != null) return;
            Screen screen = client.gui.screen();
            if (screen instanceof Settings settings) settings.onClose();
            else if (screen == null && client.player != null || screen instanceof TitleScreen) client.gui.setScreen(new Settings(screen));
        });
    }

    private void render(GuiGraphicsExtractor graphics) {
        Minecraft client = Minecraft.getInstance();
        if (client.player == null || client.gui.hud.isHidden()) return;
        int y = 8;
        if (fps) {
            widget(graphics, client, client.getFps() + " FPS", y);
            y += 17;
        }
        if (coordinates) {
            var pos = client.player.blockPosition();
            widget(graphics, client, pos.getX() + "  " + pos.getY() + "  " + pos.getZ(), y);
            y += 17;
        }
        if (armor) y = renderArmor(graphics, client, y);
        if (effects) renderEffects(graphics, client, y);
    }

    private void background(GuiGraphicsExtractor graphics, int x, int y, int width, int height) {
        if (backgroundOpacity > 0) graphics.fill(x, y, x + width, y + height,
            (Math.round(backgroundOpacity * 255f / 100f) << 24) | 0x141420);
    }

    private void widget(GuiGraphicsExtractor graphics, Minecraft client, String text, int y) {
        int width = client.font.width(text);
        if (width + 20 > graphics.guiWidth() || y + 14 > graphics.guiHeight()) return;
        background(graphics, 8, y, width + 8, 14);
        graphics.text(client.font, text, 12, y + 3, 0xFFF1ECFF, false);
    }

    /** Actual equipped ItemStacks, rendered by Minecraft rather than item names or art approximations. */
    private int renderArmor(GuiGraphicsExtractor graphics, Minecraft client, int y) {
        int columns = Math.min(4, (graphics.guiWidth() - 16) / 32);
        if (columns <= 0) return y;
        int count = 0;
        for (EquipmentSlot slot : ARMOR_SLOTS) {
            ItemStack stack = client.player.getItemBySlot(slot);
            if (stack.isEmpty()) continue;
            int x = 8 + count % columns * 32, top = y + count / columns * 35;
            if (top + 32 > graphics.guiHeight()) break;
            background(graphics, x, top, 30, 32);
            graphics.item(stack, x + 7, top + 2);
            if (stack.isDamageableItem() && stack.getMaxDamage() > 0) {
                int percentage = HudMath.durability(stack.getDamageValue(), stack.getMaxDamage());
                graphics.centeredText(client.font, percentage + "%", x + 15, top + 19, 0xFFF1ECFF);
                graphics.fill(x + 4, top + 29, x + 26, top + 31, 0xFF171721);
                graphics.fill(x + 4, top + 29, x + 4 + HudMath.barWidth(percentage, 22), top + 30,
                    0xFF000000 | stack.getBarColor());
            } else graphics.centeredText(client.font, "—", x + 15, top + 19, 0xFFB7AEC4);
            count++;
        }
        return y + (count + columns - 1) / columns * 35;
    }

    /** Minecraft's own mob-effect sprite lookup honors the game's resource packs. */
    private void renderEffects(GuiGraphicsExtractor graphics, Minecraft client, int y) {
        int columns = Math.min(6, (graphics.guiWidth() - 16) / 44);
        if (columns <= 0) return;
        int count = 0;
        for (MobEffectInstance effect : client.player.getActiveEffects().stream().filter(MobEffectInstance::showIcon).sorted().toList()) {
            int x = 8 + count % columns * 44, top = y + count / columns * 34;
            if (top + 31 > graphics.guiHeight()) break;
            background(graphics, x, top, 42, 31);
            graphics.blitSprite(RenderPipelines.GUI_TEXTURED, Hud.getMobEffectSprite(effect.getEffect()), x + 12, top + 2, 18, 18);
            graphics.centeredText(client.font, HudMath.duration(effect.getDuration(), effect.isInfiniteDuration()), x + 21, top + 21, 0xFFF1ECFF);
            count++;
        }
    }

    private void load() {
        var properties = new Properties();
        if (!Files.isRegularFile(settingsFile)) return;
        try (var reader = Files.newBufferedReader(settingsFile)) {
            properties.load(reader);
            fps = Boolean.parseBoolean(properties.getProperty("fps", "true"));
            coordinates = Boolean.parseBoolean(properties.getProperty("coordinates", "true"));
            armor = Boolean.parseBoolean(properties.getProperty("armor", "true"));
            effects = Boolean.parseBoolean(properties.getProperty("effects", "true"));
            backgroundOpacity = HudMath.opacity(properties.getProperty("backgroundOpacity", "75"));
        } catch (IOException | IllegalArgumentException error) {
            LOGGER.warn("Could not read Raichi HUD preferences", error);
        }
    }

    private void save() {
        try {
            Files.createDirectories(settingsFile.getParent());
            Path temporary = Files.createTempFile(settingsFile.getParent(), ".hud-26-", ".tmp");
            try {
                Files.writeString(temporary, "fps=" + fps + "\ncoordinates=" + coordinates + "\narmor=" + armor
                    + "\neffects=" + effects + "\nbackgroundOpacity=" + backgroundOpacity + "\n");
                Files.move(temporary, settingsFile, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temporary);
            }
        } catch (IOException error) {
            LOGGER.warn("Could not save Raichi HUD preferences", error);
        }
    }

    private final class Settings extends Screen {
        private final Screen parent;
        private int section;
        private int panelX, panelY, panelWidth, panelHeight;
        private final String[] sections = {"All features", "Display", "Equipment", "Appearance"};

        private Settings(Screen parent) {
            super(Component.literal("Raichi HUD"));
            this.parent = parent;
        }

        @Override protected void init() {
            int span = Math.max(84, Math.min(294, width - 16));
            int x = (width - span) / 2, cols = span >= 200 ? 2 : 1;
            int count = section == 0 ? 4 : section == 3 ? 1 : 2;
            int rows = (count + cols - 1) / cols;
            int heightNeeded = 63 + rows * 24;
            int y = Math.max(4, (height - heightNeeded) / 2);
            panelX = x - 5; panelY = y - 4; panelWidth = span + 10; panelHeight = heightNeeded + 8;
            int tabWidth = (span - 9) / 4;
            for (int i = 0; i < sections.length; i++) {
                final int index = i;
                String title = span >= 246 ? sections[i] : new String[]{"All", "HUD", "Gear", "Style"}[i];
                Button tab = addRenderableWidget(Button.builder(Component.literal(title), button -> { section = index; rebuildWidgets(); })
                    .bounds(x + i * (tabWidth + 3), y + 20, tabWidth, 18).build());
                tab.active = section != i;
            }
            int slot = 0;
            if (section == 0 || section == 1) {
                addToggle(x, y + 43, span, cols, slot++, "FPS", fps, () -> fps = !fps);
                addToggle(x, y + 43, span, cols, slot++, "Coordinates", coordinates, () -> coordinates = !coordinates);
            }
            if (section == 0 || section == 2) {
                addToggle(x, y + 43, span, cols, slot++, "Armor", armor, () -> armor = !armor);
                addToggle(x, y + 43, span, cols, slot++, "Potion effects", effects, () -> effects = !effects);
            }
            if (section == 3) {
                addRenderableWidget(Button.builder(Component.literal("Background · " + backgroundOpacity + "%"), button -> {
                    backgroundOpacity = (backgroundOpacity + 25) % 125;
                    update();
                }).bounds(x, y + 43, span, 20).build());
            }
            int footer = y + 43 + rows * 24;
            addRenderableWidget(Button.builder(Component.literal("Reset defaults"), button -> {
                fps = coordinates = armor = effects = true;
                backgroundOpacity = 75;
                update();
            }).bounds(x, footer, (span - 6) / 2, 20).build());
            addRenderableWidget(Button.builder(Component.literal("Done"), button -> onClose())
                .bounds(x + span / 2 + 3, footer, (span - 6) / 2, 20).build());
        }

        private void addToggle(int x, int y, int span, int cols, int slot, String name, boolean enabled, Runnable toggle) {
            int buttonWidth = (span - (cols - 1) * 4) / cols;
            addRenderableWidget(Button.builder(label(name, enabled), button -> { toggle.run(); update(); })
                .bounds(x + slot % cols * (buttonWidth + 4), y + slot / cols * 24, buttonWidth, 20).build());
        }

        private Component label(String name, boolean enabled) {
            return Component.literal(name + (enabled ? " · On" : " · Off"));
        }

        private void update() {
            save();
            rebuildWidgets();
        }

        @Override public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float tick) {
            graphics.fill(panelX, panelY, panelX + panelWidth, panelY + panelHeight, 0xE2171821);
            graphics.fill(panelX + 1, panelY + 1, panelX + panelWidth - 1, panelY + 2, 0xFFB49AEE);
            graphics.centeredText(font, title, width / 2, panelY + 9, 0xFFF1ECFF);
            super.extractRenderState(graphics, mouseX, mouseY, tick);
        }

        @Override public boolean isPauseScreen() { return false; }

        @Override public void onClose() { minecraft.gui.setScreen(parent); }
    }
}
