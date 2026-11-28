package in.raichi.client.ui;

import in.raichi.client.cosmetic.Cosmetics;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;

/** An explicit local animation picker; no movement, interaction or network actions. */
public final class EmoteWheelScreen extends Screen {
    private final long opened=System.nanoTime();
    private int centerX,centerY,cardWidth;
    public EmoteWheelScreen(){super(Component.literal("Emote wheel"));}
    @Override protected void init(){
        centerX=width/2;centerY=height/2;cardWidth=Math.max(90,Math.min(142,(width-48)/3));
        int distance=Math.min(90,Math.max(52,(height-132)/3)),buttonHeight=Math.min(38,Math.max(28,distance/2));
        int[] dx={0,cardWidth+8,0,-cardWidth-8},dy={-distance,0,distance,0};
        for(int i=0;i<Cosmetics.EMOTES.size();i++){
            final int index=i;String name=Cosmetics.EMOTES.get(i);
            var button=RaichiButton.create(Component.literal((i+1)+" · "+name.charAt(0)+name.substring(1).toLowerCase(java.util.Locale.ROOT)),b->choose(index))
                .bounds(centerX+dx[i]-cardWidth/2,centerY+dy[i]-buttonHeight/2,cardWidth,buttonHeight).build();
            button.active=in.raichi.client.RaichiClient.effectiveEnabled("cosmetics")&&in.raichi.client.RaichiClient.CONFIG.cosmeticsEmotes;addRenderableWidget(button);
        }
        addRenderableWidget(RaichiButton.create(Component.literal("Stop emote"),b->{Cosmetics.stop();onClose();}).bounds(centerX-cardWidth/2,height-36,cardWidth,26).build());
    }
    private void choose(int index){String result=Cosmetics.play(Cosmetics.EMOTES.get(index));onClose();if(minecraft!=null)minecraft.gui.setOverlayMessage(Component.literal(result),false);}
    @Override public boolean keyPressed(KeyEvent event){
        if(event.key()>=GLFW.GLFW_KEY_1&&event.key()<=GLFW.GLFW_KEY_4){choose(event.key()-GLFW.GLFW_KEY_1);return true;}
        return super.keyPressed(event);
    }
    @Override public void render(GuiGraphics graphics,int mouseX,int mouseY,float partial){
        double t=in.raichi.client.RaichiClient.CONFIG.reducedMotion?1:Math.min(1,(System.nanoTime()-opened)/180_000_000.0);
        graphics.fill(0,0,width,height,((int)(150*t)<<24)|0x080812);
        StudioText.center(graphics,font,"Emote wheel",centerX,Math.max(12,centerY-130),StudioTheme.TEXT);
        StudioText.center(graphics,font,"1–4 to play · Esc to close",centerX,Math.max(32,centerY-108),StudioTheme.MUTED);
        StudioText.rounded(graphics,centerX-24,centerY-24,48,48,12,StudioTheme.PANEL);
        StudioIcons.draw(graphics,"Cosmetics",centerX-14,centerY-14,28,StudioTheme.ACCENT);
        if(!in.raichi.client.RaichiClient.effectiveEnabled("cosmetics")||!in.raichi.client.RaichiClient.CONFIG.cosmeticsEmotes)
            StudioText.center(graphics,font,"Enable local cosmetics and emotes in the locker",centerX,height-58,StudioTheme.MUTED);
        super.render(graphics,mouseX,mouseY,partial);
    }
    @Override public boolean isPauseScreen(){return false;}
}
