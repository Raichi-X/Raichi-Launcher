package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import in.raichi.client.ui.SmoothValue;
import in.raichi.client.ui.StudioText;
import in.raichi.client.ui.StudioTheme;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractSelectionList;
import net.minecraft.client.gui.screens.worldselection.WorldSelectionList;
import net.minecraft.client.gui.screens.multiplayer.ServerSelectionList;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Coerce;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Frame native rows; their icons, contents, selection and callbacks stay with Minecraft/mods. */
@Mixin(AbstractSelectionList.class)
public abstract class NativeListThemeMixin {
    @Unique private final java.util.Map<Object,SmoothValue> raichi$hovers=new java.util.WeakHashMap<>();
    @Unique private long raichi$renderedAt;
    @Unique private double raichi$delta;
    @Unique private boolean raichi$owns(){
        var type=((Object)this).getClass();
        return (type==WorldSelectionList.class||type==ServerSelectionList.class)
            &&!RaichiClient.CONFIG.vanillaLook&&RaichiClient.CONFIG.premiumGameButtons&&RaichiClient.CONFIG.styleVanillaMenus
            &&MinecraftInterfaceOwnership.mayStyleNativeScreen(Minecraft.getInstance().screen);
    }
    @Unique private boolean raichi$nativeEntry(Object entry){
        Class<?> host=entry.getClass().getNestHost();return host==WorldSelectionList.class||host==ServerSelectionList.class;
    }
    @Inject(method="renderWidget",at=@At("HEAD"))
    private void raichi$frame(GuiGraphics g,int mouseX,int mouseY,float delta,CallbackInfo ci){
        long now=System.nanoTime();raichi$delta=raichi$renderedAt==0?0:(now-raichi$renderedAt)/1_000_000_000.0;raichi$renderedAt=now;
    }
    @Inject(method="renderListBackground",at=@At("HEAD"),cancellable=true)
    private void raichi$background(GuiGraphics g,CallbackInfo ci){
        if(!raichi$owns())return;var list=(AbstractSelectionList<?>)(Object)this;
        g.fill(list.getX(),list.getY(),list.getRight(),list.getBottom(),RaichiClient.CONFIG.highContrast?0xF508080A:0xB80C0D13);ci.cancel();
    }
    @Inject(method="renderListSeparators",at=@At("HEAD"),cancellable=true)
    private void raichi$separators(GuiGraphics g,CallbackInfo ci){
        if(!raichi$owns())return;var list=(AbstractSelectionList<?>)(Object)this;
        g.fill(list.getX(),list.getY()-1,list.getRight(),list.getY(),0x665D5278);
        g.fill(list.getX(),list.getBottom(),list.getRight(),list.getBottom()+1,0x665D5278);ci.cancel();
    }
    @Inject(method="renderItem",at=@At("HEAD"))
    private void raichi$row(GuiGraphics g,int mouseX,int mouseY,float delta,@Coerce Object entry,CallbackInfo ci){
        if(!raichi$owns()||!raichi$nativeEntry(entry))return;
        var list=(AbstractSelectionList<?>)(Object)this;boolean selected=list.getSelected()==entry;
        var hover=raichi$hovers.computeIfAbsent(entry,key->new SmoothValue());hover.target(((net.minecraft.client.gui.components.events.GuiEventListener)entry).isMouseOver(mouseX,mouseY)?1:0);
        double amount=hover.advance(raichi$delta,RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);
        var bounds=(net.minecraft.client.gui.layouts.LayoutElement)entry;
        int x=bounds.getX(),y=bounds.getY()+1,w=bounds.getWidth(),h=Math.max(1,bounds.getHeight()-2);
        boolean contrast=RaichiClient.CONFIG.highContrast;
        int surface=contrast?(selected?0xFF37226B:amount>.01?0xFF292930:0xFF151518)
            :selected?0xDD272034:amount>.01?(0xCA171A24+(int)(amount*7)*0x00010101):0xBA14171F;
        StudioText.rounded(g,x,y,w,h,5,surface);
        StudioText.roundedOutline(g,x,y,w,h,5,contrast?(selected?0xFFFFFFFF:amount>.01?0xFFBEBEC7:0xFF73737D):selected?StudioTheme.ACCENT:amount>.01?0xAA6A5E85:0x5B3C3B4D);
        if(selected)StudioText.rounded(g,x+1,y+7,contrast?3:2,Math.max(3,h-14),1,contrast?0xFFFFFFFF:StudioTheme.ACCENT);
    }
    @Inject(method="renderSelection",at=@At("HEAD"),cancellable=true)
    private void raichi$selection(GuiGraphics g,@Coerce Object entry,int color,CallbackInfo ci){
        if(raichi$owns()&&raichi$nativeEntry(entry))ci.cancel();
    }
}
