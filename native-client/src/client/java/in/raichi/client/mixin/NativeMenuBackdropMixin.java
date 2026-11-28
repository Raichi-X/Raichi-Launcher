package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** A lightweight graphite overlay on native menus; no extra world render or blur pass. */
@Mixin(Screen.class)
public abstract class NativeMenuBackdropMixin {
    @Inject(method="renderMenuBackground(Lnet/minecraft/client/gui/GuiGraphics;IIII)V",at=@At("TAIL"))
    private void raichi$backdrop(GuiGraphics g,int x,int y,int width,int height,CallbackInfo ci){
        if(RaichiClient.CONFIG.vanillaLook||!RaichiClient.CONFIG.premiumGameButtons||!RaichiClient.CONFIG.styleVanillaMenus
            ||!MinecraftInterfaceOwnership.mayStyleNativeScreen((Screen)(Object)this))return;
        if(RaichiClient.presentationEnabled("native_theme"))g.fill(x,y,x+width,y+height,in.raichi.client.ui.StudioTheme.opacity(RaichiClient.CONFIG.nativeMenuShadeArgb,RaichiClient.CONFIG.nativeMenuShadeAmount));
        else if(RaichiClient.CONFIG.highContrast)g.fill(x,y,x+width,y+height,0xA9000000);
        else g.fillGradient(x,y,x+width,y+height,0x5411101A,0x760D0E14);
    }
}
