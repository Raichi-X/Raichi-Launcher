package in.raichi.client.mixin;
import in.raichi.client.tools.ItemTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Observe only the native creative-drop path; retain its original validation and send. */
@Mixin(MultiPlayerGameMode.class)
public abstract class CreativeDropTrackerMixin {
    @Inject(method="handleCreativeModeItemDrop",at=@At("TAIL"))
    private void raichi$creativeDrop(ItemStack stack,CallbackInfo ci){var player=Minecraft.getInstance().player;if(player!=null&&player.getAbilities().instabuild)ItemTracker.observe(stack,stack.getCount(),false);}
}
