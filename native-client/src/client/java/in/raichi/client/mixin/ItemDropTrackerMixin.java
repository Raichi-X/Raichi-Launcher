package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import in.raichi.client.tools.ItemTracker;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
@Mixin(LocalPlayer.class)
public abstract class ItemDropTrackerMixin {
    @WrapOperation(method="drop",at=@At(value="INVOKE",target="Lnet/minecraft/world/entity/player/Inventory;removeFromSelected(Z)Lnet/minecraft/world/item/ItemStack;"))
    private ItemStack raichi$removedStack(Inventory inventory,boolean all,Operation<ItemStack> original){var removed=original.call(inventory,all);ItemTracker.observe(removed,removed.getCount(),false);return removed;}
}
