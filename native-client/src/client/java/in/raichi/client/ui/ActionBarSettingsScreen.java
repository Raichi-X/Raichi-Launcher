package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

public final class ActionBarSettingsScreen extends ScrollableClientScreen {
    private final Screen parent;
    public ActionBarSettingsScreen(Screen parent){super(Component.literal("Action Bar"));this.parent=parent;}
    @Override protected void init(){int w=Math.min(340,width-40),x=width/2-w/2,y=58;
        addRenderableWidget(RaichiButton.create(customText(),b->{RaichiClient.CONFIG.actionBarCustomPosition=!RaichiClient.CONFIG.actionBarCustomPosition;save();b.setMessage(customText());}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(scaleText(),b->{double s=RaichiClient.CONFIG.actionBarScale+0.1;if(s>1.6)s=0.7;RaichiClient.CONFIG.actionBarScale=Math.round(s*10.0)/10.0;save();b.setMessage(scaleText());}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(Component.literal("Open in HUD Studio"),b->minecraft.setScreen(new HudEditorScreen(this,"action_bar"))).bounds(x,y,w,22).build());y+=34;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(x,y,w,22).build());}
    private Component customText(){return Component.literal("Custom position: "+onOff(RaichiClient.CONFIG.actionBarCustomPosition));}
    private Component scaleText(){return Component.literal("Action bar scale: "+String.format("%.1fx",RaichiClient.CONFIG.actionBarScale));}
    private static String onOff(boolean v){return v?"ON":"OFF";}
    private void save(){RaichiClient.CONFIG.save();RaichiClient.SMART.writeSession("action-bar-settings");}
    @Override public void render(GuiGraphics g,int mx,int my,float d){SafeScreenRender.background(g,width,height);StudioText.center(g, font,"ACTION BAR",width/2,16,0xFFFFFFFF);StudioText.center(g, font,"Move and scale Minecraft's action text instead of drawing a duplicate",width/2,31,0xFFB6A7FF);RaichiClient.HUD.renderPreview(g,"action_bar",width/2-Math.min(360,width-40)/2,130,Math.min(360,width-40),60);SafeScreenRender.widgets(this,g,mx,my,d);}
    @Override public void onClose(){minecraft.setScreen(parent);}
}
