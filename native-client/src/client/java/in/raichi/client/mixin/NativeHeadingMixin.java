package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import in.raichi.client.ui.StudioText;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.StringWidget;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Adapt exact native labels/headings; custom fonts, subclasses and unknown screens remain owned. */
@Mixin(AbstractWidget.class)
public abstract class NativeHeadingMixin {
    @Inject(method="getMessage",at=@At("RETURN"),cancellable=true)
    private void raichi$heading(CallbackInfoReturnable<Component> result){
        if(((Object)this).getClass()!=StringWidget.class||RaichiClient.CONFIG.vanillaLook||!RaichiClient.CONFIG.styleVanillaMenus||!RaichiClient.CONFIG.premiumGameButtons)return;
        var screen=Minecraft.getInstance().screen;
        if(!MinecraftInterfaceOwnership.mayStyleNativeScreen(screen)||!in.raichi.client.ui.NativeMenuText.mayStyle(result.getReturnValue()))return;
        // Native labels were sized with Minecraft's nine-pixel metrics before
        // this styling hook. A Studio-sized font here truncates "Game Menu".
        if(result.getReturnValue().getString().equals(screen.getTitle().getString()))result.setReturnValue(in.raichi.client.ui.NativeMenuText.component(result.getReturnValue(),true));
        else result.setReturnValue(in.raichi.client.ui.NativeMenuText.component(result.getReturnValue(),result.getReturnValue().getStyle().isBold()));
    }
}
