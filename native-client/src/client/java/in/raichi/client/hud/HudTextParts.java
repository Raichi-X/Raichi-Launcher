package in.raichi.client.hud;

/** Semantic prefixes keep labels quieter than their independent live values. */
public record HudTextParts(String label, String value) {
    private static final String[] PREFIXES = {"Longest combo ","Horizontal ","Vertical ","Yaw ","Pitch ","World height ","Shader pack ","Rendered chunks ","Stopwatch ","Timer ","Reach ","Combo ","Totem uses ","Arrows ","Pearls ","Totems ","Golden apples ","Enchanted apples ","Healing potions ","Soups ","Attack ready ","Health ","Hunger ","Saturation ","World day ","Game time ","Resource pack ","Looking at ","Mount ","Jump strength ","Average FPS ","1% low ","L CPS ","R CPS ","FPS ","Frame ","CPS ","X ","Y ","Z ","Direction ","Biome ","Speed ","Memory ","Session ","Server ","Armor ","Ping ","Replay ","Voice ","Performance · "};
    public static HudTextParts split(String text) {
        if (text == null) return new HudTextParts("", "");
        for (String prefix : PREFIXES) if (text.startsWith(prefix)) return new HudTextParts(prefix, text.substring(prefix.length()));
        return new HudTextParts("", text);
    }
}
