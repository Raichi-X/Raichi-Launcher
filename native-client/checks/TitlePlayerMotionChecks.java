import in.raichi.client.ui.TitlePlayerMotion;

/** Production title-pose math, including frame-rate independence and reduced motion. */
public final class TitlePlayerMotionChecks {
    private static int checks;
    public static void main(String[] args){
        for(int height:new int[]{48,96,140,240})for(int x:new int[]{-1000,0,100,300,1000})for(int y:new int[]{-1000,0,100,300,1000}){
            var motion=new TitlePlayerMotion();
            for(int frame=0;frame<120;frame++){
                var pose=motion.sample(x,y,100,30,height,frame/60.0,1/60.0,false);
                require(Float.isFinite(pose.headYaw())&&Math.abs(pose.headYaw())<45,"Head yaw is finite and bounded");
                require(Float.isFinite(pose.headPitch())&&Math.abs(pose.headPitch())<=20,"Head pitch is finite and bounded");
                require(Math.abs(pose.bob())<=1.351&&Math.abs(pose.armSway())<=.0181,"Idle motion stays inside its small visual margin");
            }
        }
        var a=new TitlePlayerMotion();var b=new TitlePlayerMotion();
        a.sample(100,30,100,30,100,0,0,false);b.sample(100,30,100,30,100,0,0,false);
        TitlePlayerMotion.Pose pa=null,pb=null;
        for(int i=1;i<=60;i++)pa=a.sample(300,90,100,30,100,i/60.0,1/60.0,false);
        for(int i=1;i<=30;i++)pb=b.sample(300,90,100,30,100,i/30.0,1/30.0,false);
        require(Math.abs(pa.headYaw()-pb.headYaw())<.0001&&Math.abs(pa.headPitch()-pb.headPitch())<.0001,"Pointer easing has the same result at30and60frames per second");
        var reduced=a.sample(0,0,100,30,100,10,1/60.0,true);
        require(reduced.bob()==0&&reduced.armSway()==0,"Reduced motion suppresses idle floating and breathing");
        require(reduced.headYaw()>0&&reduced.headPitch()<0,"Reduced motion keeps immediate cursor attention");
        var idle=new TitlePlayerMotion();
        require(idle.sample(100,30,100,30,100,0,0,false).bob()!=idle.sample(100,30,100,30,100,1,1/60.0,false).bob(),"Idle pose changes with time without pointer movement");
        System.out.println("PASS: "+checks+" title player motion assertions.");
    }
    private static void require(boolean condition,String message){checks++;if(!condition)throw new AssertionError(message);}
}
