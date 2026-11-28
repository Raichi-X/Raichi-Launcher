package work.verification.mixin;
import in.raichi.client.ui.TitlePlayerWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import work.verification.TitlePreviewChecks;
/** Replays verified fixture input only; default path preserves the real pointer. */
@Mixin(value=TitlePlayerWidget.class,remap=false)
abstract class TitlePointerFixtureMixin {
    @ModifyVariable(method="renderWidget",at=@At("HEAD"),argsOnly=true,ordinal=0)
    private int fixture$x(int original){return TitlePreviewChecks.renderX(original);}
    @ModifyVariable(method="renderWidget",at=@At("HEAD"),argsOnly=true,ordinal=1)
    private int fixture$y(int original){return TitlePreviewChecks.renderY(original);}
}
