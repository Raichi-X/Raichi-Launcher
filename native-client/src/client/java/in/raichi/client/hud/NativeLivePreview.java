package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import in.raichi.client.mixin.NativeHudPreviewAccess;
import in.raichi.client.mixin.BossPreviewAccess;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.scores.DisplaySlot;
import java.util.HashSet;
import java.util.Set;

/** Current-frame native callbacks. No retained graphics objects or synthetic server data. */
public final class NativeLivePreview {
    private static boolean measuring,drawing;
    private static final Set<String> available=new HashSet<>();
    private NativeLivePreview(){ }
    public static boolean measuring(){return measuring;}
    public static boolean drawing(){return drawing;}
    public static boolean available(String id){return available.contains(id);}
    public static void captured(String id){available.add(id);}
    public static void prepare(GuiGraphics g){
        available.clear();var mc=Minecraft.getInstance();if(mc.player==null||mc.level==null)return;
        measuring=true;g.enableScissor(0,0,0,0);
        try{for(String id:java.util.List.of("scoreboard","tab","bossbar","titles","audio_subtitles"))if(RaichiClient.effectiveEnabled(id)&&hasData(id))invoke(g,id);}
        finally{g.disableScissor();measuring=false;}
    }
    private static boolean hasData(String id){var mc=Minecraft.getInstance();return switch(id){
        case "audio_subtitles"->mc.options.showSubtitles().get();
        case "titles"->{var access=(NativeHudPreviewAccess)mc.gui;yield access.raichi$titleTime()>0&&access.raichi$titleText()!=null;}
        case "bossbar"->!((BossPreviewAccess)mc.gui.getBossOverlay()).raichi$events().isEmpty();
        case "tab"->mc.getConnection()!=null&&!mc.getConnection().getOnlinePlayers().isEmpty();
        default->true; // Original sidebar callback chooses the actual team objective.
    };}
    private static void invoke(GuiGraphics g,String id){
        var mc=Minecraft.getInstance();var tracker=mc.getDeltaTracker();var gui=(NativeHudPreviewAccess)mc.gui;
        switch(id){case "audio_subtitles"->gui.raichi$audioSubtitles().render(g);case "scoreboard"->gui.raichi$scoreboard(g,tracker);case "titles"->gui.raichi$title(g,tracker);case "bossbar"->mc.gui.getBossOverlay().render(g);case "tab"->mc.gui.getTabList().render(g,g.guiWidth(),mc.level.getScoreboard(),mc.level.getScoreboard().getDisplayObjective(DisplaySlot.LIST));}
    }
    public static boolean draw(GuiGraphics g,String id){if(!available(id))return false;drawing=true;try{invoke(g,id);return true;}finally{drawing=false;}}
}
