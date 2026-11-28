package in.raichi.client.performance;

/** Evidence-based local advice only; does not claim synthetic FPS boosts. */
public final class PerformanceAdvisor {
    public record Advice(String status, String message) {}

    public Advice evaluate(PerformanceMonitor monitor) {
        if (monitor.sampleCount() < 60) return new Advice("WARMING UP", "Collecting frame-time samples");
        double maxMb = Math.max(1.0, monitor.maxMemoryMb());
        double memoryRatio = monitor.usedMemoryMb() / maxMb;
        if (memoryRatio >= 0.88) return new Advice("MEMORY PRESSURE", "Java heap usage is above 88%; inspect allocation before adding RAM blindly");
        if (monitor.stutterCount() >= 10) return new Advice("FRAME PACING", "Repeated >50 ms frames detected; check shaders, chunk loading and background tasks");
        int avg = monitor.averageFps(), low = monitor.onePercentLow();
        if (avg > 0 && low > 0 && low < Math.max(25, avg / 3)) return new Advice("UNSTABLE LOWS", "1% low is far below average FPS; prioritize frame pacing over peak FPS");
        if (monitor.p95FrameMs() > 35.0) return new Advice("HEAVY FRAMES", "95th-percentile frame time is high; reduce the heaviest visual setting first");
        return new Advice("STABLE", "No high-confidence local performance issue detected");
    }
}
