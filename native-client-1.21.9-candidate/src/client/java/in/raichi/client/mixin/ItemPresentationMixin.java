package in.raichi.client.mixin;
import in.raichi.client.visual.ItemPresentation;
import net.minecraft.client.renderer.item.ItemModelResolver;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.*;
@Mixin(ItemModelResolver.class)
public abstract class ItemPresentationMixin {
    @ModifyVariable(method="appendItemLayers",at=@At("HEAD"),argsOnly=true)
    private ItemStack raichi$renderCopy(ItemStack stack){return ItemPresentation.rendered(stack);}
    @ModifyVariable(method="updateForTopItem",at=@At("HEAD"),argsOnly=true)
    private ItemDisplayContext raichi$groundIcon(ItemDisplayContext context){return ItemPresentation.context(context);}
}
