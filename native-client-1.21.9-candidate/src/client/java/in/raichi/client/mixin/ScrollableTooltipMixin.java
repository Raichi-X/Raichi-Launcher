package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import in.raichi.client.tools.TooltipScrolling;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.screens.inventory.tooltip.ClientTooltipComponent;
import net.minecraft.client.gui.screens.inventory.tooltip.ClientTooltipPositioner;
import net.minecraft.resources.ResourceLocation;
import org.joml.Vector2ic;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import java.util.List;
@Mixin(GuiGraphics.class)
public abstract class ScrollableTooltipMixin {
    @Unique private boolean raichi$tooltipClip;
    @Shadow public abstract void enableScissor(int x,int y,int right,int bottom);
    @Shadow public abstract void disableScissor();
    @WrapMethod(method="renderTooltip")
    private void raichi$tooltip(Font font,List<ClientTooltipComponent> parts,int mx,int my,ClientTooltipPositioner positioner,ResourceLocation texture, Operation<Void> original){
        boolean outerClip=raichi$tooltipClip;raichi$tooltipClip=false;TooltipScrolling.begin();
        try{original.call(font,parts,mx,my,positioner,texture );}
        finally{if(raichi$tooltipClip)disableScissor();raichi$tooltipClip=outerClip;}
        TooltipScrolling.indicator((GuiGraphics)(Object)this);
    }
    @WrapOperation(method="renderTooltip",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/screens/inventory/tooltip/ClientTooltipPositioner;positionTooltip(IIIIII)Lorg/joml/Vector2ic;"))
    private Vector2ic raichi$position(ClientTooltipPositioner positioner,int width,int height,int mx,int my,int tw,int th,Operation<Vector2ic> original){
        Vector2ic nativePosition=original.call(positioner,width,height,mx,my,tw,th);
        Vector2ic result=TooltipScrolling.position(nativePosition,width,height,mx,my,tw,th);
        if(result!=nativePosition){enableScissor(0,4,width,height-4);raichi$tooltipClip=true;}
        return result;
    }
    @WrapOperation(method="renderTooltip",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/screens/inventory/tooltip/TooltipRenderUtil;renderTooltipBackground(Lnet/minecraft/client/gui/GuiGraphics;IIIILnet/minecraft/resources/ResourceLocation;)V"))
    private void raichi$surface(GuiGraphics graphics,int x,int y,int width,int height,ResourceLocation texture,Operation<Void> original){
        // A tooltip's explicit texture is part of the item/mod presentation.
        if(texture!=null||!in.raichi.client.ui.StudioTooltipTheme.enabled()){original.call(graphics,x,y,width,height,texture);return;}
        in.raichi.client.ui.StudioTooltipTheme.background(graphics,x,y,width,height);
    }
}
