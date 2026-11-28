package in.raichi.client.next.mixin;

import in.raichi.client.next.LocalSkin;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractClientPlayer.class)
public abstract class LocalPlayerSkinMixin {
    @Inject(method="getSkin",at=@At("RETURN"),cancellable=true)
    private void raichi$selectedSkin(CallbackInfoReturnable<PlayerSkin> result){
        if((Object)this==Minecraft.getInstance().player)result.setReturnValue(LocalSkin.resolve(result.getReturnValue()));
    }
}
