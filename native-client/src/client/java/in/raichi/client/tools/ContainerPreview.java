package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import in.raichi.client.ui.StudioText;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.screens.inventory.tooltip.ClientTooltipComponent;
import net.minecraft.world.inventory.tooltip.TooltipComponent;
import net.minecraft.world.item.ItemStack;
import net.minecraft.core.component.DataComponents;
import java.util.List;
import java.util.Optional;

public record ContainerPreview(List<ItemStack> items) implements TooltipComponent {
    public static Optional<TooltipComponent> image(ItemStack stack,Optional<TooltipComponent> original){
        if(original.isPresent()||!RaichiClient.effectiveEnabled("item_tooltips"))return original;
        var contents=stack.get(DataComponents.CONTAINER);if(contents==null)return original;
        var items=contents.stream().limit(27).map(ItemStack::copy).toList();
        return items.isEmpty()?original:Optional.of(new ContainerPreview(items));
    }
    public static final class View implements ClientTooltipComponent {
        private final List<ItemStack> items;
        public View(ContainerPreview preview){items=preview.items();}
        @Override public int getWidth(Font font){return 166;}
        @Override public int getHeight(Font font){return 60;}
        @Override public void renderImage(Font font,int x,int y,int w,int h,GuiGraphics g){
            StudioText.rounded(g,x,y,166,58,5,0xF211121C);
            for(int i=0;i<27;i++){int sx=x+3+i%9*18,sy=y+2+i/9*18;StudioText.rounded(g,sx,sy,17,17,2,0xFF222330);if(i<items.size()&&!items.get(i).isEmpty()){g.renderItem(items.get(i),sx+1,sy+1);g.renderItemDecorations(font,items.get(i),sx+1,sy+1);}}
        }
    }
}
