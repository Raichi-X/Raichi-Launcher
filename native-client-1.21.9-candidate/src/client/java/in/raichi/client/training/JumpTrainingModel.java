package in.raichi.client.training;

import java.util.ArrayDeque;
import java.util.List;

/** Own-player observations, measured in client ticks. Never changes input or motion. */
public final class JumpTrainingModel {
    public enum Timing { EARLY, ON_TICK, LATE, NO_JUMP }
    public record Hit(long tick, Integer errorTicks, boolean falling, Timing timing) { }
    public record Point(long tick, double height) { }
    public record Stats(int hits,int paired,int early,int onTick,int late,int missed,int falling,int streak,int best,double meanAbsoluteError) { }
    private final ArrayDeque<Hit> history=new ArrayDeque<>();
    private final ArrayDeque<Point> trace=new ArrayDeque<>();
    private Object context;
    private long tick,lastJump=Long.MIN_VALUE,pending=Long.MIN_VALUE;
    private boolean running,jumpDown,pendingFalling;
    private int hits,paired,early,onTick,late,missed,falling,streak,best;
    private long absoluteError;
    private Hit feedback;
    private long feedbackTick;
    public void start(Object nextContext){if(nextContext==null)return;changeContext(nextContext);running=true;}
    public void pause(){finishPending();running=false;jumpDown=false;lastJump=Long.MIN_VALUE;}
    public void clear(){history.clear();trace.clear();tick=0;lastJump=pending=Long.MIN_VALUE;hits=paired=early=onTick=late=missed=falling=streak=best=0;absoluteError=0;feedback=null;jumpDown=false;}
    public void changeContext(Object next){if(context!=next){pause();context=next;trace.clear();feedback=null;}}
    public boolean running(){return running;}
    public Object context(){return context;}
    public long tick(){return tick;}
    public void sample(Object nextContext,boolean usable,boolean pressed,double height,int window){
        changeContext(nextContext);
        if(!running||!usable){jumpDown=pressed;lastJump=Long.MIN_VALUE;finishPending();return;}
        if(tick==Long.MAX_VALUE){pause();clear();return;}tick++;
        int bounded=window(window);
        if(pending!=Long.MIN_VALUE&&tick-pending>bounded)finishPending();
        if(pressed&&!jumpDown){
            lastJump=tick;
            if(pending!=Long.MIN_VALUE&&tick-pending<=bounded){complete(pending,(int)(tick-pending),pendingFalling);pending=Long.MIN_VALUE;lastJump=Long.MIN_VALUE;}
        }
        jumpDown=pressed;
        trace.addLast(new Point(tick,Double.isFinite(height)&&height>=0&&height<=8?height:Double.NaN));
        while(trace.size()>120)trace.removeFirst();
    }
    public void hit(boolean fallingNow,int window){
        if(!running||context==null)return;
        finishPending();hits=Math.min(1_000_000,hits+1);if(fallingNow)falling=Math.min(1_000_000,falling+1);
        if(lastJump!=Long.MIN_VALUE&&tick-lastJump>=0&&tick-lastJump<=window(window)){
            complete(tick,(int)(lastJump-tick),fallingNow);lastJump=Long.MIN_VALUE;
        }else{pending=tick;pendingFalling=fallingNow;}
    }
    private void finishPending(){if(pending!=Long.MIN_VALUE){complete(pending,null,pendingFalling);pending=Long.MIN_VALUE;}}
    private void complete(long at,Integer error,boolean wasFalling){
        Timing timing=error==null?Timing.NO_JUMP:error<0?Timing.EARLY:error>0?Timing.LATE:Timing.ON_TICK;
        var hit=new Hit(at,error,wasFalling,timing);history.addLast(hit);while(history.size()>32)history.removeFirst();
        feedback=hit;feedbackTick=tick;
        if(error==null){missed=Math.min(1_000_000,missed+1);streak=0;return;}
        paired=Math.min(1_000_000,paired+1);absoluteError=Math.min(20_000_000L,absoluteError+Math.abs(error));
        switch(timing){case EARLY->early=Math.min(1_000_000,early+1);case LATE->late=Math.min(1_000_000,late+1);case ON_TICK->{onTick=Math.min(1_000_000,onTick+1);streak=Math.min(1_000_000,streak+1);best=Math.max(best,streak);}default->{}}
        if(timing!=Timing.ON_TICK)streak=0;
    }
    public Hit feedback(int durationTicks){return feedback!=null&&tick-feedbackTick<=Math.max(1,Math.min(200,durationTicks))?feedback:null;}
    public List<Hit> history(){return List.copyOf(history);}
    public List<Point> trace(){return List.copyOf(trace);}
    public Stats stats(){return new Stats(hits,paired,early,onTick,late,missed,falling,streak,best,paired==0?Double.NaN:(double)absoluteError/paired);}
    private static int window(int value){return Math.max(1,Math.min(20,value));}
}
