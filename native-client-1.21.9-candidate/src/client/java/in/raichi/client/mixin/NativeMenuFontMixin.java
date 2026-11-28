package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.ui.NativeMenuText;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.util.FormattedCharSequence;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** One measured type family across native menu headings, labels and lists. */
@Mixin(GuiGraphics.class)
public abstract class NativeMenuFontMixin {
    @Unique private static boolean raichi$menu(){
        return !RaichiClient.CONFIG.vanillaLook&&RaichiClient.CONFIG.styleVanillaMenus&&RaichiClient.CONFIG.premiumGameButtons
            &&in.raichi.client.compat.MinecraftInterfaceOwnership.mayStyleNativeScreen(Minecraft.getInstance().screen);
    }
    @ModifyVariable(method="drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/util/FormattedCharSequence;IIIZ)V",at=@At("HEAD"),argsOnly=true)
    private FormattedCharSequence raichi$body(FormattedCharSequence text){return raichi$menu()?NativeMenuText.sequence(text):text;}
    @Inject(method="drawCenteredString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)V",at=@At("HEAD"),cancellable=true)
    private void raichi$centerComponent(Font font,Component text,int x,int y,int color,CallbackInfo ci){
        if(!raichi$menu())return;Component styled=NativeMenuText.mayStyle(text)?NativeMenuText.component(text,text.getStyle().isBold()):text;
        ((GuiGraphics)(Object)this).drawString(font,styled,x-font.width(styled)/2,y,color,false);ci.cancel();
    }
    @Inject(method="drawCenteredString(Lnet/minecraft/client/gui/Font;Ljava/lang/String;III)V",at=@At("HEAD"),cancellable=true)
    private void raichi$centerString(Font font,String text,int x,int y,int color,CallbackInfo ci){
        if(!raichi$menu())return;var styled=NativeMenuText.component(text,false);
        ((GuiGraphics)(Object)this).drawString(font,styled,x-font.width(styled)/2,y,color,false);ci.cancel();
    }
    @Inject(method="drawCenteredString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/util/FormattedCharSequence;III)V",at=@At("HEAD"),cancellable=true)
    private void raichi$centerSequence(Font font,FormattedCharSequence text,int x,int y,int color,CallbackInfo ci){
        if(!raichi$menu())return;var styled=NativeMenuText.sequence(text);
        ((GuiGraphics)(Object)this).drawString(font,styled,x-font.width(styled)/2,y,color,false);ci.cancel();
    }
}
