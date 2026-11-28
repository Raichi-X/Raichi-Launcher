package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.preset.PresetManager;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** One-click client profiles inspired by premium clients, but stored entirely in Raichi-owned config. */
public final class ClientPresetScreen extends ScrollableClientScreen {
    private final Screen parent;
    private final PresetManager presets = new PresetManager();
    private String status = "";

    public ClientPresetScreen(Screen parent){super(Component.literal("Raichi Client Profiles"));this.parent=parent;}

    @Override protected void init(){
        int w=Math.min(300,width-40),x=width/2-w/2,y=54;
        for(String name:PresetManager.presets()){
            if(name.equals("Custom"))continue;
            addRenderableWidget(RaichiButton.create(Component.literal(name),b->{
                presets.apply(RaichiClient.CONFIG,name);
                String layout = switch (name) { case "Competitive" -> "PvP"; case "Survival" -> "Survival"; case "Creator" -> "Creator"; case "Minimal" -> "Minimal"; default -> "Premium"; };
                RaichiClient.LAYOUTS.apply(RaichiClient.CONFIG, layout);
                RaichiClient.SMART.writeSession("client-profile:" + name.toLowerCase());
                status=name+" profile + "+layout+" HUD applied";
            }).bounds(x,y,w,22).build());
            y+=28;
        }
        addRenderableWidget(RaichiButton.create(Component.literal("Save current server profile"),b->{boolean ok=RaichiClient.SMART.saveCurrentServerProfile();status=ok?"Saved for "+RaichiClient.SMART.serverLabel():"Join a world or server first";}).bounds(x,y+5,w,22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(x,y+35,w,22).build());
    }

    @Override public void render(GuiGraphics g,int mx,int my,float d){SafeScreenRender.background(g,width,height);StudioText.center(g, font,"RAICHI CLIENT PROFILES",width/2,18,0xFFFFFFFF);StudioText.center(g, font,"HUD + modules + behavior presets",width/2,33,0xFFBBAEFF);if(!status.isBlank())StudioText.center(g, font,status,width/2,height-49,0xFFAEB5C4);SafeScreenRender.widgets(this,g,mx,my,d);}
    @Override public void onClose(){minecraft.setScreen(parent);}
}
