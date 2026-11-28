package in.raichi.client.mixin;
import in.raichi.client.tools.RecoveryCoordinator;
import net.minecraft.client.gui.screens.ConnectScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(ConnectScreen.class)
abstract class RecoveryConnectionMixin {
    @Inject(method="startConnecting",at=@At("HEAD"))
    private static void raichi$connectionStarting(CallbackInfo ci){RecoveryCoordinator.onConnectionStarting();}
}
