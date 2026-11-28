package in.raichi.client.mixin;
import net.minecraft.client.particle.SingleQuadParticle;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
@Mixin(SingleQuadParticle.class)
public abstract class ParticleColorMixin implements in.raichi.client.visual.ParticleColorAccess {
 @Shadow protected float rCol,gCol,bCol,alpha;
 public void raichi$appearance(int color,boolean tint,float opacity){if(tint){rCol*=((color>>16)&255)/255f;gCol*=((color>>8)&255)/255f;bCol*=(color&255)/255f;}alpha*=opacity;}
}
