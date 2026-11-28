package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.ui.StudioTheme;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.network.chat.Style;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Premium independent-widget HUD renderer used both in game and by HUD Studio. */
public final class HudManager {
    public record Widget(String id, String label, int width, int height) { }
    private record CacheEntry(String value, long at) { }

    private final List<Widget> widgets = List.of(
        new Widget("elytra_tools","Elytra Tools",230,38),
        new Widget("damage_feedback","Observed Attack Damage",230,58),
        new Widget("team_view","Nearby Team",240,100),
        new Widget("jump_timing","Jump Timing",190,30),
        new Widget("training_stats","Training Stats",210,54),
        new Widget("ground_trace","Ground Height Graph",190,74),
        new Widget("fps", "FPS", 84, 14),
        new Widget("fps_average", "Average FPS", 100, 14),
        new Widget("fps_low", "1% Low FPS", 100, 14),
        new Widget("frame_time", "Frame Time", 110, 14),
        new Widget("tps", "Server Timing", 220, 40),
        new Widget("cps", "CPS", 92, 14),
        new Widget("cps_left", "Left CPS", 88, 14),
        new Widget("cps_right", "Right CPS", 88, 14),
        new Widget("coordinates", "Coordinates", 320, 14),
        new Widget("keystrokes", "Keystrokes", 96, 30),
        new Widget("ping", "Ping", 76, 14),
        new Widget("armor", "Armor", 150, 14),
        new Widget("potions", "Effects", 180, 34),
        new Widget("walking", "Movement", 104, 14),
        new Widget("sprint_status", "Sprint", 104, 14),
        new Widget("crouch_status", "Crouch", 104, 14),
        new Widget("clock", "Clock", 74, 14),
        new Widget("direction", "Direction", 108, 14),
        new Widget("biome", "Biome", 130, 14),
        new Widget("speed", "Speed", 100, 14),
        new Widget("session", "Session", 112, 14),
        new Widget("memory", "Memory", 132, 14),
        new Widget("performance", "Frame Pacing", 196, 40),
        new Widget("inventory", "Inventory", 166, 22),
        new Widget("action_bar", "Action Bar", 220, 16),
        new Widget("waypoints", "Waypoints", 180, 30),
        new Widget("server_status", "Server", 170, 14),
        new Widget("replay_status", "Replay", 110, 14),
        new Widget("voice_status", "Voice", 110, 14),
        new Widget("stopwatch","Timers",180,34),
        new Widget("creator_status", "Creator", 190, 14),
        new Widget("reach","Reach",94,14),
        new Widget("combo","Combo",94,14),
        new Widget("totem_counter","Totem Uses",156,26),
        new Widget("item_counter","Item Counters",160,45),
        new Widget("potion_counter","Healing Supplies",160,26),
        new Widget("cooldowns","Cooldowns",160,26),
        new Widget("attack_cooldown","Attack Readiness",128,14),
        new Widget("health","Health",128,14),
        new Widget("hunger","Hunger",100,14),
        new Widget("saturation","Saturation",110,14),
        new Widget("world_day","World Day",104,14),
        new Widget("game_time","Game Time",112,14),
        new Widget("pack_display","Resource Packs",180,26),
        new Widget("target_info","Target Information",180,26),
        new Widget("arrow_count","Arrows",140,14),
        new Widget("pearl_count","Pearls",140,14),
        new Widget("totem_inventory_count","Carried Totems",140,14),
        new Widget("golden_apple_count","Golden Apples",140,14),
        new Widget("enchanted_apple_count","Enchanted Apples",140,14),
        new Widget("healing_potion_count","Healing Potions",140,14),
        new Widget("soup_count","Soups",140,14),
        new Widget("momentum","Momentum",170,26),
        new Widget("view_angles","View Angles",170,26),
        new Widget("height_limit","World Height",140,26),
        new Widget("tab","Player List",210,64),
        new Widget("scoreboard","Scoreboard",160,64),
        new Widget("bossbar","Boss Bars",182,24),
        new Widget("titles","Titles",220,60),
        new Widget("shader_pack_display","Shader Pack",180,14),
        new Widget("rendered_chunks","Rendered Chunks",130,14),
        new Widget("audio_subtitles","Audio Subtitles",180,45),
        new Widget("item_tracker","Item History",190,48),
        new Widget("horse_stats","Mount Stats",180,42),
        new Widget("minimap","Surface Minimap",12,200)
    );

    // Static/slow widget cache. High-frequency widgets intentionally bypass it.
    private final Map<String, CacheEntry> lineCache = new LinkedHashMap<>();
    private final long sessionStartedAt = System.nanoTime();
    private String settlingWidget;
    private long settlingAt;
    private final Map<String,in.raichi.client.ui.SmoothValue> keyAnimations=new java.util.HashMap<>();
    private long keyAnimatedAt;
    public void settleWidget(String id){settlingWidget=id;settlingAt=System.nanoTime();}

    public List<Widget> widgets() { return widgets; }
    public Widget widget(String id) { return widgets.stream().filter(w -> w.id().equals(id)).findFirst().orElse(null); }

    private double effectiveScale(Widget w) {
        return effectiveScale(w,RaichiClient.CONFIG.placement(w.id()));
    }
    private double effectiveScale(Widget w,ClientConfig.HudPlacement placement) {
        double moduleScale = placement.scale;
        if ("action_bar".equals(w.id())) moduleScale *= RaichiClient.CONFIG.actionBarScale;
        // Persisted module/global/accessibility multipliers used to stack without a
        // final bound. A stale config could therefore turn otherwise normal labels
        // into screen-sized text. Keep the combined in-game scale within a usable range.
        return Math.max(.35, Math.min(3.0,
            moduleScale * RaichiClient.CONFIG.hudGlobalScale * RaichiClient.CREATOR.accessibilityScale()));
    }

    private final Map<String,List<String>> editorLineCache=new java.util.HashMap<>();
    private boolean editorFrozen;
    public void freezeEditor(boolean frozen){editorFrozen=frozen;if(!frozen)editorLineCache.clear();}
    public void beginEditorFrame(){if(!editorFrozen)editorLineCache.clear();}
    private List<String> editorLines(String id){
        return editorLineCache.computeIfAbsent(id,key->{
            var mc=Minecraft.getInstance();List<String> live=mc.player==null?List.of():lines(key,mc,false);
            return live.isEmpty()&&!(key.equals("armor")&&mc.player!=null)?previewLines(key):List.copyOf(live);
        });
    }
    private boolean sampleVisual(String id,boolean editor){
        // Empty equipped slots are real live data, not a request for diamond samples.
        if(id.equals("armor"))return editor&&Minecraft.getInstance().player==null;
        return editor&&(NativeHudPresentation.nativeWidget(id)?!NativeLivePreview.available(id):!HudVisualRenderer.hasContent(id,false));
    }
    private HudVisualRenderer.Size editorSize(Widget w,ClientConfig.HudPlacement p,int screenWidth){
        if(HudVisualRenderer.structured(w.id()))return HudVisualRenderer.size(w.id(),p,sampleVisual(w.id(),true));
        if(w.id().equals("inventory"))return new HudVisualRenderer.Size(162+p.padding*2,Math.clamp(RaichiClient.CONFIG.inventoryRows,1,3)*18+p.padding*2);
        if(w.id().equals("keystrokes"))return new HudVisualRenderer.Size(KeyTileLayout.WIDTH+p.padding*2,KeyTileLayout.HEIGHT+p.padding*2);
        var values=editorLines(w.id());return new HudVisualRenderer.Size(rawTextWidth(w,p,values,screenWidth),rawTextHeight(w,p,values));
    }
    private double drawScale(Widget w,ClientConfig.HudPlacement p,int rawWidth,int rawHeight,int viewportWidth,int viewportHeight){
        return HudGeometry.fitScale(effectiveScale(w,p),rawWidth,rawHeight,viewportWidth,viewportHeight);
    }
    private int viewportHeight(){return Minecraft.getInstance().getWindow().getGuiScaledHeight();}
    public HudGeometry.Bounds placementBounds(Widget w,int screenWidth,int screenHeight){
        var p=RaichiClient.CONFIG.placement(w.id());var size=editorSize(w,p,screenWidth);
        double scale=drawScale(w,p,size.width(),size.height(),screenWidth,screenHeight);
        return HudGeometry.bounds(p,screenWidth,screenHeight,HudGeometry.extent(size.width(),scale),HudGeometry.extent(size.height(),scale));
    }
    public int scaledWidth(Widget w){return scaledWidth(w,Minecraft.getInstance().getWindow().getGuiScaledWidth());}
    public int scaledWidth(Widget w,int screenWidth){return placementBounds(w,screenWidth,viewportHeight()).width();}
    public int scaledHeight(Widget w){return scaledHeight(w,Minecraft.getInstance().getWindow().getGuiScaledWidth());}
    public int scaledHeight(Widget w,int screenWidth){return placementBounds(w,screenWidth,viewportHeight()).height();}
    public int resolvedX(Widget w,int screenWidth){return placementBounds(w,screenWidth,viewportHeight()).x();}
    public int resolvedY(Widget w,int screenHeight){return resolvedY(w,screenHeight,Minecraft.getInstance().getWindow().getGuiScaledWidth());}
    public int resolvedY(Widget w,int screenHeight,int screenWidth){return placementBounds(w,screenWidth,screenHeight).y();}
    public void setAbsolutePosition(Widget w,int absoluteX,int absoluteY,int screenWidth,int screenHeight){
        var bounds=placementBounds(w,screenWidth,screenHeight);
        HudGeometry.setPosition(RaichiClient.CONFIG.placement(w.id()),absoluteX,absoluteY,screenWidth,screenHeight,bounds.width(),bounds.height());
    }
    /** Remove clamped multiplier dead zones while dragging a size handle. */
    public double resizedScale(Widget w,double startScale,double factor){
        var p=RaichiClient.CONFIG.placement(w.id());var copy=p.copy();copy.scale=startScale;
        double multiplier=RaichiClient.CONFIG.hudGlobalScale*RaichiClient.CREATOR.accessibilityScale();
        if(w.id().equals("action_bar"))multiplier*=RaichiClient.CONFIG.actionBarScale;
        return Math.clamp(effectiveScale(w,copy)*Math.max(.01,factor)/Math.max(.001,multiplier),.35,2.5);
    }

    public void render(GuiGraphics g, boolean editor) {
        render(g, editor, null);
    }

    /**
     * Current layout rendered in a dashboard stage. The selected widget is
     * included even when disabled/hidden, without enabling or moving it in game.
     * Data and item/effect artwork come from the existing live/sample renderers.
     */
    public void renderDashboardPreview(GuiGraphics g,String selectedId,int x,int y,int width,int height){
        renderDashboardPreview(g,selectedId,x,y,width,height,false);
    }
    /** A readable appearance preview, centered on a copy of the selected widget. */
    public void renderFocusedDashboardPreview(GuiGraphics g,String selectedId,int x,int y,int width,int height){
        renderDashboardPreview(g,selectedId,x,y,width,height,true);
    }
    private void renderDashboardPreview(GuiGraphics g,String selectedId,int x,int y,int width,int height,boolean focusSelected){
        if(width<=0||height<=0)return;
        var window=Minecraft.getInstance().getWindow();
        final int virtualWidth=focusSelected?400:Math.max(1,window.getGuiScaledWidth());
        final int virtualHeight=focusSelected?Math.max(1,(int)Math.round(virtualWidth*(double)height/width)):Math.max(1,window.getGuiScaledHeight());
        var stage=HudPreviewViewport.fit(x,y,width,height,virtualWidth,virtualHeight);
        g.enableScissor(x,y,x+width,y+height);
        g.pose().pushMatrix();
        try{
            g.pose().translate(stage.x(),stage.y());g.pose().scale(stage.scale(),stage.scale());
            var preview=new in.raichi.client.ui.StudioPreviewGraphics(g,virtualWidth,virtualHeight);
            HudBlur.editorRegion(preview,0,0,virtualWidth,virtualHeight);
            NativeLivePreview.prepare(preview);
            // Paint selection last so it stays inspectable where saved positions overlap.
            if(!focusSelected)for(var w:widgets)if(!w.id().equals(selectedId)&&dashboardVisible(w,selectedId))drawDashboardWidget(preview,w,false);
            var selected=widget(selectedId);
            if(selected!=null)drawDashboardWidget(preview,selected,true,focusSelected);
        }finally{g.pose().popMatrix();g.disableScissor();}
    }

    /** True when any visible dashboard element currently needs existing sample data. */
    public boolean dashboardPreviewUsesSample(String selectedId){
        for(var w:widgets)if(dashboardVisible(w,selectedId)&&previewUsesSample(w.id()))return true;
        return false;
    }

    /** Read-only selection hit test using the same virtual viewport and measured bounds. */
    public String dashboardWidgetAt(String selectedId,int x,int y,int width,int height,double mouseX,double mouseY){
        if(width<=0||height<=0||mouseX<x||mouseY<y||mouseX>=x+width||mouseY>=y+height)return null;
        var window=Minecraft.getInstance().getWindow();
        int virtualWidth=Math.max(1,window.getGuiScaledWidth()),virtualHeight=Math.max(1,window.getGuiScaledHeight());
        var stage=HudPreviewViewport.fit(x,y,width,height,virtualWidth,virtualHeight);
        if(!stage.contains(mouseX,mouseY))return null;
        double localX=stage.localX(mouseX),localY=stage.localY(mouseY);
        var selected=widget(selectedId);
        if(selected!=null&&dashboardContains(selected,localX,localY,virtualWidth,virtualHeight))return selected.id();
        for(int i=widgets.size()-1;i>=0;i--){var w=widgets.get(i);if(dashboardVisible(w,selectedId)&&dashboardContains(w,localX,localY,virtualWidth,virtualHeight))return w.id();}
        return null;
    }

    private boolean dashboardVisible(Widget w,String selectedId){
        if(w.id().equals(selectedId))return true;
        var c=RaichiClient.CONFIG;var placement=c.hud==null?null:c.hud.get(w.id());
        return c.modules!=null&&Boolean.TRUE.equals(c.modules.get(w.id()))&&RaichiClient.POLICY.allowed(w.id())&&(placement==null||!placement.hidden);
    }
    private ClientConfig.HudPlacement dashboardPlacement(Widget w){
        var c=RaichiClient.CONFIG;var saved=c.hud==null?null:c.hud.get(w.id());
        if(saved!=null)return saved.copy();
        var fallback=new ClientConfig.HudPlacement(8,8);
        if(c.globalHudAppearance!=null)HudAppearance.copy(c.globalHudAppearance,fallback);
        return fallback;
    }
    private List<String> dashboardLines(String id){
        var live=lines(id,Minecraft.getInstance(),false);
        return live.isEmpty()?previewLines(id):live;
    }
    private HudVisualRenderer.Size dashboardSize(Widget w,ClientConfig.HudPlacement p,int viewportWidth){
        if(HudVisualRenderer.structured(w.id()))return HudVisualRenderer.size(w.id(),p,sampleVisual(w.id(),true));
        if(w.id().equals("inventory"))return new HudVisualRenderer.Size(162+p.padding*2,Math.clamp(RaichiClient.CONFIG.inventoryRows,1,3)*18+p.padding*2);
        if(w.id().equals("keystrokes"))return new HudVisualRenderer.Size(KeyTileLayout.WIDTH+p.padding*2,KeyTileLayout.HEIGHT+p.padding*2);
        var values=dashboardLines(w.id());return new HudVisualRenderer.Size(rawTextWidth(w,p,values,viewportWidth),rawTextHeight(w,p,values));
    }
    private HudGeometry.Bounds dashboardBounds(Widget w,ClientConfig.HudPlacement p,int width,int height){
        var size=dashboardSize(w,p,width);double scale=drawScale(w,p,size.width(),size.height(),width,height);
        return HudGeometry.bounds(p,width,height,HudGeometry.extent(size.width(),scale),HudGeometry.extent(size.height(),scale));
    }
    private boolean dashboardContains(Widget w,double x,double y,int width,int height){
        var b=dashboardBounds(w,dashboardPlacement(w),width,height);
        return x>=b.x()&&y>=b.y()&&x<b.x()+b.width()&&y<b.y()+b.height();
    }
    private void drawDashboardWidget(GuiGraphics g,Widget w,boolean selected){
        drawDashboardWidget(g,w,selected,false);
    }
    private void drawDashboardWidget(GuiGraphics g,Widget w,boolean selected,boolean centered){
        try{
            var p=dashboardPlacement(w);var mc=Minecraft.getInstance();
            if(centered){p.anchor="MIDDLE_CENTER";p.x=0;p.y=0;}
            if(w.id().equals("inventory")){
                var bounds=dashboardBounds(w,p,g.guiWidth(),g.guiHeight());
                renderInventory(g,mc,w,p,bounds.x(),bounds.y(),true,false,false);
            }else if(w.id().equals("keystrokes"))renderKeyTiles(g,mc,w,p,true,false);
            else if(HudVisualRenderer.structured(w.id()))renderVisualWidget(g,w,p,true,false,false);
            else renderTextWidget(g,mc,w,p,dashboardLines(w.id()),false,false);
            if(selected){
                var b=dashboardBounds(w,p,g.guiWidth(),g.guiHeight());
                in.raichi.client.ui.StudioText.roundedOutline(g,b.x()-1,b.y()-1,b.width()+2,b.height()+2,Math.max(2,p.cornerRadius),0xBBA981FF);
            }
        }catch(Throwable ignored){
            // Optional native integrations have the same isolation as the gameplay HUD.
        }
    }

    public void render(GuiGraphics g, boolean editor, String selectedId) {
        if (!editor && RaichiClient.CONFIG.vanillaLook) return;
        if (!editor && in.raichi.client.debug.CompactDebug.hidesHud()) return;
        Minecraft mc = Minecraft.getInstance();
        if(editor)NativeLivePreview.prepare(g);
        for (Widget w : widgets) {
            boolean settling=false;
            try {
                if (!(editor ? RaichiClient.CONFIG.enabled(w.id()) && RaichiClient.POLICY.allowed(w.id()) : RaichiClient.effectiveEnabled(w.id()))) continue;
                if (!editor && !RaichiClient.CREATOR.shouldRenderWidget(w.id())) continue;
                // These native elements render once through scoped wrappers. Editor samples are separate.
                if(!editor&&NativeHudPresentation.nativeWidget(w.id()))continue;
                ClientConfig.HudPlacement p = RaichiClient.CONFIG.placement(w.id());
                if (!editor && (p.hidden || !HudVisibility.visible(w.id()))) continue;
                double settle=(System.nanoTime()-settlingAt)/140_000_000.0;
                if(editor&&w.id().equals(settlingWidget)&&settle>=0&&settle<1
                    &&!RaichiClient.CONFIG.reducedMotion&&!RaichiClient.CONFIG.hudEffectsPerformanceMode){
                    int cx=resolvedX(w,g.guiWidth())+scaledWidth(w,g.guiWidth())/2;
                    int cy=resolvedY(w,g.guiHeight(),g.guiWidth())+scaledHeight(w,g.guiWidth())/2;
                    float s=(float)(1+.018*Math.sin(Math.PI*settle)*(1-settle));
                    g.pose().pushMatrix();g.pose().translate(cx,cy);g.pose().scale(s,s);g.pose().translate(-cx,-cy);settling=true;
                }

                if ("inventory".equals(w.id())) {
                    int x = resolvedX(w, g.guiWidth());
                    int y = resolvedY(w, g.guiHeight(),g.guiWidth());
                    renderInventory(g, mc, w, p, x, y, editor,editor&&w.id().equals(selectedId));
                    continue;
                }

                if ("keystrokes".equals(w.id())) {
                    renderKeyTiles(g,mc,w,p,editor,editor && w.id().equals(selectedId));
                    continue;
                }
                if(HudVisualRenderer.structured(w.id())){
                    if(HudVisualRenderer.hasContent(w.id(),editor))renderVisualWidget(g,w,p,editor,editor&&w.id().equals(selectedId));
                    continue;
                }
                List<String> lines = lines(w.id(), mc, editor);
                if (lines.isEmpty() && !editor) continue;
                if (lines.isEmpty()) lines = List.of(w.label());
                renderTextWidget(g, mc, w, p, lines, editor, editor && w.id().equals(selectedId));
            } catch (Throwable ignored) {
                // A single optional HUD widget must never be able to crash the game.
            } finally {if(settling)g.pose().popMatrix();}
        }
        if (RaichiClient.effectiveEnabled("light_overlay") && RaichiClient.CREATOR.shouldRenderWidget("light_overlay")) {
            try { renderLightOverlay(g, editor); } catch (Throwable ignored) { }
        }
    }

    private void renderKeyTiles(GuiGraphics g,Minecraft mc,Widget w,ClientConfig.HudPlacement p,boolean editor,boolean selected) {
        long now=System.nanoTime();double seconds=keyAnimatedAt==0?0:(now-keyAnimatedAt)/1_000_000_000.0;keyAnimatedAt=now;
        float scale=(float)drawScale(w,p,KeyTileLayout.WIDTH+p.padding*2,KeyTileLayout.HEIGHT+p.padding*2,g.guiWidth(),g.guiHeight());
        int sw=HudGeometry.extent(KeyTileLayout.WIDTH+p.padding*2,scale),sh=HudGeometry.extent(KeyTileLayout.HEIGHT+p.padding*2,scale);
        int x=anchoredX(p,g.guiWidth(),sw),y=anchoredY(p,g.guiHeight(),sh),pad=p.padding;
        if(p.background)for(var tile:KeyTileLayout.TILES){
            int bx=x+(int)Math.round((tile.x()+pad)*scale),by=y+(int)Math.round((tile.y()+pad)*scale);
            int bw=(int)Math.ceil(tile.width()*scale),bh=(int)Math.ceil(tile.height()*scale);
            if(p.cardShadow&&!RaichiClient.CONFIG.hudEffectsPerformanceMode)in.raichi.client.ui.StudioText.shadow(g,bx,by+p.shadowOffset,bw,bh,p.shadowRadius,applyOpacity(p.shadowArgb,p.shadowOpacity));
            HudBlur.draw(g,bx,by,bw,bh,p.cornerRadius,p.backgroundBlur,editor);
        }
        if(selected) {
            in.raichi.client.ui.StudioText.roundedOutline(g,x,y,sw,sh,5,p.locked?0xFF798394:0xFFB7ABF5);
            if(!p.locked)in.raichi.client.ui.HudResizeHandles.draw(g,x,y,sw,sh);
        }
        g.pose().pushMatrix();
        try {
            g.pose().translate(x,y);g.pose().scale(scale,scale);
            for(var tile:KeyTileLayout.TILES) {
                var key=switch(tile.action()) {
                    case "forward" -> mc.options.keyUp; case "left" -> mc.options.keyLeft;
                    case "back" -> mc.options.keyDown; case "right" -> mc.options.keyRight;
                    case "jump" -> mc.options.keyJump; case "sneak" -> mc.options.keyShift;
                    case "sprint" -> mc.options.keySprint;default -> null;
                };
                boolean mouse=tile.action().startsWith("mouse_");
                boolean pressed=!editor&&(mouse?org.lwjgl.glfw.GLFW.glfwGetMouseButton(mc.getWindow().handle(),tile.action().equals("mouse_left")?0:1)==org.lwjgl.glfw.GLFW.GLFW_PRESS:key.isDown());
                var animation=keyAnimations.computeIfAbsent(tile.action(),id->new in.raichi.client.ui.SmoothValue());animation.target(pressed?1:0);
                double amount=animation.advance(seconds,editor||RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);
                int tx=tile.x()+pad,ty=tile.y()+pad;
                int accent=p.separateLabelStyle?p.labelArgb:RaichiClient.CONFIG.hudAccentArgb;
                if(p.background) in.raichi.client.ui.StudioText.rounded(g,tx,ty,tile.width(),tile.height(),p.cornerRadius,
                    applyOpacity(in.raichi.client.ui.StudioTheme.blend(effectiveKeyBackground(p),accent,amount),p.opacity));
                if(p.outline||amount>.01) in.raichi.client.ui.StudioText.roundedOutline(g,tx,ty,tile.width(),tile.height(),p.cornerRadius,
                    applyOpacity(in.raichi.client.ui.StudioTheme.blend(p.borderArgb,accent,amount),(p.outline?p.borderOpacity:0)*(1-amount)+.85*amount));
                String keyName=mouse?tile.action().equals("mouse_left")?"LMB":"RMB":key.getTranslatedKeyMessage().getString();
                if(keyName.equalsIgnoreCase("Left Shift"))keyName="Shift";
                if(keyName.equalsIgnoreCase("Left Control"))keyName="Ctrl";
                double textSize=Math.min(HudAppearance.textSize(p),(tile.height()-6)/9.0);
                Component label=styled(fitLine(mc.font,keyName,(int)((tile.width()-6)/textSize),p),p);
                int color=applyOpacity(p.hidden?0xFF798394:p.textArgb,p.textOpacity);
                int labelY=ty+(tile.height()-(int)Math.ceil(9*textSize))/2;
                if(p.labelVisible&&(tile.action().equals("sneak")||tile.action().equals("sprint"))) {
                    textSize=Math.min(textSize,1.1);
                    labelY=ty+3;
                    var hint=Component.literal(tile.action().equals("sneak")?"Crouch":"Sprint");
                    if(HudAppearance.outline(p))hint.withStyle(s->s.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi",HudAppearance.font(p,true)))));
                    else hint.withStyle(s->s.withBold(p.labelBold));
                    g.drawString(mc.font,hint,tx+(tile.width()-mc.font.width(hint))/2,ty+13,applyOpacity(accent,p.textOpacity),false);
                }
                g.pose().pushMatrix();try{g.pose().translate(tx+(tile.width()-(float)(mc.font.width(label)*textSize))/2,labelY);g.pose().scale((float)textSize,(float)textSize);g.drawString(mc.font,label,0,0,color,p.shadow);}finally{g.pose().popMatrix();}
            }
        } finally {g.pose().popMatrix();}
    }
    private static int effectiveKeyBackground(ClientConfig.HudPlacement p) { return p.backgroundArgb==0?0xFF101725:p.backgroundArgb; }

    private void renderVisualWidget(GuiGraphics g,Widget w,ClientConfig.HudPlacement p,boolean editor,boolean selected){
        renderVisualWidget(g,w,p,editor,selected,editor);
    }
    private void renderVisualWidget(GuiGraphics g,Widget w,ClientConfig.HudPlacement p,boolean editor,boolean selected,boolean editorChrome){
        boolean sample=sampleVisual(w.id(),editor);
        var size=HudVisualRenderer.size(w.id(),p,sample);float scale=(float)drawScale(w,p,size.width(),size.height(),g.guiWidth(),g.guiHeight());
        int sw=HudGeometry.extent(size.width(),scale),sh=HudGeometry.extent(size.height(),scale);
        int x=anchoredX(p,g.guiWidth(),sw),y=anchoredY(p,g.guiHeight(),sh);
        if(p.background){
            HudBlur.draw(g,x,y,sw,sh,p.cornerRadius,p.backgroundBlur,editor);
            if(p.cardShadow&&p.opacity>0&&!RaichiClient.CONFIG.hudEffectsPerformanceMode)in.raichi.client.ui.StudioText.shadow(g,x,y+p.shadowOffset,sw,sh,p.shadowRadius,applyOpacity(p.shadowArgb,p.shadowOpacity));
            int bg=RaichiClient.CONFIG.highContrast?0xFF000000:p.backgroundArgb==0?RaichiClient.CONFIG.hudBackgroundArgb:p.backgroundArgb;
            fillRoundedCard(g,x,y,sw,sh,p.cornerRadius,applyOpacity(bg,RaichiClient.CONFIG.highContrast?Math.max(.82,p.opacity):p.opacity));
        }
        if(p.outline||editorChrome)in.raichi.client.ui.StudioText.roundedOutline(g,x,y,sw,sh,p.cornerRadius,selected?p.locked?0xFF798394:StudioTheme.ACCENT:editorChrome?0x447E788C:applyOpacity(p.borderArgb,p.borderOpacity));
        g.pose().pushMatrix();try{g.pose().translate(x,y);g.pose().scale(scale,scale);HudVisualRenderer.draw(g,w.id(),p,size,sample,line->styled(line,p));}finally{g.pose().popMatrix();}
        if(selected&&!p.locked)in.raichi.client.ui.HudResizeHandles.draw(g,x,y,sw,sh);
    }

    private void renderTextWidget(GuiGraphics g, Minecraft mc, Widget w, ClientConfig.HudPlacement p, List<String> lines, boolean editor, boolean selected) {
        List<String> fittedLines = fittedLines(w, p, lines, g.guiWidth());
        int measuredWidth=0;
        for(String line:fittedLines)measuredWidth=Math.max(measuredWidth,mc.font.width(styled(line,p)));
        double textScale=HudAppearance.textSize(p);
        int rawWidth = Math.max(24,(int)Math.ceil(measuredWidth*textScale)+Math.max(0,p.padding)*2+textIconReserve(w,p));
        int rawHeight = rawTextHeight(w,p, fittedLines);
        float scale=(float)drawScale(w,p,rawWidth,rawHeight,g.guiWidth(),g.guiHeight());
        int pad = Math.max(0, p.padding);
        int spacing = Math.max(0, p.lineSpacing);
        int accent = 0;
        int contentHeight = (int)Math.ceil(fittedLines.size() * 9*textScale) + Math.max(0, fittedLines.size() - 1) * spacing;
        int sw = HudGeometry.extent(rawWidth,scale);
        int sh = HudGeometry.extent(rawHeight,scale);

        // Position using the actual card size, not the nominal editor hitbox. This
        // keeps short cards aligned to their anchors and long cards inside the view.
        int x = anchoredX(p, g.guiWidth(), sw);
        int y = anchoredY(p, g.guiHeight(), sh);

        int bgColor = p.backgroundArgb == 0 ? RaichiClient.CONFIG.hudBackgroundArgb : p.backgroundArgb;
        int bg = RaichiClient.CONFIG.highContrast
            ? applyOpacity(0xFF000000, Math.max(.82, p.opacity))
            : applyOpacity(bgColor, p.opacity);

        if (p.background) {
            HudBlur.draw(g,x,y,sw,sh,p.cornerRadius,p.backgroundBlur,editor);
            if (p.cardShadow && p.opacity > 0 && !RaichiClient.CONFIG.hudEffectsPerformanceMode)
                in.raichi.client.ui.StudioText.shadow(g,x,y+p.shadowOffset,sw,sh,p.shadowRadius,applyOpacity(p.shadowArgb,p.shadowOpacity));
            fillRoundedCard(g, x, y, sw, sh, p.cornerRadius, bg);
        }
        if (p.outline || editor) {
            int outline = selected && !p.locked ? 0xFF9A7BFF : editor?0x447E788C:applyOpacity(p.borderArgb,p.borderOpacity);
            if (p.locked && selected) outline = 0xFF777777;
            if (RaichiClient.CONFIG.highContrast && selected) outline = 0xFFFFFFFF;
            in.raichi.client.ui.StudioText.roundedOutline(g, x, y, sw, sh, p.cornerRadius, outline);
            if (selected && !p.locked) {
                in.raichi.client.ui.HudResizeHandles.draw(g,x,y,sw,sh);
            }
        }

        g.pose().pushMatrix();
        try {
        g.pose().translate(x, y);
        g.pose().scale(scale, scale);
        int contentX = pad + accent+textIconReserve(w,p);
        int contentY = Math.max(pad, (rawHeight - contentHeight) / 2);
        int color = p.hidden ? 0xFF777777 : applyOpacity(p.textArgb, p.textOpacity);
        int lineHeight = (int)Math.ceil(9*textScale) + spacing;
        if(textIconVisible(w,p)){int iconSize=(int)Math.ceil(12*textScale);in.raichi.client.ui.StudioIcons.draw(g,w.id(),pad,pad+(rawHeight-pad*2-iconSize)/2,iconSize,applyOpacity(p.labelArgb,p.textOpacity));}
        for (int i = 0; i < fittedLines.size(); i++) {
            String line = fittedLines.get(i);
            var text=styled(line,p);int lineWidth=(int)Math.ceil(mc.font.width(text)*textScale);
            int tx=switch(p.textAlignment==null?"LEFT":p.textAlignment){case "CENTER"->contentX+(rawWidth-pad-contentX-lineWidth)/2;case "RIGHT"->rawWidth-pad-lineWidth;default->contentX;};
            g.pose().pushMatrix();try{g.pose().translate(tx,contentY+i*lineHeight);g.pose().scale((float)textScale,(float)textScale);g.drawString(mc.font,text,0,0,color,p.shadow);}finally{g.pose().popMatrix();}
        }
        } finally { g.pose().popMatrix(); }
    }

    private record StyledKey(String line,String font,String weight,String labelWeight,boolean separate,boolean bold,boolean labelBold,int label,int value,boolean labelVisible,String labelStyle) { }
    private static final Map<StyledKey,Component> STYLED=new LinkedHashMap<>(256,.75f,true) {
        @Override protected boolean removeEldestEntry(Map.Entry<StyledKey,Component> entry){return size()>512;}
    };
    private static Component styled(String line,ClientConfig.HudPlacement p) {
        int valueColor=HudSmartColor.valueColor(line,p.valueColorMode,p.textArgb);
        var key=new StyledKey(line,p.fontFamily,p.fontWeight,p.labelWeight,p.separateLabelStyle,p.bold,p.labelBold,p.labelArgb,valueColor,p.labelVisible,p.labelStyle);
        Component cached=STYLED.get(key);if(cached!=null)return cached;
        Component result=createStyled(line,p,valueColor);STYLED.put(key,result);return result;
    }
    private static Component createStyled(String line, ClientConfig.HudPlacement placement,int valueColor) {
        if((placement.separateLabelStyle||!placement.labelVisible) && line.contains("X ") && line.contains("Y ")) {
            Style label=Style.EMPTY.withColor(placement.labelArgb),value=Style.EMPTY.withColor(valueColor);
            if(HudAppearance.outline(placement)) {
                label=label.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi",HudAppearance.font(placement,true))));
                value=value.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi",HudAppearance.font(placement,false))));
            }else {label=label.withBold(placement.labelBold);value=value.withBold(placement.bold);}
            var result=Component.empty();var matcher=AXIS.matcher(line);int cursor=0;
            while(matcher.find()) {
                if(matcher.start()>cursor)result.append(Component.literal(line.substring(cursor,matcher.start())).withStyle(cursor==0?label:value));
                if(placement.labelVisible)result.append(Component.literal(matcher.group()).withStyle(label));cursor=matcher.end();
            }
            if(cursor<line.length())result.append(Component.literal(line.substring(cursor)).withStyle(value));return result;
        }
        var parts = HudTextParts.split(line);
        if ((placement.separateLabelStyle||!placement.labelVisible||"SUFFIX".equals(placement.labelStyle)) && !parts.label().isEmpty()) {
            Style label = Style.EMPTY.withColor(placement.labelArgb);
            Style value = Style.EMPTY.withColor(valueColor);
            if (HudAppearance.outline(placement)) {
                label = label.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi", HudAppearance.font(placement,true))));
                value = value.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi", HudAppearance.font(placement,false))));
            } else { label = label.withBold(placement.labelBold); value = value.withBold(placement.bold); }
            if(!placement.separateLabelStyle)label=value;
            if(!placement.labelVisible)return Component.literal(parts.value()).withStyle(value);
            if("SUFFIX".equals(placement.labelStyle))return Component.empty().append(Component.literal(parts.value()).withStyle(value)).append(Component.literal(" "+parts.label().strip()).withStyle(label));
            return Component.empty().append(Component.literal(parts.label()).withStyle(label)).append(Component.literal(parts.value()).withStyle(value));
        }
        Style style = Style.EMPTY.withColor(valueColor);
        if (HudAppearance.outline(placement))
            style = style.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi", HudAppearance.font(placement,false))));
        else style = style.withBold(placement.bold);
        return Component.literal(line).withStyle(style);
    }

    private static List<String> fittedLines(Widget w, ClientConfig.HudPlacement p, List<String> lines, int screenWidth) {
        Minecraft mc = Minecraft.getInstance();
        int pad = Math.max(0, p.padding);
        int maxTextWidth = Math.max(24, Math.min(screenWidth * 2 / 5, 480) - pad * 2-textIconReserve(w,p));
        List<String> fitted = new ArrayList<>(lines.size());
        for (String line : lines) fitted.add(fitLine(mc.font, line, maxTextWidth, p));
        return fitted;
    }

    private static final java.util.regex.Pattern AXIS=java.util.regex.Pattern.compile("[XYZ]\\s+");
    /** Styled sample using the exact same renderer as gameplay, scaled to fit. */
    public void renderStyledPreview(GuiGraphics g,String id,int x,int y,int width,int height) {
        renderStyledPreview(g,id,x,y,width,height,null);
    }
    public void renderStyledPreview(GuiGraphics g,String id,int x,int y,int width,int height,ClientConfig.HudPlacement appearance) {
        Widget w=widget(id);if(w==null)return;
        var placement=(appearance==null?RaichiClient.CONFIG.placement(id):appearance).copy();placement.anchor="TOP_LEFT";placement.x=0;placement.y=0;
        // Preview magnification owns one transform, independently of gameplay scale.
        double global=RaichiClient.CONFIG.hudGlobalScale*RaichiClient.CREATOR.accessibilityScale();
        placement.scale=Double.isFinite(global)&&global>0?1/global:1;
        // The library has a short preview slot: shrinking the entire multi-row
        // keyboard into it made every key an unreadable dot. Its compact sample
        // uses the same font/colors and actual bindings, with a readable key row.
        if(id.equals("keystrokes")&&height<48){renderCompactKeyPreview(g,placement,x,y,width,height);return;}
        var sample=editorLines(id);
        boolean sampleVisual=sampleVisual(id,true);
        var visual=HudVisualRenderer.structured(id)?HudVisualRenderer.size(id,placement,sampleVisual):null;
        // Short library cards keep a readable summary; the full Studio preview
        // and gameplay use the structured item/effect/compass renderer.
        if(visual!=null&&height<36){renderTextWidgetPreview(g,w,placement,sample,x,y,width,height);return;}
        int rawW=visual!=null?visual.width():id.equals("inventory")?162+placement.padding*2:id.equals("keystrokes")?KeyTileLayout.WIDTH+placement.padding*2:rawTextWidth(w,placement,sample,g.guiWidth());
        int rawH=visual!=null?visual.height():id.equals("inventory")?Math.max(1,Math.min(3,RaichiClient.CONFIG.inventoryRows))*18+placement.padding*2:id.equals("keystrokes")?KeyTileLayout.HEIGHT+placement.padding*2:rawTextHeight(w,placement,sample);
        var preview=HudContentLayout.preview(x,y,width,height,rawW,rawH);
        g.enableScissor(x,y,x+width,y+height);
        g.pose().pushMatrix();try {
            g.pose().translate(preview.x(),preview.y());g.pose().scale(preview.scale(),preview.scale());
            if(visual!=null){previewCard(g,placement,rawW,rawH);HudVisualRenderer.draw(g,id,placement,visual,sampleVisual,line->styled(line,placement));}
            else if(id.equals("inventory"))renderInventory(g,Minecraft.getInstance(),w,placement,0,0,true,false);
            else if(id.equals("keystrokes"))renderKeyTiles(g,Minecraft.getInstance(),w,placement,true,false);
            else renderTextWidget(g,Minecraft.getInstance(),w,placement,sample,false,false);
        }finally{g.pose().popMatrix();g.disableScissor();}
    }

    public boolean previewUsesSample(String id){
        if(HudVisualRenderer.structured(id))return sampleVisual(id,true);
        var mc=Minecraft.getInstance();return mc.player==null||lines(id,mc,false).isEmpty();
    }
    private static void previewCard(GuiGraphics g,ClientConfig.HudPlacement p,int width,int height){
        if(p.background){
            int background=p.backgroundArgb==0?RaichiClient.CONFIG.hudBackgroundArgb:p.backgroundArgb;
            if(p.cardShadow&&!RaichiClient.CONFIG.hudEffectsPerformanceMode)in.raichi.client.ui.StudioText.shadow(g,0,p.shadowOffset,width,height,p.shadowRadius,applyOpacity(p.shadowArgb,p.shadowOpacity));
            in.raichi.client.ui.StudioText.rounded(g,0,0,width,height,p.cornerRadius,applyOpacity(background,p.opacity));
        }
        if(p.outline)in.raichi.client.ui.StudioText.roundedOutline(g,0,0,width,height,p.cornerRadius,applyOpacity(p.borderArgb,p.borderOpacity));
    }

    private void renderTextWidgetPreview(GuiGraphics g,Widget w,ClientConfig.HudPlacement p,List<String> lines,int x,int y,int width,int height){
        var first=List.of(lines.isEmpty()?w.label():lines.getFirst());
        int rawW=rawTextWidth(w,p,first,g.guiWidth()),rawH=rawTextHeight(w,p,first);
        var preview=HudContentLayout.preview(x,y,width,height,rawW,rawH);
        g.pose().pushMatrix();try{g.pose().translate(preview.x(),preview.y());g.pose().scale(preview.scale(),preview.scale());renderTextWidget(g,Minecraft.getInstance(),w,p,first,false,false);}finally{g.pose().popMatrix();}
    }

    private void renderCompactKeyPreview(GuiGraphics g,ClientConfig.HudPlacement p,int x,int y,int width,int height) {
        var mc=Minecraft.getInstance();
        String[] names={mc.options.keyUp.getTranslatedKeyMessage().getString(),mc.options.keyLeft.getTranslatedKeyMessage().getString(),
            mc.options.keyDown.getTranslatedKeyMessage().getString(),mc.options.keyRight.getTranslatedKeyMessage().getString(),"LMB","RMB"};
        int rowWidth=4*22+2*32+5*3;
        float fit=(float)Math.min(1.4,Math.min(width/(double)rowWidth,height/22.0));
        g.pose().pushMatrix();try{
            g.pose().translate(x+(width-rowWidth*fit)/2f,y+(height-22*fit)/2f);g.pose().scale(fit,fit);
            int left=0;
            for(int i=0;i<names.length;i++){
                int tileWidth=i<4?22:32;
                if(p.background)in.raichi.client.ui.StudioText.rounded(g,left,0,tileWidth,22,p.cornerRadius,applyOpacity(effectiveKeyBackground(p),p.opacity));
                if(p.outline)in.raichi.client.ui.StudioText.roundedOutline(g,left,0,tileWidth,22,p.cornerRadius,applyOpacity(p.borderArgb,p.borderOpacity));
                double textSize=Math.min(1.1,HudAppearance.textSize(p));
                Component label=styled(fitLine(mc.font,names[i],(int)((tileWidth-6)/textSize),p),p);
                g.pose().pushMatrix();try{
                    g.pose().translate(left+(tileWidth-(float)(mc.font.width(label)*textSize))/2,(22-(float)(9*textSize))/2);
                    g.pose().scale((float)textSize,(float)textSize);
                    g.drawString(mc.font,label,0,0,applyOpacity(p.textArgb,p.textOpacity),p.shadow);
                }finally{g.pose().popMatrix();}
                left+=tileWidth+3;
            }
        }finally{g.pose().popMatrix();}
    }

    private static int rawTextWidth(Widget w, ClientConfig.HudPlacement p, List<String> lines, int screenWidth) {
        int pad = Math.max(0, p.padding), textWidth = 0;
        for (String line : fittedLines(w, p, lines, screenWidth))
            textWidth = Math.max(textWidth, Minecraft.getInstance().font.width(styled(line, p)));
        return Math.max(24,(int)Math.ceil(textWidth*HudAppearance.textSize(p)) + pad * 2+textIconReserve(w,p));
    }

    // The explicit text-only equipment mode never substitutes a decorative armor
    // symbol for the actual item models available in the Items display mode.
    private static boolean textIconVisible(Widget w,ClientConfig.HudPlacement p){
        return p.iconVisible&&!w.id().equals("armor");
    }

    private static int textIconReserve(Widget w,ClientConfig.HudPlacement p){return textIconVisible(w,p)?(int)Math.ceil(14*HudAppearance.textSize(p)):0;}

    private static int rawTextHeight(Widget w,ClientConfig.HudPlacement p, List<String> lines) {
        int count = Math.max(1, lines.size());
        int contentHeight = (int)Math.ceil(count * 9*HudAppearance.textSize(p)) + Math.max(0, count - 1) * Math.max(0, p.lineSpacing);
        int iconHeight=textIconVisible(w,p)?(int)Math.ceil(12*HudAppearance.textSize(p)):0;
        return Math.max(13, Math.max(contentHeight,iconHeight) + Math.max(0, p.padding) * 2);
    }

    private static String fitLine(net.minecraft.client.gui.Font font, String line, int maxWidth, ClientConfig.HudPlacement placement) {
        maxWidth=(int)(maxWidth/HudAppearance.textSize(placement));
        if (line == null || line.isEmpty() || font.width(styled(line, placement)) <= maxWidth) return line == null ? "" : line;
        String suffix = "…";
        StringBuilder fitted = new StringBuilder();
        for (int offset = 0; offset < line.length();) {
            int codePoint = line.codePointAt(offset);
            String next = new String(Character.toChars(codePoint));
            if (font.width(styled(fitted.toString() + next + suffix, placement)) > maxWidth) break;
            fitted.appendCodePoint(codePoint);
            offset += Character.charCount(codePoint);
        }
        return fitted.length() == 0 ? suffix : fitted + suffix;
    }

    private static void fillRoundedCard(GuiGraphics g, int x, int y, int width, int height, int radius, int color) {
        if (width <= 0 || height <= 0) return;
        in.raichi.client.ui.StudioText.rounded(g, x, y, width, height, Math.min(12, radius), color);
    }

    private static int anchoredX(ClientConfig.HudPlacement p,int screenWidth,int widgetWidth){return HudGeometry.x(p,screenWidth,widgetWidth);}
    private static int anchoredY(ClientConfig.HudPlacement p,int screenHeight,int widgetHeight){return HudGeometry.y(p,screenHeight,widgetHeight);}

    public void renderPreview(GuiGraphics g, String id, int x, int y, int width, int height) {
        Minecraft mc = Minecraft.getInstance();
        g.fill(x, y, x + width, y + height, RaichiClient.CONFIG.highContrast ? 0xEE000000 : 0xD0141822);
        g.fill(x, y, x + 3, y + height, RaichiClient.CONFIG.highContrast ? 0xFFFFFFFF : RaichiClient.CONFIG.hudAccentArgb);
        g.submitOutline(x, y, width, height, 0x669A7BFF);
        if ("inventory".equals(id)) {
            renderInventoryPreview(g, x + 8, y + 8, Math.min(9, Math.max(1, RaichiClient.CONFIG.inventoryRows * 3)));
            return;
        }
        if ("crosshair".equals(id)) {
            renderCrosshairPreview(g, x + width / 2, y + height / 2);
            return;
        }
        List<String> sample = previewLines(id);
        for (int i = 0; i < sample.size(); i++) g.drawString(mc.font, sample.get(i), x + 8, y + 8 + i * 11, 0xFFFFFFFF, true);
    }

    public void renderCrosshairPreview(GuiGraphics g,int cx,int cy) { in.raichi.client.ui.CrosshairRenderer.draw(g,cx,cy); }

    private List<String> previewLines(String id) {
        return id.equals("coordinates") ? coordinateSample() : WidgetPresentation.sample(id);
    }

    private List<String> coordinateSample(){
        String primary=normalizeDimension(RaichiClient.CONFIG.coordinatePrimaryDimension,"OVERWORLD");
        double[] pos=convert(120,64,-240,"OVERWORLD",primary);
        String line=formatCoordinates(primary,pos);
        if(RaichiClient.CONFIG.coordinatesComparison){String other=comparisonDimension(primary,RaichiClient.CONFIG.coordinateComparisonDimension);if(!other.equals(primary))line+="  |  "+formatCoordinates(other,convert(pos[0],pos[1],pos[2],primary,other));}
        return List.of(line);
    }

    private List<String> lines(String id, Minecraft mc, boolean editor) {
        if (editor) return editorLines(id);
        return switch (id) {
            case "team_view"->in.raichi.client.tools.NearbyTeam.lines();
            case "jump_timing","training_stats","ground_trace"->in.raichi.client.training.MovementTraining.lines(id);
            case "momentum"->mc.player==null?List.of():List.of(String.format(Locale.ROOT,"Horizontal %.2f b/s",mc.player.getDeltaMovement().horizontalDistance()*20),String.format(Locale.ROOT,"Vertical %.2f b/s",mc.player.getDeltaMovement().y*20));
            case "view_angles"->mc.player==null?List.of():List.of(String.format(Locale.ROOT,"Yaw %.1f°",net.minecraft.util.Mth.wrapDegrees(mc.player.getYRot())),String.format(Locale.ROOT,"Pitch %.1f°",mc.player.getXRot()));
            case "height_limit"->mc.level==null?List.of():List.of("World height "+mc.level.getMinY()+" / "+mc.level.getMaxY());
            case "shader_pack_display"->in.raichi.client.integration.ShaderPackDisplay.lines();
            case "rendered_chunks"->mc.level==null?List.of():List.of(cached(id,250,()->"Rendered chunks "+mc.levelRenderer.countRenderedSections()+" / "+(int)mc.levelRenderer.getTotalSections()));
            case "item_tracker" -> in.raichi.client.tools.ItemTracker.lines();
            case "fps" -> List.of("FPS " + mc.getFps());
            case "fps_average" -> List.of(cached(id, 500, () -> "Average FPS " + RaichiClient.PERF.averageFps()));
            case "fps_low" -> List.of(cached(id, 500, () -> RaichiClient.PERF.sampleCount() < 20 ? "1% low —" : "1% low " + RaichiClient.PERF.onePercentLow()));
            case "frame_time" -> List.of(cached(id, 500, () -> String.format(Locale.ROOT, "Frame %.1f ms", RaichiClient.PERF.averageFrameMs())));
            case "tps" -> in.raichi.client.network.ServerTickTelemetry.lines(mc);
            case "cps" -> List.of("CPS " + RaichiClient.leftCps() + " | " + RaichiClient.rightCps());
            case "cps_left" -> List.of("L CPS " + RaichiClient.leftCps());
            case "cps_right" -> List.of("R CPS " + RaichiClient.rightCps());
            case "coordinates" -> coordinateLines(mc);
            case "x_coordinate" -> coordinateAxis(mc, 0);
            case "y_coordinate" -> coordinateAxis(mc, 1);
            case "z_coordinate" -> coordinateAxis(mc, 2);
            case "keystrokes" -> List.of(
                "W " + (mc.options.keyUp.isDown() ? "↓" : "·"),
                (mc.options.keyLeft.isDown() ? "[A]" : "A") + "  " + (mc.options.keyDown.isDown() ? "[S]" : "S") + "  " + (mc.options.keyRight.isDown() ? "[D]" : "D")
            );
            case "ping" -> mc.player == null ? List.of() : List.of(mc.hasSingleplayerServer() ? "Local connection" : "Ping " + ping(mc) + " ms");
            case "armor" -> compactArmor(mc);
            case "potions" -> potionLines(mc);
            case "walking" -> movement(mc);
            case "crouch_status" -> mc.player == null || !mc.player.isCrouching() ? List.of() : List.of("CROUCHING");
            case "sprint_status" -> mc.player == null || !mc.player.isSprinting() || mc.player.isCrouching() || RaichiClient.MOTION.speed() < .08 ? List.of() : List.of("SPRINTING");
            case "clock" -> List.of(cached(id, RaichiClient.CONFIG.hudCacheSlowMs, () -> LocalTime.now().format(DateTimeFormatter.ofPattern(RaichiClient.CONFIG.clock24Hour ? "HH:mm" : "hh:mm a"))));
            case "direction" -> direction(mc);
            case "biome" -> biome(mc);
            case "speed" -> speed(mc);
            case "session" -> List.of(cached(id, 1000, this::sessionText));
            case "memory" -> List.of(cached(id, RaichiClient.CONFIG.hudCacheStaticMs, () -> "Memory " + RaichiClient.PERF.usedMemoryMb() + "/" + RaichiClient.PERF.maxMemoryMb() + "MB"));
            case "performance" -> performanceLines();
            case "action_bar" -> RaichiClient.ACTION_BAR.active() ? List.of(RaichiClient.ACTION_BAR.text()) : List.of();
            case "waypoints" -> RaichiClient.WAYPOINTS.hudLines(mc, false);
            case "server_status" -> RaichiClient.CONFIG.streamerMode && RaichiClient.CONFIG.hideServerInStreamer ? List.of() : List.of(cached(id, RaichiClient.CONFIG.hudCacheStaticMs, () -> "Server " + RaichiClient.SMART.serverLabel()));
            case "replay_status" -> RaichiClient.CONFIG.replayIntegrationEnabled && RaichiClient.INTEGRATIONS.loaded("replaymod") ? List.of(in.raichi.client.creator.RecordingBridge.summary()) : List.of();
            case "voice_status" -> RaichiClient.CONFIG.voiceIntegrationEnabled && RaichiClient.INTEGRATIONS.loaded("voicechat") ? List.of(in.raichi.client.creator.VoiceBridge.summary()) : List.of();
            case "creator_status" -> List.of(RaichiClient.CREATOR.summary());
            default -> RaichiClient.HUD_TELEMETRY.lines(id,mc);
        };
    }

    private List<String> coordinateAxis(Minecraft mc, int axis) {
        if (mc.player == null || mc.level == null) return List.of();
        if (RaichiClient.CONFIG.streamerMode && RaichiClient.CONFIG.hideCoordinatesInStreamer) return List.of();
        if (axis == 0 && !RaichiClient.CONFIG.coordinatesShowX
            || axis == 1 && !RaichiClient.CONFIG.coordinatesShowY
            || axis == 2 && !RaichiClient.CONFIG.coordinatesShowZ) return List.of();
        String dimension = normalizeDimension(RaichiClient.CONFIG.coordinatePrimaryDimension, currentDimension(mc));
        double[] pos = convert(mc.player.getX(), mc.player.getY(), mc.player.getZ(), currentDimension(mc), dimension);
        String axisName = switch (axis) { case 0 -> "X"; case 1 -> "Y"; default -> "Z"; };
        String prefix = RaichiClient.CONFIG.coordinatesCompact ? axisName + " " : axisName + ": ";
        String main=prefix+HudValues.blockCoordinate(pos[axis]);
        if(!RaichiClient.CONFIG.coordinatesComparison)return List.of(main);
        String compare=comparisonDimension(dimension,RaichiClient.CONFIG.coordinateComparisonDimension);
        if(compare.equals(dimension))return List.of(main);
        double[] other=convert(pos[0],pos[1],pos[2],dimension,compare);
        return List.of(main+"  |  "+shortDimension(compare)+" "+prefix+HudValues.blockCoordinate(other[axis]));
    }

    private List<String> movement(Minecraft mc) {
        if (mc.player == null) return List.of();
        var player = mc.player;
        String state = HudValues.movement(new HudValues.Movement(player.isPassenger(),
            player.getAbilities().flying, player.isFallFlying(), player.isSwimming(), player.isInWater(),
            player.onClimbable(), player.isCrouching(), player.isSprinting(), player.onGround(),
            RaichiClient.MOTION.speed(), RaichiClient.MOTION.vertical(), player.fallDistance, RaichiClient.MOTION.normalJump(),RaichiClient.MOTION.externallyAirborne()), RaichiClient.CONFIG.fallingThresholdBlocks);
        if(state.equals("IDLE")&&RaichiClient.CONFIG.movementHideIdle)return List.of();
        return List.of(state.charAt(0) + state.substring(1).toLowerCase(Locale.ROOT));
    }

    private List<String> coordinateLines(Minecraft mc) {
        if (mc.player == null || mc.level == null) return List.of();
        if (RaichiClient.CONFIG.streamerMode && RaichiClient.CONFIG.hideCoordinatesInStreamer) return List.of();
        if(!RaichiClient.CONFIG.coordinatesShowX&&!RaichiClient.CONFIG.coordinatesShowY&&!RaichiClient.CONFIG.coordinatesShowZ)return List.of();
        String source = currentDimension(mc);
        String primary = normalizeDimension(RaichiClient.CONFIG.coordinatePrimaryDimension, source);
        double x = mc.player.getX(), y = mc.player.getY(), z = mc.player.getZ();
        double[] p = convert(x, y, z, source, primary);
        String line=formatCoordinates(primary,p);
        if (RaichiClient.CONFIG.coordinatesComparison) {
            String compare = comparisonDimension(primary, RaichiClient.CONFIG.coordinateComparisonDimension);
            if (!compare.equals(primary)) line+="  |  "+formatCoordinates(compare, convert(p[0], p[1], p[2], primary, compare));
        }
        return List.of(line);
    }

    private static double[] convert(double x, double y, double z, String source, String target) {
        if (source.equals(target)) return new double[]{x, y, z};
        if (source.equals("OVERWORLD") && target.equals("NETHER")) return new double[]{x / 8.0, y, z / 8.0};
        if (source.equals("NETHER") && target.equals("OVERWORLD")) return new double[]{x * 8.0, y, z * 8.0};
        // End has no canonical portal ratio; treat it as a 1:1 positional reference.
        return new double[]{x, y, z};
    }

    private String formatCoordinates(String dimension, double[] pos) {
        List<String> axes = new ArrayList<>();
        String format=RaichiClient.CONFIG.placement("coordinates").numberFormat;
        if (RaichiClient.CONFIG.coordinatesShowX) axes.add("X " + HudDataFormat.coordinate(pos[0],format));
        if (RaichiClient.CONFIG.coordinatesShowY) axes.add("Y " + HudDataFormat.coordinate(pos[1],format));
        if (RaichiClient.CONFIG.coordinatesShowZ) axes.add("Z " + HudDataFormat.coordinate(pos[2],format));
        String sep = RaichiClient.CONFIG.coordinatesCompact ? " " : "  ";
        return (RaichiClient.CONFIG.coordinatesDimensionLabel?shortDimension(dimension)+" · ":"")+String.join(sep, axes);
    }

    private static String comparisonDimension(String primary, String configured) {
        if (configured == null || configured.equalsIgnoreCase("AUTO")) {
            if (primary.equals("OVERWORLD")) return "NETHER";
            if (primary.equals("NETHER")) return "OVERWORLD";
            return "OVERWORLD";
        }
        return normalizeDimension(configured, primary);
    }

    private static String normalizeDimension(String configured, String current) {
        if (configured == null || configured.isBlank() || configured.equalsIgnoreCase("CURRENT")) return current;
        String x = configured.toUpperCase(Locale.ROOT);
        return x.equals("OVERWORLD") || x.equals("NETHER") || x.equals("END") ? x : current;
    }

    private static String currentDimension(Minecraft mc) {
        if (mc.level == null) return "OVERWORLD";
        var key = mc.level.dimension();
        if(key.equals(Level.OVERWORLD))return "OVERWORLD";
        if (key == Level.NETHER || key.equals(Level.NETHER)) return "NETHER";
        if (key == Level.END || key.equals(Level.END)) return "END";
        return key.location().toString();
    }

    private static String shortDimension(String d) { return d.equals("OVERWORLD") ? "OW" : d.equals("NETHER") ? "NETHER" : d.equals("END")?"END":d; }

    private int ping(Minecraft mc) {
        try {
            if (mc.player == null || mc.getConnection() == null) return 0;
            var info = mc.getConnection().getPlayerInfo(mc.player.getUUID());
            return info == null ? 0 : info.getLatency();
        } catch (Exception ignored) { return 0; }
    }

    private List<String> compactArmor(Minecraft mc) {
        if (mc.player == null) return List.of();
        List<String> values = new ArrayList<>();
        for (ItemStack stack : HudVisualRenderer.armor(mc,false)) {
            if(stack.isEmpty()){values.add("Empty");continue;}
            String label = stack.getHoverName().getString();
            int pct = HudValues.durability(stack.getMaxDamage(), stack.getDamageValue());
            String value=stack.isDamageableItem()?(RaichiClient.CONFIG.armorPercent?pct+"%":String.valueOf(Math.max(0,stack.getMaxDamage()-stack.getDamageValue()))):RaichiClient.CONFIG.armorItemCounts?"×"+stack.getCount():"";
            if(RaichiClient.CONFIG.armorProtection&&HudVisualRenderer.protection(stack)>0)value+=" · Protection "+HudVisualRenderer.protection(stack);
            values.add(label+" "+value);
        }
        return values;
    }

    private List<String> potionLines(Minecraft mc) {
        if (mc.player == null || mc.player.getActiveEffects().isEmpty()) return List.of();
        return HudVisualRenderer.effects(mc,false).stream()
            .map(e -> HudVisualRenderer.effectName(e)+(RaichiClient.CONFIG.potionTimers?" "+HudVisualRenderer.effectTimer(e):""))
            .toList();
    }

    private List<String> direction(Minecraft mc) {
        if (mc.player == null) return List.of();
        return List.of("Direction " + HudValues.heading(mc.player.getYRot()));
    }

    private List<String> biome(Minecraft mc) {
        if (mc.player == null || mc.level == null) return List.of();
        String value = cached("biome", RaichiClient.CONFIG.hudCacheSlowMs, () -> {
            try {
                return mc.level.getBiome(mc.player.blockPosition()).unwrapKey()
                    .map(k -> prettyPath(k.location().getPath()))
                    .orElse("Unknown");
            } catch (Exception ignored) { return "Unknown"; }
        });
        return List.of("Biome " + value);
    }

    private List<String> speed(Minecraft mc) {
        if (mc.player == null) return List.of();
        double bps = RaichiClient.MOTION.speed();
        return List.of(RaichiClient.CONFIG.speedUnits.equals("KMH")?String.format(Locale.ROOT,"Speed %.1f km/h",bps*3.6):String.format(Locale.ROOT,"Speed %.1f b/s",bps));
    }

    private String sessionText() {
        long sec = Math.max(0, (System.nanoTime() - sessionStartedAt) / 1_000_000_000L);
        return String.format(Locale.ROOT, "Session %d:%02d:%02d", sec / 3600, (sec / 60) % 60, sec % 60);
    }

    private List<String> performanceLines() {
        var advice = RaichiClient.ADVISOR.evaluate(RaichiClient.PERF);
        return List.of(
            "Performance · " + advice.status(),
            String.format(Locale.ROOT, "%d FPS avg · %d 1%% low", RaichiClient.PERF.averageFps(), RaichiClient.PERF.onePercentLow()),
            String.format(Locale.ROOT, "P95 %.1fms · RAM %d/%dMB", RaichiClient.PERF.p95FrameMs(), RaichiClient.PERF.usedMemoryMb(), RaichiClient.PERF.maxMemoryMb())
        );
    }

    private String cached(String id, long intervalMs, java.util.function.Supplier<String> supplier) {
        if (!RaichiClient.CONFIG.hudCacheEnabled) return supplier.get();
        long now = System.currentTimeMillis();
        CacheEntry entry = lineCache.get(id);
        if (entry == null || now - entry.at() >= Math.max(25L, intervalMs)) {
            entry = new CacheEntry(supplier.get(), now);
            lineCache.put(id, entry);
        }
        return entry.value();
    }

    private void renderInventory(GuiGraphics g, Minecraft mc, Widget w, ClientConfig.HudPlacement p, int x, int y, boolean editor,boolean selected) {
        renderInventory(g,mc,w,p,x,y,editor,selected,editor);
    }
    private void renderInventory(GuiGraphics g, Minecraft mc, Widget w, ClientConfig.HudPlacement p, int x, int y, boolean editor,boolean selected,boolean editorChrome) {
        if(mc.player==null&&!editor)return;
        int rows = Math.max(1, Math.min(3, RaichiClient.CONFIG.inventoryRows));
        if(!editor && RaichiClient.CONFIG.inventoryHideEmpty) {
            boolean any=false;
            for(int slot=0;slot<rows*9;slot++)if(!mc.player.getInventory().getItem(slot).isEmpty()){any=true;break;}
            if(!any)return;
        }
        int pad=p.padding,rawW=9*18+pad*2,rawH=rows*18+pad*2;
        float scale=(float)drawScale(w,p,rawW,rawH,g.guiWidth(),g.guiHeight());
        int sw=HudGeometry.extent(rawW,scale),sh=HudGeometry.extent(rawH,scale);
        if(p.background){
            if(p.cardShadow&&!RaichiClient.CONFIG.hudEffectsPerformanceMode)in.raichi.client.ui.StudioText.shadow(g,x,y+p.shadowOffset,sw,sh,p.shadowRadius,applyOpacity(p.shadowArgb,p.shadowOpacity));
            HudBlur.draw(g,x,y,sw,sh,p.cornerRadius,p.backgroundBlur,editor);
        }
        g.pose().pushMatrix();
        try{
        g.pose().translate(x, y);
        g.pose().scale(scale, scale);
        if (p.background || editorChrome) {
            int base = p.backgroundArgb == 0 ? RaichiClient.CONFIG.hudBackgroundArgb : p.backgroundArgb;
            double opacity = editorChrome && !p.background ? Math.min(.25, p.opacity) : p.opacity;
            int background = applyOpacity(base, opacity);
            fillRoundedCard(g, 0, 0, rawW, rawH, p.cornerRadius, background);
        }
        for (int row = 0; row < rows; row++) {
            for (int col = 0; col < 9; col++) {
                int index = row * 9 + col;
                ItemStack stack = mc.player==null?(index<3?new ItemStack(List.of(net.minecraft.world.item.Items.DIAMOND_SWORD,net.minecraft.world.item.Items.GOLDEN_APPLE,net.minecraft.world.item.Items.ENDER_PEARL).get(index)):ItemStack.EMPTY):mc.player.getInventory().getItem(index);
                if (RaichiClient.CONFIG.inventoryHideEmpty && stack.isEmpty()) continue;
                int sx = pad+col * 18, sy = pad+row * 18;
                g.renderItem(stack, sx, sy);
                if (RaichiClient.CONFIG.inventoryShowCounts) g.renderItemDecorations(mc.font, stack, sx, sy);
            }
        }
        }finally{g.pose().popMatrix();}
        if (editorChrome||p.outline){in.raichi.client.ui.StudioText.roundedOutline(g,x,y,sw,sh,p.cornerRadius,editorChrome?selected?StudioTheme.ACCENT:0x447E788C:applyOpacity(p.borderArgb,p.borderOpacity));if(selected&&!p.locked)in.raichi.client.ui.HudResizeHandles.draw(g,x,y,sw,sh);}
    }

    private void renderInventoryPreview(GuiGraphics g, int x, int y, int slots) {
        for (int i = 0; i < slots; i++) {
            int sx = x + (i % 9) * 18, sy = y + (i / 9) * 18;
            g.fill(sx, sy, sx + 16, sy + 16, 0x551E2230);
            g.submitOutline(sx, sy, 16, 16, 0x558E82B8);
        }
    }

    private void renderLightOverlay(GuiGraphics g, boolean editor) {
        var snap = RaichiClient.LIGHT.snapshot();
        int radius = snap.radius(), cell = Math.max(2, RaichiClient.CONFIG.lightOverlayCellSize);
        if (radius <= 0) {
            if (editor) g.drawCenteredString(Minecraft.getInstance().font, "LIGHT OVERLAY", g.guiWidth() / 2, g.guiHeight() / 2 + 30, 0xFFFFC95C);
            return;
        }
        int size = radius * 2 + 1;
        int startX = g.guiWidth() / 2 - size * cell / 2;
        int startY = g.guiHeight() / 2 - size * cell / 2;
        boolean[][] dark = snap.dark();
        for (int z = 0; z < size; z++) for (int x = 0; x < size; x++) {
            if (dark[z][x]) g.fill(startX + x * cell, startY + z * cell, startX + x * cell + cell, startY + z * cell + cell, 0x77FFB347);
        }
        if (editor) g.submitOutline(startX - 2, startY - 2, size * cell + 4, size * cell + 4, 0xAAFFB347);
    }

    private static void drawCross(GuiGraphics g, int cx, int cy, int size, int gap, int thickness, int color, boolean outline) {
        int low = thickness / 2;
        int high = thickness - low;
        if (outline) {
            int o = 0xCC000000;
            g.fill(cx-gap-size-1, cy-low-1, cx-gap+1, cy+high+1, o);
            g.fill(cx+gap-1, cy-low-1, cx+gap+size+1, cy+high+1, o);
            g.fill(cx-low-1, cy-gap-size-1, cx+high+1, cy-gap+1, o);
            g.fill(cx-low-1, cy+gap-1, cx+high+1, cy+gap+size+1, o);
        }
        g.fill(cx-gap-size, cy-low, cx-gap, cy+high, color);
        g.fill(cx+gap, cy-low, cx+gap+size, cy+high, color);
        g.fill(cx-low, cy-gap-size, cx+high, cy-gap, color);
        g.fill(cx-low, cy+gap, cx+high, cy+gap+size, color);
    }

    private static int applyOpacity(int argb, double opacity) {
        int a = (int) Math.round(255 * clamp(opacity, 0, 1));
        return (a << 24) | (argb & 0x00FFFFFF);
    }

    private static String prettyPath(String path) {
        if (path == null || path.isBlank()) return "Unknown";
        String[] parts = path.replace('-', '_').split("_");
        StringBuilder b = new StringBuilder();
        for (String p : parts) if (!p.isBlank()) b.append(Character.toUpperCase(p.charAt(0))).append(p.substring(1)).append(' ');
        return b.toString().trim();
    }

    private static String formatTicks(int ticks) { int sec = Math.max(0, ticks / 20); return String.format(Locale.ROOT, "%d:%02d", sec / 60, sec % 60); }
    private static String normalizeAnchor(String a) { return a == null || a.isBlank() ? "TOP_LEFT" : a.toUpperCase(Locale.ROOT); }
    private static double clamp(double value, double min, double max) { return Math.max(min, Math.min(max, value)); }
}
