package in.raichi.client.launcher;

import com.google.gson.JsonObject;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.AlertScreen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.Difficulty;
import net.minecraft.world.flag.FeatureFlags;
import net.minecraft.world.level.*;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;
import net.minecraft.world.level.storage.LevelResource;
import java.nio.file.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Executes only a fresh launcher-owned request using Minecraft's original world generator. */
public final class LauncherWorldCreation {
    private static final org.slf4j.Logger LOG=org.slf4j.LoggerFactory.getLogger("Raichi world creation");
    private static final ExecutorService IO=Executors.newSingleThreadExecutor(r->{var t=new Thread(r,"Raichi new world");t.setDaemon(true);return t;});
    private static final AtomicBoolean OFFERED=new AtomicBoolean();
    private static volatile Attempt current;
    private static volatile String state="",message="";
    private static final class Attempt {
        final WorldCreationFiles.Owner owner;final WorldCreationSpec spec;final long started=System.nanoTime();
        final AtomicBoolean probing=new AtomicBoolean();volatile Path target;volatile boolean generating,terminal;long nextProbe;int playableTicks;
        Attempt(WorldCreationFiles.Owner owner,WorldCreationSpec spec){this.owner=owner;this.spec=spec;}
    }
    private LauncherWorldCreation() { }
    public static String state(){return state;}
    public static String message(){return message;}
    public static boolean busy(){var attempt=current;return attempt!=null&&!attempt.terminal;}
    static void offer(Minecraft mc,Path context,JsonObject contract){
        if(!contract.has("worldCreation")||OFFERED.get())return;
        // The managed context can arrive while Minecraft still loads its first
        // resource overlay. Let the actual title finish before consuming it.
        mc.execute(()->{if(mc.getOverlay()==null&&mc.screen!=null)offerReady(mc,context,contract);});
    }
    private static void offerReady(Minecraft mc,Path context,JsonObject contract){
        try{WorldCreationFiles.owner(context,contract,ProcessHandle.current().pid(),System.currentTimeMillis());}catch(Exception stale){return;}
        if(!contract.has("worldCreation")||!OFFERED.compareAndSet(false,true))return;
        WorldCreationFiles.Owner identity=null;
        try{
            var owner=WorldCreationFiles.owner(context,contract,ProcessHandle.current().pid(),System.currentTimeMillis());
            identity=owner;
            var spec=WorldCreationSpec.parse(contract.getAsJsonObject("worldCreation"));var attempt=new Attempt(owner,spec);current=attempt;
            mc.execute(()->{
                if(!(mc.screen instanceof TitleScreen)||mc.level!=null||mc.getSingleplayerServer()!=null||ProfileSwitchBridge.switching()){fail(mc,attempt,"Create a new world before opening another game.",null);return;}
                IO.execute(()->{
                    try{
                        attempt.target=WorldCreationFiles.reserve(owner,spec,mc.gameDirectory.toPath(),mc.getLevelSource().getBaseDir());
                        WorldCreationFiles.result(owner,spec,"creating","Minecraft is generating your new world.");
                        mc.execute(()->generate(mc,attempt));
                    }catch(Exception error){fail(mc,attempt,error instanceof FileAlreadyExistsException?"This request was already used. Existing worlds were kept.":friendly(error),error);}
                });
            });
        }catch(Exception error){state="error";message="The launcher new-world settings are invalid. Existing worlds were kept.";LOG.warn(message,error);var owner=identity;if(owner!=null)IO.execute(()->{try{WorldCreationFiles.rejected(owner,WorldCreationSpec.identity(contract.getAsJsonObject("worldCreation")),message);}catch(Exception reporting){LOG.warn("Could not report rejected world settings",reporting);}});mc.execute(()->showError(mc,message));}
    }
    private static void generate(Minecraft mc,Attempt attempt){
        if(attempt!=current||attempt.terminal)return;
        if(!(mc.screen instanceof TitleScreen)||mc.level!=null||mc.getSingleplayerServer()!=null){fail(mc,attempt,"The game changed before creation. Existing worlds were kept.",null);return;}
        try{
            var spec=attempt.spec;long seed=WorldOptions.parseSeed(spec.seed()).orElseGet(WorldOptions::randomSeed);
            var settings=new LevelSettings(spec.name(),spec.mode().equals("creative")?GameType.CREATIVE:GameType.SURVIVAL,spec.hardcore(),Difficulty.byName(spec.difficulty()),spec.commands(),new GameRules(FeatureFlags.DEFAULT_FLAGS),WorldDataConfiguration.DEFAULT);
            attempt.generating=true;state="creating";message="Minecraft is generating your new world.";
            mc.createWorldOpenFlows().createFreshLevel(spec.folder(),settings,new WorldOptions(seed,spec.structures(),spec.bonusChest()),spec.terrain().equals("flat")?WorldPresets::createFlatWorldDimensions:WorldPresets::createNormalWorldDimensions,new TitleScreen());
        }catch(Exception error){fail(mc,attempt,"Minecraft could not generate the new world. Existing worlds were kept.",error);}
    }
    public static void tick(Minecraft mc){
        var attempt=current;if(attempt==null||attempt.terminal||!attempt.generating)return;
        long now=System.nanoTime();if(now-attempt.started>1_200_000_000_000L){fail(mc,attempt,"World creation took too long. Check Minecraft's world list before trying again.",null);return;}
        var server=mc.getSingleplayerServer();
        if(mc.level!=null&&mc.player!=null&&server!=null){
            if(!server.getWorldPath(LevelResource.ROOT).toAbsolutePath().normalize().equals(attempt.target)){fail(mc,attempt,"A different world opened. The launcher request was stopped.",null);return;}
            // Level/player objects exist while ReceivingLevelScreen still waits
            // for terrain. Report ready only after the actual game is visible.
            if(mc.screen!=null||mc.getOverlay()!=null){attempt.playableTicks=0;return;}
            if(++attempt.playableTicks<2)return;
            if(now<attempt.nextProbe||!attempt.probing.compareAndSet(false,true))return;attempt.nextProbe=now+1_000_000_000L;
            IO.execute(()->{try{if(!Files.isRegularFile(attempt.target.resolve("level.dat"),LinkOption.NOFOLLOW_LINKS))return;WorldCreationFiles.result(attempt.owner,attempt.spec,"created","Your new world is ready.");attempt.terminal=true;state="created";message="Your new world is ready.";}catch(Exception error){fail(mc,attempt,"The world opened, but its launcher status could not be saved.",error);}finally{attempt.probing.set(false);}});
        }else if(mc.screen instanceof TitleScreen&&now-attempt.started>5_000_000_000L){fail(mc,attempt,"World creation was canceled. Existing worlds were kept.",null);}
    }
    private static String friendly(Exception error){String text=error.getMessage();return text!=null&&(text.startsWith("The new world folder already exists")||text.startsWith("The launcher world request changed")||text.startsWith("Choose a game folder"))?text:"The new world could not be started. Existing worlds were kept.";}
    private static void fail(Minecraft mc,Attempt attempt,String explanation,Exception error){
        if(attempt.terminal)return;attempt.terminal=true;state="error";message=explanation;if(error!=null)LOG.warn(explanation,error);
        IO.execute(()->{try{WorldCreationFiles.result(attempt.owner,attempt.spec,"error",explanation);}catch(Exception reporting){LOG.warn("Could not save launcher world status",reporting);}});
        mc.execute(()->showError(mc,explanation));
    }
    private static void showError(Minecraft mc,String explanation){if(mc.level==null)mc.setScreen(new AlertScreen(()->mc.setScreen(new TitleScreen()),Component.literal("World not created"),Component.literal(explanation)));}
}
