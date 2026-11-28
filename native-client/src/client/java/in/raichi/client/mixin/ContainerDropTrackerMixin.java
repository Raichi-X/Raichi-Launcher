package in.raichi.client.mixin;
import in.raichi.client.tools.ItemTracker;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(MultiPlayerGameMode.class)
public abstract class ContainerDropTrackerMixin {
    @Unique private ItemStack raichi$dropBefore=ItemStack.EMPTY;
    @Inject(method="handleInventoryMouseClick",at=@At("HEAD"))
    private void raichi$capture(int menu,int slot,int button,ClickType type,Player player,CallbackInfo ci){raichi$dropBefore=ItemTracker.captureDrop(player,menu,slot,button,type);}
    @Inject(method="handleInventoryMouseClick",at=@At("TAIL"))
    private void raichi$finish(int menu,int slot,int button,ClickType type,Player player,CallbackInfo ci){var before=raichi$dropBefore;raichi$dropBefore=ItemStack.EMPTY;ItemTracker.finishDrop(before,player,slot);}
}
