package work.verification.mixin;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.resources.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import work.verification.TitlePreviewChecks;

/** Read the real submitted native model transforms, not just the motion controller's requested pose. */
@Mixin(GuiGraphics.class)
public abstract class TitleSkinSubmissionObservationMixin {
    @Inject(method="submitSkinRenderState",at=@At("HEAD"))
    private void raichi$observeTitleSkin(PlayerModel model,Identifier texture,float scale,float rotationX,float rotationY,float pivotY,int x0,int y0,int x1,int y1,CallbackInfo ci){
        TitlePreviewChecks.submitted(model,rotationX,rotationY,x0,y0,x1,y1);
    }
}
