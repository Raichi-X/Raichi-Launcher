package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.InventoryTools;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ClickType;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MultiPlayerGameMode.class)
public abstract class InventoryActionGuardMixin {
    @Inject(method="handleInventoryMouseClick",at=@At("HEAD"),cancellable=true)
    private void raichi$guard(int menuId,int slotId,int button,ClickType type,Player player,CallbackInfo ci){
        if(!RaichiClient.effectiveEnabled("inventory_tools")||player.containerMenu.containerId!=menuId)return;
        var menu=player.containerMenu;var slot=slotId>=0&&slotId<menu.slots.size()?menu.slots.get(slotId):null;
        boolean blocked=InventoryTools.blocked(slot,type)||type==ClickType.SWAP&&InventoryTools.locks().contains(button);
        if(blocked){InventoryTools.notice("Protected inventory action · unlock the affected slot");ci.cancel();}
    }
}
