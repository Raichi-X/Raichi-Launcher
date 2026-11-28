package in.raichi.client.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Coerce;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Pseudo
@Mixin(targets="com.replaymod.lib.de.johni0702.minecraft.gui.element.AbstractGuiButton",remap=false)
public abstract class ReplayButtonThemeMixin {
    @Inject(method="draw",at=@At("HEAD"),cancellable=true,require=0,remap=false)
    private void raichi$draw(@Coerce Object renderer,@Coerce Object size,@Coerce Object info,CallbackInfo ci){
        if(in.raichi.client.compat.ReplayButtonPresentation.render(this,renderer,size,info))ci.cancel();
    }
}
