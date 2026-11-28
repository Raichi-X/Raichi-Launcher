package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

public final class InventoryHudSettingsScreen extends ScrollableClientScreen {
    private final Screen parent;
    public InventoryHudSettingsScreen(Screen parent){super(Component.literal("Inventory HUD"));this.parent=parent;}
    @Override protected void init(){int w=Math.min(340,width-40),x=width/2-w/2,y=58;
        addRenderableWidget(RaichiButton.create(rowsText(),b->{RaichiClient.CONFIG.inventoryRows=RaichiClient.CONFIG.inventoryRows%4+1;save();b.setMessage(rowsText());}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(countText(),b->{RaichiClient.CONFIG.inventoryShowCounts=!RaichiClient.CONFIG.inventoryShowCounts;save();b.setMessage(countText());}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(emptyText(),b->{RaichiClient.CONFIG.inventoryHideEmpty=!RaichiClient.CONFIG.inventoryHideEmpty;save();b.setMessage(emptyText());}).bounds(x,y,w,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(Component.literal("Open in HUD Studio"),b->minecraft.setScreen(new HudEditorScreen(this,"inventory"))).bounds(x,y,w,22).build());y+=34;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(x,y,w,22).build());}
    private Component rowsText(){return Component.literal("Rows: "+RaichiClient.CONFIG.inventoryRows);}
    private Component countText(){return Component.literal("Item counts: "+onOff(RaichiClient.CONFIG.inventoryShowCounts));}
    private Component emptyText(){return Component.literal("Hide empty slots: "+onOff(RaichiClient.CONFIG.inventoryHideEmpty));}
    private static String onOff(boolean v){return v?"ON":"OFF";}
    private void save(){RaichiClient.CONFIG.save();RaichiClient.SMART.writeSession("inventory-hud-settings");}
    @Override public void render(GuiGraphics g,int mx,int my,float d){SafeScreenRender.background(g,width,height);StudioText.center(g, font,"INVENTORY HUD",width/2,16,0xFFFFFFFF);StudioText.center(g, font,"Hotbar or inventory grid · draggable in HUD Studio",width/2,31,0xFFB6A7FF);RaichiClient.HUD.renderPreview(g,"inventory",width/2-Math.min(360,width-40)/2,170,Math.min(360,width-40),70);SafeScreenRender.widgets(this,g,mx,my,d);}
    @Override public void onClose(){minecraft.setScreen(parent);}
}
