package in.raichi.client.ui;

/** Translucent charcoal glass; lavender is reserved for selection and interaction. */
public final class StudioTheme {
    public static int blend(int from,int to,double a){a=Double.isFinite(a)?Math.max(0,Math.min(1,a)):0;return ((int)Math.round((from>>>24)*(1-a)+(to>>>24)*a)<<24)|((int)Math.round((from>>16&255)*(1-a)+(to>>16&255)*a)<<16)|((int)Math.round((from>>8&255)*(1-a)+(to>>8&255)*a)<<8)|(int)Math.round((from&255)*(1-a)+(to&255)*a);}
    public static int alpha(int color,int opacity){return Math.max(0,Math.min(255,opacity))<<24|color&0xFFFFFF;}
    /** Preserve a material's translucency when fading an entire surface. */
    public static int opacity(int color,double amount){amount=Double.isFinite(amount)?Math.clamp(amount,0,1):0;return (int)Math.round((color>>>24)*amount)<<24|color&0xFFFFFF;}
    private StudioTheme() { }
    public static final int BACKDROP=0xE6151E2D, HEADER=0xC8141D2B, PANEL=0xC21C293B;
    public static final int RAISED=0xD127374D, CARD_HOVER=0xDE30425B, STROKE=0x765D7895, FIELD=0xB00F1826;
    public static final int TEXT=0xFFF3F4F8, MUTED=0xFFBCC2CD, FAINT=0xFF929BAA;
    public static final int ACCENT=0xFFB694FF, SELECTED=0x97523C78;
    public static final int PRIMARY=0xFF8950E8, PRIMARY_HOVER=0xFF8E55E5;
    public static final int BORDER_HOVER=0xB79B8AB8, FOCUS=0xFFC0A2FF, DISABLED=0xFF788190;
    public static final int DANGER=0xFFED98AC, TRACK=0xDA343A47, THUMB=0xFFF7F3FF;
    public static final int GLASS_HIGHLIGHT=0x38D5DCEC, GLASS_INNER_EDGE=0x147E899E, GLASS_SHADOW=0x78000000;
}
