package in.raichi.client.mixin;
import in.raichi.client.visual.MobScaleState;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
@Mixin(LivingEntityRenderState.class)
public abstract class MobScaleStateMixin implements MobScaleState {
    @Unique private float raichi$modelScale=1;
    public float raichi$mobScale(){return raichi$modelScale;}
    public void raichi$mobScale(float value){raichi$modelScale=value;}
}
