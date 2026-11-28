package in.raichi.client.ui;

import java.util.List;
import java.util.Locale;

/** Plain color names for normal controls; precise custom values remain available. */
public final class StudioColors {
    public static final List<String> VALUES=List.of("#FFFFFF","#F2F3F5","#B7ABF5","#8B5CF6","#79DCC5","#8FC6EF","#E9C78F","#E791AB","#B3BECE","#0F1014","#20202B","#000000");
    private static final List<String> NAMES=List.of("White","Pearl","Lavender","Violet","Mint","Sky blue","Sand","Rose","Silver","Ink","Slate","Black");
    private StudioColors(){ }
    public static String name(String value){
        if(value==null)return "Custom color";
        String hex=value.startsWith("#")?value.toUpperCase(Locale.ROOT):"#"+value.toUpperCase(Locale.ROOT);
        int index=VALUES.indexOf(hex);return index<0?"Custom color":NAMES.get(index);
    }
}
