package in.raichi.client.visual;
/** Saved per-event sound preferences. Identity remains the original sound ID. */
public final class SoundRule {
    public double volume=1,pitch=1;
    public boolean muted;
    public void normalize(){volume=Double.isFinite(volume)?Math.clamp(volume,0,2):1;pitch=Double.isFinite(pitch)?Math.clamp(pitch,.5,2):1;}
}
