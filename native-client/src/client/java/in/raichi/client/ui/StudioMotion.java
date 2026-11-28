package in.raichi.client.ui;

/** Fast page transitions keep the surrounding Studio frame and backdrop steady. */
public final class StudioMotion {
    private StudioMotion() { }
    public static final long HOVER_NANOS=140_000_000L, FOCUS_NANOS=140_000_000L;
    public static final long SELECTION_NANOS=230_000_000L, TOGGLE_NANOS=210_000_000L;
    public static final long PAGE_NANOS=230_000_000L, OPEN_NANOS=290_000_000L, CLOSE_NANOS=190_000_000L;

    public record Frame(double backdropOpacity, double frameOpacity, double contentOpacity,
                        double panelScale, double contentShift) { }

    public static Frame frame(boolean switching, long openedFor, long closingFor, boolean instant) {
        if (instant) return new Frame(1, 1, 1, 1, 0);
        double progress = progress(openedFor, switching ? PAGE_NANOS : OPEN_NANOS);
        double opened = 1 - Math.pow(1 - progress, 3);
        double close = closingFor < 0 ? 1 : 1 - Math.pow(progress(closingFor, CLOSE_NANOS), 2);
        double frame = (switching ? 1 : opened) * close;
        return new Frame(frame, frame, opened * close,
            switching ? 1 : .972 + .028 * frame, 12 * (1 - opened));
    }

    /** Short press response without moving the control or changing its hit area. */
    public static double pressResponse(long now,long pressedAt,boolean instant){
        if(instant||pressedAt<=0||now<pressedAt)return 0;
        double t=progress(now-pressedAt,120_000_000L);return Math.pow(1-t,3);
    }

    /** Retarget from the current value, so a quick second click never snaps backwards. */
    public static final class Tween {
        private double start, target;
        private long startedAt, duration;

        public Tween() { }
        public Tween(double initial) { jump(initial); }

        public void jump(double next) {
            start=target=Double.isFinite(next)?next:0;
            duration=0;
        }

        public double sample(double next,long now,long durationNanos,boolean instant) {
            next=Double.isFinite(next)?next:0;
            if(instant||durationNanos<=0){jump(next);return target;}
            double current=value(now);
            if(Double.compare(next,target)!=0){
                start=current;target=next;startedAt=now;duration=durationNanos;
            }
            return current;
        }

        private double value(long now) {
            if(duration<=0)return target;
            double t=progress(now-startedAt,duration);
            double eased=1-Math.pow(1-t,3);
            return start+(target-start)*eased;
        }
    }

    private static double progress(long elapsed, long duration) {
        return Math.max(0, Math.min(1, elapsed / (double) duration));
    }
}
