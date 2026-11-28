package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.compat.MinecraftInterfaceOwnership;
import in.raichi.client.ui.NativeMenuText;
import in.raichi.client.ui.StudioFieldLayout;
import in.raichi.client.ui.StudioText;
import in.raichi.client.ui.StudioTheme;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Native text editing stays in EditBox; only its surface and measured viewport change. */
@Mixin(EditBox.class)
public abstract class NativeFieldThemeMixin {
    @Shadow @Final private Font font;
    @Shadow @Final private java.util.List<EditBox.TextFormatter> formatters;
    @Shadow private int displayPos;
    @Shadow private int highlightPos;
    @Shadow private boolean isEditable;
    @Shadow private boolean centered;
    @Shadow private Component hint;
    @Shadow private String suggestion;
    @Unique private long raichi$caretAt;
    @Unique private String raichi$previousValue="";
    @Unique private int raichi$previousCursor=-1;
    @Unique private boolean raichi$previousFocus;
    @Unique private boolean raichi$owns(){
        return ((Object)this).getClass()==EditBox.class&&formatters.isEmpty()
            &&!RaichiClient.CONFIG.vanillaLook&&RaichiClient.CONFIG.premiumGameButtons&&RaichiClient.CONFIG.styleVanillaMenus
            &&MinecraftInterfaceOwnership.mayStyleNativeScreen(Minecraft.getInstance().screen);
    }
    @Unique private StudioFieldLayout.View raichi$view(EditBox box){
        var view=StudioFieldLayout.view(box.getValue(),displayPos,box.getCursorPosition(),box.getInnerWidth(),s->font.width(NativeMenuText.component(s,false)));
        displayPos=view.start();return view;
    }
    @Unique private int raichi$textLeft(EditBox box,StudioFieldLayout.View view){
        int x=box.getX()+(box.isBordered()?4:0);
        if(centered)x+=(box.getInnerWidth()-font.width(NativeMenuText.component(box.getValue().substring(view.start(),view.end()),false)))/2;
        return x;
    }
    @Inject(method="findClickedPositionInText",at=@At("HEAD"),cancellable=true)
    private void raichi$clicked(MouseButtonEvent event,CallbackInfoReturnable<Integer> result){
        if(!raichi$owns())return;
        var box=(EditBox)(Object)this;var view=raichi$view(box);
        result.setReturnValue(StudioFieldLayout.clicked(box.getValue(),view,event.x()-raichi$textLeft(box,view),s->font.width(NativeMenuText.component(s,false))));
    }
    @Inject(method="renderWidget",at=@At("HEAD"),cancellable=true)
    private void raichi$field(GuiGraphics g,int mouseX,int mouseY,float delta,CallbackInfo ci){
        if(!raichi$owns())return;
        var box=(EditBox)(Object)this;int x=box.getX(),y=box.getY(),w=box.getWidth(),h=box.getHeight();
        if(box.isBordered()){
            StudioText.rounded(g,x,y,w,h,4,RaichiClient.CONFIG.highContrast?0xFF050507:StudioTheme.FIELD);
            StudioText.roundedOutline(g,x,y,w,h,4,RaichiClient.CONFIG.highContrast?(box.isFocused()?0xFFFFFFFF:0xFFD0D0D8):box.isFocused()?StudioTheme.ACCENT:StudioTheme.STROKE);
        }
        String text=box.getValue();int cursor=box.getCursorPosition();var view=raichi$view(box);
        int left=raichi$textLeft(box,view),top=y+Math.max(0,(h-9)/2);
        if(!text.equals(raichi$previousValue)||cursor!=raichi$previousCursor||box.isFocused()!=raichi$previousFocus){
            raichi$caretAt=System.nanoTime();raichi$previousValue=text;raichi$previousCursor=cursor;raichi$previousFocus=box.isFocused();
        }
        g.enableScissor(x+(box.isBordered()?3:0),y+1,x+w-(box.isBordered()?3:0),y+h-1);
        try {
            if(cursor!=highlightPos){
                int a=Math.max(view.start(),Math.min(view.end(),Math.min(cursor,highlightPos)));
                int b=Math.max(a,Math.min(view.end(),Math.max(cursor,highlightPos)));
                int ax=left+font.width(NativeMenuText.component(text.substring(view.start(),a),false));
                int bx=left+font.width(NativeMenuText.component(text.substring(view.start(),b),false));
                g.fill(ax,top-1,bx,top+9,0x887F5ACB);
            }
            if(text.isEmpty()&&hint!=null&&!box.isFocused())g.drawString(font,NativeMenuText.component(hint,false),left,top,StudioTheme.FAINT,false);
            else g.drawString(font,NativeMenuText.component(text.substring(view.start(),view.end()),false),left,top,isEditable?StudioTheme.TEXT:StudioTheme.FAINT,false);
            if(cursor==text.length()&&suggestion!=null&&!suggestion.isEmpty()){
                int after=left+font.width(NativeMenuText.component(text.substring(view.start(),view.end()),false));
                g.drawString(font,NativeMenuText.component(suggestion,false),after,top,StudioTheme.FAINT,false);
            }
            if(box.isFocused()&&isEditable&&(System.nanoTime()-raichi$caretAt)/500_000_000L%2==0)g.fill(left+view.caretX(),top-1,left+view.caretX()+1,top+9,StudioTheme.ACCENT);
        }finally{g.disableScissor();}
        ci.cancel();
    }
}
