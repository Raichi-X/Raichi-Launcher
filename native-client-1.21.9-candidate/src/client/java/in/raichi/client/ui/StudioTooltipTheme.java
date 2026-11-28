package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.util.FormattedCharSequence;

/** Compact, readable tooltips without changing item data, component colors or images. */
public final class StudioTooltipTheme {
    private static final FontDescription DEFAULT=new FontDescription.Resource(ResourceLocation.withDefaultNamespace("default"));
    private static final FontDescription BODY=new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi","clean_tooltip"));
    private static final FontDescription MEDIUM=new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi","clean_tooltip_bold"));
    private StudioTooltipTheme(){ }
    public static boolean enabled(){return !RaichiClient.CONFIG.vanillaLook&&RaichiClient.CONFIG.premiumGameButtons&&RaichiClient.CONFIG.styleVanillaMenus;}
    public static FormattedCharSequence sequence(FormattedCharSequence text){
        return sink->text.accept((index,style,codepoint)->sink.accept(index,
            enabled()&&style.getFont().equals(DEFAULT)&&!style.isObfuscated()
                ?style.withFont(style.isBold()?MEDIUM:BODY).withBold(false):style,codepoint));
    }
    public static void background(GuiGraphics g,int x,int y,int width,int height){
        int padding=4,left=x-padding,top=y-padding,w=width+padding*2,h=height+padding*2;
        if(!RaichiClient.CONFIG.hudEffectsPerformanceMode)StudioText.shadow(g,left,top+1,w,h,7,0x68000000);
        StudioText.rounded(g,left,top,w,h,5,RaichiClient.CONFIG.highContrast?0xFF101218:0xF3181C24);
        StudioText.roundedOutline(g,left,top,w,h,5,RaichiClient.CONFIG.highContrast?0xFFD7DBE4:0xB15D6575);
        g.enableScissor(left,top,left+w,top+3);
        try{StudioText.roundedOutline(g,left,top,w,h,5,0x3CD8DEEA);}finally{g.disableScissor();}
    }
}
