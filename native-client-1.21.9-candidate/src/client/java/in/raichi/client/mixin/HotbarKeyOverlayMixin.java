package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.DeltaTracker;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Overlay the actual native bindings. Do not replace the hotbar or its item renderers. */
@Mixin(Gui.class)
public abstract class HotbarKeyOverlayMixin {
 @Inject(method="renderItemHotbar",at=@At("RETURN"))
 private void raichi$keys(GuiGraphics g,DeltaTracker tracker,CallbackInfo ci){
  var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
  if(mc.player==null||mc.options.hideGui||!RaichiClient.presentationEnabled("hotbar_keys"))return;
  int left=g.guiWidth()/2-90,top=g.guiHeight()-22+c.hotbarKeyOffset;
  for(int i=0;i<9;i++){
   String key=mc.options.keyHotbarSlots[i].getTranslatedKeyMessage().getString();
   if(key.length()>4)key=key.substring(0,key.offsetByCodePoints(0,Math.min(3,key.codePointCount(0,key.length()))))+"…";
   int color=i==mc.player.getInventory().getSelectedSlot()?c.hotbarSelectedArgb:c.hotbarKeyArgb;
   g.pose().pushMatrix();try{g.pose().translate(left+i*20+16,top);g.pose().scale((float)c.hotbarKeyScale,(float)c.hotbarKeyScale);var label=in.raichi.client.ui.StudioText.component(key,true);g.drawString(mc.font,label,-mc.font.width(label),0,color,true);}finally{g.pose().popMatrix();}
  }
 }
}
