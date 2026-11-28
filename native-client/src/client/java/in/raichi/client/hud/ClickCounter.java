package in.raichi.client.hud;

import java.util.ArrayDeque;

/** One-second event window; includes clicks that occur between game ticks. */
public final class ClickCounter {
    private final ArrayDeque<Long> clicks = new ArrayDeque<>();
    public void press(long nanos) { trim(nanos); clicks.addLast(nanos); }
    public int count(long nanos) { trim(nanos); return clicks.size(); }
    private void trim(long nanos) {
        while (!clicks.isEmpty() && nanos - clicks.peekFirst() >= 1_000_000_000L) clicks.removeFirst();
    }
}
