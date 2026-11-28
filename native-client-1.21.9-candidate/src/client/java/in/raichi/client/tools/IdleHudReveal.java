package in.raichi.client.tools;

/** Bounded vertical reveal; native pixels and item models are not recolored or replaced. */
public final class IdleHudReveal {
    public record Plan(boolean modified,boolean hidden,int top,int bottom,double translation){ }
    public interface Scope {void clip(int top,int bottom,boolean hidden);void push();void translate(double y);void pop();void unclip();}
    private IdleHudReveal(){ }
    public static Plan plan(double visible,int top,int bottom,int viewportHeight){
        if(!Double.isFinite(visible)||visible>=1||viewportHeight<=0)return new Plan(false,false,0,0,0);
        top=Math.max(0,Math.min(viewportHeight,top));bottom=Math.max(top,Math.min(viewportHeight,bottom));
        if(bottom<=top)return new Plan(false,false,0,0,0);
        visible=Math.clamp(visible,0,1);return new Plan(true,visible<=0,top,bottom,(1-visible)*(bottom-top));
    }
    /** The original runs once, and nested display state restores even when a callback throws. */
    public static void render(Scope scope,Plan plan,Runnable original){
        if(!plan.modified){original.run();return;}
        scope.clip(plan.top,plan.bottom,plan.hidden);
        try{scope.push();try{if(!plan.hidden)scope.translate(plan.translation);original.run();}finally{scope.pop();}}
        finally{scope.unclip();}
    }
}
