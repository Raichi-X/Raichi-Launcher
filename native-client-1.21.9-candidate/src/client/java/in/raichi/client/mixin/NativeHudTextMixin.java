package in.raichi.client.mixin;

import in.raichi.client.hud.NativeHudPresentation;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

@Mixin(GuiGraphics.class)
public abstract class NativeHudTextMixin {
    @ModifyVariable(method={"drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;IIIZ)V","drawStringWithBackdrop"},at=@At("HEAD"),argsOnly=true)
    private Component raichi$font(Component text){return NativeHudPresentation.text(text);}
    @ModifyVariable(method="drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;IIIZ)V",at=@At("HEAD"),argsOnly=true,ordinal=2)
    private int raichi$opacity(int color){var p=NativeHudPresentation.appearance();return p==null?color:((int)Math.round((color>>>24)*p.textOpacity)<<24)|(color&0xFFFFFF);}
    @ModifyVariable(method="drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;IIIZ)V",at=@At("HEAD"),argsOnly=true)
    private boolean raichi$shadow(boolean original){var p=NativeHudPresentation.appearance();return p==null?original:p.shadow;}
}
