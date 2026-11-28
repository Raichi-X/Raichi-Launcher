package in.raichi.client.ui;

import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.network.chat.Component;

/** Keeps Minecraft's editing/navigation behavior with the same typography as the Studio. */
public final class StudioEditBox extends EditBox {
    private final Font studioFont;
    private Component studioHint;
    private String previousValue="";
    private int previousCursor=-1;
    private boolean previouslyFocused;
    private long caretAt;
    private String leadingIcon;
    private boolean colorField;
    private boolean customColorEditing;
    private final StudioMotion.Tween hoverAnimation=new StudioMotion.Tween();
    private final StudioMotion.Tween focusAnimation=new StudioMotion.Tween();
    public StudioEditBox(Font font,int x,int y,int width,int height,Component narration) {
        super(font,x+5,y,Math.max(8,width-10),height,narration);
        studioFont=font;
        setBordered(false);
        setTextShadow(false);
        setTextColor(StudioTheme.TEXT);
        setTextColorUneditable(StudioTheme.DISABLED);
        addFormatter((text,start)->StudioText.component(text,false).getVisualOrderText());
    }
    public void setLeadingIcon(String icon){
        if(leadingIcon==null&&icon!=null){setX(getX()+18);setWidth(Math.max(8,getWidth()-18));}
        leadingIcon=icon;
    }
    @Override public void setHint(Component hint) { studioHint=StudioText.component(hint,false);super.setHint(studioHint); }
    public void setColorField(){colorField=true;setWidth(Math.max(8,getWidth()-20));setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Choose a color. Ctrl-click to enter a custom color code.")));}
    public boolean valueValid(){return !colorField||getValue().matches("#?[0-9a-fA-F]{6}");}
    public boolean colorSwatchHit(double x,double y){return colorField&&x>=getX()+getWidth()+2&&x<getX()+getWidth()+24&&y>=getY()&&y<getY()+getHeight();}
    @Override public boolean isMouseOver(double x,double y){return super.isMouseOver(x,y)||colorSwatchHit(x,y);}
    @Override public boolean mouseClicked(net.minecraft.client.input.MouseButtonEvent event,boolean twice){
        if(event.button()==0&&colorField&&isMouseOver(event.x(),event.y())){
            customColorEditing=(event.buttonInfo().modifiers()&org.lwjgl.glfw.GLFW.GLFW_MOD_CONTROL)!=0;
            if(!customColorEditing)return chooseColor();
        }
        return super.mouseClicked(event,twice);
    }
    private boolean chooseColor(){
        if(net.minecraft.client.Minecraft.getInstance().screen instanceof StudioScreen studio){
            var choices=new java.util.ArrayList<>(StudioColors.VALUES);String current=getValue().toUpperCase(java.util.Locale.ROOT);if(!current.startsWith("#"))current="#"+current;
            if(valueValid()&&!choices.contains(current))choices.add(current);
            studio.choose(getX(),getY()+getHeight()+8,Math.max(160,getWidth()+20),choices,current,StudioColors::name,this::setValue);return true;
        }return false;
    }
    @Override public boolean keyPressed(net.minecraft.client.input.KeyEvent event){
        if(colorField&&isFocused()&&(event.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_ENTER||event.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_SPACE))return chooseColor();
        return super.keyPressed(event);
    }
    @Override public boolean charTyped(net.minecraft.client.input.CharacterEvent event){return colorField&&!customColorEditing||super.charTyped(event);}
    @Override public void setFocused(boolean value){super.setFocused(value);if(!value)customColorEditing=false;}
    private StudioFieldLayout.View view(){
        var nativeState=(in.raichi.client.mixin.StudioEditBoxAccessor)(Object)this;
        var result=StudioFieldLayout.view(getValue(),nativeState.raichi$displayPos(),getCursorPosition(),getWidth(),s->studioFont.width(StudioText.component(s,false)));
        nativeState.raichi$displayPos(result.start());return result;
    }
    public int studioClickedPosition(double mouseX){return StudioFieldLayout.clicked(getValue(),view(),mouseX-getX(),s->studioFont.width(StudioText.component(s,false)));}
    @Override public void renderWidget(GuiGraphics graphics,int mouseX,int mouseY,float delta) {
        int inset=leadingIcon==null?0:18;
        int palette=colorField?20:0;
        long now=System.nanoTime();boolean instant=in.raichi.client.RaichiClient.CONFIG.reducedMotion||in.raichi.client.RaichiClient.CONFIG.hudEffectsPerformanceMode;
        double hover=hoverAnimation.sample(isHoveredOrFocused()&&active?1:0,now,120_000_000L,instant);
        double focus=focusAnimation.sample(isFocused()&&active?1:0,now,120_000_000L,instant);
        int fieldX=getX()-5-inset,fieldWidth=getWidth()+10+inset+palette;
        StudioText.rounded(graphics,fieldX,getY(),fieldWidth,getHeight(),6,StudioTheme.blend(StudioTheme.FIELD,StudioTheme.PANEL,hover*.35));
        int border=StudioTheme.blend(StudioTheme.STROKE,StudioTheme.BORDER_HOVER,hover);
        StudioText.roundedOutline(graphics,fieldX,getY(),fieldWidth,getHeight(),6,!valueValid()?StudioTheme.DANGER:StudioTheme.alpha(StudioTheme.blend(border,StudioTheme.FOCUS,focus),(int)Math.round(155+100*Math.max(hover,focus))));
        if(focus>.001)StudioText.roundedOutline(graphics,fieldX-1,getY()-1,fieldWidth+2,getHeight()+2,7,StudioTheme.alpha(valueValid()?StudioTheme.FOCUS:StudioTheme.DANGER,(int)Math.round(110*focus)));
        if(colorField){int color=valueValid()?StudioTheme.ACCENT:0xFF49323F;try{color=0xFF000000|Integer.parseInt(getValue().replace("#", ""),16)&0xFFFFFF;}catch(NumberFormatException ignored){}
            StudioText.rounded(graphics,getX()+getWidth()+6,getY()+(getHeight()-12)/2,12,12,3,color);StudioText.roundedOutline(graphics,getX()+getWidth()+6,getY()+(getHeight()-12)/2,12,12,3,0x668F91A3);if(!valueValid())StudioText.draw(graphics,studioFont,"!",getX()+getWidth()+9,getY()+(getHeight()-12)/2,StudioTheme.DANGER,true);
        }
        if(leadingIcon!=null)StudioIcons.draw(graphics,leadingIcon,getX()-18,getY()+(getHeight()-12)/2,12,StudioTheme.blend(StudioTheme.FAINT,StudioTheme.ACCENT,focus));
        // Native editing/clipboard/word selection remain intact. Vanilla's raw
        // string metrics cannot measure Inter, so draw its viewport ourselves.
        var nativeState=(in.raichi.client.mixin.StudioEditBoxAccessor)(Object)this;
        String value=getValue();var window=view();int y=StudioText.centeredY(getY(),getHeight());
        int cursor=getCursorPosition(),highlight=nativeState.raichi$highlightPos();
        if(!value.equals(previousValue)||cursor!=previousCursor||isFocused()!=previouslyFocused){caretAt=System.nanoTime();previousValue=value;previousCursor=cursor;previouslyFocused=isFocused();}
        graphics.enableScissor(getX()-1,getY()+1,getX()+getWidth()+1,getY()+getHeight()-1);
        try {
            if(cursor!=highlight){
                int a=Math.max(window.start(),Math.min(window.end(),Math.min(cursor,highlight))),b=Math.max(a,Math.min(window.end(),Math.max(cursor,highlight)));
                int left=getX()+studioFont.width(StudioText.component(value.substring(window.start(),a),false));
                int right=getX()+studioFont.width(StudioText.component(value.substring(window.start(),b),false));
                graphics.fill(left,y-1,right,y+StudioText.LINE_HEIGHT,0x886F50B5);
            }
            if(colorField&&!customColorEditing)graphics.drawString(studioFont,StudioText.component(StudioColors.name(value),false),getX(),y,StudioTheme.TEXT,false);
            else if(value.isEmpty()&&studioHint!=null)graphics.drawString(studioFont,studioHint,getX(),y,StudioTheme.FAINT,false);
            else graphics.drawString(studioFont,StudioText.component(value.substring(window.start(),window.end()),false),getX(),y,nativeState.raichi$editable()?nativeState.raichi$textColor():nativeState.raichi$inactiveColor(),false);
            if(isFocused()&&(!colorField||customColorEditing)&&nativeState.raichi$editable()&&(System.nanoTime()-caretAt)/500_000_000L%2==0){int x=getX()+window.caretX();graphics.fill(x,y-1,x+1,y+StudioText.LINE_HEIGHT,StudioTheme.ACCENT);}
        } finally { graphics.disableScissor(); }
    }
}
