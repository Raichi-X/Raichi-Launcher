package in.raichi.client.debug;

import com.mojang.blaze3d.platform.GLX;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.systems.GpuDevice;
import net.minecraft.Util;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.debug.DebugEntryMemory;
import net.minecraft.client.gui.components.debug.DebugScreenDisplayer;
import net.minecraft.resources.ResourceLocation;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** Native diagnostics are sampled, bounded and fail open to explicit unavailable rows. */
final class CompactDebugMetrics {
    private static CompletableFuture<String> cpu;
    private static GpuDevice gpu;
    private static List<String> gl=List.of("Graphics API · unavailable"),renderer=List.of("GPU renderer · unavailable");
    private static final DebugEntryMemory MEMORY=new DebugEntryMemory();
    private static long allocationAt;private static boolean allocationSampled;
    private static List<String> allocation=List.of("Native heap allocation estimate · collecting samples");
    private CompactDebugMetrics(){ }
    static List<String> cpu(){
        if(cpu==null)cpu=CompletableFuture.supplyAsync(()->CompactDebugModel.clean(GLX._getCpuInfo()),Util.backgroundExecutor()).orTimeout(10,TimeUnit.SECONDS).exceptionally(error->"unavailable");
        return List.of("CPU · "+cpu.getNow("checking cached hardware details"));
    }
    private static void graphics(){
        GpuDevice device=RenderSystem.tryGetDevice();if(device==gpu)return;gpu=device;
        if(device==null){gl=List.of("Graphics API · unavailable");renderer=List.of("GPU renderer · unavailable");return;}
        try{gl=List.of("Graphics API · "+device.getBackendName()+" "+device.getVersion(),"GPU vendor · "+device.getVendor());renderer=List.of("GPU renderer · "+device.getRenderer());}
        catch(RuntimeException ignored){gl=List.of("Graphics API · unavailable");renderer=List.of("GPU renderer · unavailable");}
    }
    static List<String> gl(){graphics();return gl;}
    static List<String> renderer(){graphics();return renderer;}
    static List<String> allocation(Minecraft mc){
        long now=System.nanoTime()/1_000_000;if(allocationSampled&&now>=allocationAt&&now-allocationAt<1_000)return allocation;
        boolean warmed=allocationSampled;allocationSampled=true;allocationAt=now;var collector=new Collector();
        try{
            // The vanilla entry owns its GC-aware allocation calculator; do not alter
            // the instance used by Minecraft's original debug overlay.
            MEMORY.display(collector,mc.level,null,null);
            allocation=warmed&&collector.rows.size()>1?List.of("Native heap estimate · "+collector.rows.get(1)):List.of("Native heap allocation estimate · collecting samples");
        }catch(RuntimeException ignored){allocation=List.of("Native heap allocation estimate · unavailable");}
        return allocation;
    }
    private static final class Collector implements DebugScreenDisplayer {
        final List<String> rows=new ArrayList<>();
        private void add(String line){if(rows.size()<8&&line!=null)rows.add(CompactDebugModel.clean(line));}
        @Override public void addPriorityLine(String line){add(line);}
        @Override public void addLine(String line){add(line);}
        @Override public void addToGroup(ResourceLocation group,Collection<String> lines){for(String line:lines){add(line);if(rows.size()>=8)break;}}
        @Override public void addToGroup(ResourceLocation group,String line){add(line);}
    }
}
