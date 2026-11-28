package work.verification;
import in.raichi.client.RaichiClient;
import in.raichi.client.debug.CompactDebug;
import in.raichi.client.debug.CompactDebugModel;
import net.minecraft.client.Minecraft;
import net.minecraft.world.level.gamerules.GameRules;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.function.BiConsumer;

/** Reads real diagnostics and a short server-thread sample, only in the generated world. */
final class DebugDetailsCapture {
    private int stage,ticks;private boolean enabled,overlay,streamer,hideCoordinates,hideServer;
    private List<String> fields;private CompletableFuture<Boolean> spawnRule;private Map<String,List<String>> observed;
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>400)throw new AssertionError("Extended debug timed out: "+stage);var c=RaichiClient.CONFIG;
        switch(stage){
            case 0->{
                if(!Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))||mc.getSingleplayerServer()==null)throw new AssertionError("Extended debug requires the generated world");
                enabled=c.enabled("compact_debug");fields=new ArrayList<>(c.compactDebugFields);overlay=mc.debugEntries.isOverlayVisible();streamer=c.streamerMode;hideCoordinates=c.hideCoordinatesInStreamer;hideServer=c.hideServerInStreamer;
                c.modules.put("compact_debug",true);c.compactDebugFields=new ArrayList<>(CompactDebugModel.FIELDS.stream().map(CompactDebugModel.Field::id).toList());c.streamerMode=false;mc.setScreen(null);mc.debugEntries.setOverlayVisible(true);
                var server=mc.getSingleplayerServer();spawnRule=server.submit(()->{boolean previous=server.overworld().getGameRules().get(GameRules.SPAWN_MOBS);server.overworld().getGameRules().set(GameRules.SPAWN_MOBS,true,server);return previous;});stage=1;ticks=0;
            }
            case 1->{
                if(ticks<45||!spawnRule.isDone())return false;observed=CompactDebug.snapshot().values();
                if(observed.getOrDefault("spawn",List.of()).stream().noneMatch(row->row.startsWith("Integrated spawnable chunks "))&&ticks<200)return false;
                for(String key:List.of("cpu","gl","display","allocation","sounds","post_effect","block_position","chunk_source","difficulty","spawn"))check.accept(observed.containsKey(key)&&!observed.get(key).isEmpty()&&observed.get(key).size()<=3,"Extended F3 supplies bounded actual or explicit unavailable rows for "+key);
                check.accept(String.join(" ",observed.get("display")).contains(mc.getWindow().getWidth()+" × "+mc.getWindow().getHeight()),"F3 framebuffer diagnostics match the actual game window");
                check.accept(observed.get("spawn").getFirst().startsWith("Integrated spawnable chunks "),"F3 spawn sample comes from the active integrated server’s existing spawn state");
                check.accept(String.join(" ",observed.get("difficulty")).contains("Local difficulty ")&&!String.join(" ",observed.get("difficulty")).contains("waiting"),"F3 local difficulty is sampled from the already loaded integrated chunk");
                capture.accept("42-live-debug-details.png",()->{c.streamerMode=true;c.hideCoordinatesInStreamer=true;c.hideServerInStreamer=true;stage=2;ticks=0;});
            }
            case 2->{
                if(ticks<15)return false;String visible=String.join("|",CompactDebugModel.lines(CompactDebug.snapshot(),c.compactDebugFields,CompactDebug.privacy(),32));
                check.accept(!visible.contains("Integrated spawnable chunks")&&!visible.contains("Client cache")&&!visible.contains("Local difficulty")&&!visible.contains("Block ")&&visible.contains("Location hidden"),"Extended chunk, difficulty and spawn diagnostics obey the same location privacy rules");
                capture.accept("43-live-debug-details-private.png",()->{c.modules.put("compact_debug",enabled);c.compactDebugFields=fields;c.streamerMode=streamer;c.hideCoordinatesInStreamer=hideCoordinates;c.hideServerInStreamer=hideServer;mc.debugEntries.setOverlayVisible(overlay);var server=mc.getSingleplayerServer();boolean previous=spawnRule.join();server.execute(()->server.overworld().getGameRules().set(GameRules.SPAWN_MOBS,previous,server));c.save();stage=3;ticks=0;});
            }
            case 3->{Files.writeString(mc.gameDirectory.toPath().resolve("debug-details-verification.json"),new com.google.gson.GsonBuilder().setPrettyPrinting().create().toJson(Map.of("result","PASS","observed",observed,"scope","Real selected client diagnostics, server-thread loaded-chunk/spawn sample and privacy in a generated integrated world. Remote server estimates and arbitrary provider shader details are not claimed.")));return true;}
            default->throw new AssertionError("Unknown extended debug phase");
        }return false;
    }
}
