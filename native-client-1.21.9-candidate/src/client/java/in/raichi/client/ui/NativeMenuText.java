package in.raichi.client.ui;

import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.resources.ResourceLocation;

/** Nine-pixel roles preserve the spacing of Minecraft's native lists and forms. */
public final class NativeMenuText {
    private static final FontDescription BODY=new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi","native_body"));
    private static final FontDescription BOLD=new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi","native_bold"));
    private static final FontDescription DEFAULT=new FontDescription.Resource(ResourceLocation.withDefaultNamespace("default"));
    private NativeMenuText(){ }
    public static Component component(Component text,boolean bold){
        var result=Component.empty();
        text.visit((style,value)->{
            var font=style.getFont();
            var styled=(font.equals(DEFAULT)||font.equals(BODY)||font.equals(BOLD))&&!style.isObfuscated()
                ?style.withFont(bold||style.isBold()||font.equals(BOLD)?BOLD:BODY).withBold(false):style;
            result.append(Component.literal(value).setStyle(styled));
            return java.util.Optional.empty();
        },net.minecraft.network.chat.Style.EMPTY);
        return result;
    }
    public static Component component(String text,boolean bold){return component(Component.literal(text),bold);}
    /** Measure native controls in their own role; Studio's larger labels never enter this path. */
    public static Component fit(net.minecraft.client.gui.Font font,Component text,int width,boolean bold){
        Component styled=component(text,bold);
        if(font.width(styled)<=width)return styled;
        var ellipsis=component("…",bold);
        if(font.width(ellipsis)>width)return Component.empty();
        var fitted=font.substrByWidth(styled,Math.max(0,width-font.width(ellipsis)));
        var result=Component.empty();
        fitted.visit((style,value)->{result.append(Component.literal(value).setStyle(style));return java.util.Optional.empty();},net.minecraft.network.chat.Style.EMPTY);
        return result.append(ellipsis);
    }
    public static boolean mayStyle(Component text){return text.getStyle().getFont().equals(DEFAULT)&&!text.getStyle().isObfuscated();}
    public static net.minecraft.util.FormattedCharSequence sequence(net.minecraft.util.FormattedCharSequence text){
        return sink->text.accept((index,style,codepoint)->sink.accept(index,
            (style.getFont().equals(DEFAULT)||style.getFont().equals(BODY)||style.getFont().equals(BOLD))&&!style.isObfuscated()
                ?style.withFont(style.isBold()||style.getFont().equals(BOLD)?BOLD:BODY).withBold(false):style,codepoint));
    }
    public static boolean nativeRole(net.minecraft.network.chat.FontDescription font){return font.equals(BODY)||font.equals(BOLD);}
}
