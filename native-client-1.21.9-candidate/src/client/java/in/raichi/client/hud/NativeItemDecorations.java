package in.raichi.client.hud;

import in.raichi.client.mixin.GuiGraphicsAccessor;
import in.raichi.client.ui.StudioGraphics;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.item.ItemStack;

/** Minecraft owns item durability, count and cooldown geometry in both HUD and Studio. */
final class NativeItemDecorations {
    private NativeItemDecorations() { }

    static void draw(GuiGraphics graphics,Font font,ItemStack stack,int x,int y,
                     boolean durability,boolean counts) {
        if(stack.isEmpty())return;
        if(durability&&counts){
            graphics.renderItemDecorations(font,stack,x,y);
            return;
        }
        // Studio's wrapper gates native item models during its opening animation.
        // Forward the private decoration calls to the same original graphics target.
        if(graphics instanceof StudioGraphics studio){
            if(studio.opacity()<=.85f)return;
            graphics=studio.nativeGraphics();
        }
        var nativeGraphics=(GuiGraphicsAccessor)graphics;
        graphics.pose().pushMatrix();
        try{
            if(durability)nativeGraphics.raichi$renderItemBar(stack,x,y);
            nativeGraphics.raichi$renderItemCooldown(stack,x,y);
            if(counts)nativeGraphics.raichi$renderItemCount(font,stack,x,y,null);
        }finally{graphics.pose().popMatrix();}
    }
}
