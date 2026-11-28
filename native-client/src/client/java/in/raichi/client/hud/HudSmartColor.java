package in.raichi.client.hud;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Restrained status colors for live HUD values; custom colors remain the default. */
public final class HudSmartColor {
    private static final int GOOD = 0xFF79DCC5;
    private static final int CAUTION = 0xFFE9C78F;
    private static final int BAD = 0xFFE89DAE;
    private static final int ACTIVE = 0xFF9CCBEC;
    private static final Pattern NUMBER = Pattern.compile("-?\\d+(?:\\.\\d+)?");
    private static final Pattern FRACTION = Pattern.compile("(-?\\d+(?:\\.\\d+)?)\\s*/\\s*(-?\\d+(?:\\.\\d+)?)");

    private HudSmartColor() { }

    public static int valueColor(String line, String mode, int fallback) {
        if (!"SMART".equals(mode) || line == null || line.isBlank()) return fallback;
        HudTextParts parts = HudTextParts.split(line);
        String label = parts.label().strip().toLowerCase(Locale.ROOT);
        String value = parts.value().strip().toLowerCase(Locale.ROOT);
        return switch (label) {
            case "fps", "average fps", "1% low" -> threshold(number(value), 120, 60, fallback);
            case "frame" -> reverseThreshold(number(value), 16.7, 33.3, fallback);
            case "ping" -> reverseThreshold(number(value), 60, 120, fallback);
            case "memory" -> memory(value, fallback);
            case "health" -> health(value, fallback);
            case "performance ·" -> performance(value, fallback);
            default -> activity(value, fallback);
        };
    }

    private static double number(String value) {
        Matcher match = NUMBER.matcher(value);
        if (!match.find()) return Double.NaN;
        try { return Double.parseDouble(match.group()); }
        catch (NumberFormatException ignored) { return Double.NaN; }
    }

    private static int threshold(double value, double good, double caution, int fallback) {
        if (!Double.isFinite(value)) return fallback;
        return value >= good ? GOOD : value >= caution ? CAUTION : BAD;
    }

    private static int reverseThreshold(double value, double good, double caution, int fallback) {
        if (!Double.isFinite(value) || value < 0) return fallback;
        return value <= good ? GOOD : value <= caution ? CAUTION : BAD;
    }

    private static int memory(String value, int fallback) {
        double[] ratio = fraction(value);
        if (ratio == null || ratio[1] <= 0) return fallback;
        double used = ratio[0] / ratio[1];
        return used < .65 ? GOOD : used < .85 ? CAUTION : BAD;
    }

    private static int health(String value, int fallback) {
        double[] ratio = fraction(value);
        if (ratio == null || ratio[1] <= 0) {
            double amount = number(value);
            if (!Double.isFinite(amount)) return fallback;
            return amount >= 14 ? GOOD : amount >= 7 ? CAUTION : BAD;
        }
        double health = ratio[0] / ratio[1];
        return health >= .66 ? GOOD : health >= .33 ? CAUTION : BAD;
    }

    private static double[] fraction(String value) {
        Matcher match = FRACTION.matcher(value);
        if (!match.find()) return null;
        try { return new double[]{Double.parseDouble(match.group(1)), Double.parseDouble(match.group(2))}; }
        catch (NumberFormatException ignored) { return null; }
    }

    private static int performance(String value, int fallback) {
        if (value.contains("stable") || value.contains("optimal") || value.contains("healthy")) return GOOD;
        if (value.contains("critical") || value.contains("poor")) return BAD;
        if (value.contains("watch") || value.contains("warning") || value.contains("unstable")) return CAUTION;
        return fallback;
    }

    private static int activity(String value, int fallback) {
        if (value.contains("falling") || value.contains("low health") || value.contains("critical")) return BAD;
        if (value.contains("sprinting") || value.contains("healthy") || value.contains("ready")) return GOOD;
        if (value.contains("jumping") || value.contains("airborne") || value.contains("gliding") || value.contains("flying")) return ACTIVE;
        return fallback;
    }
}
