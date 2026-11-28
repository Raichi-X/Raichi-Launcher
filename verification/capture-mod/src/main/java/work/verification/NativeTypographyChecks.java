package work.verification;

import in.raichi.client.ui.NativeMenuText;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;
import net.minecraft.ChatFormatting;
import net.minecraft.client.gui.Font;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.network.chat.Style;
import net.minecraft.resources.Identifier;

final class NativeTypographyChecks {
    private record Run(String text,Style style){ }
    private NativeTypographyChecks(){ }
    static void verify(Font font,BiConsumer<Boolean,String> check){
        var bold=new FontDescription.Resource(Identifier.fromNamespaceAndPath("raichi","native_bold"));
        var custom=new FontDescription.Resource(Identifier.withDefaultNamespace("uniform"));
        var sample=Component.literal("Plain ").append(Component.literal("Bold ").withStyle(ChatFormatting.BOLD,ChatFormatting.LIGHT_PURPLE))
            .append(Component.literal("Italic ").withStyle(ChatFormatting.ITALIC,ChatFormatting.AQUA))
            .append(Component.literal("Both ").withStyle(ChatFormatting.BOLD,ChatFormatting.ITALIC,ChatFormatting.UNDERLINE,ChatFormatting.GOLD))
            .append(Component.literal("Strike ").withStyle(ChatFormatting.STRIKETHROUGH))
            .append(Component.literal("Custom ").setStyle(Style.EMPTY.withFont(custom).withBold(true)))
            .append(Component.literal("Magic").withStyle(ChatFormatting.OBFUSCATED,ChatFormatting.BOLD));
        var once=NativeMenuText.component(sample,false);
        var twice=NativeMenuText.component(once,false);
        var runs=runs(once);
        check.accept(runs.equals(runs(twice)),"Repeated native text styling preserves each previously selected bold/body font role");
        check.accept(once.getString().equals(sample.getString()),"Native text styling preserves the original formatted content");
        check.accept(run(runs,"Bold ").style().getFont().equals(bold)&&run(runs,"Bold ").style().getColor().getValue()==0xFF55FF,"A bold colored server run keeps its distinct real bold face and exact color");
        check.accept(run(runs,"Italic ").style().isItalic()&&run(runs,"Both ").style().isItalic()&&run(runs,"Both ").style().getFont().equals(bold),"Italic and bold-italic runs preserve their individual emphasis");
        check.accept(run(runs,"Both ").style().isUnderlined()&&run(runs,"Strike ").style().isStrikethrough(),"Underlined and struck-through server text keeps its original decoration");
        check.accept(run(runs,"Custom ").style().getFont().equals(custom)&&run(runs,"Custom ").style().isBold(),"Custom server/resource-pack font styles bypass native font substitution");
        check.accept(run(runs,"Magic").style().isObfuscated()&&run(runs,"Magic").style().isBold()&&run(runs,"Magic").style().getFont().equals(Style.EMPTY.getFont()),"Obfuscated server text keeps the original vanilla font and style");
        var fitted=NativeMenuText.fit(font,Component.literal("Bold italic long label").withStyle(ChatFormatting.BOLD,ChatFormatting.ITALIC,ChatFormatting.RED),58,false);
        check.accept(font.width(fitted)<=58&&fitted.getString().endsWith("…"),"Native label truncation fits its precise width");
        check.accept(runs(fitted).stream().filter(r->!r.text().equals("…")).allMatch(r->r.style().isItalic()&&r.style().getFont().equals(bold)&&r.style().getColor().getValue()==0xFF5555),"Truncation preserves the visible prefix's original bold, italic and color styling");
        check.accept(NativeMenuText.fit(font,sample,0,false).getString().isEmpty(),"A zero-width native label has no overflow");
    }
    private static List<Run> runs(Component value){var out=new ArrayList<Run>();value.visit((style,text)->{if(!text.isEmpty())out.add(new Run(text,style));return java.util.Optional.empty();},Style.EMPTY);return out;}
    private static Run run(List<Run> runs,String text){return runs.stream().filter(r->r.text().equals(text)).findFirst().orElseThrow();}
}
