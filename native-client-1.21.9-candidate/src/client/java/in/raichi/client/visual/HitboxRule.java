package in.raichi.client.visual;
/** Saved presentation only. The actual collision/interaction box is never changed. */
public final class HitboxRule {
    public boolean visible=true,lookVector=true,overrideColor=true,targetColor=true,damageColor=true,onlyTarget=false;
    public int color=0xFFE3D9FF,targetArgb=0xFF85E6C3,damageArgb=0xFFFF8296;
    public double lineWidth=1;
    public void normalize(){lineWidth=Double.isFinite(lineWidth)?Math.clamp(lineWidth,.5,4):1;}
}
