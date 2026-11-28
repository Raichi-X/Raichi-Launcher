package in.raichi.client.performance;
import java.util.ArrayDeque;
import java.util.Arrays;

/** Samples rendered frames, including stalls; caches expensive percentile calculations. */
public final class PerformanceMonitor {
    private final ArrayDeque<Double> frames = new ArrayDeque<>();
    private long last, computedAt;
    private long hudSamples,hudNanos,hudMaxNanos;
    public void recordHudNanos(long elapsed) { if(elapsed<0)return;hudSamples++;hudNanos+=elapsed;hudMaxNanos=Math.max(hudMaxNanos,elapsed); }
    public double hudAverageMicros() {return hudSamples==0?0:hudNanos/(double)hudSamples/1000;}
    public double hudMaximumMicros() {return hudMaxNanos/1000.0;}
    private record Stats(double average, double slowest, double p95, int stutters) { }
    private Stats stats = new Stats(0,0,0,0);
    public void frame() {
        long now = System.nanoTime();
        if (last != 0) recordFrameMillis((now - last) / 1_000_000.0);
        last = now;
    }
    public void pause() { last = 0; }
    public void recordFrameMillis(double ms) {
        if (!Double.isFinite(ms) || ms <= 0 || ms > 10_000) return;
        frames.addLast(ms);
        while (frames.size() > 600) frames.removeFirst();
    }
    private Stats stats() {
        long now = System.nanoTime();
        if (computedAt == 0 || now - computedAt >= 250_000_000L) {
            computedAt = now;
            double[] sorted = frames.stream().mapToDouble(Double::doubleValue).sorted().toArray();
            if (sorted.length == 0) return stats = new Stats(0,0,0,0);
            double average = Arrays.stream(sorted).average().orElse(0);
            int slowCount = Math.max(1, (int)Math.ceil(sorted.length / 100.0));
            double slow = Arrays.stream(sorted, sorted.length - slowCount, sorted.length).average().orElse(0);
            int p95 = Math.max(0, (int)Math.ceil(sorted.length * .95) - 1);
            stats = new Stats(average, slow, sorted[p95], (int)Arrays.stream(sorted).filter(v -> v >= 50).count());
        }
        return stats;
    }
    public int sampleCount() { return frames.size(); }
    public int averageFps() { return fps(stats().average()); }
    public double averageFrameMs() { return stats().average(); }
    public int onePercentLow() { return frames.size() < 20 ? 0 : fps(stats().slowest()); }
    public double p95FrameMs() { return frames.size() < 20 ? 0 : stats().p95(); }
    public int stutterCount() { return stats().stutters(); }
    private static int fps(double millis) { return millis <= 0 ? 0 : (int)Math.round(1000 / millis); }
    public long usedMemoryMb() { Runtime r = Runtime.getRuntime(); return (r.totalMemory()-r.freeMemory())/1024/1024; }
    public long maxMemoryMb() { return Runtime.getRuntime().maxMemory()/1024/1024; }
}
