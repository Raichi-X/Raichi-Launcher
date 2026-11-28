package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ToastAppearance;
import net.minecraft.client.gui.components.toasts.RecipeToast;
import com.llamalad7.mixinextras.injector.ModifyExpressionValue;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Native recipe entries, order and duration remain in control; cycle time is independent. */
@Mixin(RecipeToast.class)
abstract class RecipeToastCycleMixin {
    @ModifyExpressionValue(method="update",at=@At(value="INVOKE",target="Ljava/lang/Math;max(DD)D"))
    private double raichi$cycleInterval(double original){return ToastAppearance.enabled()?Math.clamp(RaichiClient.CONFIG.toastRecipeCycleMillis,100,5000):original;}
}
