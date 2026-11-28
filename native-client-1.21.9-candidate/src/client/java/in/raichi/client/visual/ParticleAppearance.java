package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.client.particle.Particle;
import net.minecraft.client.particle.SingleQuadParticle;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.registries.BuiltInRegistries;
import java.util.List;
/** Factory results remain owned by Minecraft or their original mod. No replacement factory. */
public final class ParticleAppearance {
 public static final List<String> IDS=BuiltInRegistries.PARTICLE_TYPE.keySet().stream().filter(id->id.getNamespace().equals("minecraft")).map(Object::toString).sorted().limit(256).toList();
 private static long second;private static int added;
 private ParticleAppearance(){}
 public static ParticleRule rule(ParticleOptions options){
  if(!RaichiClient.effectiveEnabled("particles"))return null;
  var id=BuiltInRegistries.PARTICLE_TYPE.getKey(options.getType());
  if(id==null||!id.getNamespace().equals("minecraft"))return null;
  var rule=RaichiClient.CONFIG.particleRules.get(id.toString());
  return rule!=null&&rule.enabled?rule:null;
 }
 public static void apply(Particle particle,ParticleRule rule){
  if(particle==null||rule==null)return;
  if(rule.hidden){particle.remove();return;}
  if(rule.scale!=1)particle.scale((float)rule.scale);
  if(particle instanceof SingleQuadParticle quad){
   ((in.raichi.client.visual.ParticleColorAccess)(Object)quad).raichi$appearance(rule.argb,rule.tint,(float)rule.opacity);
  }
 }
 public static boolean allowExtra(){long now=System.nanoTime()/1_000_000_000L;if(now!=second){second=now;added=0;}return !RaichiClient.CONFIG.hudEffectsPerformanceMode&&added++<160;}
}
