package in.raichi.client.mixin;

import in.raichi.client.cosmetic.Cosmetics;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** First-person arms and third-person model dispatch must resolve the same local skin. */
@Mixin(AbstractClientPlayer.class)
public abstract class LocalPlayerSkinMixin {
    @Inject(method="getSkin",at=@At("RETURN"),cancellable=true)
    private void raichi$selectedPlayerSkin(CallbackInfoReturnable<PlayerSkin> callback){
        if((Object)this==Minecraft.getInstance().player)
            callback.setReturnValue(Cosmetics.playerSkin(callback.getReturnValue()));
    }
}
