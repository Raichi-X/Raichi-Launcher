package in.raichi.client.mixin;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.render.state.GuiRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;
import org.spongepowered.asm.mixin.gen.Invoker;
import net.minecraft.client.gui.Font;
import net.minecraft.world.item.ItemStack;

/** Read-only access for a Studio-local graphics facade; native rendering is not cancelled. */
@Mixin(GuiGraphics.class)
public interface GuiGraphicsAccessor {
    @Accessor("guiRenderState") GuiRenderState raichi$renderState();
    @Invoker("renderItemBar") void raichi$renderItemBar(ItemStack stack,int x,int y);
    @Invoker("renderItemCooldown") void raichi$renderItemCooldown(ItemStack stack,int x,int y);
    @Invoker("renderItemCount") void raichi$renderItemCount(Font font,ItemStack stack,int x,int y,String count);
}
