package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ToastAppearance;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.toasts.*;
import net.minecraft.resources.ResourceLocation;
import com.mojang.blaze3d.pipeline.RenderPipeline;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

/** Only the four native frame sprites are optional; original icons/text still draw. */
@Mixin({SystemToast.class,RecipeToast.class,TutorialToast.class,AdvancementToast.class})
abstract class ToastBackdropMixin {
    @org.spongepowered.asm.mixin.Unique private static final java.util.Set<String> raichi$backgrounds=java.util.Set.of("toast/system","toast/recipe","toast/tutorial","toast/advancement");
    @WrapOperation(method="render",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/ResourceLocation;IIII)V"))
    private void raichi$nativeFrame(GuiGraphics g,RenderPipeline pipeline,ResourceLocation sprite,int x,int y,int width,int height,Operation<Void> original){
        boolean frame=sprite!=null&&sprite.getNamespace().equals("minecraft")&&raichi$backgrounds.contains(sprite.getPath());
        if(!frame||!ToastAppearance.enabled()||RaichiClient.CONFIG.toastBackground)original.call(g,pipeline,sprite,x,y,width,height);
    }
}
