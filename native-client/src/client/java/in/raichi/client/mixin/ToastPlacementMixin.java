package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ToastAppearance;
import in.raichi.client.tools.ToastLayout;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.toasts.Toast;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyConstant;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;

@Mixin(targets="net.minecraft.client.gui.components.toasts.ToastManager$ToastInstance")
abstract class ToastPlacementMixin {
    @Shadow @Final private Toast toast;
    @Shadow private long animationStartTime;
    @Shadow private Toast.Visibility visibility;
    @Shadow private float visiblePortion;
    @Inject(method="calculateVisiblePortion",at=@At("HEAD"),cancellable=true)
    private void raichi$easing(long now,CallbackInfo ci){
        if(!ToastAppearance.movable(toast))return;
        visiblePortion=ToastLayout.portion(now-animationStartTime,ToastAppearance.animationMillis(),visibility==Toast.Visibility.SHOW,RaichiClient.CONFIG.toastSmoothAnimation);ci.cancel();
    }
    @ModifyConstant(method="update",constant=@Constant(longValue=600L))
    private long raichi$animationDuration(long original){return ToastAppearance.movable(toast)?ToastAppearance.animationMillis():original;}
    @ModifyConstant(method="update",constant=@Constant(floatValue=600F))
    private float raichi$reverseDuration(float original){return ToastAppearance.movable(toast)?ToastAppearance.animationMillis():original;}
    @WrapOperation(method="update",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/components/toasts/Toast;getWantedVisibility()Lnet/minecraft/client/gui/components/toasts/Toast$Visibility;"))
    private Toast.Visibility raichi$existingVisibility(Toast value,Operation<Toast.Visibility> original){return ToastAppearance.allowed(value)?original.call(value):Toast.Visibility.HIDE;}
    @WrapOperation(method="render",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/components/toasts/Toast;xPos(IF)F"))
    private float raichi$x(Toast value,int width,float portion,Operation<Float> original){return ToastAppearance.movable(value)?ToastLayout.x(ToastAppearance.anchor(),width,value.width(),portion,RaichiClient.CONFIG.toastMargin,ToastAppearance.motion()):original.call(value,width,portion);}
    @WrapOperation(method="render",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/components/toasts/Toast;yPos(I)F"))
    private float raichi$y(Toast value,int slot,Operation<Float> original){return ToastAppearance.movable(value)?ToastLayout.y(ToastAppearance.anchor(),Minecraft.getInstance().getWindow().getGuiScaledHeight(),value.height(),slot,RaichiClient.CONFIG.toastMargin,visiblePortion,ToastAppearance.motion()):original.call(value,slot);}
}
