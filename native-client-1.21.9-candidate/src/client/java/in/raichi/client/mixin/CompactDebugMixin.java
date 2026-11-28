package in.raichi.client.mixin;
import in.raichi.client.debug.CompactDebug;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.DebugScreenOverlay;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import java.util.List;

/** Replace the two text columns only. Native charts, profiler and key handling continue. */
@Mixin(DebugScreenOverlay.class)
public abstract class CompactDebugMixin {
    @Inject(method="render",at=@At("HEAD"))
    private void raichi$compactPanel(GuiGraphics graphics,CallbackInfo ci){try{CompactDebug.render(graphics);}catch(Throwable error){CompactDebug.failure(error);}}
    @Inject(method="renderLines",at=@At("HEAD"),cancellable=true)
    private void raichi$compactText(GuiGraphics graphics,List<String> lines,boolean left,CallbackInfo ci){if(CompactDebug.active())ci.cancel();}
}
