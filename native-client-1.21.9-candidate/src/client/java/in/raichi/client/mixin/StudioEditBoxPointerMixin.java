package in.raichi.client.mixin;
import in.raichi.client.ui.StudioEditBox;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.input.MouseButtonEvent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Keep native word selection/drag editing with the Studio font's actual widths. */
@Mixin(EditBox.class)
public abstract class StudioEditBoxPointerMixin {
    @Inject(method="findClickedPositionInText",at=@At("HEAD"),cancellable=true)
    private void raichi$studioPointer(MouseButtonEvent event,CallbackInfoReturnable<Integer> result){
        if((Object)this instanceof StudioEditBox box)result.setReturnValue(box.studioClickedPosition(event.x()));
    }
}
