package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ToastAppearance;
import in.raichi.client.tools.ToastLayout;
import net.minecraft.client.gui.components.toasts.Toast;
import net.minecraft.client.gui.components.toasts.ToastManager;
import net.minecraft.sounds.SoundEvent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import com.llamalad7.mixinextras.injector.ModifyExpressionValue;
import java.util.BitSet;

@Mixin(ToastManager.class)
abstract class ToastPreferencesMixin {
    @Shadow @Final private BitSet occupiedSlots;
    @Shadow @Final private java.util.Deque<Toast> queued;
    @Inject(method="update",at=@At("HEAD"))
    private void raichi$queuedCategories(CallbackInfo ci){if(ToastAppearance.enabled())queued.removeIf(toast->!ToastAppearance.allowed(toast));}
    @Inject(method="addToast",at=@At("HEAD"),cancellable=true)
    private void raichi$filter(Toast toast,CallbackInfo ci){if(!ToastAppearance.allowed(toast))ci.cancel();}
    @Inject(method="findFreeSlotsIndex",at=@At("HEAD"),cancellable=true)
    private void raichi$slots(int required,CallbackInfoReturnable<Integer> cir){if(ToastAppearance.enabled())cir.setReturnValue(ToastLayout.availableSlot(occupiedSlots,required,RaichiClient.CONFIG.toastVisibleSlots));}
    @Inject(method="getNotificationDisplayTimeMultiplier",at=@At("RETURN"),cancellable=true)
    private void raichi$displayTime(CallbackInfoReturnable<Double> cir){if(ToastAppearance.enabled())cir.setReturnValue(cir.getReturnValue()*ToastLayout.multiplier(RaichiClient.CONFIG.toastDisplayMultiplier));}
    @ModifyExpressionValue(method="method_61992",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/components/toasts/Toast;getSoundEvent()Lnet/minecraft/sounds/SoundEvent;"))
    private SoundEvent raichi$notificationSound(SoundEvent original){return ToastAppearance.sound()?original:null;}
}
