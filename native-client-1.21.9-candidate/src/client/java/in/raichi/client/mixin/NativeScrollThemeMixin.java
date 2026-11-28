package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import in.raichi.client.ui.StudioText;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractScrollArea;
import net.minecraft.client.gui.screens.worldselection.WorldSelectionList;
import net.minecraft.client.gui.screens.multiplayer.ServerSelectionList;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Keep native scrollbar hitboxes, thumb geometry and drag speed. */
@Mixin(AbstractScrollArea.class)
public abstract class NativeScrollThemeMixin {
    @Shadow protected abstract boolean scrollbarVisible();
    @Shadow protected abstract int scrollerHeight();
    @Shadow protected abstract int scrollBarX();
    @Shadow protected abstract int scrollBarY();
    @Shadow protected abstract boolean isOverScrollbar(double x,double y);
    @Shadow private boolean scrolling;
    @Inject(method="renderScrollbar",at=@At("HEAD"),cancellable=true)
    private void raichi$bar(GuiGraphics g,int mouseX,int mouseY,CallbackInfo ci){
        Class<?> type=((Object)this).getClass();
        if((type!=WorldSelectionList.class&&type!=ServerSelectionList.class)||RaichiClient.CONFIG.vanillaLook
            ||!RaichiClient.CONFIG.premiumGameButtons||!RaichiClient.CONFIG.styleVanillaMenus
            ||!MinecraftInterfaceOwnership.mayStyleNativeScreen(Minecraft.getInstance().screen))return;
        if(scrollbarVisible()){
            var area=(AbstractScrollArea)(Object)this;boolean hover=isOverScrollbar(mouseX,mouseY);
            boolean contrast=RaichiClient.CONFIG.highContrast;
            StudioText.rounded(g,scrollBarX(),area.getY(),6,area.getHeight(),3,contrast?0xFF08080A:0x60302B3D);
            StudioText.rounded(g,scrollBarX(),scrollBarY(),6,scrollerHeight(),3,contrast?(scrolling||hover?0xFFFFFFFF:0xFFD0D0D8):scrolling?0xFFB19CEF:hover?0xFF9D89D6:0xFF716780);
            if(hover)g.requestCursor(scrolling?com.mojang.blaze3d.platform.cursor.CursorTypes.RESIZE_NS:com.mojang.blaze3d.platform.cursor.CursorTypes.POINTING_HAND);
        }ci.cancel();
    }
}
