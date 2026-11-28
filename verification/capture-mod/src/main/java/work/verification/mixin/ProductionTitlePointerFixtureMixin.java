package work.verification.mixin;
import in.raichi.client.ui.TitlePlayerWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import work.verification.TitlePreviewChecks;
/** Exact 1.21.11 intermediary override, verified with javap on the distributable. */
@Mixin(value=TitlePlayerWidget.class,remap=false)
abstract class ProductionTitlePointerFixtureMixin {
    @ModifyVariable(method="method_48579",at=@At("HEAD"),argsOnly=true,ordinal=0)
    private int fixture$x(int original){return TitlePreviewChecks.renderX(original);}
    @ModifyVariable(method="method_48579",at=@At("HEAD"),argsOnly=true,ordinal=1)
    private int fixture$y(int original){return TitlePreviewChecks.renderY(original);}
}
