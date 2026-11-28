package in.raichi.client.visual;
/** Player-authored settings for one native particle. Other providers are untouched. */
public final class ParticleRule {
 public boolean enabled=false,hidden=false,tint=false;
 public int argb=0xFFB19CFF,multiplier=1;
 public double scale=1,opacity=1;
 public void normalize(){scale=Double.isFinite(scale)?Math.clamp(scale,.25,3):1;opacity=Double.isFinite(opacity)?Math.clamp(opacity,0,1):1;multiplier=Math.clamp(multiplier,1,4);}
}
