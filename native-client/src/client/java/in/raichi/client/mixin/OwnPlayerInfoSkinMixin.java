package in.raichi.client.mixin;

import in.raichi.client.cosmetic.Cosmetics;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.*;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** TAB and every caller of this user's PlayerInfo share the body/arms resolver. */
@Mixin(PlayerInfo.class)
public abstract class OwnPlayerInfoSkinMixin {
    @Inject(method="getSkin",at=@At("RETURN"),cancellable=true)
    private void raichi$ownSkin(CallbackInfoReturnable<PlayerSkin> callback){
        var mc=Minecraft.getInstance();if(mc.player!=null&&((PlayerInfo)(Object)this).getProfile().id().equals(mc.player.getUUID()))callback.setReturnValue(Cosmetics.playerSkin(callback.getReturnValue()));
    }
}
