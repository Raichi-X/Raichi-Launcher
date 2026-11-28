package in.raichi.client.mixin;

import in.raichi.client.ui.NativeMenuText;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.navigation.ScreenRectangle;
import net.minecraft.client.gui.render.state.GuiTextRenderState;
import net.minecraft.util.FormattedCharSequence;
import org.joml.Matrix3x2fc;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Menu labels use their actual medium/semibold face, without a second shadow image. */
@Mixin(GuiTextRenderState.class)
public abstract class NativeMenuTextStateMixin {
    @ModifyVariable(method="<init>",at=@At("HEAD"),argsOnly=true,ordinal=0)
    private static boolean raichi$menuShadow(boolean shadow,Font font,FormattedCharSequence text,
        Matrix3x2fc pose,int x,int y,int color,int background,boolean originalShadow,boolean includeEmpty,ScreenRectangle scissor){
        boolean[] owned={false};
        text.accept((index,style,codepoint)->{if(NativeMenuText.nativeRole(style.getFont()))owned[0]=true;return !owned[0];});
        return owned[0]?false:shadow;
    }
}
