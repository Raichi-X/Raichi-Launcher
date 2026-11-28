package work.verification;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.world.Difficulty;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.flag.FeatureFlags;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;

/** Creates new terrain only in the explicitly marked, disposable verification game. */
final class DisposableWorldCapture {
    private static final Path EXPECTED_GAME=Path.of(java.util.Objects.requireNonNull(System.getProperty("raichi.verification.game"), "Pass a marked disposable game path"));
    private String folder;
    private long started;
    private boolean fixtureQueued;
    private volatile boolean fixtureApplied;
    private volatile Throwable fixtureError;

    void start(Minecraft mc) throws Exception {
        if(started!=0)throw new IllegalStateException("Verification world already started");
        Path game=mc.gameDirectory.toPath().toRealPath();
        if(!game.equals(EXPECTED_GAME.toRealPath())||!Files.isRegularFile(game.resolve("RAICHI_DISPOSABLE_VERIFICATION")))
            throw new IllegalStateException("World generation refused outside the marked verification game");
        folder="Raichi-Premium-Verification-"+System.currentTimeMillis();
        Path target=game.resolve("saves").resolve(folder).normalize();
        if(!target.startsWith(game.resolve("saves"))||Files.exists(target))throw new IllegalStateException("Verification world target must be new and isolated");
        started=System.nanoTime();
        mc.options.renderDistance().set(8);mc.options.simulationDistance().set(5);
        var settings=new LevelSettings("Raichi disposable visual verification",GameType.CREATIVE,false,Difficulty.PEACEFUL,true,
            new GameRules(FeatureFlags.DEFAULT_FLAGS),WorldDataConfiguration.DEFAULT);
        mc.createWorldOpenFlows().createFreshLevel(folder,settings,new WorldOptions(8675309L,false,false),
            WorldPresets::createNormalWorldDimensions,new TitleScreen());
    }
    boolean ready(Minecraft mc){
        if(started==0)throw new IllegalStateException("Verification world not started");
        if(System.nanoTime()-started>600_000_000_000L)throw new IllegalStateException("Disposable world did not become ready within ten minutes");
        if(fixtureError!=null)throw new IllegalStateException("Disposable world fixture failed",fixtureError);
        if(mc.level==null||mc.player==null||mc.getSingleplayerServer()==null)return false;
        if(!fixtureQueued){
            fixtureQueued=true;
            var server=mc.getSingleplayerServer();
            server.execute(()->{
                try{
                    var level=server.overworld();
                    level.getGameRules().set(GameRules.ADVANCE_TIME,false,server);
                    level.getGameRules().set(GameRules.ADVANCE_WEATHER,false,server);
                    level.getGameRules().set(GameRules.SPAWN_MOBS,false,server);
                    level.setDayTime(6000L);level.setWeatherParameters(120000,0,false,false);
                    for(var player:server.getPlayerList().getPlayers()){
                        player.setGameMode(GameType.CREATIVE);
                        player.setItemSlot(EquipmentSlot.HEAD,damaged(Items.DIAMOND_HELMET,.18));
                        player.setItemSlot(EquipmentSlot.CHEST,damaged(Items.DIAMOND_CHESTPLATE,.35));
                        player.setItemSlot(EquipmentSlot.LEGS,damaged(Items.DIAMOND_LEGGINGS,.52));
                        player.setItemSlot(EquipmentSlot.FEET,damaged(Items.DIAMOND_BOOTS,.70));
                        player.addEffect(new MobEffectInstance(MobEffects.SPEED,20*3600,0,false,false,true));
                        int x=player.blockPosition().getX(),z=player.blockPosition().getZ();
                        int surface=level.getHeight(Heightmap.Types.MOTION_BLOCKING_NO_LEAVES,x,z);
                        player.teleportTo(level,x+.5,surface+3.5,z+.5,Set.of(),135f,12f,true);
                        player.getAbilities().flying=true;player.getAbilities().invulnerable=true;player.onUpdateAbilities();
                    }
                    fixtureApplied=true;
                }catch(Throwable error){fixtureError=error;}
            });
        }
        return fixtureApplied&&mc.player.getItemBySlot(EquipmentSlot.HEAD).is(Items.DIAMOND_HELMET)
            &&mc.player.getItemBySlot(EquipmentSlot.FEET).getDamageValue()>0&&mc.player.hasEffect(MobEffects.SPEED);
    }
    String folderName(){return folder;}
    private static ItemStack damaged(Item item,double fraction){var stack=new ItemStack(item);stack.setDamageValue((int)Math.round(stack.getMaxDamage()*fraction));return stack;}
}
