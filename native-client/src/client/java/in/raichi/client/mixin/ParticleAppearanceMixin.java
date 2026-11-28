package in.raichi.client.mixin;
import in.raichi.client.visual.ParticleAppearance;
import net.minecraft.client.particle.Particle;
import net.minecraft.client.particle.ParticleEngine;
import net.minecraft.core.particles.ParticleOptions;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
@Mixin(ParticleEngine.class)
public abstract class ParticleAppearanceMixin {
 @Unique private boolean raichi$creatingExtra;
 @Inject(method="createParticle",at=@At("RETURN"))
 private void raichi$particle(ParticleOptions options,double x,double y,double z,double dx,double dy,double dz,CallbackInfoReturnable<Particle> cir){
  var particle=cir.getReturnValue();if(particle==null)return;var rule=ParticleAppearance.rule(options);if(rule==null)return;
  ParticleAppearance.apply(particle,rule);
  if(raichi$creatingExtra||rule.hidden||rule.multiplier<=1)return;
  raichi$creatingExtra=true;
  try{for(int i=1;i<rule.multiplier&&ParticleAppearance.allowExtra();i++)((ParticleEngine)(Object)this).createParticle(options,x,y,z,dx,dy,dz);}finally{raichi$creatingExtra=false;}
 }
}
