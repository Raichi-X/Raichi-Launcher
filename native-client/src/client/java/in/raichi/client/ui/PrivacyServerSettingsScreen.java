package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Privacy, capture and server-aware profile controls. */
public final class PrivacyServerSettingsScreen extends ScrollableClientScreen {
    private final Screen parent;
    private String status="";
    public PrivacyServerSettingsScreen(Screen parent){super(Component.literal("Privacy & Server Profiles"));this.parent=parent;}
    @Override protected void init(){int panel=Math.min(560,width-40),gap=10,col=(panel-gap)/2,left=width/2-panel/2,right=left+col+gap,y=58;
        addRenderableWidget(RaichiButton.create(streamerText(),b->{RaichiClient.CONFIG.streamerMode=!RaichiClient.CONFIG.streamerMode;save();b.setMessage(streamerText());}).bounds(left,y,col,22).build());
        addRenderableWidget(RaichiButton.create(creatorText(),b->{RaichiClient.CONFIG.creatorMode=!RaichiClient.CONFIG.creatorMode;save();b.setMessage(creatorText());}).bounds(right,y,col,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(captureText(),b->{RaichiClient.CONFIG.cleanCapture=!RaichiClient.CONFIG.cleanCapture;save();b.setMessage(captureText());}).bounds(left,y,col,22).build());
        addRenderableWidget(RaichiButton.create(autoText(),b->{RaichiClient.CONFIG.autoServerProfiles=!RaichiClient.CONFIG.autoServerProfiles;save();b.setMessage(autoText());}).bounds(right,y,col,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(coordsText(),b->{RaichiClient.CONFIG.hideCoordinatesInStreamer=!RaichiClient.CONFIG.hideCoordinatesInStreamer;save();b.setMessage(coordsText());}).bounds(left,y,col,22).build());
        addRenderableWidget(RaichiButton.create(serverText(),b->{RaichiClient.CONFIG.hideServerInStreamer=!RaichiClient.CONFIG.hideServerInStreamer;save();b.setMessage(serverText());}).bounds(right,y,col,22).build());y+=34;
        addRenderableWidget(RaichiButton.create(Component.literal("Save current server profile"),b->{boolean ok=RaichiClient.SMART.saveCurrentServerProfile();status=ok?"Saved HUD + modules for "+RaichiClient.SMART.serverLabel():"Join a world/server first";}).bounds(left,y,panel,22).build());y+=34;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width/2-110,y,220,22).build());}
    private Component streamerText(){return Component.literal("Streamer privacy: "+onOff(RaichiClient.CONFIG.streamerMode));}
    private Component creatorText(){return Component.literal("Creator mode: "+onOff(RaichiClient.CONFIG.creatorMode));}
    private Component captureText(){return Component.literal("Clean capture: "+onOff(RaichiClient.CONFIG.cleanCapture));}
    private Component autoText(){return Component.literal("Auto server profiles: "+onOff(RaichiClient.CONFIG.autoServerProfiles));}
    private Component coordsText(){return Component.literal("Hide streamer coords: "+onOff(RaichiClient.CONFIG.hideCoordinatesInStreamer));}
    private Component serverText(){return Component.literal("Hide streamer server: "+onOff(RaichiClient.CONFIG.hideServerInStreamer));}
    private static String onOff(boolean v){return v?"ON":"OFF";}
    private void save(){RaichiClient.CONFIG.save();RaichiClient.SMART.writeSession("privacy-server-settings");}
    @Override public void render(GuiGraphics g,int mx,int my,float d){SafeScreenRender.background(g,width,height);StudioText.center(g, font,"PRIVACY & SERVER PROFILES",width/2,16,0xFFFFFFFF);StudioText.center(g, font,"Capture-safe HUD + server-aware module/HUD layouts",width/2,31,0xFFB6A7FF);if(!status.isBlank())StudioText.center(g, font,status,width/2,height-20,0xFFC0C6D2);SafeScreenRender.widgets(this,g,mx,my,d);}
    @Override public void onClose(){minecraft.setScreen(parent);}
}
