package in.raichi.client.mixin;
import in.raichi.client.visual.HurtColorState;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
@Mixin(LivingEntityRenderState.class)
public abstract class HurtColorStateMixin implements HurtColorState {
    @Unique private boolean raichi$hurtColor;
    public boolean raichi$hurtColorScope(){return raichi$hurtColor;}
    public void raichi$hurtColorScope(boolean value){raichi$hurtColor=value;}
}
