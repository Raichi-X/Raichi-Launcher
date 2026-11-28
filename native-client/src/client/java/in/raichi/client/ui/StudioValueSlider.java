package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractSliderButton;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.function.DoubleConsumer;
import java.util.function.DoubleFunction;

/** Drag or keyboard adjustment, with a readable value and deferred persistence. */
public final class StudioValueSlider extends AbstractSliderButton {
    private final String label;
    private final double min,max,step;
    private final DoubleConsumer change;
    private final DoubleFunction<String> format;
    private long changedAt;
    private boolean dirty;
    private boolean pointerAdjusting;
    private final StudioMotion.Tween hoverAnimation=new StudioMotion.Tween();
    private final StudioMotion.Tween focusAnimation=new StudioMotion.Tween();
    private final StudioMotion.Tween positionAnimation=new StudioMotion.Tween();
    private java.util.function.DoubleSupplier liveValue;
    public void bind(java.util.function.DoubleSupplier value){liveValue=value;}
    public StudioValueSlider(int x,int y,int width,String label,double min,double max,double step,double initial,DoubleConsumer change,DoubleFunction<String> format){
        super(x,y,width,48,Component.literal(label),(initial-min)/(max-min));
        this.label=label;this.min=min;this.max=max;this.step=step;this.change=change;this.format=format;positionAnimation.jump(value);updateMessage();
    }
    private double number(){return Math.max(min,Math.min(max,min+Math.round(value*(max-min)/step)*step));}
    @Override protected void updateMessage(){if(format!=null)setMessage(Component.literal(label+": "+format.apply(number())));}
    @Override protected void applyValue(){if(pointerAdjusting)positionAnimation.jump(value);if(change!=null){change.accept(number());dirty=true;changedAt=System.nanoTime();}}
    public void flushIfIdle(){if(dirty&&System.nanoTime()-changedAt>250_000_000L)flush();}
    public void flush(){if(dirty){RaichiClient.CONFIG.save();dirty=false;}}
    @Override public boolean mouseClicked(MouseButtonEvent event,boolean twice){
        boolean handled=super.mouseClicked(event,twice);
        if(handled){pointerAdjusting=true;positionAnimation.jump(value);}
        return handled;
    }
    @Override public void onRelease(MouseButtonEvent e){super.onRelease(e);pointerAdjusting=false;flush();}
    @Override public void renderWidget(GuiGraphics g,int mx,int my,float dt){
        if(liveValue!=null){value=Math.max(0,Math.min(1,(liveValue.getAsDouble()-min)/(max-min)));updateMessage();}
        var font=Minecraft.getInstance().font;int x=getX(),y=getY(),w=getWidth();
        long now=System.nanoTime();boolean instant=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        double hover=hoverAnimation.sample(isHoveredOrFocused()&&active?1:0,now,StudioMotion.HOVER_NANOS,instant);
        double focus=focusAnimation.sample(isFocused()&&active?1:0,now,StudioMotion.FOCUS_NANOS,instant);
        double position=positionAnimation.sample(value,now,StudioMotion.PAGE_NANOS,instant||pointerAdjusting);
        if(hover>.001)StudioText.rounded(g,x,y,w,getHeight(),7,StudioTheme.opacity(StudioTheme.RAISED,.3*hover));
        if(focus>.001)StudioText.roundedOutline(g,x-1,y-1,w+2,getHeight()+2,8,StudioTheme.alpha(StudioTheme.FOCUS,(int)Math.round(190*focus)));
        String text=StudioText.fit(font,format.apply(number()),Math.max(0,w/2-12),true);int valueWidth=font.width(StudioText.component(text,true));
        StudioText.draw(g,font,StudioText.fit(font,label,w-valueWidth-35,false),x+12,y+9,active?StudioTheme.TEXT:StudioTheme.DISABLED,false);
        StudioText.draw(g,font,text,x+w-12-valueWidth,y+9,active?StudioTheme.TEXT:StudioTheme.DISABLED,true);
        // Match AbstractSliderButton's native 8-pixel handle mapping exactly.
        // Only keyboard/external changes ease. Dragging follows the pointer directly.
        int left=x+4,right=x+w-4,handle=left+(int)Math.round(position*(right-left));
        StudioText.rounded(g,left,y+34,right-left,6,3,StudioTheme.TRACK);
        StudioText.roundedOutline(g,left,y+34,right-left,6,3,0x314F586B);
        StudioText.rounded(g,left,y+34,Math.max(0,handle-left),6,3,active?StudioTheme.blend(StudioTheme.PRIMARY,StudioTheme.ACCENT,hover*.4):StudioTheme.DISABLED);
        double emphasis=pointerAdjusting?1:Math.max(hover,focus);
        if(emphasis>.001&&active&&!RaichiClient.CONFIG.hudEffectsPerformanceMode)
            StudioText.shape(g,"circle",handle-9,y+28,18,18,StudioTheme.alpha(StudioTheme.ACCENT,(int)Math.round(31*emphasis)));
        StudioText.shape(g,"circle",handle-7,y+30,14,14,active?StudioTheme.THUMB:StudioTheme.DISABLED);
    }
}
