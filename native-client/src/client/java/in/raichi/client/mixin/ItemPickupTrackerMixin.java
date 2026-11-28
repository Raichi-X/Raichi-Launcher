package in.raichi.client.mixin;
import in.raichi.client.tools.ItemTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.network.protocol.game.ClientboundTakeItemEntityPacket;
import net.minecraft.world.entity.item.ItemEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(ClientPacketListener.class)
public abstract class ItemPickupTrackerMixin {
    @Inject(method="handleTakeItemEntity",at=@At("HEAD"))
    private void raichi$observePickup(ClientboundTakeItemEntityPacket packet,CallbackInfo ci){
        var mc=Minecraft.getInstance();if(!ItemTracker.enabled()||!mc.isSameThread()||mc.level==null||mc.player==null||packet.getPlayerId()!=mc.player.getId())return;
        if(mc.level.getEntity(packet.getItemId()) instanceof ItemEntity item)ItemTracker.observe(item.getItem(),Math.min(packet.getAmount(),item.getItem().getCount()),true);
    }
}
