package in.raichi.client.hud;
import java.util.Locale;
/** Data formatting is kept separate from copied appearance. */
public final class HudDataFormat {
    private HudDataFormat(){ }
    public static String coordinate(double value,String format){
        if(!Double.isFinite(value))return "—";
        return switch(format==null?"BLOCK":format){
            case "DECIMAL_1"->String.format(Locale.ROOT,"%.1f",value);
            case "DECIMAL_2"->String.format(Locale.ROOT,"%.2f",value);
            default->Long.toString(HudValues.blockCoordinate(value));
        };
    }
}
