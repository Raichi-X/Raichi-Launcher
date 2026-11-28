package in.raichi.client.mixin;
import com.mojang.blaze3d.pipeline.RenderPipeline;
import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Keep the original modded pass; replace only Minecraft's plus texture. */
@Mixin(GuiGraphics.class)
public abstract class CrosshairSpriteMixin {
    private static final ResourceLocation RAICHI_VANILLA_PLUS=ResourceLocation.withDefaultNamespace("hud/crosshair");
    @Inject(method="blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/ResourceLocation;IIII)V",at=@At("HEAD"),cancellable=true)
    private void raichi$plusOnly(RenderPipeline pipeline,ResourceLocation sprite,int x,int y,int width,int height,CallbackInfo ci) {
        if(RaichiClient.suppressVanillaCrosshair()&&sprite.equals(RAICHI_VANILLA_PLUS))ci.cancel();
    }
}
