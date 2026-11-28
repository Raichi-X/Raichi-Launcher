package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.hud.NativeTabInput;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.gui.Gui;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(Gui.class)
public abstract class NativeTabInputMixin {
    @WrapOperation(method="renderTabList",at=@At(value="INVOKE",target="Lnet/minecraft/client/KeyMapping;isDown()Z"))
    private boolean raichi$tab(KeyMapping key,Operation<Boolean> original){return NativeTabInput.visible(original.call(key));}
}
