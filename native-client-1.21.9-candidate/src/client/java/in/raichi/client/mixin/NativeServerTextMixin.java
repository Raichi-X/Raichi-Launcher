package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import in.raichi.client.ui.NativeMenuText;
import in.raichi.client.ui.NativeServerTextLayout;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.multiplayer.ServerSelectionList;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FormattedText;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Preserve the server's styled MOTD and ping workflow with measured native-menu fonts. */
@Mixin(ServerSelectionList.OnlineServerEntry.class)
public abstract class NativeServerTextMixin {
    @Unique private boolean raichi$owns(){
        return ((Object)this).getClass()==ServerSelectionList.OnlineServerEntry.class
            &&!RaichiClient.CONFIG.vanillaLook&&RaichiClient.CONFIG.premiumGameButtons&&RaichiClient.CONFIG.styleVanillaMenus
            &&MinecraftInterfaceOwnership.mayStyleNativeScreen(Minecraft.getInstance().screen);
    }
    @Redirect(method="renderContent",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;drawString(Lnet/minecraft/client/gui/Font;Ljava/lang/String;III)V"))
    private void raichi$name(GuiGraphics g,Font font,String text,int x,int y,int color){
        if(raichi$owns())g.drawString(font,NativeMenuText.component(text,true),x,y,color,false);
        else g.drawString(font,text,x,y,color);
    }
    @ModifyArg(method="renderContent",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/Font;split(Lnet/minecraft/network/chat/FormattedText;I)Ljava/util/List;"),index=0)
    private FormattedText raichi$motd(FormattedText text){
        if(raichi$owns()&&text instanceof Component component&&NativeMenuText.mayStyle(component))return NativeMenuText.component(component,false);
        return text;
    }
    @Redirect(method="renderContent",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/util/FormattedCharSequence;III)V"))
    private void raichi$motdLine(GuiGraphics graphics,Font font,net.minecraft.util.FormattedCharSequence text,int x,int y,int color){
        if(!raichi$owns()){graphics.drawString(font,text,x,y,color);return;}
        var styled=NativeMenuText.sequence(text);
        var entry=(ServerSelectionList.OnlineServerEntry)(Object)this;
        var placement=NativeServerTextLayout.place(font,styled,x,Math.max(0,entry.getContentWidth()-35));
        graphics.drawString(font,styled,placement.x(),y,color,false);
    }
}
