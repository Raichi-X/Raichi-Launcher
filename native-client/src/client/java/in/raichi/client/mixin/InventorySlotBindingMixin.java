package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.tools.InventoryTools;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ClickType;
import org.spongepowered.asm.mixin.Mixin;
/** Explicit key-swap targets only. Original click handling and action guards still execute. */
@Mixin(MultiPlayerGameMode.class)
public abstract class InventorySlotBindingMixin {
    @WrapMethod(method="handleInventoryMouseClick")
    private void raichi$target(int menuId,int slotId,int button,ClickType type,Player player,Operation<Void> original){
        var menu=player.containerMenu;
        var slot=menu.containerId==menuId&&slotId>=0&&slotId<menu.slots.size()?menu.slots.get(slotId):null;
        original.call(menuId,slotId,InventoryTools.swapTarget(slot,type,button),type,player);
    }
}
