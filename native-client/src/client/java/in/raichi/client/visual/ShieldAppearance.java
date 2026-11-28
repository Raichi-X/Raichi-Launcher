package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ShieldItem;
import net.minecraft.world.item.ItemDisplayContext;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
/** Own first-person shield transforms only. Original model and blocking stay native. */
public final class ShieldAppearance {
    private ShieldAppearance(){ }
    public static boolean owns(ItemStack stack,ItemDisplayContext context){
        if(!RaichiClient.effectiveEnabled("shields")||!(stack.getItem() instanceof ShieldItem))return false;
        var c=RaichiClient.CONFIG;
        return context==ItemDisplayContext.FIRST_PERSON_LEFT_HAND?c.shieldLeft:context==ItemDisplayContext.FIRST_PERSON_RIGHT_HAND&&c.shieldRight;
    }
    public static void transform(PoseStack pose,boolean left,boolean blocking){
        var c=RaichiClient.CONFIG;double scale=c.shieldScale;
        pose.translate((left?-1:1)*c.shieldOffsetX,c.shieldOffsetY,c.shieldOffsetZ);
        pose.scale((float)scale,(float)scale,(float)scale);
        pose.mulPose(Axis.ZP.rotationDegrees((float)((left?-1:1)*c.shieldRoll)));
    }
}
