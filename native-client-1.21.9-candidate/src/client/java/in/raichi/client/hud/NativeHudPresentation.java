package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig.HudPlacement;
import in.raichi.client.ui.StudioText;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.network.chat.FormattedText;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.scores.Objective;
import net.minecraft.world.scores.PlayerScoreEntry;
import net.minecraft.world.scores.PlayerTeam;
import net.minecraft.network.chat.numbers.StyledFormat;
import java.util.Comparator;

/** Scoped presentation of the original native HUD. No replacement scoreboard or tab data model. */
public final class NativeHudPresentation {
    public record Bounds(int x,int y,int width,int height) { }
    private record Scope(String id,HudPlacement appearance) { }
    private static final ThreadLocal<Scope> CURRENT=new ThreadLocal<>();
    private record Captured(Bounds bounds,Object level,int viewportWidth,int viewportHeight,String font) { }
    private static String fontKey(HudPlacement p){return HudAppearance.font(p,false)+":"+RaichiClient.CONFIG.nativeHudCleanFont;}
    private static final java.util.Map<String,Captured> LAST_BOUNDS=new java.util.HashMap<>();
    public static HudVisualRenderer.Size editorSize(String id,HudPlacement p,HudVisualRenderer.Size fallback){
        var captured=LAST_BOUNDS.get(id);var mc=Minecraft.getInstance();
        if(captured==null||!captured.font().equals(fontKey(p))||captured.level()!=mc.level||captured.viewportWidth()!=mc.getWindow().getGuiScaledWidth()||captured.viewportHeight()!=mc.getWindow().getGuiScaledHeight())return fallback;
        double textSize=HudAppearance.textSize(p);return new HudVisualRenderer.Size((int)Math.ceil(captured.bounds().width()*textSize)+p.padding*2,(int)Math.ceil(captured.bounds().height()*textSize)+p.padding*2);
    }
    private NativeHudPresentation() { }
    public static boolean nativeWidget(String id){return id.equals("audio_subtitles")||id.equals("scoreboard")||id.equals("bossbar")||id.equals("titles")||id.equals("tab");}
    public static boolean active(String id){return RaichiClient.presentationEnabled(id);}
    public static HudPlacement appearance(){var s=CURRENT.get();return s==null?null:s.appearance();}
    public static String scopeId(){var s=CURRENT.get();return s==null?"":s.id();}
    public static FormattedText text(FormattedText text){return text instanceof Component component?text(component):text;}
    public static Component text(Component text){
        var p=appearance();if(p==null||!RaichiClient.CONFIG.nativeHudCleanFont||!HudAppearance.outline(p)||!FontDescription.DEFAULT.equals(text.getStyle().getFont()))return text;
        // Child components with their own fonts/colors retain those explicit overrides.
        return text.copy().withStyle(s->{var styled=s.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi",HudAppearance.font(p,false)))).withBold(false);return s.getColor()==null?styled.withColor(p.textArgb):styled;});
    }
    public static int opacity(int color,double opacity){return (int)Math.round(255*Math.max(0,Math.min(1,opacity)))<<24|(color&0xFFFFFF);}
    public static Bounds scoreboardBounds(GuiGraphics g,Objective objective){
        var mc=Minecraft.getInstance();var board=objective.getScoreboard();var format=objective.numberFormatOrDefault(StyledFormat.SIDEBAR_DEFAULT);
        var scores=board.listPlayerScores(objective).stream().filter(e->!e.isHidden()).sorted(Comparator.comparingInt(PlayerScoreEntry::value).reversed().thenComparing(PlayerScoreEntry::owner,String.CASE_INSENSITIVE_ORDER)).limit(15).toList();
        int width=mc.font.width(text(objective.getDisplayName()));
        for(var score:scores){var name=PlayerTeam.formatNameForTeam(board.getPlayersTeam(score.owner()),score.ownerName());var number=score.formatValue(format);int numberWidth=RaichiClient.CONFIG.scoreboardNumbers?mc.font.width(text(number)):0;width=Math.max(width,mc.font.width(text(name))+(numberWidth>0?mc.font.width(": ")+numberWidth:0));}
        int bottom=g.guiHeight()/2+scores.size()*9/3;
        return new Bounds(g.guiWidth()-width-5,bottom-scores.size()*9-10,width+4,scores.size()*9+10);
    }
    public static void renderScoreboard(GuiGraphics g,Objective objective,Runnable original){
        if(!active("scoreboard")){original.run();return;}
        inScope("scoreboard",()->{var bounds=scoreboardBounds(g,objective);position(g,"scoreboard",bounds,original);});
    }
    public static void renderBossbar(GuiGraphics g,java.util.Collection<? extends net.minecraft.world.BossEvent> events,Runnable original){
        if(!active("bossbar")||events.isEmpty()){original.run();return;}
        int rows=Math.min(events.size(),Math.max(1,(g.guiHeight()/3-12)/19+1));
        inScope("bossbar",()->{int width=182,index=0;for(var event:events){if(index++>=rows)break;width=Math.max(width,Minecraft.getInstance().font.width(text(event.getName())));}position(g,"bossbar",new Bounds(g.guiWidth()/2-width/2,3,width,Math.max(19,rows*19)),original);});
    }
    public static void renderTitles(GuiGraphics g,Component title,Component subtitle,Runnable original){
        if(!active("titles")){original.run();return;}
        // Transform about the original title centre, keeping native fade timing and subtitle composition.
        inScope("titles",()->{var font=Minecraft.getInstance().font;int width=Math.max(title==null?0:font.width(text(title))*4,subtitle==null?0:font.width(text(subtitle))*2);width=Math.max(20,width);position(g,"titles",new Bounds(g.guiWidth()/2-width/2,g.guiHeight()/2-40,width,68),original);});
    }
    public static void renderAudioSubtitles(GuiGraphics g,java.util.function.Supplier<Bounds> bounds,Runnable original){
        if(!active("audio_subtitles")){original.run();return;}
        inScope("audio_subtitles",()->{var measured=bounds.get();if(measured.height()<=0){original.run();return;}position(g,"audio_subtitles",measured,original);});
    }
    public static void renderTab(GuiGraphics g,java.util.function.Supplier<Bounds> measured,Runnable original){
        if(!active("tab")){original.run();return;}
        inScope("tab",()->position(g,"tab",measured.get(),original));
    }
    private static void inScope(String id,Runnable original){
        var previous=CURRENT.get();CURRENT.set(new Scope(id,RaichiClient.CONFIG.placement(id)));
        try{original.run();}finally{if(previous==null)CURRENT.remove();else CURRENT.set(previous);}
    }
    private static void position(GuiGraphics g,String id,Bounds bounds,Runnable original){
        var p=RaichiClient.CONFIG.placement(id);double scale=Math.max(.35,Math.min(3,p.scale*RaichiClient.CONFIG.hudGlobalScale*RaichiClient.CREATOR.accessibilityScale()));
        double textScale=HudAppearance.textSize(p);
        int width=(int)Math.ceil((bounds.width()*textScale+p.padding*2)*scale),height=(int)Math.ceil((bounds.height()*textScale+p.padding*2)*scale);
        scale=HudGeometry.fitScale(scale,(int)Math.ceil(bounds.width()*textScale)+p.padding*2,(int)Math.ceil(bounds.height()*textScale)+p.padding*2,g.guiWidth(),g.guiHeight());
        width=HudGeometry.extent((int)Math.ceil(bounds.width()*textScale)+p.padding*2,scale);height=HudGeometry.extent((int)Math.ceil(bounds.height()*textScale)+p.padding*2,scale);
        var placed=HudGeometry.bounds(p,g.guiWidth(),g.guiHeight(),width,height);int x=placed.x(),y=placed.y();
        LAST_BOUNDS.put(id,new Captured(bounds,Minecraft.getInstance().level,g.guiWidth(),g.guiHeight(),fontKey(p)));
        if(NativeLivePreview.measuring()){
            NativeLivePreview.captured(id);original.run();return;
        }
        if(NativeLivePreview.drawing()){
            g.pose().pushMatrix();try{g.pose().translate(p.padding,p.padding);g.pose().scale((float)textScale,(float)textScale);g.pose().translate(-bounds.x(),-bounds.y());original.run();}finally{g.pose().popMatrix();}return;
        }
        boolean hidden=p.hidden||!HudVisibility.visible(id)||!RaichiClient.CREATOR.shouldRenderWidget(id);
        g.pose().pushMatrix();if(hidden)g.enableScissor(0,0,0,0);
        try{
            // Draw a single card in screen pixels, matching editor radius/shadow/blur units.
            if(!id.equals("titles")&&!id.equals("tab"))card(g,x,y,width,height,p);
            g.pose().translate(x,y);g.pose().scale((float)scale,(float)scale);g.pose().translate(p.padding,p.padding);g.pose().scale((float)textScale,(float)textScale);g.pose().translate(-bounds.x(),-bounds.y());
            original.run();
        }finally{if(hidden)g.disableScissor();g.pose().popMatrix();}
    }
    private static void card(GuiGraphics g,int x,int y,int width,int height,HudPlacement p){
        if(p.background){
            HudBlur.draw(g,x,y,width,height,p.cornerRadius,p.backgroundBlur,false);
            if(p.cardShadow&&p.opacity>0&&!RaichiClient.CONFIG.hudEffectsPerformanceMode)StudioText.shadow(g,x,y+p.shadowOffset,width,height,p.shadowRadius,opacity(p.shadowArgb,p.shadowOpacity));
            int base=RaichiClient.CONFIG.highContrast?0xFF000000:p.backgroundArgb==0?RaichiClient.CONFIG.hudBackgroundArgb:p.backgroundArgb;
            StudioText.rounded(g,x,y,width,height,p.cornerRadius,opacity(base,RaichiClient.CONFIG.highContrast?Math.max(.82,p.opacity):p.opacity));
        }
        if(p.outline)StudioText.roundedOutline(g,x,y,width,height,p.cornerRadius,opacity(p.borderArgb,p.borderOpacity));
    }
    public static void scoreboardBackground(GuiGraphics g,int x1,int y1,int x2,int y2,int vanillaColor){
        var p=appearance();if(p==null){g.fill(x1,y1,x2,y2,vanillaColor);return;}
        if(!p.background||NativeLivePreview.drawing()||NativeLivePreview.measuring())return;
        int color=opacity(p.backgroundArgb==0?RaichiClient.CONFIG.hudBackgroundArgb:p.backgroundArgb,p.opacity);
        int pad=p.padding;
        if(p.cardShadow&&!RaichiClient.CONFIG.hudEffectsPerformanceMode)StudioText.shadow(g,x1-pad,y1-pad+p.shadowOffset,x2-x1+pad*2,y2-y1+pad*2,p.shadowRadius,opacity(p.shadowArgb,p.shadowOpacity));
        HudBlur.draw(g,x1-pad,y1-pad,x2-x1+pad*2,y2-y1+pad*2,p.cornerRadius,p.backgroundBlur,false);
        StudioText.rounded(g,x1-pad,y1-pad,x2-x1+pad*2,y2-y1+pad*2,p.cornerRadius,color);
        if(p.outline)StudioText.roundedOutline(g,x1-pad,y1-pad,x2-x1+pad*2,y2-y1+pad*2,p.cornerRadius,opacity(p.borderArgb,p.borderOpacity));
    }
}
