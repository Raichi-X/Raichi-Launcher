package in.raichi.client.ui;

import com.mojang.blaze3d.pipeline.RenderPipeline;
import in.raichi.client.mixin.GuiGraphicsAccessor;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.util.FormattedCharSequence;
import org.joml.Matrix3x2fStack;

/** Alpha is applied only to this Studio's primitives, without changing global render state. */
public class StudioGraphics extends GuiGraphics {
    private final GuiGraphics target;
    private float opacity;
    /** Shared glass treatment for frame, preview cards and the inspector. */
    public static void glassPanel(GuiGraphics g,int x,int y,int width,int height,int radius,int surface,boolean elevated){
        if(width<=0||height<=0)return;
        int r=Math.clamp(radius,0,Math.min(width,height)/2);
        if(elevated&&!in.raichi.client.RaichiClient.CONFIG.hudEffectsPerformanceMode)
            StudioText.shadow(g,x,y+3,width,height,Math.min(12,r+4),StudioTheme.GLASS_SHADOW);
        StudioText.rounded(g,x,y,width,height,r,surface);
        StudioText.roundedOutline(g,x,y,width,height,r,StudioTheme.STROKE);
        if(width>2&&height>2)StudioText.roundedOutline(g,x+1,y+1,width-2,height-2,Math.max(0,r-1),StudioTheme.GLASS_INNER_EDGE);
        // A clipped upper rim gives glass depth without a bright rectangular wash.
        g.enableScissor(x,y,x+width,y+Math.min(height,Math.max(2,r+2)));
        try{StudioText.roundedOutline(g,x,y,width,height,r,StudioTheme.GLASS_HIGHLIGHT);}finally{g.disableScissor();}
    }
    public static void selectionHalo(GuiGraphics g,int x,int y,int width,int height,int radius,double amount){
        double a=Double.isFinite(amount)?Math.clamp(amount,0,1):0;if(a<=0||width<=0||height<=0)return;
        if(!in.raichi.client.RaichiClient.CONFIG.hudEffectsPerformanceMode)
            StudioText.shadow(g,x,y,width,height,9,StudioTheme.alpha(StudioTheme.ACCENT,(int)Math.round(27*a)));
        StudioText.roundedOutline(g,x,y,width,height,radius,StudioTheme.alpha(StudioTheme.ACCENT,(int)Math.round(205*a)));
    }
    /** The visual track follows one eased value while the native callback remains immediate. */
    public static void toggle(GuiGraphics g,int x,int y,int width,int height,double amount,boolean active){
        double a=Double.isFinite(amount)?Math.clamp(amount,0,1):0;
        int track=StudioTheme.blend(StudioTheme.TRACK,StudioTheme.PRIMARY,a);
        if(!active)track=StudioTheme.blend(track,StudioTheme.HEADER,.6);
        StudioText.rounded(g,x,y,width,height,height/2,track);
        StudioText.roundedOutline(g,x,y,width,height,height/2,active?StudioTheme.blend(0x284A5363,0x65D5BCFF,a):0x244A5363);
        int inset=Math.clamp(height/6,2,3),thumb=Math.max(1,height-inset*2),thumbX=x+inset+(int)Math.round(a*Math.max(0,width-thumb-inset*2));
        if(active&&a>.01&&!in.raichi.client.RaichiClient.CONFIG.hudEffectsPerformanceMode)
            StudioText.shadow(g,thumbX,y+inset,thumb,thumb,4,StudioTheme.alpha(StudioTheme.ACCENT,(int)Math.round(28*a)));
        StudioText.shape(g,"circle",thumbX,y+inset,thumb,thumb,active?StudioTheme.blend(0xFFC0C6D1,StudioTheme.THUMB,a):StudioTheme.DISABLED);
    }
    public StudioGraphics(GuiGraphics target, float opacity) {
        super(Minecraft.getInstance(), ((GuiGraphicsAccessor)unwrap(target)).raichi$renderState(), 0, 0);
        this.target=unwrap(target); this.opacity=Float.isFinite(opacity)?Math.clamp(opacity,0,1):0;
    }
    private static GuiGraphics unwrap(GuiGraphics graphics){while(graphics instanceof StudioGraphics studio)graphics=studio.target;return graphics;}
    public float opacity(){return opacity;}
    /** Original native target for item-decoration callbacks, sharing the same pose. */
    public GuiGraphics nativeGraphics(){return target;}
    public void opacity(float value){opacity=Float.isFinite(value)?Math.clamp(value,0,1):0;}
    private int alpha(int color){return (Math.round((color>>>24)*opacity)<<24)|(color&0xFFFFFF);}
    @Override public Matrix3x2fStack pose(){return target.pose();}
    @Override public int guiWidth(){return target.guiWidth();}
    @Override public int guiHeight(){return target.guiHeight();}
    @Override public void enableScissor(int x,int y,int right,int bottom){target.enableScissor(x,y,right,bottom);}
    @Override public void disableScissor(){target.disableScissor();}
    @Override public boolean containsPointInScissor(int x,int y){return target.containsPointInScissor(x,y);}
    @Override public void submitEntityRenderState(net.minecraft.client.renderer.entity.state.EntityRenderState state,float size,org.joml.Vector3f translation,org.joml.Quaternionf rotation,org.joml.Quaternionf camera,int x0,int y0,int x1,int y1){
        // Minecraft's entity picture-in-picture submission takes absolute GUI
        // bounds: unlike text/items it does not consume the current 2D pose.
        // Forward to the native target so its actual scissor is retained too.
        if(opacity<=.85f)return;
        var first=pose().transformPosition(x0,y0,new org.joml.Vector2f());
        var last=pose().transformPosition(x1,y1,new org.joml.Vector2f());
        float density=(float)Math.hypot(pose().m00(),pose().m01());
        if(!Float.isFinite(density)||density<=0)return;
        target.submitEntityRenderState(state,size*density,translation,rotation,camera,
            (int)Math.floor(Math.min(first.x,last.x)),(int)Math.floor(Math.min(first.y,last.y)),
            (int)Math.ceil(Math.max(first.x,last.x)),(int)Math.ceil(Math.max(first.y,last.y)));
    }
    @Override public void fill(int x,int y,int right,int bottom,int color){target.fill(x,y,right,bottom,alpha(color));}
    @Override public void fill(RenderPipeline pipeline,int x,int y,int right,int bottom,int color){target.fill(pipeline,x,y,right,bottom,alpha(color));}
    @Override public void fillGradient(int x,int y,int right,int bottom,int first,int last){target.fillGradient(x,y,right,bottom,alpha(first),alpha(last));}
    @Override public void renderOutline(int x,int y,int width,int height,int color){target.renderOutline(x,y,width,height,alpha(color));}
    @Override public void drawString(Font font,String text,int x,int y,int color,boolean shadow){target.drawString(font,text,x,y,alpha(color),shadow);}
    @Override public void drawString(Font font,Component text,int x,int y,int color,boolean shadow){target.drawString(font,text,x,y,alpha(color),shadow);}
    @Override public void drawString(Font font,FormattedCharSequence text,int x,int y,int color,boolean shadow){target.drawString(font,text,x,y,alpha(color),shadow);}
    @Override public void drawString(Font font,String text,int x,int y,int color){drawString(font,text,x,y,color,true);}
    @Override public void drawString(Font font,Component text,int x,int y,int color){drawString(font,text,x,y,color,true);}
    @Override public void drawString(Font font,FormattedCharSequence text,int x,int y,int color){drawString(font,text,x,y,color,true);}
    @Override public void drawCenteredString(Font font,String text,int x,int y,int color){drawString(font,text,x-font.width(text)/2,y,color,true);}
    @Override public void drawCenteredString(Font font,Component text,int x,int y,int color){drawString(font,text,x-font.width(text)/2,y,color,true);}
    @Override public void drawCenteredString(Font font,FormattedCharSequence text,int x,int y,int color){drawString(font,text,x-font.width(text)/2,y,color,true);}
    @Override public net.minecraft.client.gui.ActiveTextCollector textRendererForWidget(net.minecraft.client.gui.components.AbstractWidget widget,GuiGraphics.HoveredTextEffects effects){
        var collector=target.textRendererForWidget(widget,effects);return fadeText(collector);
    }
    @Override public net.minecraft.client.gui.ActiveTextCollector textRenderer(){return fadeText(target.textRenderer());}
    @Override public net.minecraft.client.gui.ActiveTextCollector textRenderer(GuiGraphics.HoveredTextEffects effects){return fadeText(target.textRenderer(effects));}
    @Override public net.minecraft.client.gui.ActiveTextCollector textRenderer(GuiGraphics.HoveredTextEffects effects,java.util.function.Consumer<net.minecraft.network.chat.Style> consumer){return fadeText(target.textRenderer(effects,consumer));}
    private net.minecraft.client.gui.ActiveTextCollector fadeText(net.minecraft.client.gui.ActiveTextCollector collector){
        var parameters=collector.defaultParameters();collector.defaultParameters(parameters.withOpacity(parameters.opacity()*opacity));return collector;
    }
    @Override public void blitSprite(RenderPipeline pipeline,Identifier id,int x,int y,int width,int height){target.blitSprite(pipeline,id,x,y,width,height,alpha(0xFFFFFFFF));}
    @Override public void blitSprite(RenderPipeline pipeline,Identifier id,int x,int y,int width,int height,int color){target.blitSprite(pipeline,id,x,y,width,height,alpha(color));}
    @Override public void blitSprite(RenderPipeline pipeline,Identifier id,int x,int y,int width,int height,float opacity){target.blitSprite(pipeline,id,x,y,width,height,opacity*this.opacity);}
    @Override public void blitSprite(RenderPipeline pipeline,net.minecraft.client.renderer.texture.TextureAtlasSprite sprite,int x,int y,int width,int height){target.blitSprite(pipeline,sprite,x,y,width,height,alpha(0xFFFFFFFF));}
    @Override public void blitSprite(RenderPipeline pipeline,net.minecraft.client.renderer.texture.TextureAtlasSprite sprite,int x,int y,int width,int height,int color){target.blitSprite(pipeline,sprite,x,y,width,height,alpha(color));}
    @Override public void blit(RenderPipeline pipeline,Identifier id,int x,int y,float u,float v,int width,int height,int regionWidth,int regionHeight,int textureWidth,int textureHeight,int color){target.blit(pipeline,id,x,y,u,v,width,height,regionWidth,regionHeight,textureWidth,textureHeight,alpha(color));}
    @Override public void blit(RenderPipeline pipeline,Identifier id,int x,int y,float u,float v,int width,int height,int textureWidth,int textureHeight,int color){target.blit(pipeline,id,x,y,u,v,width,height,textureWidth,textureHeight,alpha(color));}
    @Override public void blit(RenderPipeline pipeline,Identifier id,int x,int y,float u,float v,int width,int height,int regionWidth,int regionHeight,int textureWidth,int textureHeight){blit(pipeline,id,x,y,u,v,width,height,regionWidth,regionHeight,textureWidth,textureHeight,0xFFFFFFFF);}
    @Override public void blit(RenderPipeline pipeline,Identifier id,int x,int y,float u,float v,int width,int height,int textureWidth,int textureHeight){blit(pipeline,id,x,y,u,v,width,height,textureWidth,textureHeight,0xFFFFFFFF);}
    @Override public void requestCursor(com.mojang.blaze3d.platform.cursor.CursorType cursor){target.requestCursor(cursor);}
    @Override public void setTooltipForNextFrame(Font font,java.util.List<FormattedCharSequence> text,net.minecraft.client.gui.screens.inventory.tooltip.ClientTooltipPositioner positioner,int x,int y,boolean focused){
        // The wrapper is recreated per frame. Scheduling on it loses the tooltip.
        // Map the local pointer into the target frame and defer there instead.
        var point=pose().transformPosition(x,y,new org.joml.Vector2f());
        target.setTooltipForNextFrame(font,text,net.minecraft.client.gui.screens.inventory.tooltip.DefaultTooltipPositioner.INSTANCE,Math.round(point.x),Math.round(point.y),focused);
    }
    @Override public void renderItem(net.minecraft.world.item.ItemStack item,int x,int y){if(opacity>.85f)target.renderItem(item,x,y);}
    @Override public void renderItemDecorations(Font font,net.minecraft.world.item.ItemStack item,int x,int y){if(opacity>.85f)target.renderItemDecorations(font,item,x,y);}
}
