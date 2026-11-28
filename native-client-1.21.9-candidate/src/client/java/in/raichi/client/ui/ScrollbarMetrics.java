package in.raichi.client.ui;

/** Shared bounded thumb geometry; usable at small and large GUI scales. */
public record ScrollbarMetrics(int trackTop,int trackBottom,int thumbTop,int thumbHeight) {
    public static ScrollbarMetrics of(int top,int bottom,int scroll,int max,int visible,int total) {
        int track=Math.max(1,bottom-top);
        int thumb=Math.min(track,Math.max(Math.min(18,track),(int)Math.round(track*Math.min(1,visible/(double)Math.max(1,total)))));
        int y=top+(int)Math.round((track-thumb)*Math.max(0,Math.min(max,scroll))/(double)Math.max(1,max));
        return new ScrollbarMetrics(top,bottom,y,thumb);
    }
    public int scrollAt(double y,int max) {
        double t=(y-trackTop-thumbHeight/2.0)/Math.max(1,trackBottom-trackTop-thumbHeight);
        return (int)Math.round(Math.max(0,Math.min(1,t))*Math.max(0,max));
    }
}
