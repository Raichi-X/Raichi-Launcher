package work.verification;

import com.google.gson.*;
import in.raichi.client.launcher.LauncherWorldCreation;
import in.raichi.client.launcher.ProfileSwitchBridge;
import in.raichi.client.launcher.WorldCreationSpec;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.levelgen.FlatLevelSource;
import net.minecraft.world.level.storage.LevelResource;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

/** Disposable managed-context fixture. Minecraft itself generates and saves every accepted world. */
public final class LauncherWorldCreationCapture implements ClientModInitializer {
    private Path game,output,context,target;private String mode,session,nonce,id;private JsonObject payload,original;
    private final ScheduledExecutorService heartbeat=Executors.newSingleThreadScheduledExecutor(r->{var t=new Thread(r,"Verification world context");t.setDaemon(true);return t;});
    private volatile boolean active=true;private volatile Throwable heartbeatError;private boolean finished,pending;private int stage,ticks,assertions;private long started;
    private net.minecraft.client.server.IntegratedServer saving;private CompletableFuture<Void> inspected;
    private JsonObject settings;private byte[] existingBytes,resultBeforeReplay;private Path replayTarget;
    public static boolean enabled(){return Set.of("normal","flat","invalid","existing").contains(System.getProperty("raichi.worldCreationVerification",""));}
    @Override public void onInitializeClient(){
        try{
            mode=System.getProperty("raichi.worldCreationVerification");game=FabricLoader.getInstance().getGameDir().toRealPath();
            if(!game.equals(Path.of(java.util.Objects.requireNonNull(System.getProperty("raichi.verification.game"), "Pass a marked disposable game path")).toRealPath())||!Files.isRegularFile(game.resolve("RAICHI_DISPOSABLE_VERIFICATION")))throw new IllegalStateException("World fixture refused outside the marked game");
            output=Path.of(System.getProperty("raichi.worldCreationOutput")).toAbsolutePath().normalize();
            if(!output.getParent().getFileName().toString().equals("native-creation-v78")||Files.exists(output.resolve("runtime-report.json")))throw new IllegalStateException("Use a new native world verification output");Files.createDirectories(output);
            session=UUID.randomUUID().toString();nonce=UUID.randomUUID().toString().replace("-","")+UUID.randomUUID().toString().replace("-","");id=UUID.randomUUID().toString();
            payload=new JsonObject();payload.addProperty("id",id);payload.addProperty("folder","Raichi-Verification-"+id.substring(0,8));payload.addProperty("name",mode.equals("flat")?"Flat 世界 🚀":"मेरा संसार 世界 🚀");payload.addProperty("seed",mode.equals("flat")?"Raichi 世界":"8675309");payload.addProperty("mode",mode.equals("flat")?"survival":"creative");payload.addProperty("difficulty",mode.equals("flat")?"hard":"peaceful");payload.addProperty("terrain",mode.equals("flat")?"flat":"normal");payload.addProperty("hardcore",mode.equals("flat"));payload.addProperty("commands",!mode.equals("flat"));payload.addProperty("structures",mode.equals("flat"));payload.addProperty("bonusChest",!mode.equals("flat"));
            if(mode.equals("invalid"))payload.addProperty("terrain","unsafe");original=payload.deepCopy();target=game.resolve("saves").resolve(payload.get("folder").getAsString());
            if(Files.exists(target))throw new IllegalStateException("Fixture world must be a fresh target");
            if(mode.equals("existing")){Files.createDirectories(target);existingBytes="UNRELATED EXISTING WORLD SENTINEL".getBytes(java.nio.charset.StandardCharsets.UTF_8);Files.write(target.resolve("existing-preserved.txt"),existingBytes,StandardOpenOption.CREATE_NEW);}
            context=output.resolve("profile-handoff").resolve(UUID.randomUUID().toString()).resolve("context.json");Files.createDirectories(context.getParent());publish();
            System.setProperty("raichi.launcherBridge",context.toString());ProfileSwitchBridge.refresh();heartbeat.scheduleAtFixedRate(()->{try{publish();}catch(Throwable error){heartbeatError=error;}},1,1,TimeUnit.SECONDS);
            Files.writeString(output.resolve("fixture.json"),new GsonBuilder().setPrettyPrinting().create().toJson(Map.of("case",mode,"pid",ProcessHandle.current().pid(),"context",context.toString(),"expected",original))+"\n");started=System.nanoTime();ClientTickEvents.END_CLIENT_TICK.register(this::tick);
        }catch(Exception error){throw new IllegalStateException("Could not install isolated world creation fixture",error);}
    }
    private synchronized void publish()throws Exception{
        var document=new JsonObject();document.addProperty("protocol",1);document.addProperty("sessionId",session);document.addProperty("nonce",nonce);document.addProperty("pid",ProcessHandle.current().pid());document.addProperty("currentProfileId",session);document.addProperty("active",active);document.addProperty("updated",System.currentTimeMillis());document.addProperty("expires",System.currentTimeMillis()+15000);document.addProperty("totalProfiles",1);var profiles=new JsonArray();var profile=new JsonObject();profile.addProperty("id",session);profile.addProperty("name","Isolated world creation");profile.addProperty("version","1.21.11");profile.addProperty("loader","fabric");profile.addProperty("client",true);profiles.add(profile);document.add("profiles",profiles);document.add("worldCreation",payload.deepCopy());
        Path temporary=context.getParent().resolve(UUID.randomUUID()+".pending");Files.writeString(temporary,document.toString(),StandardOpenOption.CREATE_NEW);try{
            // Windows may temporarily deny replacement while the native reader
            // holds the previous context. Keep atomic publication and bound the
            // retry; do not turn a short reader overlap into a fixture failure.
            for(int attempt=0;;attempt++){
                try{Files.move(temporary,context,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);break;}
                catch(AccessDeniedException busy){if(attempt>=12)throw busy;Thread.sleep(25);}
            }
        }finally{Files.deleteIfExists(temporary);}
    }
    private void tick(Minecraft mc){if(finished||pending)return;try{
        if(heartbeatError!=null)throw new IllegalStateException("Fixture heartbeat failed",heartbeatError);if(System.nanoTime()-started>600_000_000_000L)throw new AssertionError("World fixture timed out stage "+stage+" state "+LauncherWorldCreation.state());
        ticks++;
        if(stage==0){
            if(mode.equals("invalid")||mode.equals("existing")){
                if(!LauncherWorldCreation.state().equals("error")||!Files.isRegularFile(context.getParent().resolve("world-creation-result.json")))return;
                var result=JsonParser.parseString(Files.readString(context.getParent().resolve("world-creation-result.json"))).getAsJsonObject();check(result.get("status").getAsString().equals("error")&&result.get("id").getAsString().equals(id),"Invalid/existing-world request reports an owned error");check(mc.level==null&&mc.getSingleplayerServer()==null,"Rejected request never opens a world");
                if(mode.equals("existing")){try(var files=Files.list(target)){check(files.count()==1&&Arrays.equals(existingBytes,Files.readAllBytes(target.resolve("existing-preserved.txt"))),"Existing unrelated world folder and bytes remain untouched");}}else check(!Files.exists(target),"Invalid terrain creates no world folder");
                resultBeforeReplay=Files.readAllBytes(context.getParent().resolve("world-creation-result.json"));payload=original.deepCopy();payload.addProperty("terrain","normal");String next=UUID.randomUUID().toString();payload.addProperty("id",next);payload.addProperty("folder","Raichi-Replay-"+next.substring(0,8));replayTarget=game.resolve("saves").resolve(payload.get("folder").getAsString());publish();mc.setScreen(new TitleScreen());ProfileSwitchBridge.refresh();stage=3;ticks=0;return;
            }
            if(!LauncherWorldCreation.state().equals("created")||mc.level==null||mc.player==null||mc.getSingleplayerServer()==null)return;
            check(mc.screen==null&&mc.getOverlay()==null,"Created status waits until loading terrain and resource overlays have closed");
            check(mc.getSingleplayerServer().getWorldPath(LevelResource.ROOT).toAbsolutePath().normalize().equals(target),"Launcher request opens exactly its newly reserved world folder");
            var spec=WorldCreationSpec.parse(original);var server=mc.getSingleplayerServer();inspected=new CompletableFuture<>();server.execute(()->{try{
                var data=server.getWorldData();var options=data.worldGenOptions();long expectedSeed=mode.equals("flat")?(long)"Raichi 世界".hashCode():8675309L;
                check(data.getLevelName().equals(spec.name()),"Actual generated world preserves its Unicode display name");check(data.getGameType()==(mode.equals("flat")?GameType.SURVIVAL:GameType.CREATIVE),"Actual integrated-server game mode matches launcher choice");check(data.getDifficulty().getKey().equals(spec.difficulty()),"Actual integrated-server difficulty matches launcher choice");check(data.isHardcore()==spec.hardcore()&&data.isAllowCommands()==spec.commands(),"Actual Hardcore and command settings match launcher choice");check(options.seed()==expectedSeed,"Actual generated seed matches numeric or standard Minecraft textual seed semantics");check(options.generateStructures()==spec.structures()&&options.generateBonusChest()==spec.bonusChest(),"Actual structure and bonus-chest settings match launcher choice");check(data.isFlatWorld()==mode.equals("flat")&&(server.overworld().getChunkSource().getGenerator() instanceof FlatLevelSource)==mode.equals("flat"),"Actual generator matches Normal versus Flat without custom level data");
                settings=new JsonObject();settings.addProperty("name",data.getLevelName());settings.addProperty("mode",data.getGameType().getName());settings.addProperty("difficulty",data.getDifficulty().getKey());settings.addProperty("seed",options.seed());settings.addProperty("structures",options.generateStructures());settings.addProperty("bonusChest",options.generateBonusChest());settings.addProperty("hardcore",data.isHardcore());settings.addProperty("commands",data.isAllowCommands());settings.addProperty("flat",data.isFlatWorld());inspected.complete(null);
            }catch(Throwable error){inspected.completeExceptionally(error);}});stage=1;ticks=0;return;
        }
        if(stage==1){if(!inspected.isDone()||ticks<30)return;inspected.join();var result=JsonParser.parseString(Files.readString(context.getParent().resolve("world-creation-result.json"))).getAsJsonObject();check(result.get("status").getAsString().equals("created")&&result.get("id").getAsString().equals(id)&&result.get("pid").getAsLong()==ProcessHandle.current().pid(),"Created acknowledgement belongs to the actual live Minecraft process and request");pending=true;Screenshot.grab(mc.gameDirectory,"world-creation-"+mode+".png",mc.getMainRenderTarget(),1,message->mc.execute(()->{try{Files.move(game.resolve("screenshots/world-creation-"+mode+".png"),output.resolve("world-created.png"));saving=mc.getSingleplayerServer();mc.disconnectFromWorld(Component.literal("Verified world creation; saving isolated fixture"));stage=2;ticks=0;pending=false;}catch(Exception error){fail(mc,error);}}));return;}
        if(stage==2){if(saving!=null&&!saving.isStopped())return;check(Files.isRegularFile(target.resolve("level.dat"))&&Files.size(target.resolve("level.dat"))>32,"Minecraft's normal save writes a nonempty level.dat after disconnect");check(Files.isRegularFile(target.resolve("RAICHI_CREATED_WORLD")),"New world provenance marker remains separate from Minecraft data");complete(mc);return;}
        if(stage==3&&ticks>=50){check(mc.level==null&&mc.getSingleplayerServer()==null&&!Files.exists(replayTarget),"Consumed launcher session cannot create a replacement world after returning to title");check(Arrays.equals(resultBeforeReplay,Files.readAllBytes(context.getParent().resolve("world-creation-result.json"))),"One-use rejection does not overwrite the original request result");complete(mc);}
    }catch(Throwable error){fail(mc,error);}}
    private void check(boolean condition,String label)throws Exception{if(!condition)throw new AssertionError(label);assertions++;Files.writeString(output.resolve("status.txt"),"PASS "+label+"\n",StandardOpenOption.CREATE,StandardOpenOption.APPEND);}
    private void complete(Minecraft mc)throws Exception{var report=new LinkedHashMap<String,Object>();report.put("status","PASS");report.put("case",mode);report.put("assertions",assertions);report.put("nativeVersion",FabricLoader.getInstance().getModContainer("raichi-client").orElseThrow().getMetadata().getVersion().getFriendlyString());report.put("namespace",FabricLoader.getInstance().isDevelopmentEnvironment()?"development":"production");report.put("worldFolder",target.toString());report.put("expected",original);report.put("actualSettings",settings);report.put("scope","Actual new-world adapter consumes an exact live synthetic managed context, uses the original Minecraft generator/save path, and reports owned status. Positive cases inspect the actual integrated-server settings and save a world; negative cases preserve existing files and prove one-use rejection. No account or personal world files used.");Files.writeString(output.resolve("runtime-report.json"),new GsonBuilder().setPrettyPrinting().create().toJson(report)+"\n");finished=true;active=false;heartbeat.shutdownNow();publish();mc.stop();}
    private void fail(Minecraft mc,Throwable error){if(finished)return;finished=true;heartbeat.shutdownNow();try{Files.writeString(output.resolve("runtime-report.json"),new GsonBuilder().setPrettyPrinting().create().toJson(Map.of("status","FAILED","case",mode,"assertions",assertions,"error",error.toString()))+"\n");}catch(Exception ignored){}error.printStackTrace();mc.stop();}
}
