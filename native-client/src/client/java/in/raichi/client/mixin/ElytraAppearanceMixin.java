package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.object.equipment.ElytraModel;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.renderer.entity.state.HumanoidRenderState;
import org.spongepowered.asm.mixin.*;
import org.spongepowered.asm.mixin.injection.*;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(ElytraModel.class)
public abstract class ElytraAppearanceMixin {
    @Shadow @Final private ModelPart leftWing;
    @Shadow @Final private ModelPart rightWing;
    @Inject(method="setupAnim(Lnet/minecraft/client/renderer/entity/state/HumanoidRenderState;)V",at=@At("RETURN"))
    private void raichi$wings(HumanoidRenderState state,CallbackInfo ci){var mc=Minecraft.getInstance();if(!RaichiClient.presentationEnabled("elytra_tools")||!(state instanceof AvatarRenderState avatar)||mc.player==null||avatar.id!=mc.player.getId())return;
        float spread=(float)RaichiClient.CONFIG.elytraWingSpread;leftWing.zRot*=spread;rightWing.zRot*=spread;
    }
}
