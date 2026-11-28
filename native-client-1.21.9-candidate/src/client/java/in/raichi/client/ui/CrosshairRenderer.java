package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import java.util.List;

/** Shared preview/game renderer, so settings show the same reticle as gameplay. */
public final class CrosshairRenderer {
    public static final List<String> STYLES = CrosshairCode.STYLES;
    private static String compiledPattern;
    private static List<CrosshairPattern.Span> spans = List.of();
    private static final java.util.Map<String,List<CrosshairPattern.Span>> presetSpans=new java.util.LinkedHashMap<>();
    public static void previewPattern(GuiGraphics g,int cx,int cy,String pattern,int maxSize){
        if(!presetSpans.containsKey(pattern)){if(presetSpans.size()>=16)presetSpans.clear();presetSpans.put(pattern,CrosshairPattern.spans(pattern));}
        int side=CrosshairPattern.side(pattern);float scale=Math.min(2f,maxSize/(float)side);
        g.pose().pushMatrix();try{g.pose().translate(cx,cy);g.pose().scale(scale,scale);
            for(var span:presetSpans.get(pattern))g.fill(span.x()-side/2,span.y()-side/2,span.x()+span.length()-side/2,span.y()+1-side/2,StudioTheme.TEXT);
        }finally{g.pose().popMatrix();}
    }
    private CrosshairRenderer() { }
    public static void draw(GuiGraphics g, int cx, int cy) {
        live(g,cx,cy,false);
    }
    public static void drawGame(GuiGraphics g,int cx,int cy){live(g,cx,cy,true);}
    public static void thumbnail(GuiGraphics g,int cx,int cy,int maxSize){
        var c=RaichiClient.CONFIG;double extent=c.crosshairStyle.equals("CUSTOM")?CrosshairPattern.side(c.crosshairPattern):2*c.crosshairSize+2*c.crosshairGap+c.crosshairThickness;
        double scale=switch(c.crosshairScaleMode){case "0.5X"->.5;case "2X"->2;case "3X"->3;case "AUTO"->15/Math.max(1,extent);default->1;};
        extent*=scale*(c.crosshairIndependentDimensions?Math.max(c.crosshairWidth,c.crosshairHeight)/(double)c.crosshairSize:1);
        g.pose().pushMatrix();try{g.pose().translate(cx,cy);float fit=(float)Math.min(1,maxSize/Math.max(1,extent));g.pose().scale(fit,fit);draw(g,0,0);}finally{g.pose().popMatrix();}
    }
    private static void live(GuiGraphics g,int cx,int cy,boolean gameplay){
        var c = RaichiClient.CONFIG;
        String style = c.crosshairStyle == null ? "CROSS" : c.crosshairStyle.toUpperCase(java.util.Locale.ROOT);
        int color = ((int)Math.round(255 * c.crosshairOpacity) << 24) | ((c.highContrast ? 0xFFFFFFFF : liveColor()) & 0xFFFFFF);
        int size = Math.max(1,c.crosshairSize), thick=Math.max(1,c.crosshairThickness), gap=Math.max(0,c.crosshairGap);
        var mc=net.minecraft.client.Minecraft.getInstance();
        if(gameplay&&mc.player!=null){
            if(c.crosshairDynamicAttack)gap+=(int)Math.round((1-mc.player.getAttackStrengthScale(0))*4);
            if(c.crosshairDynamicBow&&mc.player.isUsingItem()&&mc.player.getUseItem().getItem() instanceof net.minecraft.world.item.BowItem)
                gap+=(int)Math.round((1-Math.min(1,mc.player.getTicksUsingItem()/20.0))*6);
        }
        boolean inverted="INVERT".equals(c.crosshairColorMode)&&!c.highContrast;
        double scale=switch(c.crosshairScaleMode){case "0.5X"->.5;case "2X"->2;case "3X"->3;case "AUTO"->15.0/(style.equals("CUSTOM")?CrosshairPattern.side(c.crosshairPattern):Math.max(7,2*c.crosshairSize+2*c.crosshairGap+thick));default->1;};
        g.pose().pushMatrix();
        try{
            g.pose().translate(cx,cy);
            g.pose().scale((float)(scale*(c.crosshairIndependentDimensions?(double)c.crosshairWidth/c.crosshairSize:1)),(float)(scale*(c.crosshairIndependentDimensions?(double)c.crosshairHeight/c.crosshairSize:1)));
            if(!(gameplay&&style.equals("VANILLA")))draw(g,0,0,style,size,thick,gap,color,c.crosshairOutline,c.crosshairDot,inverted);
        }finally{g.pose().popMatrix();}
        if(gameplay)flightMarkers(g,cx,cy,color);
    }
    /** Shape gallery and gameplay share geometry without mutating the player's settings. */
    public static void preview(GuiGraphics g,int cx,int cy,String style){draw(g,cx,cy,style,6,1,2,StudioTheme.TEXT,true,false,false);}
    public static void previewPreset(GuiGraphics g,int cx,int cy,String style,int size,int thickness,int gap,boolean dot){draw(g,cx,cy,style,size,thickness,gap,StudioTheme.TEXT,true,dot,false);}
    private static int liveColor() {
        var c = RaichiClient.CONFIG;
        if ("CHROMA".equals(c.crosshairColorMode)) return net.minecraft.util.Mth.hsvToRgb((System.nanoTime() % 8_000_000_000L) / 8_000_000_000f, .48f, 1f);
        if ("DYNAMIC".equals(c.crosshairColorMode)) {
            var mc = net.minecraft.client.Minecraft.getInstance();
            var target = mc.crosshairPickEntity;
            if (target instanceof net.minecraft.world.entity.LivingEntity) {
                if (mc.player != null && mc.player.isAlliedTo(target)) return c.crosshairFriendlyArgb;
                if (target instanceof net.minecraft.world.entity.player.Player || target instanceof net.minecraft.world.entity.monster.Enemy) return c.crosshairEnemyArgb;
                if (target instanceof net.minecraft.world.entity.animal.Animal || target instanceof net.minecraft.world.entity.animal.WaterAnimal || target instanceof net.minecraft.world.entity.npc.Npc) return c.crosshairFriendlyArgb;
            }
        }
        return c.crosshairArgb;
    }
    public static void custom(GuiGraphics g,int cx,int cy,int pixelScale,int color,boolean outline) {
        custom(g,cx,cy,pixelScale,color,outline,false);
    }
    private static void custom(GuiGraphics g,int cx,int cy,int pixelScale,int color,boolean outline,boolean inverted) {
        custom(g,cx,cy,pixelScale,color,outline,inverted,0);
    }
    private static void custom(GuiGraphics g,int cx,int cy,int pixelScale,int color,boolean outline,boolean inverted,int expansion) {
        String pattern = RaichiClient.CONFIG.crosshairPattern;
        if (!java.util.Objects.equals(pattern, compiledPattern)) { spans = CrosshairPattern.spans(pattern); compiledPattern = pattern; }
        int size = Math.clamp(pixelScale, 1, 3), originX = cx - CrosshairPattern.side(pattern) * size / 2, originY = cy - CrosshairPattern.side(pattern) * size / 2;
        int center=CrosshairPattern.side(pattern)/2;
        for(int pass=outline?0:1;pass<2;pass++)for(var span:spans){
            int begin=span.x(),end=span.x()+span.length(),dy=Integer.compare(span.y(),center)*expansion;
            for(int part=0;part<3;part++){
                int left=part==0?begin:part==1?Math.max(begin,center):Math.max(begin,center+1);
                int right=part==0?Math.min(end,center):part==1?Math.min(end,center+1):end;
                if(left>=right)continue;int dx=(part-1)*expansion,extra=pass==0?1:0;
                int x=originX+left*size+dx,y=originY+span.y()*size+dy,r=originX+right*size+dx,b=originY+(span.y()+1)*size+dy;
                if(pass==0)g.fill(x-extra,y-extra,r+extra,b+extra,color&0xFF000000);else fill(g,x,y,r,b,color,inverted);
            }
        }
    }
    private static void draw(GuiGraphics g,int cx,int cy,String style,int size,int thick,int gap,int color,boolean outline,boolean dot,boolean inverted){
        if (style.equals("CUSTOM")) { custom(g,cx,cy,1,color,outline,inverted,Math.max(0,gap-RaichiClient.CONFIG.crosshairGap)); return; }
        if(style.equals("VANILLA")){g.blitSprite(net.minecraft.client.renderer.RenderPipelines.CROSSHAIR,net.minecraft.resources.ResourceLocation.withDefaultNamespace("hud/crosshair"),cx-7,cy-7,15,15);return;}
        if (style.equals("DOT")) {
            int d=thick*2+1;
            if(outline)StudioText.shape(g,"circle",cx-d/2-1,cy-d/2-1,d+2,d+2,0xBB000000);
            shape(g,"circle",cx-d/2,cy-d/2,d,d,color,inverted);return;
        }
        if(style.equals("RING") || style.equals("CHEVRON")) {
            int d=Math.max(7,size*2+1);
            String shape=style.equals("RING")?"ring_"+Math.min(4,thick):"chevron";
            if(outline)StudioText.shape(g,shape,cx-d/2-1,cy-d/2-1,d+2,d+2,0xBB000000);
            shape(g,shape,cx-d/2,cy-d/2,d,d,color,inverted);
        } else {
            if(style.equals("TINY"))size=Math.max(2,size/2);
            int low=thick/2,high=thick-low;
            if(outline)cross(g,cx,cy,size,gap,low+1,high+1,0xBB000000,1,false);
            cross(g,cx,cy,size,gap,low,high,color,0,inverted);
        }
        if(dot)shape(g,"circle",cx-1,cy-1,3,3,color,inverted);
    }
    private static void cross(GuiGraphics g,int x,int y,int s,int gap,int low,int high,int color,int extra,boolean inverted) {
        fill(g,x-gap-s-extra,y-low,x-gap+extra,y+high,color,inverted);
        fill(g,x+gap-extra,y-low,x+gap+s+extra,y+high,color,inverted);
        fill(g,x-low,y-gap-s-extra,x+high,y-gap+extra,color,inverted);
        fill(g,x-low,y+gap-extra,x+high,y+gap+s+extra,color,inverted);
    }
    private static void fill(GuiGraphics g,int x,int y,int right,int bottom,int color,boolean inverted){
        if(inverted)g.fill(net.minecraft.client.renderer.RenderPipelines.GUI_INVERT,x,y,right,bottom,(color&0xFF000000)|0xFFFFFF);
        else g.fill(x,y,right,bottom,color);
    }
    private static void shape(GuiGraphics g,String shape,int x,int y,int w,int h,int color,boolean inverted){
        if(!inverted){StudioText.shape(g,shape,x,y,w,h,color);return;}
        g.blit(net.minecraft.client.renderer.RenderPipelines.CROSSHAIR,net.minecraft.resources.ResourceLocation.fromNamespaceAndPath("raichi","textures/ui/"+shape+".png"),x,y,0f,0f,w,h,128,128,128,128,(color&0xFF000000)|0xFFFFFF);
    }
    private static void flightMarkers(GuiGraphics g,int cx,int cy,int color){
        var c=RaichiClient.CONFIG;var mc=net.minecraft.client.Minecraft.getInstance();
        if(mc.player==null||!mc.player.isFallFlying())return;
        if(c.crosshairElytraMarker){g.pose().pushMatrix();try{g.pose().translate(cx-5,cy+14);g.pose().scale(.65f,.65f);g.renderItem(new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.ELYTRA),0,0);}finally{g.pose().popMatrix();}}
        if(c.crosshairFireworkIndicator){
            var rocket=mc.player.getMainHandItem().is(net.minecraft.world.item.Items.FIREWORK_ROCKET)?mc.player.getMainHandItem():mc.player.getOffhandItem();
            if(rocket.is(net.minecraft.world.item.Items.FIREWORK_ROCKET)){
                int x=cx+c.crosshairFireworkOffsetX,y=cy+c.crosshairFireworkOffsetY;
                int countWidth=mc.font.width(NativeMenuText.component(Integer.toString(rocket.getCount()),true));
                int countX=c.crosshairFireworkAlignment.equals("LEFT")?x-countWidth-3:x+12;
                g.pose().pushMatrix();try{g.pose().translate(x,y);g.pose().scale(.65f,.65f);g.renderItem(rocket,0,0);}finally{g.pose().popMatrix();}
                g.drawString(mc.font,NativeMenuText.component(Integer.toString(rocket.getCount()),true),countX,y+3,color,false);
            }
        }
    }
}
