package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.cosmetic.Cosmetics;
import in.raichi.client.ui.NativeMenuText;
import in.raichi.client.ui.TitlePlayerWidget;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.PlayerSkinWidget;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Minecraft's real rotatable player model occupies the free area beside the menu. */
@Mixin(TitleScreen.class)
public abstract class TitlePlayerPreviewMixin extends Screen {
    @Unique private PlayerSkinWidget raichi$playerPreview;
    protected TitlePlayerPreviewMixin(Component title){super(title);}

    @Inject(method="init",at=@At("TAIL"))
    private void raichi$addPlayer(CallbackInfo callback){
        raichi$playerPreview=null;
        if(RaichiClient.CONFIG.vanillaLook||!RaichiClient.CONFIG.styleVanillaMenus||!RaichiClient.CONFIG.premiumGameButtons)return;
        int available=width/2-132;
        if(available<72||height<240)return;
        var buttons=children().stream().filter(c->c instanceof AbstractWidget).map(c->(AbstractWidget)c).toList();
        var first=buttons.stream().filter(w->w.getMessage().getString().equals(Component.translatable("menu.singleplayer").getString())).findFirst();
        var quit=buttons.stream().filter(w->w.getMessage().getString().equals(Component.translatable("menu.quit").getString())).findFirst();
        if(first.isEmpty()||quit.isEmpty())return;
        int top=Math.max(78,first.get().getY()+2),bottom=Math.min(height-30,quit.get().getBottom()-3);
        int h=bottom-top,w=Math.min(110,Math.min(available-12,Math.max(72,Math.round(h*.72f))));
        if(h<48)return;
        var lookup=minecraft.getSkinManager().createLookup(minecraft.getGameProfile(),false);
        raichi$playerPreview=new TitlePlayerWidget(w,h,minecraft.getEntityModels(),()->Cosmetics.menuSkin(lookup.get()));
        raichi$playerPreview.setX(width/2+112+(available-w)/2);
        raichi$playerPreview.setY(top);
        addRenderableWidget(raichi$playerPreview);
    }

    @Inject(method="render",at=@At("TAIL"))
    private void raichi$playerName(GuiGraphics graphics,int mouseX,int mouseY,float partialTick,CallbackInfo callback){
        if(raichi$playerPreview==null)return;
        var label=NativeMenuText.fit(font,Component.literal(minecraft.getUser().getName()),raichi$playerPreview.getWidth()+28,true);
        graphics.drawString(font,label,raichi$playerPreview.getX()+(raichi$playerPreview.getWidth()-font.width(label))/2,
            raichi$playerPreview.getBottom()+9,0xFFF2F5FA,false);
    }
}
