package in.raichi.client.mixin;

import in.raichi.client.ui.StudioTooltipTheme;
import net.minecraft.client.gui.screens.inventory.tooltip.ClientTextTooltip;
import net.minecraft.util.FormattedCharSequence;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Text is styled before width measurement, keeping native tooltip positioning accurate. */
@Mixin(ClientTextTooltip.class)
public abstract class NativeTooltipTextMixin {
    @ModifyVariable(method="<init>",at=@At("HEAD"),argsOnly=true)
    private static FormattedCharSequence raichi$font(FormattedCharSequence text){return StudioTooltipTheme.sequence(text);}
    @ModifyArg(method="renderText",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/util/FormattedCharSequence;IIIZ)V"),index=5)
    private boolean raichi$shadow(boolean original){return StudioTooltipTheme.enabled()?false:original;}
}
