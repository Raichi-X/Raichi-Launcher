package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.visual.ShieldAppearance;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.ItemInHandRenderer;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemDisplayContext;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.renderer.SubmitNodeCollector;
import org.spongepowered.asm.mixin.Mixin;
@Mixin(ItemInHandRenderer.class)
public abstract class ShieldAppearanceMixin {
    @WrapMethod(method="renderItem")
    private void raichi$shield(LivingEntity entity,ItemStack stack,ItemDisplayContext context,PoseStack pose,SubmitNodeCollector buffer,int light,Operation<Void> original){
        boolean blocking=entity.isUsingItem()&&entity.getUseItem()==stack;
        boolean left=context==ItemDisplayContext.FIRST_PERSON_LEFT_HAND;
        var itemStyle=in.raichi.client.visual.HeldItemAppearance.style(stack,context);
        boolean shield=ShieldAppearance.owns(stack,context)&&(!RaichiClient.CONFIG.shieldBlockingOnly||blocking);
        if((shield&&!RaichiClient.CONFIG.shieldVisible)||(itemStyle!=null&&!itemStyle.visible))return;
        if(!shield&&itemStyle==null){original.call(entity,stack,context,pose,buffer,light);return;}
        pose.pushPose();try{
            if(itemStyle!=null)in.raichi.client.visual.HeldItemAppearance.transform(pose,itemStyle,left);
            if(shield)ShieldAppearance.transform(pose,left,blocking);
            original.call(entity,stack,context,pose,buffer,light);
        }finally{pose.popPose();}
    }
}
