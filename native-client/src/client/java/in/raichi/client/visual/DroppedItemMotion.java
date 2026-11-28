package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.world.entity.item.ItemEntity;
import java.util.WeakHashMap;
/** Render-only motion follows real contact/fluid state; weak keys follow entity lifetime. */
public final class DroppedItemMotion {
 public record Pose(float yaw,float pitch,float roll) { }
 private static final WeakHashMap<ItemEntity,Track> TRACKS=new WeakHashMap<>();
 private static final class Track {boolean ground;float lastPitch,fromPitch;long landed;}
 /** The lowest corner after roll then pitch; yaw never changes vertical bounds. */
 public static float groundHeight(net.minecraft.world.phys.AABB bounds,Pose pose,double scale){
  double x=Math.toRadians(pose.pitch()),z=Math.toRadians(pose.roll());
  double a=Math.cos(x)*Math.sin(z),b=Math.cos(x)*Math.cos(z),c=-Math.sin(x);
  double center=a*(bounds.minX+bounds.maxX)/2+b*(bounds.minY+bounds.maxY)/2+c*(bounds.minZ+bounds.maxZ)/2;
  double extent=Math.abs(a)*(bounds.maxX-bounds.minX)/2+Math.abs(b)*(bounds.maxY-bounds.minY)/2+Math.abs(c)*(bounds.maxZ-bounds.minZ)/2;
  return (float)(.025-(center-extent)*scale);
 }
 private DroppedItemMotion() { }
 public static Pose sample(ItemEntity entity,float partial){
  var c=RaichiClient.CONFIG;var t=TRACKS.computeIfAbsent(entity,k->new Track());
  float seed=Math.floorMod(entity.getUUID().hashCode(),360),age=entity.tickCount+partial;
  boolean still=c.reducedMotion||c.itemPhysicsMode.equals("STATIC");
  boolean water=entity.isInWater()&&c.itemPhysicsWater;
  float moving=still?90:(float)(age*c.itemPhysicsSpin*(water?1.4:7));
  if(entity.onGround()&&!t.ground){t.landed=System.nanoTime();t.fromPitch=t.lastPitch;}
  t.ground=entity.onGround();
  float pitch=c.itemPhysicsTilt?moving:0;
  if(t.ground){double ease=still?1:Math.min(1,(System.nanoTime()-t.landed)/180_000_000.0);ease=1-Math.pow(1-ease,3);float delta=(90-t.fromPitch)%360;if(delta>180)delta-=360;if(delta< -180)delta+=360;pitch=c.itemPhysicsTilt?(float)(t.fromPitch+delta*ease):0;}
  t.lastPitch=pitch;
  float yaw=t.ground||still?seed:seed+age*(water?.4f:1.2f)*(float)c.itemPhysicsSpin;
  return new Pose(yaw,pitch,water&&!still?(float)Math.sin(age*.06)*6:0);
 }
}
