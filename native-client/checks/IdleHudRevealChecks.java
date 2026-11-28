import in.raichi.client.tools.IdleHudReveal;
import java.util.*;
import java.nio.file.*;

public final class IdleHudRevealChecks {
    private static int assertions;private static void check(boolean value,String message){assertions++;if(!value)throw new AssertionError(message);}
    private static final class Probe implements IdleHudReveal.Scope{
        final List<String> events=new ArrayList<>();int clipDepth=2,poseDepth=3,calls;boolean throwPush;
        public void clip(int top,int bottom,boolean hidden){events.add(hidden?"empty clip":"clip");clipDepth++;}
        public void push(){events.add("push");if(throwPush)throw new IllegalStateException("push");poseDepth++;}
        public void translate(double y){events.add("translate");}
        public void pop(){events.add("pop");poseDepth--;}
        public void unclip(){events.add("unclip");clipDepth--;}
        void original(){calls++;events.add("original");}
    }
    public static void main(String[] args)throws Exception{
        for(int height:new int[]{0,40,240,540,900})for(int top:new int[]{-100,0,30,500,1000})for(int bottom:new int[]{-50,0,40,540,1200})for(double visible:new double[]{Double.NaN,Double.POSITIVE_INFINITY,-1,0,.25,.5,.99,1,2}){
            var plan=IdleHudReveal.plan(visible,top,bottom,height);check(plan.top()>=0&&plan.bottom()>=plan.top()&&plan.bottom()<=height,"Every reveal is clamped to the native viewport");check(Double.isFinite(plan.translation())&&plan.translation()>=0&&plan.translation()<=plan.bottom()-plan.top(),"Slide motion stays inside its own native band");
            var probe=new Probe();IdleHudReveal.render(probe,plan,probe::original);check(probe.calls==1&&probe.clipDepth==2&&probe.poseDepth==3,"Original callbacks execute exactly once and preserve outer scopes");
            if(plan.modified()){check(probe.events.getFirst().contains("clip")&&probe.events.getLast().equals("unclip"),"Clipping brackets every temporary pose change");if(plan.hidden())check(!probe.events.contains("translate")&&probe.events.getFirst().equals("empty clip"),"A fully hidden group still runs its original callbacks under an empty clip");}
            else check(probe.events.equals(List.of("original")),"Visible or invalid-geometry groups stay completely native");
        }
        var plan=IdleHudReveal.plan(.5,500,530,540);check(plan.translation()==15&&!plan.hidden(),"Half visibility reveals half of the original native band");
        var failure=new Probe();try{IdleHudReveal.render(failure,plan,()->{failure.original();throw new IllegalArgumentException("native failure");});throw new AssertionError("Failure swallowed");}catch(IllegalArgumentException expected){check(failure.calls==1&&failure.clipDepth==2&&failure.poseDepth==3,"A failing native callback propagates after pose and scissor restoration");}
        var pushFailure=new Probe();pushFailure.throwPush=true;try{IdleHudReveal.render(pushFailure,plan,pushFailure::original);throw new AssertionError("Push failure swallowed");}catch(IllegalStateException expected){check(pushFailure.calls==0&&pushFailure.clipDepth==2&&pushFailure.poseDepth==3,"A failed pose push still restores the outer scissor scope");}
        String report="{\"result\":\"PASS\",\"assertions\":"+assertions+",\"scope\":\"Pure native HUD reveal geometry, original-callback cardinality and nested pose/scissor restoration including failure paths. No Minecraft, rendering or player data.\"}";if(args.length>0)Files.writeString(Path.of(args[0]),report);System.out.println(report);
    }
}
