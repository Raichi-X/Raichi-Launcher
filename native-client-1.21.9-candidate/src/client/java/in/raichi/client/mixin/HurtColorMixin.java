package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.*;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Scope only the original base model submission. Armor, skin and native layers remain original. */
@Mixin(LivingEntityRenderer.class)
public abstract class HurtColorMixin {
    @Inject(method="extractRenderState(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/client/renderer/entity/state/LivingEntityRenderState;F)V",at=@At("TAIL"))
    private void raichi$scope(LivingEntity entity,LivingEntityRenderState state,float partial,CallbackInfo ci){
        var c=RaichiClient.CONFIG;boolean own=entity==Minecraft.getInstance().player;
        ((HurtColorState)state).raichi$hurtColorScope(own?c.hurtColorSelf:entity instanceof Player?c.hurtColorPlayers:c.hurtColorCreatures);
    }
    @WrapOperation(method="submit",at=@At(value="INVOKE",target="Lnet/minecraft/client/renderer/entity/LivingEntityRenderer;getModelTint(Lnet/minecraft/client/renderer/entity/state/LivingEntityRenderState;)I"))
    private int raichi$tint(LivingEntityRenderer<?,?,?> renderer,LivingEntityRenderState state,Operation<Integer> original){int color=original.call(renderer,state);return HurtColor.active(state)?HurtColorPolicy.tint(color,RaichiClient.CONFIG.hurtColorArgb,RaichiClient.CONFIG.hurtColorAmount):color;}
    @WrapOperation(method="submit",at=@At(value="INVOKE",target="Lnet/minecraft/client/renderer/entity/LivingEntityRenderer;getOverlayCoords(Lnet/minecraft/client/renderer/entity/state/LivingEntityRenderState;F)I"))
    private int raichi$baseOverlay(LivingEntityRenderState state,float whiteProgress,Operation<Integer> original){return HurtColor.active(state)?OverlayTexture.pack(whiteProgress,false):original.call(state,whiteProgress);}
}
