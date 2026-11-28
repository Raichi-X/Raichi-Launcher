package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import in.raichi.client.ui.StudioText;
import in.raichi.client.ui.StudioTheme;
import in.raichi.client.ui.SmoothValue;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractSliderButton;
import net.minecraft.client.gui.components.AbstractWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Native option sliders keep Minecraft's drag/key/value logic and tooltips. */
@Mixin(AbstractSliderButton.class)
public abstract class NativeSliderThemeMixin {
    @Shadow protected double value;
    @Unique private final SmoothValue raichi$hover=new SmoothValue();
    @Unique private long raichi$frameAt;
    @Inject(method="renderWidget",at=@At("HEAD"),cancellable=true)
    private void raichi$surface(GuiGraphics g,int mx,int my,float dt,CallbackInfo ci){
        var mc=Minecraft.getInstance();var w=(AbstractWidget)(Object)this;var c=RaichiClient.CONFIG;
        if(c.vanillaLook||!c.premiumGameButtons||!c.styleVanillaMenus||!MinecraftInterfaceOwnership.mayStyleNativeSlider(mc.screen,w))return;
        long now=System.nanoTime();raichi$hover.target(w.isHoveredOrFocused()&&w.active?1:0);
        double hover=raichi$hover.advance(raichi$frameAt==0?0:(now-raichi$frameAt)/1e9,c.reducedMotion||c.hudEffectsPerformanceMode);raichi$frameAt=now;
        int x=w.getX(),y=w.getY(),width=w.getWidth(),height=w.getHeight();float opacity=((in.raichi.client.mixin.WidgetOpacityAccess)(Object)w).raichi$widgetAlpha();
        boolean contrast=c.highContrast;
        StudioText.rounded(g,x,y,width,height,5,raichi$alpha(contrast?StudioTheme.blend(0xFF0C0C0F,0xFF202026,hover):StudioTheme.blend(StudioTheme.PANEL,StudioTheme.RAISED,hover),opacity));
        StudioText.roundedOutline(g,x,y,width,height,5,raichi$alpha(contrast?(w.isFocused()?0xFFFFFFFF:0xFFD0D0D8):w.isFocused()?StudioTheme.ACCENT:StudioTheme.STROKE,opacity));
        // The underlying slider maps [0,1] between x+4 and right-4.
        int left=x+4,right=x+width-4,thumb=left+(int)Math.round(Math.clamp(value,0,1)*(right-left));
        int trackY=y+height-4;
        StudioText.rounded(g,left,trackY,right-left,2,1,raichi$alpha(contrast?0xFF686872:StudioTheme.STROKE,opacity));
        StudioText.rounded(g,left,trackY,Math.max(1,thumb-left),2,1,raichi$alpha(w.active?StudioTheme.PRIMARY:StudioTheme.FAINT,opacity));
        StudioText.shape(g,"circle",thumb-3,trackY-2,6,6,raichi$alpha(contrast?0xFFFFFFFF:w.active?StudioTheme.ACCENT:StudioTheme.FAINT,opacity));
        var label=in.raichi.client.ui.NativeMenuText.fit(mc.font,w.getMessage(),Math.max(0,width-14),true);
        g.drawString(mc.font,label,x+(width-mc.font.width(label))/2,y+Math.max(1,(height-9)/2-1),raichi$alpha(w.active?StudioTheme.TEXT:StudioTheme.FAINT,opacity),false);
        ci.cancel();
    }
    @Unique private static int raichi$alpha(int color,float opacity){return (Math.round((color>>>24)*opacity)<<24)|(color&0xFFFFFF);}
}
