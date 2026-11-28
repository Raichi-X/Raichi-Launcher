package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.hud.NativeHudPresentation;
import in.raichi.client.ui.StudioText;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Options;
import net.minecraft.client.gui.GuiGraphics;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

/** Styles only an actually rendered title line, retaining its original fade and timing. */
@Mixin(GuiGraphics.class)
public abstract class NativeTitleBackdropMixin {
    @WrapOperation(method="drawStringWithBackdrop",at=@At(value="INVOKE",target="Lnet/minecraft/client/Options;getBackgroundColor(F)I"))
    private int raichi$color(Options options,float opacity,Operation<Integer> original){
        int vanilla=original.call(options,opacity);var p=NativeHudPresentation.appearance();
        if(p==null||!NativeHudPresentation.scopeId().equals("titles"))return vanilla;
        return p.background?NativeHudPresentation.opacity(p.backgroundArgb==0?RaichiClient.CONFIG.hudBackgroundArgb:p.backgroundArgb,p.opacity):0;
    }
    @WrapOperation(method="drawStringWithBackdrop",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;fill(IIIII)V"))
    private void raichi$surface(GuiGraphics g,int x1,int y1,int x2,int y2,int color,Operation<Void> original){
        var p=NativeHudPresentation.appearance();
        if(p==null||!NativeHudPresentation.scopeId().equals("titles")){original.call(g,x1,y1,x2,y2,color);return;}
        original.call(g,x1,y1,x2,y2,0);StudioText.rounded(g,x1,y1,x2-x1,y2-y1,Math.min(3,p.cornerRadius),color);
        if(p.outline)StudioText.roundedOutline(g,x1,y1,x2-x1,y2-y1,Math.min(3,p.cornerRadius),NativeHudPresentation.opacity(p.borderArgb,p.borderOpacity*(color>>>24)/255.0));
    }
}
