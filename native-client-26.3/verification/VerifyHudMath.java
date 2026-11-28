package work.verification;

import in.raichi.client.next.HudMath;

public final class VerifyHudMath {
    private static int checks;
    private static void same(Object expected, Object actual, String label) {
        if (!expected.equals(actual)) throw new AssertionError(label + ": expected " + expected + ", got " + actual);
        checks++;
    }
    public static void main(String[] args) {
        same(100, HudMath.durability(0, 100), "full durability");
        same(50, HudMath.durability(50, 100), "half durability");
        same(1, HudMath.durability(99, 100), "near break");
        same(0, HudMath.durability(101, 100), "damage clamped");
        same(100, HudMath.durability(-1, 100), "negative damage clamped");
        same(0, HudMath.durability(5, 0), "non-damageable");
        same(0, HudMath.barWidth(-1, 22), "empty bar");
        same(11, HudMath.barWidth(50, 22), "half bar");
        same(22, HudMath.barWidth(101, 22), "bounded bar");
        same("∞", HudMath.duration(0, true), "infinite effect");
        same("0:01", HudMath.duration(1, false), "last tick");
        same("1:00", HudMath.duration(1200, false), "minute boundary");
        same("0:00", HudMath.duration(-20, false), "expired effect");
        same("99m+", HudMath.duration(Integer.MAX_VALUE, false), "long effect fits the card");
        same(0, HudMath.opacity("0"), "transparent background");
        same(25, HudMath.opacity("26"), "bounded increments");
        same(100, HudMath.opacity("2147483647"), "oversized opacity clamped");
        same(0, HudMath.opacity("-2147483648"), "negative opacity clamped");
        same(75, HudMath.opacity("invalid"), "corrupt setting falls back");
        System.out.println("PASS " + checks + " HUD formatting assertions");
    }
}
