package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
/** Menu pointer choices are separate from gameplay reticles. */
public final class PointerSettingsScreen extends Screen {
    private final Screen parent;
    public PointerSettingsScreen(Screen parent){super(Component.literal("Pointer Studio"));this.parent=parent;}
    @Override protected void init() {
        int w=Math.min(390,width-30),left=(width-w)/2,col=(w-12)/3;
        for(int i=0;i<MenuPointer.STYLES.length;i++) {
            String style=MenuPointer.STYLES[i];
            addRenderableWidget(RaichiButton.create(Component.literal(pretty(style)),b->{RaichiClient.CONFIG.menuPointerStyle=style;RaichiClient.CONFIG.save();})
                .bounds(left+i%3*(col+6),58+i/3*40,col,32).variant(RaichiButton.Variant.NAV).build());
        }
        var sample=new StudioEditBox(font,left,145,w,22,Component.literal("Cursor text sample"));
        sample.setHint(Component.literal("Hover here for the text cursor"));addRenderableWidget(sample);
        int half=(w-6)/2;
        var disabled=RaichiButton.create(Component.literal("Inactive control"),b->{}).bounds(left,175,half,22).build();disabled.active=false;addRenderableWidget(disabled);
        addRenderableWidget(RaichiButton.create(Component.literal("Crosshair Studio"),b->minecraft.setScreen(new CrosshairSettingsScreen(this))).bounds(left+half+6,175,half,22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(left,height-31,w,22).build());
    }
    private static String pretty(String style){return style.charAt(0)+style.substring(1).toLowerCase(java.util.Locale.ROOT);}
    @Override public void render(GuiGraphics g,int mx,int my,float dt) {
        SafeScreenRender.background(g,width,height);
        StudioText.center(g,font,"POINTER STUDIO",width/2,18,0xFFF3F6FC);
        StudioText.center(g,font,"Arrow · Hand · Text · Disabled · Move · Resize",width/2,34,0xFFB7ABF5);
        for(var child:children())if(child instanceof RaichiButton b)b.setSelected(b.getMessage().getString().equals(pretty(RaichiClient.CONFIG.menuPointerStyle)));
        SafeScreenRender.widgets(this,g,mx,my,dt);
    }
    @Override public void onClose(){minecraft.setScreen(parent);}
}
