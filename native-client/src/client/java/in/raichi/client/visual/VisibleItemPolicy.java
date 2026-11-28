package in.raichi.client.visual;

/** Honest first-observed age and bounded local marker effects; no server lifetime claim. */
public final class VisibleItemPolicy {
    public record Age(long seenTicks,long estimatedRemainingTicks) { }
    private int first,last;private boolean initialized;
    public Age observe(int tick,int assumedSeconds){
        if(!initialized||tick<last){first=tick;initialized=true;}last=tick;
        long seen=Math.max(0,(long)tick-first),lifetime=Math.max(30,Math.min(1200,assumedSeconds))*20L;
        return new Age(seen,Math.max(0,lifetime-seen));
    }
    public static double fade(double distance,double limit,double start){
        if(!Double.isFinite(distance)||!Double.isFinite(limit)||distance<0||limit<=0||distance>=limit)return 0;
        double at=Double.isFinite(start)?Math.max(0,Math.min(limit,start)):limit;
        return distance<=at||at==limit?1:Math.max(0,Math.min(1,(limit-distance)/(limit-at)));
    }
    public static double pulse(Age age,int warningSeconds,int baseTicks,boolean dynamic,int minimumTicks,boolean reduced){
        long warning=Math.max(1,Math.min(120,warningSeconds))*20L;
        if(reduced||age.estimatedRemainingTicks()>warning)return 1;
        int base=Math.max(4,Math.min(100,baseTicks)),minimum=Math.max(4,Math.min(base,minimumTicks));
        double period=dynamic?Math.max(minimum,base*Math.max(0,(double)age.estimatedRemainingTicks()/warning)):base;
        return .45+.55*(.5+.5*Math.cos(age.seenTicks()*Math.PI*2/period));
    }
    public static String duration(long ticks){long seconds=Math.max(0,ticks)/20;return String.format(java.util.Locale.ROOT,"%d:%02d",seconds/60,seconds%60);}
}
