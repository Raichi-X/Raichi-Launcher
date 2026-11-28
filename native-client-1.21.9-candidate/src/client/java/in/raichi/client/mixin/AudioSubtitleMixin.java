package in.raichi.client.mixin;
import in.raichi.client.hud.NativeHudPresentation;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.SubtitleOverlay;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.injection.At;
import java.util.List;
@Mixin(SubtitleOverlay.class)
public abstract class AudioSubtitleMixin {
 @Shadow @Final private List<?> subtitles;
 @WrapMethod(method="render")
 private void raichi$position(GuiGraphics g,Operation<Void> original){
  if(!NativeHudPresentation.active("audio_subtitles")||!Minecraft.getInstance().options.showSubtitles().get()){original.call(g);return;}
  NativeHudPresentation.renderAudioSubtitles(g,()->{
   var mc=Minecraft.getInstance();int count=0,width=0;
   if(mc.player!=null)for(var item:subtitles){var entry=(SubtitleEntryAccess)item;if(entry.raichi$active()&&entry.raichi$audible(mc.player.getEyePosition())){count++;width=Math.max(width,mc.font.width(NativeHudPresentation.text(entry.raichi$text())));}}
   width+=mc.font.width("<")+mc.font.width(">")+mc.font.width(" ")*2;
   return new NativeHudPresentation.Bounds(g.guiWidth()-width-3,g.guiHeight()-40-Math.max(0,count-1)*10,width+2,count==0?0:count*10);
  },()->original.call(g));
 }
 @WrapOperation(method="render",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;fill(IIIII)V"))
 private void raichi$background(GuiGraphics g,int x1,int y1,int x2,int y2,int color,Operation<Void> original){original.call(g,x1,y1,x2,y2,NativeHudPresentation.appearance()==null?color:0);}
}
