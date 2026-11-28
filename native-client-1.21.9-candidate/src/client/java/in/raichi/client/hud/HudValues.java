package in.raichi.client.hud;

import java.util.Locale;

/** Shared, testable rules for the values actually drawn by the HUD. */
public final class HudValues {
    private HudValues() { }
    public record Movement(boolean riding, boolean flying, boolean gliding, boolean swimming,
        boolean water, boolean climbing, boolean crouching, boolean sprinting, boolean grounded,
        double horizontalSpeed, double verticalSpeed, double fallDistance, boolean normalJump,boolean externallyAirborne) {
        public Movement(boolean riding,boolean flying,boolean gliding,boolean swimming,boolean water,boolean climbing,boolean crouching,boolean sprinting,boolean grounded,double horizontalSpeed,double verticalSpeed,double fallDistance,boolean normalJump){this(riding,flying,gliding,swimming,water,climbing,crouching,sprinting,grounded,horizontalSpeed,verticalSpeed,fallDistance,normalJump,false);}
    }
    public static String movement(Movement m) {
        return movement(m, 3.0);
    }
    public static String movement(Movement m, double fallingThreshold) {
        if (m.riding()) return "RIDING";
        if (m.gliding()) return "GLIDING";
        if (m.flying()) return "FLYING";
        if (m.swimming()) return "SWIMMING";
        if (m.water()) return "IN WATER";
        if (m.climbing()) return "CLIMBING";
        if (!m.grounded()) {
            double threshold = Double.isFinite(fallingThreshold) ? Math.max(1, Math.min(10, fallingThreshold)) : 3;
            if (m.verticalSpeed() <= .01 && m.fallDistance() >= threshold) return "FALLING";
            if(m.normalJump())return "JUMPING";
            if(m.externallyAirborne()||m.verticalSpeed()>1)return "AIRBORNE";
            // A small step down is ordinary movement; Falling starts at the drop threshold.
            if(m.crouching())return "CROUCHING";
            return m.horizontalSpeed()<.08?"IDLE":m.sprinting()?"SPRINTING":"WALKING";
        }
        if (m.crouching()) return "CROUCHING";
        if (m.horizontalSpeed() < .08) return "IDLE";
        return m.sprinting() ? "SPRINTING" : "WALKING";
    }
    public static long blockCoordinate(double value) { return (long) Math.floor(value); }
    public static String duration(int ticks) {
        if (ticks < 0) return "∞";
        int seconds = ticks / 20;
        return String.format(Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60);
    }
    public static String effectLevel(int amplifier) {
        if (amplifier <= 0) return "";
        int level = amplifier + 1;
        return " " + (level <= 10 ? new String[]{"I","II","III","IV","V","VI","VII","VIII","IX","X"}[level - 1] : level);
    }
    public static int durability(int maximum, int damage) {
        return maximum <= 0 ? 100 : (int) Math.round(100.0 * Math.max(0, Math.min(maximum, maximum - damage)) / maximum);
    }
    public static String heading(float yaw) {
        String[] names = {"S", "SW", "W", "NW", "N", "NE", "E", "SE"};
        return names[Math.floorMod(Math.round(yaw / 45f), 8)] + " · " + Math.floorMod(Math.round(yaw), 360) + "°";
    }
}
