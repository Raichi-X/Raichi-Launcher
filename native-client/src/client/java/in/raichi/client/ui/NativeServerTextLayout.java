package in.raichi.client.ui;

import java.util.ArrayList;
import net.minecraft.client.gui.Font;
import net.minecraft.network.chat.Style;
import net.minecraft.util.FormattedCharSequence;

/** Respect ordinary left alignment and remeasure padding used to center a server's MOTD. */
public final class NativeServerTextLayout {
    private record Glyph(int index,Style style,int codepoint){ }
    public record Placement(int x,int leadingWidth,int visibleWidth,boolean centered){ }
    private NativeServerTextLayout(){ }
    public static Placement place(Font font,FormattedCharSequence sequence,int left,int width){
        var glyphs=new ArrayList<Glyph>();
        sequence.accept((index,style,codepoint)->{glyphs.add(new Glyph(index,style,codepoint));return true;});
        int start=0,end=glyphs.size();
        while(start<end&&glyphs.get(start).codepoint()==' ')start++;
        while(end>start&&glyphs.get(end-1).codepoint()==' ')end--;
        int visible=font.width(slice(glyphs,start,end));
        // Two or more explicit leading spaces signal server-authored centering.
        // Leave ordinary text, custom glyph layouts and overlong/wrapped text alone.
        if(start<2||start==end||width<=0||visible>=width
            ||glyphs.stream().anyMatch(g->g.style().isObfuscated()||!NativeMenuText.nativeRole(g.style().getFont())))
            return new Placement(left,0,visible,false);
        int leading=font.width(slice(glyphs,0,start));
        return new Placement(left+(width-visible)/2-leading,leading,visible,true);
    }
    private static FormattedCharSequence slice(java.util.List<Glyph> glyphs,int from,int to){
        return sink->{for(int i=from;i<to;i++){var glyph=glyphs.get(i);if(!sink.accept(glyph.index(),glyph.style(),glyph.codepoint()))return false;}return true;};
    }
}
