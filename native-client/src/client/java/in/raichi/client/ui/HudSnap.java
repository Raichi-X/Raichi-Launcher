package in.raichi.client.ui;

import in.raichi.client.hud.HudGeometry;
import java.util.List;

/** Choose the closest guide, rather than allowing the last widget to win. */
public final class HudSnap {
    public record Result(int x,int y,int guideX,int guideY) { }
    private static final class Axis {
        final int original,viewport,extent;final double threshold;
        int position,guide=-1;double distance=Double.POSITIVE_INFINITY;
        Axis(int original,int viewport,int extent,double threshold){this.original=original;this.position=original;this.viewport=viewport;this.extent=extent;this.threshold=threshold;}
        void candidate(int target,int guide){
            if(target<0||target>Math.max(0,viewport-extent))return;
            double d=Math.abs((double)target-original);
            if(d<=threshold&&d<distance){position=target;this.guide=guide;distance=d;}
        }
        void edges(int start,int size){
            candidate(start,start);candidate(start+size-extent,start+size);
            candidate(start+(size-extent)/2,start+size/2);
            candidate(start+size+8,start+size);candidate(start-extent-8,start);
        }
    }
    public static Result resolve(int x,int y,int width,int height,int viewportWidth,int viewportHeight,double threshold,boolean snapping,boolean grid,List<HudGeometry.Bounds> others){
        var horizontal=new Axis(x,viewportWidth,width,threshold);var vertical=new Axis(y,viewportHeight,height,threshold);
        if(snapping){
            horizontal.candidate((viewportWidth-width)/2,viewportWidth/2);vertical.candidate((viewportHeight-height)/2,viewportHeight/2);
            horizontal.candidate(4,4);horizontal.candidate(viewportWidth-width-4,viewportWidth-4);
            vertical.candidate(4,4);vertical.candidate(viewportHeight-height-4,viewportHeight-4);
            for(var bounds:others){horizontal.edges(bounds.x(),bounds.width());vertical.edges(bounds.y(),bounds.height());}
        }
        int nx=grid&&horizontal.guide<0?Math.round(horizontal.position/4f)*4:horizontal.position;
        int ny=grid&&vertical.guide<0?Math.round(vertical.position/4f)*4:vertical.position;
        return new Result(HudGeometry.clampPosition(nx,viewportWidth,width),HudGeometry.clampPosition(ny,viewportHeight,height),horizontal.guide,vertical.guide);
    }
    private HudSnap() { }
}
