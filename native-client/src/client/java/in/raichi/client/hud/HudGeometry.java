package in.raichi.client.hud;

import in.raichi.client.config.ClientConfig.HudPlacement;
import java.util.Locale;
import java.util.Set;

/** One coordinate convention for painting, editor hit areas and persisted anchors. */
public final class HudGeometry {
    public record Bounds(int x,int y,int width,int height) { }
    private static final Set<String> ANCHORS=Set.of("TOP_LEFT","TOP_CENTER","TOP_RIGHT","MIDDLE_LEFT","MIDDLE_CENTER","MIDDLE_RIGHT","BOTTOM_LEFT","BOTTOM_CENTER","BOTTOM_RIGHT");
    private HudGeometry() { }
    public static String anchor(String value){
        String clean=value==null?"TOP_LEFT":value.trim().toUpperCase(Locale.ROOT);
        return ANCHORS.contains(clean)?clean:"TOP_LEFT";
    }
    public static int clampPosition(int position,int viewport,int extent){return Math.clamp(position,0,Math.max(0,viewport-extent));}
    public static int x(HudPlacement p,int viewport,int extent){
        String a=anchor(p.anchor);
        long origin=a.endsWith("RIGHT")?(long)viewport-extent-p.x:a.endsWith("CENTER")?(long)(viewport-extent)/2+p.x:p.x;
        return (int)Math.clamp(origin,0L,(long)Math.max(0,viewport-extent));
    }
    public static int y(HudPlacement p,int viewport,int extent){
        String a=anchor(p.anchor);
        long origin=a.startsWith("BOTTOM")?(long)viewport-extent-p.y:a.startsWith("MIDDLE")?(long)(viewport-extent)/2+p.y:p.y;
        return (int)Math.clamp(origin,0L,(long)Math.max(0,viewport-extent));
    }
    public static int extent(int raw,double scale){return Math.max(1,(int)Math.ceil(raw*scale));}
    public static Bounds bounds(HudPlacement p,int viewportWidth,int viewportHeight,int width,int height){
        return new Bounds(x(p,viewportWidth,width),y(p,viewportHeight,height),width,height);
    }
    public static void setPosition(HudPlacement p,int x,int y,int viewportWidth,int viewportHeight,int width,int height){
        x=clampPosition(x,viewportWidth,width);y=clampPosition(y,viewportHeight,height);
        String a=anchor(p.anchor);p.anchor=a;
        p.x=a.endsWith("RIGHT")?viewportWidth-width-x:a.endsWith("CENTER")?x-(viewportWidth-width)/2:x;
        p.y=a.startsWith("BOTTOM")?viewportHeight-height-y:a.startsWith("MIDDLE")?y-(viewportHeight-height)/2:y;
    }
    /** Oversized cards remain editable without discarding their requested scale. */
    public static double fitScale(double requested,int rawWidth,int rawHeight,int viewportWidth,int viewportHeight){
        double safe=Double.isFinite(requested)&&requested>0?requested:1;
        double fitted=Math.max(.001,Math.min(safe,Math.min(Math.max(1,viewportWidth)/(double)Math.max(1,rawWidth),Math.max(1,viewportHeight)/(double)Math.max(1,rawHeight))));
        // The pose uses float scale. Round it once here so measured integer bounds
        // cannot differ by a pixel between double and float multiplication.
        float poseScale=(float)fitted;return poseScale>fitted?Math.nextDown(poseScale):poseScale;
    }
}
