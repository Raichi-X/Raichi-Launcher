package in.raichi.client.mixin;

import in.raichi.client.hud.NativeHudPresentation;
import net.minecraft.client.gui.Font;
import net.minecraft.network.chat.FormattedText;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Measurement and splitting use the same scoped font as drawing. */
@Mixin(Font.class)
public abstract class NativeHudFontMixin {
    @ModifyVariable(method={"width(Lnet/minecraft/network/chat/FormattedText;)I","split"},at=@At("HEAD"),argsOnly=true)
    private FormattedText raichi$font(FormattedText text){return NativeHudPresentation.text(text);}
}
