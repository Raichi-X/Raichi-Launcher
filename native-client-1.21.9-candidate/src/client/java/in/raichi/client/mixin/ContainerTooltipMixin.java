package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.tools.ContainerPreview;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.inventory.tooltip.TooltipComponent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import java.util.Optional;

@Mixin(ItemStack.class)
public abstract class ContainerTooltipMixin {
    @ModifyReturnValue(method="getTooltipImage",at=@At("RETURN"))
    private Optional<TooltipComponent> raichi$container(Optional<TooltipComponent> original){return ContainerPreview.image((ItemStack)(Object)this,original);}
}
