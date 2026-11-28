package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
/** Bounded quick picker, with eight original points per page and no teleport/command actions. */
public final class WaypointPickerScreen extends Screen {
    private final Screen parent;private int page;private long opened;
    public WaypointPickerScreen(Screen parent){super(Component.literal("Waypoint quick picker"));this.parent=parent;}
    @Override protected void init(){
        opened=System.nanoTime();var points=RaichiClient.WAYPOINTS.currentContext(minecraft);int pages=Math.max(1,(points.size()+7)/8);page=Math.clamp(page,0,pages-1);
        int cardWidth=Math.max(70,Math.min(152,(width-48)/3)),cardHeight=34;int cx=width/2,cy=height/2,dx=cardWidth+8,dy=Math.min(62,Math.max(40,(height-112)/3));
        int[] xs={-dx,0,dx,-dx,dx,-dx,0,dx},ys={-dy,-dy,-dy,0,0,dy,dy,dy};
        for(int i=0;i<8&&page*8+i<points.size();i++){
            var point=points.get(page*8+i);var button=RaichiButton.create(Component.literal(point.name),b->{RaichiClient.CONFIG.activeWaypointId=point.id;RaichiClient.CONFIG.save();onClose();}).bounds(cx+xs[i]-cardWidth/2,cy+ys[i]-cardHeight/2,cardWidth,cardHeight).build();button.setIcon("Waypoints");button.setSelected(point.id.equals(RaichiClient.CONFIG.activeWaypointId));addRenderableWidget(button);
        }
        if(pages>1){addRenderableWidget(RaichiButton.create(Component.literal("Previous"),b->{page=(page+pages-1)%pages;clearWidgets();init();}).bounds(cx-105,height-35,98,24).build());addRenderableWidget(RaichiButton.create(Component.literal("Next"),b->{page=(page+1)%pages;clearWidgets();init();}).bounds(cx+7,height-35,98,24).build());}
        addRenderableWidget(RaichiButton.create(Component.literal("Close"),b->onClose()).bounds(width-66,9,56,24).build());
    }
    @Override public void render(GuiGraphics g,int mx,int my,float partial){double t=RaichiClient.CONFIG.reducedMotion?1:Math.min(1,(System.nanoTime()-opened)/180_000_000.0);g.fill(0,0,width,height,((int)(155*t)<<24)|0x080812);StudioText.center(g,font,"Choose waypoint",width/2,Math.max(12,height/2-104),StudioTheme.TEXT);StudioText.center(g,font,"Saved positions in this world and dimension",width/2,Math.max(32,height/2-82),StudioTheme.MUTED);StudioIcons.draw(g,"Waypoints",width/2-14,height/2-14,28,StudioTheme.ACCENT);if(RaichiClient.WAYPOINTS.currentContext(minecraft).isEmpty())StudioText.center(g,font,"No visible waypoints here",width/2,height/2+25,StudioTheme.MUTED);super.render(g,mx,my,partial);}
    @Override public void onClose(){if(minecraft!=null)minecraft.setScreen(parent);}
    @Override public boolean isPauseScreen(){return false;}
}
