package in.raichi.client.debug;

import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.MobCategory;
import java.util.ArrayList;
import java.util.List;

/** Copies existing local-server values on its own thread. Never loads/scans chunks. */
final class IntegratedDebugMetrics {
    private static final DebugSampleCache CACHE=new DebugSampleCache();
    private IntegratedDebugMetrics(){ }
    static void bind(Minecraft mc){CACHE.bind(mc.level,mc.getSingleplayerServer(),mc.level==null?null:mc.level.dimension());}
    private static long now(){return System.nanoTime()/1_000_000;}
    static void sample(Minecraft mc){
        bind(mc);var server=mc.getSingleplayerServer();if(server==null||mc.level==null||mc.player==null)return;
        var request=CACHE.begin(now());if(request.isEmpty())return;
        var dimension=mc.level.dimension();BlockPos position=mc.player.blockPosition().immutable();
        try{server.execute(()->{
            List<String> difficulty=List.of("Local difficulty · unavailable"),spawn=List.of("Integrated spawn state · unavailable");
            try{
                var level=server.getLevel(dimension);
                if(level!=null){
                    var source=level.getChunkSource();
                    // getChunkNow does not schedule generation or wait for a missing chunk.
                    var chunk=source.getChunkNow(Math.floorDiv(position.getX(),16),Math.floorDiv(position.getZ(),16));
                    if(chunk!=null){var value=level.getCurrentDifficultyAt(position);difficulty=List.of(String.format(java.util.Locale.ROOT,"Local difficulty %.2f · integrated world",value.getEffectiveDifficulty()));}
                    else difficulty=List.of("Local difficulty · chunk not loaded");
                    var state=source.getLastSpawnState();
                    if(state!=null){
                        var rows=new ArrayList<String>();rows.add("Integrated spawnable chunks "+state.getSpawnableChunkCount());
                        var counts=state.getMobCategoryCounts();var line=new StringBuilder();int n=0;
                        for(var category:MobCategory.values()){if(n++>0)line.append(" · ");line.append(category.getName()).append(' ').append(counts.getInt(category));if(n%4==0){rows.add(line.toString());line.setLength(0);}}
                        if(!line.isEmpty())rows.add(line.toString());spawn=rows;
                    }
                }
            }catch(RuntimeException ignored){/* A stopping integrated world exposes unavailable data. */}
            CACHE.publish(request.get(),new DebugSampleCache.Values(difficulty,spawn),now());
        });}catch(RuntimeException ignored){CACHE.publish(request.get(),new DebugSampleCache.Values(List.of("Local difficulty · unavailable"),List.of("Integrated spawn state · unavailable")),now());}
    }
    static List<String> difficulty(Minecraft mc){bind(mc);return CACHE.current(now()).map(DebugSampleCache.Values::difficulty).orElseGet(()->List.of(mc.getSingleplayerServer()==null?"Local difficulty · server data unavailable":"Local difficulty · waiting for integrated world"));}
    static List<String> spawn(Minecraft mc){bind(mc);return CACHE.current(now()).map(DebugSampleCache.Values::spawn).orElseGet(()->List.of(mc.getSingleplayerServer()==null?"Spawn state · unavailable on remote servers":"Integrated spawn state · waiting for sample"));}
}
