package in.raichi.client.visual;
/** Vanilla celestial-angle and clear/rain/thunder skylight curves; no world mutation. */
public final class DaylightCurve {
 private DaylightCurve() { }
 public static double angle(int ticks){double phase=Math.floorMod(ticks,24000)/24000.0-.25;phase-=Math.floor(phase);double smooth=(1-Math.cos(phase*Math.PI))/2;return (phase*2+smooth)/3;}
 public static float factor(int ticks,float rain,float thunder){double daylight=1-Math.clamp(1-(Math.cos(angle(ticks)*Math.PI*2)*2+.2),0,1);daylight*=1-Math.clamp(rain,0,1)*5/16.0;daylight*=1-Math.clamp(thunder,0,1)*5/16.0;return (float)(daylight*.8+.2);}
}
