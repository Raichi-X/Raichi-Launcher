package work.verification;

import com.mojang.blaze3d.platform.InputConstants;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.world.Difficulty;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;

public final class VerifyHud implements ClientModInitializer {
    private final List<String> checks = new ArrayList<>();
    private int stage;
    private int ticks;
    private Path game;
    private Path skinFolder;
    private volatile Throwable fixtureError;

    @Override public void onInitializeClient() {
        ClientTickEvents.END_CLIENT_TICK.register(this::tick);
    }

    private void tick(Minecraft client) {
        if (stage < 0) return;
        try {
            if (game == null) {
                game = Path.of(System.getProperty("raichi.verification.game")).toRealPath();
                if (!client.gameDirectory.toPath().toRealPath().equals(game)
                    || !Files.isRegularFile(game.resolve("RAICHI_DISPOSABLE_VERIFICATION"))) {
                    throw new IllegalStateException("A marked disposable game is required");
                }
            }
            if (client.gui.overlay() != null) return;
            switch (stage) {
                case 0 -> {
                    if (!(client.gui.screen() instanceof TitleScreen title) || ++ticks < 25) return;
                    checks.add("Reached the Minecraft title screen");
                    var difficulty = new LevelSettings.DifficultySettings(Difficulty.PEACEFUL, false, false);
                    var settings = new LevelSettings("Raichi disposable HUD verification", GameType.CREATIVE, difficulty, true, WorldDataConfiguration.DEFAULT);
                    client.createWorldOpenFlows().createFreshLevel("raichi-hud-test", settings,
                        new WorldOptions(1876L, false, false), WorldPresets::createNormalWorldDimensions, title);
                    advance();
                }
                case 1 -> {
                    if (client.player == null || client.getSingleplayerServer() == null || client.gui.screen() != null || ++ticks < 40) return;
                    checks.add("Loaded and rendered a new integrated world with the HUD registered");
                    var server = client.getSingleplayerServer();
                    var id = client.player.getUUID();
                    server.execute(() -> {
                        try {
                            var player = server.getPlayerList().getPlayer(id);
                            if (player == null) throw new IllegalStateException("Disposable server player unavailable");
                            ItemStack helmet = new ItemStack(Items.DIAMOND_HELMET);
                            helmet.setDamageValue(helmet.getMaxDamage() / 2);
                            player.setItemSlot(EquipmentSlot.HEAD, helmet);
                            player.addEffect(new MobEffectInstance(MobEffects.SPEED, 2400, 1));
                        } catch (Throwable error) { fixtureError = error; }
                    });
                    advance();
                }
                case 2 -> {
                    if (fixtureError != null) throw new IllegalStateException("Could not equip test player", fixtureError);
                    var helmet = client.player.getItemBySlot(EquipmentSlot.HEAD);
                    if (helmet.isEmpty() || helmet.getDamageValue() <= 0 || !client.player.hasEffect(MobEffects.SPEED)) return;
                    if (++ticks < 40) return;
                    checks.add("Rendered the world while an actually damaged vanilla helmet and a vanilla Speed effect were active");
                    skinFolder=game.resolve("config/raichi-client");Files.createDirectories(skinFolder);
                    var image=new BufferedImage(64,64,BufferedImage.TYPE_INT_ARGB);
                    for(int y=0;y<64;y++)for(int x=0;x<64;x++)image.setRGB(x,y,0xff7d53c1);
                    ImageIO.write(image,"png",skinFolder.resolve("local-skin.png").toFile());
                    var hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(skinFolder.resolve("local-skin.png"))));
                    Files.writeString(skinFolder.resolve("local-skin.json"),"{\"schema\":3,\"enabled\":true,\"model\":\"slim\",\"target\":\"singleplayer\",\"revision\":\""+UUID.randomUUID()+"\",\"pngSha256\":\""+hash+"\"}");
                    advance();
                }
                case 3 -> {
                    if(++ticks>180)throw new IllegalStateException("The committed skin did not reach both player and TAB");
                    var player=client.player;var info=client.getConnection().getPlayerInfo(player.getUUID());
                    if(info==null||!selected(player.getSkin())||!selected(info.getSkin()))return;
                    checks.add("The exact Skin Studio revision and slim model reached both local-player rendering and TAB PlayerInfo");
                    Files.writeString(skinFolder.resolve("local-skin-commit.pending"),"test pending revision");
                    Files.writeString(skinFolder.resolve("local-skin.json"),"{\"schema\":3,\"enabled\":false,\"revision\":\""+UUID.randomUUID()+"\"}");
                    advance();
                }
                case 4 -> {
                    if(++ticks<65)return;
                    var player=client.player;var info=client.getConnection().getPlayerInfo(player.getUUID());
                    if(info==null||!selected(player.getSkin())||!selected(info.getSkin()))throw new IllegalStateException("Pending commit cleared the last good skin");
                    checks.add("An unfinished appearance commit retained the same skin in both rendering paths");
                    Files.delete(skinFolder.resolve("local-skin-commit.pending"));
                    advance();
                }
                case 5 -> {
                    if(++ticks>180)throw new IllegalStateException("Default appearance was not restored");
                    var player=client.player;var info=client.getConnection().getPlayerInfo(player.getUUID());
                    if(info==null||ownsSkin(player.getSkin())||ownsSkin(info.getSkin()))return;
                    checks.add("Disabling the committed local skin restored the Minecraft fallback in both rendering paths");
                    KeyMapping.click(InputConstants.getKey("key.keyboard.f9"));
                    advance();
                }
                case 6 -> {
                    if (++ticks < 15) return;
                    var screen = client.gui.screen();
                    if (screen == null || !screen.getTitle().getString().equals("Raichi HUD")) throw new IllegalStateException("F9 failed");
                    checks.add("F9 opened and rendered the settings screen");
                    var fps = screen.children().stream().filter(Button.class::isInstance).map(Button.class::cast)
                        .filter(button -> button.getMessage().getString().startsWith("FPS")).findFirst().orElseThrow();
                    fps.onPress(null);
                    var file = game.resolve("config/raichi-client/hud-26.properties");
                    if (!Files.readString(file).contains("fps=false")) throw new IllegalStateException("The FPS toggle did not save");
                    checks.add("The FPS toggle persisted its new value");
                    var armor = screen.children().stream().filter(Button.class::isInstance).map(Button.class::cast)
                        .filter(button -> button.getMessage().getString().startsWith("Armor")).findFirst().orElseThrow();
                    armor.onPress(null);
                    var effects = screen.children().stream().filter(Button.class::isInstance).map(Button.class::cast)
                        .filter(button -> button.getMessage().getString().startsWith("Potion effects")).findFirst().orElseThrow();
                    effects.onPress(null);
                    String saved = Files.readString(file);
                    if (!saved.contains("armor=false") || !saved.contains("effects=false")) throw new IllegalStateException("Equipment toggles did not save");
                    checks.add("Both native equipment widgets can be independently disabled from All features");
                    var appearance = screen.children().stream().filter(Button.class::isInstance).map(Button.class::cast)
                        .filter(button -> button.getMessage().getString().equals("Appearance") || button.getMessage().getString().equals("Style")).findFirst().orElseThrow();
                    appearance.onPress(null);
                    for (int i = 0; i < 2; i++) screen.children().stream().filter(Button.class::isInstance).map(Button.class::cast)
                        .filter(button -> button.getMessage().getString().startsWith("Background")).findFirst().orElseThrow().onPress(null);
                    if (!Files.readString(file).contains("backgroundOpacity=0")) throw new IllegalStateException("Background did not become fully transparent");
                    checks.add("Appearance controls reach zero background opacity and persist it");
                    screen.onClose();
                    KeyMapping.click(InputConstants.getKey("key.keyboard.right.shift"));
                    advance();
                }
                case 7 -> {
                    if (++ticks < 15) return;
                    if (client.gui.screen() == null || !client.gui.screen().getTitle().getString().equals("Raichi HUD")) {
                        throw new IllegalStateException("Right Shift failed");
                    }
                    checks.add("Right Shift reopened the HUD settings");
                    var screen = client.gui.screen();
                    screen.children().stream().filter(Button.class::isInstance).map(Button.class::cast)
                        .filter(button -> button.getMessage().getString().equals("Reset defaults")).findFirst().orElseThrow().onPress(null);
                    String saved = Files.readString(game.resolve("config/raichi-client/hud-26.properties"));
                    if (!saved.contains("fps=true") || !saved.contains("armor=true") || !saved.contains("effects=true") || !saved.contains("backgroundOpacity=75")) {
                        throw new IllegalStateException("Reset did not restore all defaults");
                    }
                    checks.add("Reset restores all HUD feature and appearance defaults");
                    finish(client, null);
                }
            }
        } catch (Throwable error) { finish(client, error); }
    }

    private static boolean ownsSkin(net.minecraft.world.entity.player.PlayerSkin skin){return skin!=null&&skin.body().texturePath().toString().equals("raichi-client:local/player_skin");}
    private static boolean selected(net.minecraft.world.entity.player.PlayerSkin skin){return ownsSkin(skin)&&skin.model()==net.minecraft.world.entity.player.PlayerModelType.SLIM;}

    private void advance() { stage++; ticks = 0; }

    private void finish(Minecraft client, Throwable error) {
        stage = -1;
        try {
            String result = error == null ? "PASS" : "FAIL: " + error;
            Files.writeString(game.resolve("native-receipt.txt"), result + "\n" + String.join("\n", checks));
        } catch (Exception writeError) {
            writeError.printStackTrace();
        }
        client.stop();
    }
}
