package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.fog.FogRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArgs;
import org.spongepowered.asm.mixin.injection.invoke.arg.Args;

@Mixin(FogRenderer.class)
public abstract class FogAppearanceMixin {
    @ModifyArgs(method="setupFog",at=@At(value="INVOKE",target="Lnet/minecraft/client/renderer/fog/FogRenderer;updateBuffer(Ljava/nio/ByteBuffer;ILorg/joml/Vector4f;FFFFFF)V"))
    private void raichi$distance(Args args){
        if(!RaichiClient.effectiveEnabled("world_visuals"))return;
        float scale=(float)RaichiClient.CONFIG.worldFogDistance;
        // Preserve water/lava/status-effect environmental fog (arguments 3,4).
        args.set(5,(float)args.get(5)*scale);args.set(6,(float)args.get(6)*scale);
    }
}
