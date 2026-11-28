package in.raichi.client.ui;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** Inspector structure is independent of Minecraft rendering and saved HUD data. */
public final class StudioInspectorModel {
    public record Row(String id, String label, String kind) {
        public int height() {
            return switch (kind) {
                case "slider" -> 56;
                case "field" -> 66;
                case "section" -> 40;
                case "info" -> 28;
                default -> 40;
            };
        }
    }

    private static Row row(String id, String label, String kind) { return new Row(id, label, kind); }
    private static final List<Row> GENERAL = List.of(
        row("enabled", "Enabled", "toggle"), row("visibility", "Show when", "value"), row("scale", "Scale", "slider"),
        row("font", "Font", "value"), row("weight", "Weight", "value"));
    private static final List<Row> STYLE = List.of(
        row("valueColor", "Value color", "field"), row("labelColor", "Label color", "field"),
        row("textSize", "Text size", "slider"), row("background", "Background", "toggle"),
        row("backgroundColor", "Background color", "field"), row("opacity", "Background opacity", "slider"),
        row("radius", "Corner radius", "value"), row("padding", "Padding", "value"),
        row("outline", "Border", "toggle"), row("borderColor", "Border color", "field"),
        row("borderOpacity", "Border opacity", "slider"));
    private static final List<Row> EFFECTS = List.of(
        row("depth", "Shadow", "toggle"), row("shadowColor", "Shadow color", "field"),
        row("shadowOpacity", "Shadow opacity", "slider"), row("shadowRadius", "Shadow softness", "value"),
        row("shadowOffset", "Shadow offset", "value"), row("blur", "Background blur", "slider"));

    public static List<Row> overview(Set<String> collapsed) {
        var result = new ArrayList<Row>();
        section(result, "general", "General", GENERAL, collapsed);
        section(result, "style", "Style", STYLE, collapsed);
        section(result, "effects", "Effects", EFFECTS, collapsed);
        return List.copyOf(result);
    }

    private static void section(List<Row> result, String id, String label, List<Row> controls, Set<String> collapsed) {
        result.add(row(id, label, "section"));
        if (!collapsed.contains(id)) result.addAll(controls);
    }

    /** A compact control occupies the right side; its label never changes the value. */
    public static int valueLeft(int left, int right) {
        return right - Math.max(96, Math.min(144, (right - left) / 2));
    }

    public static int stepDirection(double x, int left, int right) {
        return x < (valueLeft(left, right) + right) / 2.0 ? -1 : 1;
    }

    public static String cycle(List<String> values, String current, int direction) {
        if (values.isEmpty()) throw new IllegalArgumentException("A value control needs choices");
        int index = values.indexOf(current);
        return values.get(index < 0 ? 0 : Math.floorMod(index + direction, values.size()));
    }

    public static boolean controlHit(Row row, double x, double y, int rowTop, int left, int right) {
        if (x < left || x >= right || y < rowTop || y >= rowTop + row.height() - 3) return false;
        if (row.kind().equals("value")) return x >= valueLeft(left, right);
        if (row.kind().equals("slider")) return y >= rowTop + 28;
        return true;
    }

    public static boolean changesAppearance(String id) {
        return Set.of("font", "weight", "labelWeight", "textSize", "valueColor", "valueColorMode", "labelColor",
            "alignment", "labelVisible", "labelStyle", "separateLabel", "textOpacity", "icons",
            "shadow", "background", "backgroundColor", "opacity", "blur", "padding", "radius",
            "outline", "borderColor", "borderOpacity", "depth", "shadowColor", "shadowOpacity",
            "shadowRadius", "shadowOffset", "lineSpacing", "preset", "palette", "pasteAppearance").contains(id);
    }

    /** Measure tabs individually; General must not inherit a too-small equal width. */
    public static int[] tabWidths(int available,int[] labels){
        int[] widths=labels.clone();int total=0;
        for(int i=0;i<widths.length;i++){widths[i]=Math.max(16,widths[i]+10);total+=widths[i];}
        int spare=Math.max(0,available-total);
        for(int i=0;i<widths.length;i++)widths[i]+=spare/widths.length+(i<spare%widths.length?1:0);
        if(total>available)for(int i=0;i<widths.length;i++)widths[i]=Math.max(12,(int)((long)widths[i]*available/total));
        return widths;
    }

    private StudioInspectorModel() { }
}
