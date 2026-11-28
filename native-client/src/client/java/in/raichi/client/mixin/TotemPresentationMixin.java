package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.ScreenEffectRenderer;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import com.mojang.blaze3d.vertex.PoseStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(ScreenEffectRenderer.class)
public abstract class TotemPresentationMixin {
    @Shadow private ItemStack itemActivationItem;
    @Unique private boolean raichi$totemStyled;
    @Inject(method="renderItemActivationAnimation",at=@At("HEAD"),cancellable=true)
    private void raichi$begin(PoseStack pose,float delta,net.minecraft.client.renderer.SubmitNodeCollector collector, CallbackInfo ci){
        raichi$totemStyled=RaichiClient.effectiveEnabled("totem_animation")&&itemActivationItem!=null&&itemActivationItem.is(Items.TOTEM_OF_UNDYING);
        if(raichi$totemStyled&&!RaichiClient.CONFIG.totemShowModel)ci.cancel();
    }
    @WrapOperation(method="renderItemActivationAnimation",at=@At(value="INVOKE",target="Lcom/mojang/blaze3d/vertex/PoseStack;scale(FFF)V"))
    private void raichi$size(PoseStack pose,float x,float y,float z,Operation<Void> original){float scale=raichi$totemStyled?(float)RaichiClient.CONFIG.totemAnimationScale:1;original.call(pose,x*scale,y*scale,z*scale);}
    @WrapOperation(method="renderItemActivationAnimation",at=@At(value="INVOKE",target="Lcom/mojang/blaze3d/vertex/PoseStack;translate(FFF)V",ordinal=0))
    private void raichi$position(PoseStack pose,float x,float y,float z,Operation<Void> original){
        if(raichi$totemStyled){var c=RaichiClient.CONFIG;if(!c.totemAnimationBob||c.reducedMotion){x=0;y=0;z=-10;}x+=c.totemOffsetX;y+=c.totemOffsetY;}original.call(pose,x,y,z);
    }
    @WrapOperation(method="renderItemActivationAnimation",at=@At(value="INVOKE",target="Lcom/mojang/math/Axis;rotationDegrees(F)Lorg/joml/Quaternionf;"))
    private org.joml.Quaternionf raichi$rotation(com.mojang.math.Axis axis,float angle,Operation<org.joml.Quaternionf> original){return original.call(axis,raichi$totemStyled&&(!RaichiClient.CONFIG.totemAnimationRotate||RaichiClient.CONFIG.reducedMotion)?0:angle);}
}
