package in.raichi.client.debug;

import in.raichi.client.RaichiClient;
import in.raichi.client.ui.StudioIcons;
import in.raichi.client.ui.StudioText;
import in.raichi.client.ui.StudioTheme;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.SharedConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.phys.HitResult;
import java.util.*;

/** No world scans, requests, native-option writes or remote-server estimates. */
public final class CompactDebug {
    private static CompactDebugModel.Snapshot cached=new CompactDebugModel.Snapshot(Map.of());
    private static Object level,player;private static long sampledAt,visibleAt;private static boolean failed;
    private static final String CLIENT_VERSION=FabricLoader.getInstance().getModContainer("raichi-client").map(mod->mod.getMetadata().getVersion().getFriendlyString()).orElse("development");
    private static final boolean EXTERNAL=FabricLoader.getInstance().isModLoaded("betterf3");
    private CompactDebug(){ }
    public static void normalize(in.raichi.client.config.ClientConfig c){
        c.compactDebugFields=CompactDebugModel.fields(c.compactDebugFields);
        c.compactDebugScale=Double.isFinite(c.compactDebugScale)?Math.clamp(c.compactDebugScale,.75,1.25):1;
        c.compactDebugOpacity=Double.isFinite(c.compactDebugOpacity)?Math.clamp(c.compactDebugOpacity,0,1):.8;
        if(!"LEFT".equals(c.compactDebugSide)&&!"RIGHT".equals(c.compactDebugSide))c.compactDebugSide="LEFT";
    }
    private static void context(Minecraft mc){
        if(level!=mc.level||player!=mc.player){level=mc.level;player=mc.player;sampledAt=0;cached=new CompactDebugModel.Snapshot(Map.of());IntegratedDebugMetrics.bind(mc);}
    }
    public static void observeContext(Minecraft mc){
        context(mc);
        if(mc.level==null||mc.screen!=null||mc.options.hideGui||!mc.debugEntries.isOverlayVisible())visibleAt=0;
    }
    public static boolean active(){var mc=Minecraft.getInstance();context(mc);return !failed&&!EXTERNAL&&RaichiClient.presentationEnabled("compact_debug")&&mc.isGameLoadFinished()&&mc.player!=null&&mc.level!=null&&mc.screen==null&&mc.debugEntries.isOverlayVisible()&&!mc.options.hideGui;}
    public static boolean externalProvider(){return EXTERNAL;}
    /** Replay 2.6.27's icon ends at GUI y26; retain eight pixels of separation. */
    public static int providerTopInset(){return in.raichi.client.creator.RecordingBridge.nativeIndicator(Minecraft.getInstance()).reservesTop()?34:0;}
    public static boolean hidesHud(){return active()&&!RaichiClient.CONFIG.compactDebugKeepHud;}
    public static void failure(Throwable error){if(!failed){failed=true;RaichiClient.reportError("compact-debug-render",error);}}
    public static CompactDebugModel.Privacy privacy(){var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;return new CompactDebugModel.Privacy(mc.showOnlyReducedInfo(),c.streamerMode&&c.hideCoordinatesInStreamer,c.streamerMode&&c.hideServerInStreamer);}
    public static CompactDebugModel.Snapshot snapshot(){
        var mc=Minecraft.getInstance();context(mc);long now=System.nanoTime();if(sampledAt!=0&&now-sampledAt<250_000_000L)return cached;
        sampledAt=now;var values=new LinkedHashMap<String,List<String>>();var selected=RaichiClient.CONFIG.compactDebugFields;
        values.put("version",List.of("Minecraft "+SharedConstants.getCurrentVersion().name(),"Raichi "+CLIENT_VERSION));
        var perf=RaichiClient.PERF;values.put("performance",perf.sampleCount()<20?List.of("FPS "+mc.getFps(),"Frame pacing · collecting samples"):List.of("FPS "+mc.getFps()+" · average "+perf.averageFps()+" · 1% low "+perf.onePercentLow(),String.format(Locale.ROOT,"Frame %.1f ms · p95 %.1f ms",perf.averageFrameMs(),perf.p95FrameMs())));
        values.put("memory",List.of("Java memory "+perf.usedMemoryMb()+" / "+perf.maxMemoryMb()+" MB"));
        values.put("java",List.of("Java "+System.getProperty("java.version","unknown")));
        if(selected.contains("cpu"))values.put("cpu",CompactDebugMetrics.cpu());
        if(selected.contains("gl"))values.put("gl",CompactDebugMetrics.gl());
        if(selected.contains("allocation"))values.put("allocation",CompactDebugMetrics.allocation(mc));
        if(selected.contains("display")){var window=mc.getWindow();values.put("display",List.of("Framebuffer "+window.getWidth()+" × "+window.getHeight(),"GUI "+window.getGuiScaledWidth()+" × "+window.getGuiScaledHeight()+" · scale "+window.getGuiScale()));}
        if(selected.contains("sounds")){try{values.put("sounds",List.of("Sound engine · "+mc.getSoundManager().getDebugString()));}catch(RuntimeException ignored){values.put("sounds",List.of("Sound engine · unavailable"));}}
        if(selected.contains("post_effect")){
            var effect=mc.gameRenderer.currentPostEffect();var rows=new ArrayList<String>();rows.add("Vanilla post effect · "+(effect==null?"none":effect));
            if(FabricLoader.getInstance().isModLoaded("iris")||FabricLoader.getInstance().isModLoaded("optifine"))rows.add("Provider shader-pack details · unavailable");values.put("post_effect",rows);
        }
        if(mc.player!=null&&mc.level!=null){
            var position=mc.player.blockPosition();boolean loaded=mc.level.hasChunkAt(position);
            values.put("position",List.of(String.format(Locale.ROOT,"XYZ %.2f / %.2f / %.2f",mc.player.getX(),mc.player.getY(),mc.player.getZ())));
            values.put("block_position",List.of("Block "+position.getX()+" / "+position.getY()+" / "+position.getZ()));
            values.put("chunk",List.of("Chunk "+Math.floorDiv(position.getX(),16)+" / "+Math.floorDiv(position.getZ(),16)+" · section "+Math.floorDiv(position.getY(),16)));
            values.put("facing",List.of(String.format(Locale.ROOT,"Facing %s · yaw %.1f° · pitch %.1f°",mc.player.getDirection().getName(),mc.player.getYRot(),mc.player.getXRot())));
            values.put("dimension",List.of("Dimension "+mc.level.dimension().identifier()));
            values.put("biome",List.of(loaded?"Biome "+mc.level.getBiome(position).unwrapKey().map(key->key.identifier().toString()).orElse("unknown"):"Biome · chunk not loaded"));
            values.put("light",List.of(loaded?"Light · block "+mc.level.getBrightness(LightLayer.BLOCK,position)+" · sky "+mc.level.getBrightness(LightLayer.SKY,position):"Light · chunk not loaded"));
            if(mc.hitResult instanceof net.minecraft.world.phys.BlockHitResult hit&&hit.getType()==HitResult.Type.BLOCK&&mc.level.hasChunkAt(hit.getBlockPos()))values.put("target",List.of("Target "+BuiltInRegistries.BLOCK.getKey(mc.level.getBlockState(hit.getBlockPos()).getBlock())));
            else if(mc.crosshairPickEntity!=null)values.put("target",List.of("Target "+BuiltInRegistries.ENTITY_TYPE.getKey(mc.crosshairPickEntity.getType())));
            else values.put("target",List.of("Target · none observed"));
            var rendererRows=new ArrayList<>(List.of(mc.levelRenderer.getSectionStatistics(),mc.levelRenderer.getEntityStatistics()));if(selected.contains("renderer"))rendererRows.addAll(CompactDebugMetrics.renderer());values.put("renderer",rendererRows);
            if(selected.contains("chunk_source")){try{values.put("chunk_source",List.of("Client cache · "+mc.level.gatherChunkSourceStats(),"Client loaded chunks "+mc.level.getChunkSource().getLoadedChunksCount()));}catch(RuntimeException ignored){values.put("chunk_source",List.of("Client chunk cache · unavailable"));}}
            if(selected.contains("difficulty")||selected.contains("spawn"))IntegratedDebugMetrics.sample(mc);
            if(selected.contains("difficulty")){var difficultyRows=new ArrayList<String>();difficultyRows.add("Reported difficulty · "+mc.level.getDifficulty().getSerializedName());difficultyRows.addAll(IntegratedDebugMetrics.difficulty(mc));values.put("difficulty",difficultyRows);}
            if(selected.contains("spawn"))values.put("spawn",IntegratedDebugMetrics.spawn(mc));
            var info=mc.getConnection()==null?null:mc.getConnection().getPlayerInfo(mc.player.getUUID());
            values.put("connection",List.of(mc.hasSingleplayerServer()?"Connection · singleplayer":info!=null&&info.getLatency()>=0?"Connection · multiplayer · "+info.getLatency()+" ms":"Connection · multiplayer · latency unavailable"));
        }
        return cached=new CompactDebugModel.Snapshot(values);
    }
    public static void render(GuiGraphics g){
        if(!active()){visibleAt=0;return;}long now=System.nanoTime();if(visibleAt==0)visibleAt=now;
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;var overlay=mc.getDebugOverlay();
        var lines=CompactDebugModel.lines(snapshot(),c.compactDebugFields,privacy(),32);
        boolean charts=overlay.showProfilerChart()||overlay.showFpsCharts()||overlay.showNetworkCharts();
        var box=CompactDebugModel.layout(g.guiWidth(),g.guiHeight(),c.compactDebugScale,c.compactDebugSide.equals("RIGHT"),lines.size(),charts,providerTopInset());
        var animation=CompactDebugModel.animation(now-visibleAt,!c.compactDebugAnimation||c.reducedMotion||c.hudEffectsPerformanceMode,c.compactDebugAlphaAnimation,c.compactDebugPositionAnimation);
        paint(g,mc.font,lines,box,animation.alpha(),animation.position(),c.compactDebugOpacity,c.compactDebugHelp);
    }
    /** Same typography, scale, geometry and background in gameplay and the settings preview. */
    public static void paint(GuiGraphics g,net.minecraft.client.gui.Font font,List<String> lines,CompactDebugModel.Layout box,double fade,double opacity,boolean help){
        paint(g,font,lines,box,fade,fade,opacity,help);
    }
    public static void paint(GuiGraphics g,net.minecraft.client.gui.Font font,List<String> lines,CompactDebugModel.Layout box,double fade,double position,double opacity,boolean help){
        if(box.width()<72||box.height()<56||box.rows()==0)return;
        g.pose().pushMatrix();g.pose().scale((float)box.scale(),(float)box.scale());g.pose().translate(box.x(),box.y()+(float)((1-position)*3));
        try{
            int background=StudioTheme.opacity(StudioTheme.alpha(0xFF101823,(int)Math.round(opacity*255)),fade);
            StudioText.rounded(g,0,0,box.width(),box.height(),6,background);StudioText.roundedOutline(g,0,0,box.width(),box.height(),6,StudioTheme.opacity(StudioTheme.STROKE,fade));
            StudioIcons.draw(g,"Debug",9,9,16,StudioTheme.opacity(StudioTheme.ACCENT,fade));StudioText.draw(g,font,"Compact debug",32,9,StudioTheme.opacity(StudioTheme.TEXT,fade),true);
            for(int i=0;i<box.rows();i++)StudioText.draw(g,font,StudioText.fit(font,lines.get(i),box.width()-20,false),10,32+i*18,StudioTheme.opacity(StudioTheme.MUTED,fade),false);
            if(help&&box.width()>=180)StudioText.draw(g,font,StudioText.fit(font,lines.size()>box.rows()?box.rows()+" of "+lines.size()+" rows · choose fewer fields":"Native F3 & charts remain available",box.width()-20,false),10,box.height()-18,StudioTheme.opacity(StudioTheme.FAINT,fade),false);
        }finally{g.pose().popMatrix();}
    }
}
