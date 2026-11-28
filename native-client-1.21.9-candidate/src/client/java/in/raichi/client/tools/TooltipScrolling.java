package in.raichi.client.tools;
import in.raichi.client.RaichiClient;
import in.raichi.client.ui.SmoothValue;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import com.mojang.blaze3d.platform.InputConstants;
import org.joml.Vector2i;
import org.joml.Vector2ic;
import java.lang.ref.WeakReference;
/** A bounded offset for an overflowing original tooltip, never rebuilt content. */
public final class TooltipScrolling {
    private static WeakReference<Screen> screen=new WeakReference<>(null);
    private static final SmoothValue offset=new SmoothValue();
    private static int anchorX,anchorY,contentWidth,contentHeight,viewHeight,viewWidth,x;
    private static long lastShown,lastFrame;
    private static boolean active;
    private TooltipScrolling(){ }
    public static Vector2ic position(Vector2ic original,int width,int height,int mx,int my,int tw,int th){
        var mc=Minecraft.getInstance();var current=mc.screen;long now=System.nanoTime();
        if(!RaichiClient.effectiveEnabled("scrollable_tooltips")||current==null||current instanceof in.raichi.client.ui.StudioScreen||height<40||th<=height-16){active=false;return original;}
        boolean changed=screen.get()!=current||now-lastShown>250_000_000L||Math.abs(mx-anchorX)>8||Math.abs(my-anchorY)>8||contentWidth!=tw||contentHeight!=th||viewHeight!=height;
        if(changed){offset.jump(0);anchorX=mx;anchorY=my;}
        if(screen.get()!=current)screen=new WeakReference<>(current);contentWidth=tw;contentHeight=th;viewWidth=width;viewHeight=height;
        offset.clamp(0,Math.max(0,th-height+16));
        double dt=lastFrame==0?0:(now-lastFrame)/1e9;lastFrame=now;lastShown=now;active=true;x=original.x();
        offset.advance(dt,RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);
        return new Vector2i(original.x(),8-(int)Math.round(offset.value()));
    }
    public static void begin(){active=false;}
    public static boolean scroll(Screen current,double mx,double my,double wheel){
        if(!active||!Double.isFinite(wheel)||wheel==0||screen.get()!=current||System.nanoTime()-lastShown>250_000_000L||!RaichiClient.effectiveEnabled("scrollable_tooltips"))return false;
        boolean anchor=Math.abs(mx-anchorX)<=8&&Math.abs(my-anchorY)<=8;
        boolean inside=mx>=x-4&&mx<=x+contentWidth+4&&my>=4&&my<viewHeight-4;
        if(!anchor&&!inside)return false;
        if(RaichiClient.CONFIG.tooltipScrollShift&&!shift())return false;
        offset.target(offset.target()-Math.clamp(wheel,-32,32)*RaichiClient.CONFIG.tooltipScrollSpeed);offset.clamp(0,Math.max(0,contentHeight-viewHeight+16));return true;
    }
    private static boolean shift(){var mc=Minecraft.getInstance();return InputConstants.isKeyDown(mc.getWindow(),InputConstants.KEY_LSHIFT)||InputConstants.isKeyDown(mc.getWindow(),InputConstants.KEY_RSHIFT);}
    public static void indicator(net.minecraft.client.gui.GuiGraphics g){
        if(!active||!RaichiClient.CONFIG.tooltipScrollIndicator)return;
        int left=Math.max(2,Math.min(viewWidth-4,x+contentWidth+5)),top=8,bottom=viewHeight-8;
        int track=bottom-top,thumb=Math.max(12,(int)Math.round(track*(double)track/contentHeight));
        int start=top+(int)Math.round((track-thumb)*offset.value()/Math.max(1,contentHeight-track));
        g.fill(left,top,left+2,bottom,0x70201C2D);g.fill(left,start,left+2,start+thumb,0xD8AE91FF);
    }
}
