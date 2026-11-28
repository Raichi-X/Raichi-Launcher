package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.TabButton;
import net.minecraft.network.chat.Component;

/** Presentation state belongs to each native tab, never to its content or selection logic. */
public final class NativeTabVisuals {
    private final SmoothValue hover=new SmoothValue(),selected=new SmoothValue();
    private long frameAt;

    public static boolean enabled(TabButton tab){
        var c=RaichiClient.CONFIG;
        return !c.vanillaLook&&c.premiumGameButtons&&c.styleVanillaMenus
            &&tab.getClass()==TabButton.class
            &&MinecraftInterfaceOwnership.mayStyleNativeScreen(Minecraft.getInstance().screen);
    }

    public void draw(GuiGraphics g,TabButton tab){
        long now=System.nanoTime();double dt=frameAt==0?0:(now-frameAt)/1e9;
        if(frameAt==0)selected.jump(tab.isSelected()?1:0);
        hover.target(tab.active&&tab.isHoveredOrFocused()?1:0);
        selected.target(tab.isSelected()?1:0);
        boolean reduced=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        double hot=hover.advance(dt,reduced),on=selected.advance(dt,reduced);frameAt=now;
        int x=tab.getX()+2,y=tab.getY()+2,w=Math.max(0,tab.getWidth()-4),h=Math.max(0,tab.getHeight()-4);
        float opacity=((in.raichi.client.mixin.WidgetOpacityAccess)(Object)tab).raichi$widgetAlpha();
        boolean contrast=RaichiClient.CONFIG.highContrast;
        int base=StudioTheme.blend(contrast?0xFF101014:0xFF1B1C24,contrast?0xFF24242B:0xFF272632,hot);
        int surface=StudioTheme.blend(base,StudioTheme.blend(contrast?0xFF4D2B91:0xFF382C54,contrast?0xFF6840B8:0xFF453364,hot),on);
        int stroke=contrast?0xFFFFFFFF:StudioTheme.blend(StudioTheme.blend(0xFF343441,0xFF76628F,hot),0xFFAA85FF,on);
        if(!tab.active){surface=contrast?0xFF161619:0xFF16171D;stroke=contrast?0xFFCFCFD6:0xFF30303A;}
        StudioText.rounded(g,x,y,w,h,5,alpha(contrast?surface:StudioTheme.alpha(surface,175),opacity));
        StudioText.roundedOutline(g,x,y,w,h,5,alpha(contrast?stroke:StudioTheme.alpha(stroke,125),opacity));
        if(on>.01&&tab.active){
            int line=Math.min(Math.max(0,w-12),36);
            StudioText.rounded(g,x+(w-line)/2,y+h-3,line,2,1,alpha(0xFFAA85FF,(float)(opacity*on)));
        }
        if(tab.isFocused())StudioText.roundedOutline(g,x+2,y+2,w-4,h-4,3,alpha(contrast?0xFFFFFFFF:0xFFDFD2FF,opacity));
    }

    public static Component label(TabButton tab,Component original){
        if(!NativeMenuText.mayStyle(original))return original;
        return NativeMenuText.component(original,true).copy().withStyle(s->s.withColor(textColor(tab)&0xFFFFFF));
    }
    public static int textColor(TabButton tab){boolean contrast=RaichiClient.CONFIG.highContrast;return alpha(!tab.active?(contrast?0xFFD0D0D8:0xFF9295A6):contrast?0xFFFFFFFF:tab.isSelected()?0xFFF4EEFF:0xFFCFD0DB,((in.raichi.client.mixin.WidgetOpacityAccess)(Object)tab).raichi$widgetAlpha());}
    private static int alpha(int color,float opacity){return (Math.round((color>>>24)*Math.clamp(opacity,0,1))<<24)|(color&0xFFFFFF);}
}
