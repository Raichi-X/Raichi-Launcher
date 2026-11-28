package in.raichi.client.mixin;
import in.raichi.client.visual.ItemPhysicsState;
import net.minecraft.client.renderer.entity.state.ItemEntityRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
@Mixin(ItemEntityRenderState.class)
public abstract class ItemPhysicsStateMixin implements ItemPhysicsState {
 @Unique private boolean raichi$grounded;
 @Unique private in.raichi.client.visual.DroppedItemMotion.Pose raichi$motion=new in.raichi.client.visual.DroppedItemMotion.Pose(0,90,0);
 public in.raichi.client.visual.DroppedItemMotion.Pose raichi$motion(){return raichi$motion;}
 public void raichi$motion(in.raichi.client.visual.DroppedItemMotion.Pose value){raichi$motion=value;}
 public boolean raichi$grounded(){return raichi$grounded;}
 public void raichi$grounded(boolean value){raichi$grounded=value;}
}
