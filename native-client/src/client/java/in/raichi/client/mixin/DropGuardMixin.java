package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.InventoryTools;
import net.minecraft.client.player.LocalPlayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(LocalPlayer.class)
public abstract class DropGuardMixin {
    @Inject(method="drop",at=@At("HEAD"),cancellable=true)
    private void raichi$drop(boolean all,CallbackInfoReturnable<Boolean> cir){var player=(LocalPlayer)(Object)this;if(RaichiClient.effectiveEnabled("inventory_tools")&&(InventoryTools.locks().contains(player.getInventory().getSelectedSlot())||InventoryTools.protectDrop(player.getMainHandItem()))){InventoryTools.notice("Drop protected · adjust Inventory & tools");cir.setReturnValue(false);}}
}
