package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.DaylightCurve;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.SkyRenderer;
import net.minecraft.client.renderer.state.SkyRenderState;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** 1.21.10 keeps visual celestial angles in its extracted sky render state. */
@Mixin(SkyRenderer.class)
public abstract class SkyAppearanceMixin {
    @Inject(method="extractRenderState",at=@At("TAIL"))
    private void raichi$time(ClientLevel level,float partial,Vec3 camera,SkyRenderState state,CallbackInfo ci){
        var c=RaichiClient.CONFIG;
        if(!RaichiClient.effectiveEnabled("world_visuals")||!c.worldTimeOverride||!level.dimensionType().hasSkyLight())return;
        float angle=(float)DaylightCurve.angle(c.worldVisualTime);
        state.timeOfDay=angle;state.sunAngle=angle*(float)(Math.PI*2);
        state.sunriseAndSunsetColor=level.effects().getSunriseOrSunsetColor(angle);
        state.isSunriseOrSunset=level.effects().isSunriseOrSunset(angle);
        float stars=Math.clamp(1-((float)Math.cos(angle*Math.PI*2)*2+.25f),0,1);
        state.starBrightness=stars*stars*.5f*state.rainBrightness;
    }
}
