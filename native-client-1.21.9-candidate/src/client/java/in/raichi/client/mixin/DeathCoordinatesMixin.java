package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.DeathMemory;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.DeathScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(DeathScreen.class)
abstract class DeathCoordinatesMixin extends Screen {
    protected DeathCoordinatesMixin(Component title){super(title);}
    @Inject(method="render",at=@At("TAIL"))
    private void raichi$deathLocation(GuiGraphics graphics,int mouseX,int mouseY,float tick,CallbackInfo ci){
        if(!RaichiClient.effectiveEnabled("death_info")||!RaichiClient.CONFIG.deathScreenCoordinates)return;
        var entry=DeathMemory.currentDeath(Minecraft.getInstance());if(entry==null)return;String line="Death · "+DeathMemory.coordinates(entry);graphics.drawString(font,line,Math.max(8,width-font.width(line)-8),8,0xFFDAD7E5,true);
    }
}
