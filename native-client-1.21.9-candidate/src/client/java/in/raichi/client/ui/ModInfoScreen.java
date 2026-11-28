package in.raichi.client.ui;

import net.fabricmc.loader.api.metadata.ModMetadata;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Read-only metadata: inspecting a mod never changes its options or enabled state. */
public final class ModInfoScreen extends Screen {
    private final Screen parent;
    private final ModMetadata mod;
    public ModInfoScreen(Screen parent,ModMetadata mod){super(Component.literal(mod.getName()));this.parent=parent;this.mod=mod;}
    @Override protected void init(){
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-72,12,60,24).build());
        var settings=RaichiButton.create(Component.literal("Original mod settings"),b->{
            String result=in.raichi.client.compat.ModMenuBridge.openConfiguration(mod.getId(),this);
            b.setMessage(Component.literal(result));
        }).bounds(32,height-76,Math.min(360,width-64),28).build();
        settings.active=in.raichi.client.compat.ModMenuBridge.available();addRenderableWidget(settings);
        var open=RaichiButton.create(Component.literal("Open original Mod Menu"),b->in.raichi.client.compat.ModMenuBridge.open(this))
            .bounds(32,height-42,Math.min(215,width-64),24).build();
        open.active=in.raichi.client.compat.ModMenuBridge.available();addRenderableWidget(open);
    }
    @Override public void render(GuiGraphics g,int mx,int my,float dt){
        g.fill(0,0,width,height,StudioTheme.BACKDROP);
        StudioText.rounded(g,20,60,width-40,height-90,9,StudioTheme.PANEL);
        StudioText.draw(g,font,mod.getName(),32,78,StudioTheme.TEXT,true);
        StudioText.draw(g,font,"Version "+mod.getVersion().getFriendlyString(),32,98,StudioTheme.ACCENT,true);
        StudioText.draw(g,font,"ID: "+mod.getId(),32,115,StudioTheme.MUTED,false);
        int y=139;
        for(var line:font.split(StudioText.component(mod.getDescription(),false),width-68)){
            if(y>height-105)break;g.drawString(font,line,32,y,StudioTheme.MUTED,false);y+=12;
        }
        StudioText.draw(g,font,"The installed mod keeps control of its settings.",32,height-94,StudioTheme.MUTED,false);
        SafeScreenRender.widgets(this,g,mx,my,dt);
    }
    @Override public void onClose(){minecraft.setScreen(parent);}
}
