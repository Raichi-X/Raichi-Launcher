package in.raichi.client.ui;

/** Frame-rate independent easing. No timers, allocations or background threads. */
public final class SmoothValue {
    private double value, target;
    public double value() { return value; }
    public double target() { return target; }
    public void target(double next) { target=Double.isFinite(next)?next:0; }
    public void jump(double next) { target(next); value=target; }
    public void clamp(double min,double max) {
        target=Math.max(min,Math.min(max,target)); value=Math.max(min,Math.min(max,value));
    }
    public double advance(double seconds,boolean reducedMotion) {
        if(reducedMotion) return value=target;
        double dt=Math.max(0,Math.min(.1,seconds));
        value+=(target-value)*(1-Math.exp(-18*dt));
        if(Math.abs(value-target)<.03)value=target;
        return value;
    }
}
