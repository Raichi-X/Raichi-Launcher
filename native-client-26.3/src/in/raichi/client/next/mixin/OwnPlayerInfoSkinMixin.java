package in.raichi.client.next.mixin;

import in.raichi.client.next.LocalSkin;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(PlayerInfo.class)
public abstract class OwnPlayerInfoSkinMixin {
    @Inject(method="getSkin",at=@At("RETURN"),cancellable=true)
    private void raichi$selectedSkin(CallbackInfoReturnable<PlayerSkin> result){
        var client=Minecraft.getInstance();
        if(client.player!=null&&((PlayerInfo)(Object)this).getProfile().id().equals(client.player.getUUID()))
            result.setReturnValue(LocalSkin.resolve(result.getReturnValue()));
    }
}
