package in.raichi.client.tools;

/** Deterministic, bounded reconnect scheduling; it performs no network or Minecraft calls. */
public final class RecoverySchedule {
    public enum State { IDLE, WAITING, CONNECTING, STOPPED, EXHAUSTED }
    public record Settings(double initialSeconds,double incrementSeconds,double maximumSeconds,int maxAttempts) {
        public Settings {
            initialSeconds=Double.isFinite(initialSeconds)?Math.clamp(initialSeconds,1,60):3;
            incrementSeconds=Double.isFinite(incrementSeconds)?Math.clamp(incrementSeconds,0,30):2;
            maximumSeconds=Double.isFinite(maximumSeconds)?Math.clamp(maximumSeconds,1,120):30;
            maximumSeconds=Math.max(initialSeconds,maximumSeconds);
            maxAttempts=Math.clamp(maxAttempts,1,20);
        }
        long delay(int completedAttempts){return Math.round(Math.min(maximumSeconds,initialSeconds+incrementSeconds*completedAttempts)*1000);}
    }
    private State state=State.IDLE;
    private Settings settings=new Settings(3,2,30,5);
    private int attempts;
    private long nextAt;
    public State state(){return state;}
    public int attempts(){return attempts;}
    public int limit(){return settings.maxAttempts();}
    public boolean active(){return state==State.WAITING||state==State.CONNECTING;}
    private void waitFrom(long now){long delay=settings.delay(attempts);nextAt=now>Long.MAX_VALUE-delay?Long.MAX_VALUE:now+delay;state=State.WAITING;}
    public void arm(long now,Settings selected){settings=java.util.Objects.requireNonNull(selected);attempts=0;waitFrom(now);}
    public void failed(long now){if(state!=State.CONNECTING)return;if(attempts>=settings.maxAttempts()){state=State.EXHAUSTED;return;}waitFrom(now);}
    public boolean claim(long now){if(state!=State.WAITING||now<nextAt||attempts>=settings.maxAttempts())return false;attempts++;state=State.CONNECTING;return true;}
    public void requestNow(long now){if(state==State.WAITING)nextAt=now;}
    public long remainingSeconds(long now){if(state!=State.WAITING||now>=nextAt)return 0;long delta;try{delta=Math.subtractExact(nextAt,now);}catch(ArithmeticException ignored){delta=Long.MAX_VALUE;}return delta/1000+(delta%1000==0?0:1);}
    public void stop(){if(state!=State.IDLE)state=State.STOPPED;}
    public void success(){state=State.IDLE;attempts=0;nextAt=0;}
}
