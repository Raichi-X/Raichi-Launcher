package in.raichi.client.mixin;
import in.raichi.client.visual.EnchantmentLabels;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.*;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(GuiGraphics.class)
public abstract class EnchantmentLabelMixin {
    @Inject(method="renderItemDecorations(Lnet/minecraft/client/gui/Font;Lnet/minecraft/world/item/ItemStack;IILjava/lang/String;)V",at=@At("RETURN"))
    private void raichi$labels(Font font,ItemStack stack,int x,int y,String count,CallbackInfo ci){EnchantmentLabels.draw((GuiGraphics)(Object)this,stack,x,y);}
}
