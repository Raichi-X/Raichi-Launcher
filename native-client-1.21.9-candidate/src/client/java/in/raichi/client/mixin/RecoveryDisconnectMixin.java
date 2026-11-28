package in.raichi.client.mixin;
import in.raichi.client.tools.RecoveryCoordinator;
import net.minecraft.client.gui.screens.DisconnectedScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.layouts.LinearLayout;
import net.minecraft.network.DisconnectionDetails;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(DisconnectedScreen.class)
abstract class RecoveryDisconnectMixin extends Screen {
    @Shadow @Final private Screen parent;
    @Shadow @Final private DisconnectionDetails details;
    @Shadow @Final private LinearLayout layout;
    @Shadow protected abstract void repositionElements();
    protected RecoveryDisconnectMixin(Component title){super(title);}
    @Inject(method="init",at=@At("TAIL"))
    private void raichi$recoveryControls(CallbackInfo ci){
        if(!RecoveryCoordinator.attach(this,parent,details.reason()))return;
        if(layout.getHeight()+26>height-12){RecoveryCoordinator.stop();return;}
        var row=LinearLayout.horizontal().spacing(8);
        var retry=Button.builder(Component.literal(RecoveryCoordinator.status()),button->RecoveryCoordinator.requestNow()).width(96).build();
        var stop=Button.builder(Component.literal("Stop"),button->RecoveryCoordinator.stop()).width(96).build();
        row.addChild(retry);row.addChild(stop);layout.addChild(row);addRenderableWidget(retry);addRenderableWidget(stop);RecoveryCoordinator.bind(retry,stop);
        // Native repositionElements only centers the already measured layout.
        // A newly inserted row must first measure and arrange its children.
        layout.arrangeElements();repositionElements();
    }
}
