package in.raichi.client.mixin;

import in.raichi.client.creator.RecordingBridge;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Coerce;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Observe the optional original instance; no state, callback or packet is overwritten. */
@Pseudo
@Mixin(targets="com.replaymod.recording.gui.GuiRecordingControls",remap=false)
public abstract class ReplayControlsObserverMixin {
    @Inject(method="<init>",at=@At("RETURN"),require=0,remap=false)
    private void raichi$observe(@Coerce Object core,@Coerce Object listener,boolean autoStart,CallbackInfo ci){RecordingBridge.observe(this,listener);}
}
