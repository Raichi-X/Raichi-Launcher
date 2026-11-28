package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.debug.CompactDebug;
import in.raichi.client.debug.CompactDebugModel;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import java.util.*;

/** Focused display, field and native-control pages; no repeated settings column. */
final class DebugPages {
    private DebugPages(){ }
    static int build(StudioSectionScreen screen,String tab,int y){var c=RaichiClient.CONFIG;var mc=screen.client();
        if(tab.equals("Display")){
            y=screen.toggle("Compact F3 panel · off by default",()->c.enabled("compact_debug"),()->c.setEnabled("compact_debug",!c.enabled("compact_debug")),y);
            y=screen.selector("Screen corner",List.of("LEFT","RIGHT"),()->c.compactDebugSide,value->value.equals("RIGHT")?"Top right":"Top left",value->c.compactDebugSide=value,y);
            y=screen.slider("Panel size",.75,1.25,.05,c.compactDebugScale,value->c.compactDebugScale=value,value->Math.round(value*100)+"%",y);
            y=screen.slider("Card opacity",0,1,.05,c.compactDebugOpacity,value->c.compactDebugOpacity=value,value->Math.round(value*100)+"%",y);
            y=screen.toggle("Gentle entrance animation",()->c.compactDebugAnimation,()->c.compactDebugAnimation=!c.compactDebugAnimation,y);
            y=screen.toggle("Fade opacity when entrance is enabled",()->c.compactDebugAlphaAnimation,()->c.compactDebugAlphaAnimation=!c.compactDebugAlphaAnimation,y);
            y=screen.toggle("Slide position when entrance is enabled",()->c.compactDebugPositionAnimation,()->c.compactDebugPositionAnimation=!c.compactDebugPositionAnimation,y);
            y=screen.toggle("Show compact help",()->c.compactDebugHelp,()->c.compactDebugHelp=!c.compactDebugHelp,y);
            y=screen.toggle("Keep HUD widgets beside F3",()->c.compactDebugKeepHud,()->c.compactDebugKeepHud=!c.compactDebugKeepHud,y);
        }else if(tab.equals("Fields")){
            for(var field:CompactDebugModel.FIELDS)y=screen.toggle(field.label(),()->c.compactDebugFields.contains(field.id()),()->{if(c.compactDebugFields.contains(field.id()))c.compactDebugFields.remove(field.id());else c.compactDebugFields.add(field.id());},y);
            y=screen.button(()->"Restore recommended fields",()->{c.compactDebugFields=new ArrayList<>(CompactDebugModel.DEFAULT_FIELDS);screen.rebuildPage("Recommended fields restored");},y);
        }else{
            y=screen.button(()->"Debug key bindings",()->mc.setScreen(new StudioBindingsScreen(screen,"Debug")),y);
            y=screen.toggle("Open profiler pie when debug information opens",()->c.compactDebugDefaultPie,()->c.compactDebugDefaultPie=!c.compactDebugDefaultPie,y);
            y=screen.button(()->"Minecraft key bindings",()->mc.setScreen(new net.minecraft.client.gui.screens.options.controls.KeyBindsScreen(screen,mc.options)),y);
            y=screen.button(()->"Original debug options",()->mc.setScreen(new net.minecraft.client.gui.screens.debug.DebugOptionsScreen()),y);
            y=screen.button(()->"Return to gameplay with F3",()->{if(mc.player==null){screen.message("Join a world to view live debug information");return;}mc.debugEntries.setOverlayVisible(true);mc.setScreen(null);},y);
            y=screen.button(()->"Use original F3 text",()->{c.setEnabled("compact_debug",false);screen.rebuildPage("Original F3 text restored; native options retained");},y);
            y=screen.button(()->CompactDebug.externalProvider()?"External debug provider keeps control":"Native profiler and charts stay available",()->screen.message(CompactDebug.externalProvider()?"BetterF3 is installed. Its debug screen remains in control.":"Original debug keys, profiler, FPS and network charts are retained."),y);
            y=screen.button(()->"Location fields follow privacy rules",()->screen.message("Reduced debug information and streamer coordinate privacy hide every location field. Server addresses are never displayed."),y);
            y=screen.button(()->"Recording indicator keeps its own space",()->screen.message("The panel leaves room for Replay Mod's original recording or paused indicator, including when Raichi's Replay controls are off."),y);
        }return y;
    }
    static void preview(GuiGraphics g,Font font,int x,int y,int w,int h){
        var mc=net.minecraft.client.Minecraft.getInstance();var c=RaichiClient.CONFIG;
        var snapshot=mc.player==null?new CompactDebugModel.Snapshot(Map.ofEntries(
            Map.entry("version",List.of("Minecraft · sample")),Map.entry("performance",List.of("FPS 144 · sample","Frame 6.9 ms · sample")),Map.entry("memory",List.of("Java memory 512 / 4096 MB · sample")),
            Map.entry("java",List.of("Java 21 · sample")),Map.entry("renderer",List.of("Rendered sections 120 · sample")),Map.entry("position",List.of("XYZ 120 / 64 / -240 · sample")),
            Map.entry("chunk",List.of("Chunk 7 / -15 · sample")),Map.entry("facing",List.of("Facing north · sample")),Map.entry("dimension",List.of("Dimension · Overworld · sample")),Map.entry("biome",List.of("Biome minecraft:plains · sample")),
            Map.entry("light",List.of("Light · block 0 · sky 15 · sample")),Map.entry("target",List.of("Target minecraft:stone · sample")),Map.entry("connection",List.of("Connection · sample")))):CompactDebug.snapshot();
        var lines=CompactDebugModel.lines(snapshot,c.compactDebugFields,CompactDebug.privacy(),32);
        StudioIcons.draw(g,"Debug",x+8,y+7,20,StudioTheme.ACCENT);StudioText.draw(g,font,mc.player==null?"Sample preview":"Client-observed preview",x+36,y+10,StudioTheme.TEXT,true);
        var box=CompactDebugModel.layout(w,Math.max(0,h-34),c.compactDebugScale,c.compactDebugSide.equals("RIGHT"),lines.size(),false);
        g.pose().pushMatrix();g.pose().translate(x,y+34);try{CompactDebug.paint(g,font,lines,box,1,c.compactDebugOpacity,c.compactDebugHelp);}finally{g.pose().popMatrix();}
    }
}
