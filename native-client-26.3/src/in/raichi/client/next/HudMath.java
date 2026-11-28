package in.raichi.client.next;

/** Small independently testable HUD formatting and layout helpers. */
public final class HudMath {
    private HudMath() {}
    public static int durability(int damage, int maxDamage) {
        if (maxDamage <= 0) return 0;
        return (int)Math.round(Math.max(0.0, Math.min(1.0, 1.0 - (double)damage / maxDamage)) * 100);
    }
    public static int barWidth(int percentage, int total) {
        return Math.round(Math.max(0, Math.min(100, percentage)) / 100f * Math.max(0, total));
    }
    public static String duration(int ticks, boolean infinite) {
        if (infinite) return "∞";
        long seconds = (Math.max(0L, ticks) + 19L) / 20L;
        long minutes = seconds / 60L, remainder = seconds % 60L;
        if (minutes >= 100) return "99m+";
        return minutes + ":" + (remainder < 10 ? "0" : "") + remainder;
    }
    public static int opacity(String raw) {
        try { return Math.round(Math.max(0, Math.min(100, Integer.parseInt(raw))) / 25f) * 25; }
        catch (RuntimeException invalid) { return 75; }
    }
}
