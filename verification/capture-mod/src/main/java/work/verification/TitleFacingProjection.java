package work.verification;

/** Test-only reproduction of the inspected native skin projection, using an actual head front normal. */
public final class TitleFacingProjection {
    public record ScreenRay(double x,double y,double verticalAttention){ }
    private TitleFacingProjection(){ }
    public static ScreenRay project(double headYawRadians,double headPitchRadians,double bodyYawDegrees,double cameraPitchDegrees){
        // Native head front is -Z. ModelPart uses Y then X rotation; GuiSkinRenderer
        // applies -bodyYaw, PictureInPictureRenderer reflects Z, and its orthographic
        // projection preserves screen X and makes +Y point down. Translation/pivot
        // do not change a direction vector. The model-view camera applies X pitch.
        double yaw=headYawRadians-Math.toRadians(bodyYawDegrees),camera=Math.toRadians(cameraPitchDegrees);
        double x=-Math.sin(yaw)*Math.cos(headPitchRadians),z=Math.cos(yaw)*Math.cos(headPitchRadians);
        double y=Math.cos(camera)*Math.sin(headPitchRadians)-Math.sin(camera)*z;
        double neutralY=-Math.sin(camera)*Math.cos(yaw);
        return new ScreenRay(x,y,y-neutralY);
    }
}
