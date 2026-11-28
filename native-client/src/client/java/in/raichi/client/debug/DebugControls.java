package in.raichi.client.debug;

import com.mojang.blaze3d.platform.InputConstants;
import in.raichi.client.RaichiClient;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Uses Minecraft's own debug/chart actions; leaves native F3 combinations intact. */
public final class DebugControls {
    private static final DebugControlPolicy policy=new DebugControlPolicy();
    private static final Map<String,KeyMapping> bindings=new LinkedHashMap<>();
    private static Object level,player;
    private DebugControls(){ }
    public static void initialize(KeyMapping.Category category){
        for(var action:DebugControlPolicy.Action.values()){
            String id="debug_"+action.name().toLowerCase(java.util.Locale.ROOT);
            bindings.put(id,KeyBindingHelper.registerKeyBinding(new KeyMapping("key.raichi."+id,InputConstants.Type.KEYSYM,InputConstants.UNKNOWN.getValue(),category)));
        }
    }
    public static Map<String,KeyMapping> bindings(){return Collections.unmodifiableMap(bindings);}
    public static String label(String id){return switch(id){case "debug_overlay"->"Debug · show / hide information";case "debug_pie"->"Debug · profiler pie chart";case "debug_graph"->"Debug · frame and tick graphs";default->"Debug controls";};}
    public static void tick(Minecraft mc){
        if(level!=mc.level||player!=mc.player){level=mc.level;player=mc.player;policy.contextChanged(mc.debugEntries.isOverlayVisible());}
        boolean allowed=mc.level!=null&&mc.player!=null&&mc.screen==null&&mc.isWindowActive()&&!mc.options.hideGui&&RaichiClient.effectiveEnabled("compact_debug")&&!CompactDebug.externalProvider();
        var overlay=mc.getDebugOverlay();
        for(var action:DebugControlPolicy.Action.values()){
            var mapping=bindings.get("debug_"+action.name().toLowerCase(java.util.Locale.ROOT));if(mapping==null)continue;
            boolean clicked=false;while(mapping.consumeClick())clicked=true;
            if(policy.press(action,clicked,mapping.isDown(),allowed)){
                switch(action){case OVERLAY->mc.debugEntries.toggleDebugOverlay();case PIE->overlay.toggleProfilerChart();case GRAPH->overlay.toggleFpsCharts();}
            }
        }
        if(policy.openPie(mc.debugEntries.isOverlayVisible(),allowed,RaichiClient.CONFIG.compactDebugDefaultPie)&&!overlay.showProfilerChart())overlay.toggleProfilerChart();
    }
}
