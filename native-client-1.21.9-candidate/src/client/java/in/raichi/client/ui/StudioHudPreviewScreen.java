package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.hud.HudManager.Widget;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;

/** A full-screen, directly editable canvas rendered with the live HUD renderer. */
public final class StudioHudPreviewScreen extends Screen {
    private final Screen parent;
    private String selected;
    private String dragging,resizing;
    private HudPreviewTransform viewport;
    private int gameWidth,gameHeight,dragOffsetX,dragOffsetY,resizeLeft,resizeTop,resizeWidth,resizeHeight,resizeHandle;
    private double resizeStartX,resizeStartY,resizeScale;
    private String toast="";
    private long toastUntil;
    private boolean dirty,toolbarVisible=true;
    private StudioFullscreenToolbar toolbar;
    private final java.util.List<net.minecraft.client.gui.components.AbstractWidget> controls=new java.util.ArrayList<>();

    public StudioHudPreviewScreen(Screen parent){this(parent,null);}
    public StudioHudPreviewScreen(Screen parent,String selected){super(Component.literal("HUD canvas preview"));this.parent=parent;this.selected=selected;}

    @Override protected void init(){
        gameWidth=minecraft.getWindow().getGuiScaledWidth();gameHeight=minecraft.getWindow().getGuiScaledHeight();
        viewport=HudPreviewTransform.fit(gameWidth,gameHeight,0,0,width,height);
        toolbar=StudioFullscreenToolbar.of(width,height);controls.clear();
        if(selected==null||RaichiClient.HUD.widget(selected)==null)selected=firstEnabledWidget();
        int y=toolbar.margin(),h=toolbar.height();
        var back=RaichiButton.create(Component.literal(toolbar.backWidth()<90?"Back":"Back to Studio"),button->onClose()).bounds(toolbar.margin(),y,toolbar.backWidth(),h).variant(RaichiButton.Variant.NAV).build();
        back.setIcon("Back");controls.add(addRenderableWidget(back));
        var properties=RaichiButton.create(Component.literal("Style"),button->minecraft.setScreen(new HudEditorScreen(this,selected,"Properties"))).bounds(toolbar.styleX(),y,toolbar.styleWidth(),h).build();
        properties.setIcon("Properties");properties.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Open the selected widget’s style and layout settings.")));controls.add(addRenderableWidget(properties));
        var save=RaichiButton.create(Component.literal("Save"),button->saveLayout()).bounds(toolbar.saveX(),y,toolbar.saveWidth(),h).variant(RaichiButton.Variant.PRIMARY).build();
        save.setIcon("Save");controls.add(addRenderableWidget(save));
        for(var control:controls)control.visible=toolbarVisible;
    }

    private String firstEnabledWidget(){
        for(var widget:RaichiClient.HUD.widgets())if(RaichiClient.CONFIG.enabled(widget.id())&&RaichiClient.POLICY.allowed(widget.id()))return widget.id();
        return "fps";
    }

    @Override public void render(GuiGraphics g,int mx,int my,float dt){
        StudioBackdrop.drawCover(g,0,0,width,height,1);
        g.fill(0,0,width,height,0x16080B12);
        RaichiClient.HUD.beginEditorFrame();
        g.enableScissor((int)viewport.x(),(int)viewport.y(),(int)(viewport.x()+viewport.width()),(int)(viewport.y()+viewport.height()));
        g.pose().pushMatrix();
        try{
            g.pose().translate((float)viewport.x(),(float)viewport.y());g.pose().scale((float)viewport.scale(),(float)viewport.scale());
            if(RaichiClient.CONFIG.hudGridEnabled){
                int step=Math.max(8,(int)Math.ceil(24/viewport.scale()/8)*8);
                for(int x=step;x<gameWidth;x+=step)g.fill(x,0,x+1,gameHeight,0x126E5297);
                for(int y=step;y<gameHeight;y+=step)g.fill(0,y,gameWidth,y+1,0x126E5297);
            }
            RaichiClient.HUD.render(g,true,selected);
        }finally{g.pose().popMatrix();g.disableScissor();}

        if(toolbarVisible){
            StudioGraphics.glassPanel(g,toolbar.margin()/2,toolbar.margin()/2,width-toolbar.margin(),toolbar.height()+toolbar.margin(),8,StudioTheme.alpha(StudioTheme.PANEL,220),true);
            if(toolbar.title())StudioText.draw(g,font,"FULL-SCREEN HUD CANVAS",toolbar.margin()+toolbar.backWidth()+toolbar.gap(),toolbar.margin()+toolbar.height()/2-4,StudioTheme.TEXT,true);
            if(height>=150){String help=StudioText.fit(font,width<600?"Drag · resize corners · Tab hides controls":"Drag to move · resize corners · scroll to scale · Tab hides controls",width-44,false);int hw=StudioText.width(font,help)+24;
                StudioGraphics.glassPanel(g,(width-hw)/2,height-31,hw,24,8,StudioTheme.alpha(StudioTheme.PANEL,215),true);StudioText.draw(g,font,help,(width-hw)/2+12,height-23,StudioTheme.MUTED,false);}
        }
        StudioText.roundedOutline(g,(int)viewport.x(),(int)viewport.y(),(int)viewport.width(),(int)viewport.height(),0,StudioTheme.alpha(StudioTheme.STROKE,150));
        super.render(g,mx,my,dt);
        if(System.nanoTime()<toastUntil){
            int tw=StudioText.width(font,toast)+28,x=width-tw-14;
            int ty=toolbar.margin()+toolbar.height()+8;StudioGraphics.glassPanel(g,Math.max(4,x),ty,Math.min(width-8,tw),28,8,StudioTheme.SELECTED,true);
            StudioText.draw(g,font,StudioText.fit(font,toast,width-36,false),Math.max(4,x)+14,ty+9,StudioTheme.TEXT,false);
        }
    }

    private Widget hit(double screenX,double screenY){
        if(viewport==null||!viewport.contains(screenX,screenY))return null;
        double x=viewport.hudX(screenX),y=viewport.hudY(screenY),radius=7/viewport.scale();
        var active=selected==null?null:RaichiClient.HUD.widget(selected);
        if(active!=null&&RaichiClient.CONFIG.enabled(active.id())&&RaichiClient.POLICY.allowed(active.id())){
            var bounds=RaichiClient.HUD.placementBounds(active,gameWidth,gameHeight);
            if(!RaichiClient.CONFIG.placement(active.id()).locked&&HudResizeHandles.hit(x,y,bounds.x(),bounds.y(),bounds.width(),bounds.height(),radius)>=0)return active;
        }
        var widgets=RaichiClient.HUD.widgets();
        for(int i=widgets.size()-1;i>=0;i--){
            var widget=widgets.get(i);
            if(!RaichiClient.CONFIG.enabled(widget.id())||!RaichiClient.POLICY.allowed(widget.id()))continue;
            var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth,gameHeight);
            if(x>=bounds.x()&&x<=bounds.x()+bounds.width()&&y>=bounds.y()&&y<=bounds.y()+bounds.height())return widget;
        }
        return null;
    }

    @Override public boolean mouseClicked(MouseButtonEvent event,boolean doubleClick){
        if(event.button()==3){onClose();return true;}
        if(super.mouseClicked(event,doubleClick))return true;
        if(event.button()!=0&&event.button()!=1)return false;
        var widget=hit(event.x(),event.y());if(widget==null)return false;
        boolean wasSelected=widget.id().equals(selected);selected=widget.id();
        if(event.button()==1){minecraft.setScreen(new HudEditorScreen(this,selected,"Properties"));return true;}
        var placement=RaichiClient.CONFIG.placement(widget.id());if(placement.locked){toast="Unlock this widget in Style settings to move it";toastUntil=System.nanoTime()+2_000_000_000L;return true;}
        HudEditorScreen.recordExternalChange();
        double x=viewport.hudX(event.x()),y=viewport.hudY(event.y());
        var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth,gameHeight);
        int handle=wasSelected?HudResizeHandles.hit(x,y,bounds.x(),bounds.y(),bounds.width(),bounds.height(),7/viewport.scale()):-1;
        RaichiClient.HUD.freezeEditor(true);
        if(handle>=0){
            resizing=widget.id();resizeHandle=handle;resizeLeft=bounds.x();resizeTop=bounds.y();resizeStartX=x;resizeStartY=y;resizeScale=placement.scale;resizeWidth=bounds.width();resizeHeight=bounds.height();
        }else{dragging=widget.id();dragOffsetX=(int)x-bounds.x();dragOffsetY=(int)y-bounds.y();}
        return true;
    }

    @Override public boolean mouseDragged(MouseButtonEvent event,double dx,double dy){
        if(resizing!=null){
            var placement=RaichiClient.CONFIG.placement(resizing);
            double ratio=HudResizeHandles.ratio(resizeHandle,viewport.hudX(event.x())-resizeStartX,viewport.hudY(event.y())-resizeStartY,resizeWidth,resizeHeight);
            var widget=RaichiClient.HUD.widget(resizing);placement.scale=RaichiClient.HUD.resizedScale(widget,resizeScale,ratio);
            var next=RaichiClient.HUD.placementBounds(widget,gameWidth,gameHeight);
            int horizontal=HudResizeHandles.horizontal(resizeHandle),vertical=HudResizeHandles.vertical(resizeHandle);
            int x=resizeLeft+(horizontal<0?resizeWidth-next.width():horizontal==0?(resizeWidth-next.width())/2:0);
            int y=resizeTop+(vertical<0?resizeHeight-next.height():vertical==0?(resizeHeight-next.height())/2:0);
            RaichiClient.HUD.setAbsolutePosition(widget,Math.max(0,Math.min(gameWidth-next.width(),x)),Math.max(0,Math.min(gameHeight-next.height(),y)),gameWidth,gameHeight);
            dirty=true;
            return true;
        }
        if(dragging!=null){
            var widget=RaichiClient.HUD.widget(dragging);if(widget==null)return false;
            int x=(int)viewport.hudX(event.x())-dragOffsetX,y=(int)viewport.hudY(event.y())-dragOffsetY;
            var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth,gameHeight);
            RaichiClient.HUD.setAbsolutePosition(widget,Math.max(0,Math.min(gameWidth-bounds.width(),x)),Math.max(0,Math.min(gameHeight-bounds.height(),y)),gameWidth,gameHeight);
            dirty=true;
            return true;
        }
        return false;
    }

    @Override public boolean mouseReleased(MouseButtonEvent event){
        if(resizing!=null||dragging!=null){
            if(dragging!=null)RaichiClient.HUD.settleWidget(dragging);
            dragging=null;resizing=null;RaichiClient.HUD.freezeEditor(false);saveLayout();return true;
        }
        return super.mouseReleased(event);
    }

    @Override public boolean mouseScrolled(double x,double y,double horizontal,double vertical){
        var widget=hit(x,y);if(widget==null)return super.mouseScrolled(x,y,horizontal,vertical);
        var placement=RaichiClient.CONFIG.placement(widget.id());if(placement.locked)return true;
        HudEditorScreen.recordExternalChange();selected=widget.id();
        if(vertical==0)return true;
        placement.scale=Math.max(.35,Math.min(2.5,Math.round((placement.scale+(vertical>0?.1:-.1))*100)/100.0));dirty=true;
        saveLayout();return true;
    }

    private void saveLayout(){
        try{RaichiClient.CONFIG.save();dirty=RaichiClient.CONFIG.saveFailed();toast=dirty?"Could not save · check storage and try Save again":"HUD layout saved";}
        catch(Throwable error){RaichiClient.reportError("fullscreen-hud-save",error);toast="Could not save HUD layout";}
        toastUntil=System.nanoTime()+1_800_000_000L;
    }

    @Override public boolean keyPressed(KeyEvent event){
        if(event.key()==GLFW.GLFW_KEY_ESCAPE){onClose();return true;}
        if(event.key()==GLFW.GLFW_KEY_TAB){toolbarVisible=!toolbarVisible;for(var control:controls){control.visible=toolbarVisible;control.setFocused(false);}setFocused(null);return true;}
        if((event.modifiers()&GLFW.GLFW_MOD_CONTROL)!=0&&event.key()==GLFW.GLFW_KEY_S){saveLayout();return true;}
        return super.keyPressed(event);
    }

    private void finishEdit(){if(dragging!=null)RaichiClient.HUD.settleWidget(dragging);dragging=null;resizing=null;RaichiClient.HUD.freezeEditor(false);if(dirty)saveLayout();}
    @Override public void onClose(){finishEdit();minecraft.setScreen(parent);}
    @Override public void removed(){finishEdit();super.removed();}
    @Override public boolean isPauseScreen(){return false;}
}
