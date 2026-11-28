package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.LevelRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArgs;
import org.spongepowered.asm.mixin.injection.invoke.arg.Args;
/** Only style the existing shape, retaining external shape selection and native depth testing. */
@Mixin(LevelRenderer.class)
public abstract class BlockOutlineAppearanceMixin {
 @ModifyArgs(method="renderBlockOutline",at=@At(value="INVOKE",target="Lnet/minecraft/client/renderer/LevelRenderer;renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;DDDLnet/minecraft/client/renderer/state/BlockOutlineRenderState;IF)V"))
 private void raichi$outline(Args args){if(!RaichiClient.effectiveEnabled("block_outline"))return;var c=RaichiClient.CONFIG;args.set(6,((int)Math.round(c.blockOutlineOpacity*255)<<24)|(c.blockOutlineArgb&0xFFFFFF));args.set(7,((Float)args.get(7))*(float)c.blockOutlineWidth);}
}
