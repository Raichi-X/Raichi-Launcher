package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Safe status/control surface for optional third-party integrations. */
public final class IntegrationSettingsScreen extends ScrollableClientScreen {
    private final Screen parent;
    public IntegrationSettingsScreen(Screen parent){super(Component.literal("Raichi Integrations"));this.parent=parent;}

    @Override protected void init(){
        int w=Math.min(360,width-40),x=width/2-w/2,y=70;
        addRenderableWidget(RaichiButton.create(replayText(),b->{RaichiClient.CONFIG.replayIntegrationEnabled=!RaichiClient.CONFIG.replayIntegrationEnabled;save();b.setMessage(replayText());}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(voiceText(),b->{RaichiClient.CONFIG.voiceIntegrationEnabled=!RaichiClient.CONFIG.voiceIntegrationEnabled;save();b.setMessage(voiceText());}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(Component.literal("Replay status HUD: "+onOff(RaichiClient.CONFIG.enabled("replay_status"))),b->{RaichiClient.CONFIG.setEnabled("replay_status",!RaichiClient.CONFIG.enabled("replay_status"));b.setMessage(Component.literal("Replay status HUD: "+onOff(RaichiClient.CONFIG.enabled("replay_status"))));}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(Component.literal("Voice status HUD: "+onOff(RaichiClient.CONFIG.enabled("voice_status"))),b->{RaichiClient.CONFIG.setEnabled("voice_status",!RaichiClient.CONFIG.enabled("voice_status"));b.setMessage(Component.literal("Voice status HUD: "+onOff(RaichiClient.CONFIG.enabled("voice_status"))));}).bounds(x,y,w,22).build());y+=34;
        addRenderableWidget(RaichiButton.create(Component.literal("Refresh detection"),b->{RaichiClient.INTEGRATIONS.refresh();b.setMessage(Component.literal("Detection refreshed"));}).bounds(x,y,w,22).build());y+=34;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(x,y,w,22).build());
    }
    private Component replayText(){return Component.literal("Replay integration: "+onOff(RaichiClient.CONFIG.replayIntegrationEnabled));}
    private Component voiceText(){return Component.literal("Voice integration: "+onOff(RaichiClient.CONFIG.voiceIntegrationEnabled));}
    private static String onOff(boolean v){return v?"ON":"OFF";}
    private void save(){RaichiClient.CONFIG.save();RaichiClient.SMART.writeSession("integration-settings");}
    @Override public void render(GuiGraphics g,int mx,int my,float d){SafeScreenRender.background(g,width,height);StudioText.center(g, font,"INTEGRATIONS",width/2,16,0xFFFFFFFF);StudioText.center(g, font,"Detection-based integration; no duplicate voice protocol or private mod patching",width/2,31,0xFFB6A7FF);StudioText.center(g, font,RaichiClient.INTEGRATIONS.replaySummary(),width/2,47,0xFFC5CBD6);StudioText.center(g, font,RaichiClient.INTEGRATIONS.voiceSummary(),width/2,58,0xFFC5CBD6);SafeScreenRender.widgets(this,g,mx,my,d);}
    @Override public void onClose(){minecraft.setScreen(parent);}
}
