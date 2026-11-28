package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

/** Presentation coordinates are local to Studio; Minecraft's GUI scale and controls stay intact. */
public abstract class StudioScreen extends Screen {
    public static final int RAIL=184;
    private static final StudioNavigationHistory<StudioScreen> HISTORY=new StudioNavigationHistory<>(24);
    private int viewportWidth,viewportHeight;
    private double presentation=1,scale=1,originX,originY,contentShift;
    private final long opened=System.nanoTime();
    private final boolean switching;
    private final Screen returnScreen;
    private long closingAt;
    protected StudioEditBox headerSearch;
    private RaichiButton headerBack;
    private StudioChoicePopup choicePopup;
    private RaichiButton retrySave;
    private final java.util.List<RaichiButton> navigationPages=new java.util.ArrayList<>();
    private final java.util.Map<RaichiButton,Integer> navigationBase=new java.util.IdentityHashMap<>();
    private final SmoothValue navigationScroll=new SmoothValue();
    private int navigationEnd;
    private long navigationFrame;
    private boolean navigationDragging;
    final void beginNavigation(){navigationPages.clear();navigationBase.clear();navigationEnd=356;navigationScroll.jump(0);navigationDragging=false;}
    final void navigationPage(RaichiButton button,boolean selected){
        navigationPages.add(button);navigationBase.put(button,button.getY());navigationEnd=Math.max(navigationEnd,button.getY()+button.getHeight());
        if(selected&&button.getY()+button.getHeight()>height-37)navigationScroll.jump(button.getY()+button.getHeight()-(height-37));
    }
    private int navigationMax(){return Math.max(0,navigationEnd-(height-37));}
    private void navigationFrame(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();navigationScroll.clamp(0,navigationMax());navigationScroll.advance(navigationFrame==0?0:(now-navigationFrame)/1e9,RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);navigationFrame=now;
        int top=356,bottom=height-37;g.enableScissor(-RAIL+8,top,-8,bottom);
        try{for(var button:navigationPages){button.setY(navigationBase.get(button)-(int)Math.round(navigationScroll.value()));button.visible=button.getY()<bottom&&button.getY()+button.getHeight()>top;if(button.visible)button.render(g,mx,my,dt);}}
        finally{g.disableScissor();}
        int max=navigationMax();if(max>0){int track=bottom-top,thumb=Math.max(20,track*track/(track+max));int sy=top+(int)Math.round((track-thumb)*navigationScroll.value()/max);g.fill(-7,top,-5,bottom,0x50463E55);g.fill(-7,sy,-5,sy+thumb,StudioTheme.ACCENT);}
    }
    private boolean navigationScroll(double x,double y,double wheel){if(x>=0||y<356||y>=height-37||navigationMax()==0)return false;navigationScroll.target(navigationScroll.target()-wheel*45);navigationScroll.clamp(0,navigationMax());return true;}
    private boolean navigationBar(double x,double y){return navigationMax()>0&&x>=-12&&x<0&&y>=356&&y<height-37;}
    private void navigationDrag(double y){double track=height-37-356;double thumb=Math.max(20,track*track/(track+navigationMax()));navigationScroll.jump((y-356-thumb/2)/Math.max(1,track-thumb)*navigationMax());navigationScroll.clamp(0,navigationMax());}
    private boolean navigationKey(int key){
        int index=navigationPages.indexOf(getFocused());if(index<0)return false;
        int next=key==com.mojang.blaze3d.platform.InputConstants.KEY_DOWN?index+1:key==com.mojang.blaze3d.platform.InputConstants.KEY_UP?index-1:-1;
        if(next<0||next>=navigationPages.size())return false;
        var button=navigationPages.get(next);int y=navigationBase.get(button);
        if(y-navigationScroll.target()<356)navigationScroll.target(y-356);
        if(y+button.getHeight()-navigationScroll.target()>height-37)navigationScroll.target(y+button.getHeight()-(height-37));
        button.visible=true;setFocused(button);return true;
    }
    protected StudioScreen(Component title){super(title);var previous=net.minecraft.client.Minecraft.getInstance().screen;switching=previous instanceof StudioScreen;returnScreen=previous instanceof StudioScreen studio?studio.returnScreen:previous;if(!switching){HISTORY.clear();StudioSession.begin();StudioBackdrop.request();}}
    @Override protected final void init(){
        HISTORY.visit(this);
        viewportWidth=width;viewportHeight=height;
        // Studio has its own density. Changing the game's GUI scale must not make
        // its text microscopic or enlarge the rails at the expense of the canvas.
        presentation=Math.min(viewportWidth/1280.0,viewportHeight/720.0);
        width=(int)Math.round(viewportWidth/presentation)-RAIL-88;
        height=(int)Math.round(viewportHeight/presentation)-88;
        boolean hub=this instanceof StudioHubScreen;
        int searchWidth=Math.min(330,width-540);
        headerSearch=new StudioEditBox(font,(width-searchWidth)/2,12,searchWidth,30,Component.literal("Search features"));
        headerBack=RaichiButton.create(Component.literal("Back"),b->minecraft.setScreen(new StudioHubScreen(returnScreen,StudioNavigation.currentCategory()))).bounds(24,8,90,28).variant(RaichiButton.Variant.NAV).build();
        headerBack.setIcon("Back");
        headerBack.visible=!hub;headerBack.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Back to "+StudioNavigation.currentCategory())));addWidget(headerBack);
        ((StudioEditBox)headerSearch).setLeadingIcon("Search");
        headerSearch.setHint(Component.literal("Search features…"));
        headerSearch.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Type a feature name; press Enter to search all settings")));
        headerSearch.setTooltipDelay(java.time.Duration.ofMillis(350));
        addWidget(headerSearch);
        initStudio();
        retrySave=RaichiButton.create(Component.literal("Retry save"),b->RaichiClient.CONFIG.save()).bounds(width-124,height-34,110,25).build();
        retrySave.visible=false;retrySave.setIcon("Save");addWidget(retrySave);
    }
    protected abstract void initStudio();
    protected final void clearStudioWidgets(){clearWidgets();addWidget(headerSearch);if(headerBack!=null)addWidget(headerBack);if(retrySave!=null)addWidget(retrySave);}
    protected abstract void renderStudio(GuiGraphics g,int mx,int my,float dt);
    @Override public final void render(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();
        var motion=StudioMotion.frame(switching,now-opened,closingAt==0?-1:now-closingAt,
            RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);
        scale=presentation*motion.panelScale();
        double total=width+RAIL;
        originX=(viewportWidth-total*scale)/2;
        originY=(viewportHeight-height*scale)/2;
        if(motion.panelScale()==1){
            double pixels=minecraft.getWindow().getGuiScale();
            originX=Math.rint(originX*pixels)/pixels;originY=Math.rint(originY*pixels)/pixels;
        }
        StudioBackdrop.drawSoftBackground(g,viewportWidth,viewportHeight,(float)motion.backdropOpacity());
        g.fill(0,0,viewportWidth,viewportHeight,((int)(76*motion.backdropOpacity())<<24)|0x08090D);
        var animated=new StudioGraphics(g,(float)motion.frameOpacity());
        g=animated;
        g.pose().pushMatrix();
        try{
            g.pose().translate((float)originX,(float)originY);g.pose().scale((float)scale,(float)scale);
            StudioGraphics.glassPanel(g,0,0,width+RAIL,height,14,StudioTheme.alpha(StudioTheme.BACKDROP,184),true);
            g.fillGradient(RAIL+1,1,width+RAIL-1,Math.min(145,height-1),0x146C4FA0,0x000D0F14);
            StudioText.rounded(g,1,1,RAIL-1,height-2,13,StudioTheme.alpha(StudioTheme.HEADER,96));
            g.fill(RAIL,1,RAIL+1,height-1,StudioTheme.alpha(StudioTheme.STROKE,100));
            g.pose().pushMatrix();
            try{g.pose().translate(RAIL/2f-17,21);g.pose().scale(1.5f,1.5f);
                var mark=Component.literal("R").withStyle(s->s.withFont(new net.minecraft.network.chat.FontDescription.Resource(net.minecraft.resources.ResourceLocation.fromNamespaceAndPath("raichi","studio_heading"))).withItalic(true).withBold(false));
                g.drawString(font,mark,0,0,0xFFC1A5FF,false);
            }finally{g.pose().popMatrix();}
            g.fill(22,76,RAIL-22,77,StudioTheme.alpha(StudioTheme.STROKE,100));
            StudioText.rounded(g,18,height-50,58,27,6,StudioTheme.RAISED);
            StudioText.roundedOutline(g,18,height-50,58,27,6,StudioTheme.STROKE);
            StudioText.center(g,font,"RSHIFT",47,height-43,StudioTheme.MUTED);
            StudioText.draw(g,font,"Open client",86,height-43,StudioTheme.MUTED,false);
            StudioNavigation.chrome(g,font);
            g.pose().translate(RAIL,0);
            int lx=(int)pointerX(mx),ly=(int)pointerY(my);
            for(var child:children())if(child instanceof net.minecraft.client.gui.components.AbstractWidget widget&&widget.getX()<0&&!navigationPages.contains(widget))widget.render(g,lx,ly,dt);
            navigationFrame(g,lx,ly,dt);
            contentShift=motion.contentShift();
            animated.opacity((float)motion.contentOpacity());
            g.pose().pushMatrix();try{g.pose().translate(0,(float)contentShift);renderStudio(g,lx,(int)pointerY(mx,my),dt);if(choicePopup!=null)choicePopup.render(g,font,lx,(int)pointerY(mx,my));}finally{g.pose().popMatrix();}
            animated.opacity((float)motion.frameOpacity());
            headerSearch.render(g,lx,ly,dt);
            if(headerBack.visible)headerBack.render(g,lx,ly,dt);
            if(RaichiClient.CONFIG.saveFailed()){
                StudioText.rounded(g,12,height-36,width-24,29,6,0xFF482936);
                StudioText.draw(g,font,StudioText.fit(font,"Could not save changes · check storage and folder access",width-156,false),22,height-27,0xFFFFD6DF,false);
                retrySave.visible=true;retrySave.render(g,lx,ly,dt);
            }else{
                retrySave.visible=false;retrySave.setFocused(false);
            }
        }finally{g.pose().popMatrix();}
    }
    public final double pointerX(double x){return (x-originX)/scale-RAIL;}
    public final double pointerY(double y){return (y-originY)/scale;}
    protected double pointerYOffset(double localX,double localY){return 0;}
    public final double pointerY(double x,double y){double local=pointerY(y)-(pointerX(x)<0||pointerY(y)<42?0:contentShift);return local-pointerYOffset(pointerX(x),local);}
    public final boolean isPresentationChrome(net.minecraft.client.gui.components.AbstractWidget widget){return widget==headerSearch||widget==headerBack||widget.getX()<0;}
    private MouseButtonEvent local(MouseButtonEvent event){return new MouseButtonEvent(pointerX(event.x()),pointerY(event.x(),event.y()),event.buttonInfo());}
    @Override public final boolean mouseClicked(MouseButtonEvent e,boolean twice){
        if(e.button()==3||e.button()==4){
            if(choicePopup!=null){choicePopup=null;return true;}
            if(closingAt!=0)return true;
            var page=e.button()==3?HISTORY.back():HISTORY.forward();
            if(page!=null)minecraft.setScreen(page);else if(e.button()==3)onClose();
            return true;
        }
        var event=local(e);if(choicePopup!=null){var popup=choicePopup;if(popup.click(event.x(),event.y(),event.button()))choicePopup=null;return true;}if(navigationBar(event.x(),event.y())&&event.button()==0){navigationDragging=true;navigationDrag(event.y());return true;}if(event.x()<0&&event.y()>=height-65)return false;if(retrySave!=null&&retrySave.visible&&retrySave.isMouseOver(event.x(),event.y()))return retrySave.mouseClicked(event,twice);return closingAt!=0||studioMouseClicked(event,twice);
    }
    @Override public final boolean mouseDragged(MouseButtonEvent e,double dx,double dy){if(navigationDragging){navigationDrag(pointerY(e.y()));return true;}return choicePopup!=null||studioMouseDragged(local(e),dx/scale,dy/scale);}
    @Override public final boolean mouseReleased(MouseButtonEvent e){if(navigationDragging){navigationDragging=false;return true;}return choicePopup!=null||studioMouseReleased(local(e));}
    @Override public final boolean mouseScrolled(double x,double y,double h,double v){if(choicePopup!=null){choicePopup.scroll(v);return true;}if(navigationScroll(pointerX(x),pointerY(x,y),v))return true;return closingAt!=0||studioMouseScrolled(pointerX(x),pointerY(x,y),h,v);}
    protected final void choose(int x,int y,int requestedWidth,java.util.List<String> values,String selected,java.util.function.Function<String,String> label,java.util.function.Consumer<String> commit){
        choicePopup=new StudioChoicePopup(x,y,requestedWidth,width,height,values,selected,label,commit);
        setFocused(null);
        choicePopup.narrate();
    }
    public final boolean hasChoicePopup(){return choicePopup!=null;}
    public final int choicePointer(double x,double y){return choicePopup==null?0:choicePopup.pointer(x,y);}
    protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){return super.mouseClicked(e,twice);}
    protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){return super.mouseDragged(e,dx,dy);}
    protected boolean studioMouseReleased(MouseButtonEvent e){return super.mouseReleased(e);}
    protected boolean studioMouseScrolled(double x,double y,double h,double v){return super.mouseScrolled(x,y,h,v);}
    @Override public boolean keyPressed(net.minecraft.client.input.KeyEvent event){
        if(choicePopup!=null){if(choicePopup.key(event.key(),(event.modifiers()&org.lwjgl.glfw.GLFW.GLFW_MOD_SHIFT)!=0)){choicePopup=null;return true;}return true;}
        if(navigationKey(event.key()))return true;
        if(headerSearch.isFocused()&&event.key()==com.mojang.blaze3d.platform.InputConstants.KEY_RETURN&&!(this instanceof StudioWidgetsScreen)&&!(this instanceof StudioModulesScreen)){
            minecraft.setScreen(new StudioModulesScreen(this,headerSearch.getValue()));return true;
        }
        if(RaichiClient.matchesHudStudioKey(event)){onClose();return true;}return super.keyPressed(event);
    }
    @Override public boolean charTyped(net.minecraft.client.input.CharacterEvent event){if(choicePopup!=null){choicePopup.type(event.codepoint());return true;}return super.charTyped(event);}
    @Override public final void onClose(){if(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode)closeStudio();else if(closingAt==0)closingAt=System.nanoTime();}
    protected void closeStudio(){minecraft.setScreen(null);}
    @Override public void tick(){super.tick();if(closingAt!=0&&System.nanoTime()-closingAt>=StudioMotion.CLOSE_NANOS){closingAt=0;closeStudio();}}
}
