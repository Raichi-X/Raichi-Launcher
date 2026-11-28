package in.raichi.client.ui;

/** Frame-rate independent cursor attention and a quiet idle pose for the title player. */
public final class TitlePlayerMotion {
    public record Pose(float headYaw,float headPitch,float bodyYaw,float bob,float armSway){ }
    private float yaw,pitch;
    private boolean initialized;
    public Pose sample(double mouseX,double mouseY,double centerX,double eyeY,double height,double seconds,double delta,boolean reducedMotion){
        double scale=Math.max(32,height*.85);
        // The native GUI skin renderer mirrors its Y rotation. Screen-right
        // therefore needs a positive attention yaw before that renderer transform.
        float targetYaw=(float)Math.clamp(Math.toDegrees(Math.atan((mouseX-centerX)/scale)),-38,38);
        float targetPitch=(float)Math.clamp(Math.toDegrees(Math.atan((mouseY-eyeY)/scale)),-20,20);
        double blend=reducedMotion||!initialized?1:1-Math.exp(-Math.clamp(delta,0,.1)*12);
        yaw+=(targetYaw-yaw)*blend;pitch+=(targetPitch-pitch)*blend;initialized=true;
        float body=8+yaw*.17f;
        return new Pose(yaw-body,pitch,body,reducedMotion?0:(float)Math.sin(seconds*1.5)*1.35f,
            reducedMotion?0:(float)Math.sin(seconds*1.8)*.018f);
    }
}
