package work.verification.mixin;

import work.verification.LocalSkinChecks;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.ItemInHandRenderer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Observes the exact vanilla first-person texture lookup, returning it unchanged. Never ship. */
@Mixin(ItemInHandRenderer.class)
public abstract class FirstPersonSkinObservationMixin {
    @Redirect(method="renderMapHand",at=@At(value="INVOKE",target="Lnet/minecraft/client/player/LocalPlayer;getSkin()Lnet/minecraft/world/entity/player/PlayerSkin;"))
    private PlayerSkin mapSkin(LocalPlayer player,PoseStack poses,SubmitNodeCollector collector,int light,HumanoidArm arm){
        PlayerSkin skin=player.getSkin();LocalSkinChecks.observe(arm,skin);return skin;
    }
    @Redirect(method="renderPlayerArm",at=@At(value="INVOKE",target="Lnet/minecraft/client/player/AbstractClientPlayer;getSkin()Lnet/minecraft/world/entity/player/PlayerSkin;"))
    private PlayerSkin armSkin(AbstractClientPlayer player,PoseStack poses,SubmitNodeCollector collector,int light,float equipped,float swing,HumanoidArm arm){
        PlayerSkin skin=player.getSkin();LocalSkinChecks.observe(arm,skin);return skin;
    }
}
