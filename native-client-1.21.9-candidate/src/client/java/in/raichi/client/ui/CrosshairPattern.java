package in.raichi.client.ui;

import java.util.ArrayList;
import java.util.List;

/** A bounded pixel pattern. Rendering compiles rows into spans once, outside the frame loop. */
public final class CrosshairPattern {
    public static final int SIDE = 25;
    public static final int CELLS = SIDE * SIDE;
    public static final int MAX_SIDE = 64;
    public record Span(int x, int y, int length) { }
    private CrosshairPattern() { }

    public static String empty() { return ".".repeat(CELLS); }
    public static String empty(int side) { return ".".repeat(Math.clamp(side,1,MAX_SIDE)*Math.clamp(side,1,MAX_SIDE)); }
    public static int side(String cells){
        if(cells==null)return 0;int side=(int)Math.sqrt(cells.length());
        return side>=1&&side<=MAX_SIDE&&side*side==cells.length()?side:0;
    }
    public static String initial() {
        char[] cells = empty().toCharArray();
        int mid = SIDE / 2;
        for (int n = 3; n <= 6; n++) {
            cells[mid * SIDE + mid - n] = cells[mid * SIDE + mid + n] = '#';
            cells[(mid - n) * SIDE + mid] = cells[(mid + n) * SIDE + mid] = '#';
        }
        return new String(cells);
    }
    public static boolean valid(String cells) {
        if (side(cells)==0) return false;
        for (int i = 0; i < cells.length(); i++) if (cells.charAt(i) != '.' && cells.charAt(i) != '#') return false;
        return true;
    }
    public static String normalized(String cells) { return valid(cells) ? cells : initial(); }
    /** Rasterize an editable starting shape; outside pixels are clipped to this grid. */
    public static String fromShape(String style,int size,int thickness,int gap,boolean dot){
        char[] cells=empty().toCharArray();int mid=SIDE/2,low=thickness/2,high=thickness-low;
        if(style.equals("VANILLA")){style="CROSS";size=4;gap=3;thickness=1;low=0;high=1;}
        if(style.equals("TINY"))size=Math.max(2,size/2);
        for(int y=0;y<SIDE;y++)for(int x=0;x<SIDE;x++){
            int dx=x-mid,dy=y-mid;boolean on;
            if(style.equals("DOT"))on=dx*dx+dy*dy<=Math.pow(thickness+.5,2);
            else if(style.equals("RING")){
                double radius=Math.max(3,size),distance=Math.hypot(dx,dy);on=distance<=radius&&distance>=Math.max(0,radius-thickness);
            }else if(style.equals("CHEVRON"))on=dy>=0&&dy<=size&&Math.abs(Math.abs(dx)-(size-dy))<thickness;
            else on=dy>=-low&&dy<high&&(dx>=-gap-size&&dx<-gap||dx>=gap&&dx<gap+size)
                ||dx>=-low&&dx<high&&(dy>=-gap-size&&dy<-gap||dy>=gap&&dy<gap+size);
            if(dot&&dx*dx+dy*dy<=2)on=true;
            if(on)cells[y*SIDE+x]='#';
        }return new String(cells);
    }
    public static boolean filled(String cells, int x, int y) {
        int side=side(cells);return x >= 0 && y >= 0 && x < side && y < side && cells.charAt(y * side + x) == '#';
    }
    public static String paint(String cells, int x, int y, boolean add, boolean mirrorX, boolean mirrorY) {
        cells=normalized(cells);int side=side(cells);
        if (x < 0 || y < 0 || x >= side || y >= side) return cells;
        char[] result = cells.toCharArray();
        int[] xs = mirrorX ? new int[]{x, side - 1 - x} : new int[]{x};
        int[] ys = mirrorY ? new int[]{y, side - 1 - y} : new int[]{y};
        for (int px : xs) for (int py : ys) result[py * side + px] = add ? '#' : '.';
        return new String(result);
    }
    public static List<Span> spans(String cells) {
        cells = normalized(cells);
        List<Span> spans = new ArrayList<>();
        int side=side(cells);
        for (int y = 0; y < side; y++) {
            int start = -1;
            for (int x = 0; x <= side; x++) {
                boolean on = x < side && filled(cells, x, y);
                if (on && start < 0) start = x;
                if (!on && start >= 0) { spans.add(new Span(start, y, x - start)); start = -1; }
            }
        }
        return List.copyOf(spans);
    }
    public static String resize(String cells,int requested,boolean stretch){
        cells=normalized(cells);int old=side(cells),next=Math.clamp(requested,1,MAX_SIDE);
        char[] result=empty(next).toCharArray();
        for(int y=0;y<next;y++)for(int x=0;x<next;x++){
            int ox=stretch?(int)Math.round(x*(old-1.0)/Math.max(1,next-1)):x+(old-next)/2;
            int oy=stretch?(int)Math.round(y*(old-1.0)/Math.max(1,next-1)):y+(old-next)/2;
            if(filled(cells,ox,oy))result[y*next+x]='#';
        }return new String(result);
    }
}
