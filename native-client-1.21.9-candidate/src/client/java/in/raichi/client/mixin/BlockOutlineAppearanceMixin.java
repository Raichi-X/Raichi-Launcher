package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.LevelRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;

/** This version's native outline draw accepts color but no line-width argument. */
@Mixin(LevelRenderer.class)
public abstract class BlockOutlineAppearanceMixin {
    @ModifyArg(method="renderBlockOutline", at=@At(value="INVOKE", target="Lnet/minecraft/client/renderer/LevelRenderer;renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;DDDLnet/minecraft/client/renderer/state/BlockOutlineRenderState;I)V"), index=6)
    private int raichi$outline(int originalColor) {
        if (!RaichiClient.effectiveEnabled("block_outline")) return originalColor;
        var config = RaichiClient.CONFIG;
        int alpha = (int)Math.round(config.blockOutlineOpacity * 255);
        return alpha << 24 | config.blockOutlineArgb & 0xFFFFFF;
    }
}
