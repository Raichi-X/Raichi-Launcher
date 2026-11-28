package work.verification.mixin;
import in.raichi.client.tools.RecoveryCoordinator;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.TransferState;
import net.minecraft.client.multiplayer.resolver.ServerAddress;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;
@Mixin(value=RecoveryCoordinator.class,remap=false)
abstract class RecoveryConnectionObservationMixin {
    @Redirect(method="tick",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/screens/ConnectScreen;startConnecting(Lnet/minecraft/client/gui/screens/Screen;Lnet/minecraft/client/Minecraft;Lnet/minecraft/client/multiplayer/resolver/ServerAddress;Lnet/minecraft/client/multiplayer/ServerData;ZLnet/minecraft/client/multiplayer/TransferState;)V",remap=false),remap=false)
    private static void observe(Screen parent,Minecraft mc,ServerAddress address,ServerData data,boolean quick,TransferState transfer){work.verification.RecoveryCapture.captureConnection(data);}
}
