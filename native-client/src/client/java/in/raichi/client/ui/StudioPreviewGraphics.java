package in.raichi.client.ui;

import net.minecraft.client.gui.GuiGraphics;

/** A preview-sized GUI viewport sharing the real frame's pose, clipping and draw calls. */
public final class StudioPreviewGraphics extends StudioGraphics {
    private final int viewportWidth,viewportHeight;

    public StudioPreviewGraphics(GuiGraphics target,int width,int height){
        // Keep exactly one facade over the original native graphics object.
        // Native item-decoration callbacks must see its actual transformed pose.
        super(target instanceof StudioGraphics studio?studio.nativeGraphics():target,
            target instanceof StudioGraphics studio?studio.opacity():1);
        viewportWidth=Math.max(1,width);viewportHeight=Math.max(1,height);
    }

    @Override public int guiWidth(){return viewportWidth;}
    @Override public int guiHeight(){return viewportHeight;}
}
