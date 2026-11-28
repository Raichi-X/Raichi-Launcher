package in.raichi.client.ui;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.zip.CRC32;

/** Raichi's own portable design format. It contains only crosshair settings, never player data. */
public final class CrosshairCode {
    public static final List<String> STYLES = List.of("VANILLA", "CROSS", "DOT", "RING", "CHEVRON", "TINY", "CUSTOM");
    public static final List<String> COLOR_MODES = List.of("STATIC", "DYNAMIC", "CHROMA", "INVERT");
    public static final List<String> THIRD_PERSON = List.of("HIDE", "VANILLA", "CUSTOM");
    public static final List<String> SCALES=List.of("0.5X","1X","2X","3X","AUTO");
    public record Design(String style, String colorMode, String thirdPerson, int size, int gap,
                         int thickness, int color, int enemyColor, int friendlyColor, double opacity,
                         boolean outline, boolean dot, int pixelScale, String pattern,
                         String scaleMode,boolean independentDimensions,int width,int height,
                         boolean dynamicBow,boolean dynamicAttack,boolean elytraMarker,boolean fireworkIndicator,
                         int fireworkOffsetX,int fireworkOffsetY,String fireworkAlignment) {
        public Design(String style,String colorMode,String thirdPerson,int size,int gap,int thickness,int color,int enemyColor,int friendlyColor,double opacity,boolean outline,boolean dot,int pixelScale,String pattern,String scaleMode,boolean independentDimensions,int width,int height,boolean dynamicBow,boolean dynamicAttack,boolean elytraMarker,boolean fireworkIndicator){this(style,colorMode,thirdPerson,size,gap,thickness,color,enemyColor,friendlyColor,opacity,outline,dot,pixelScale,pattern,scaleMode,independentDimensions,width,height,dynamicBow,dynamicAttack,elytraMarker,fireworkIndicator,14,14,"RIGHT");}
        public Design {
            if (!STYLES.contains(style) || !COLOR_MODES.contains(colorMode) || !THIRD_PERSON.contains(thirdPerson)
                || size < 1 || size > 16 || gap < 0 || gap > 12 || thickness < 1 || thickness > 6
                || !Double.isFinite(opacity) || opacity < 0 || opacity > 1 || pixelScale < 1 || pixelScale > 3
                || !CrosshairPattern.valid(pattern)||!SCALES.contains(scaleMode)||width<1||width>16||height<1||height>16
                ||fireworkOffsetX<-120||fireworkOffsetX>120||fireworkOffsetY<-120||fireworkOffsetY>120||!List.of("LEFT","RIGHT").contains(fireworkAlignment))
                throw new IllegalArgumentException("Invalid crosshair design");
        }
    }
    private CrosshairCode() { }
    public static String encode(Design design) {
        try {
            var bytes = new ByteArrayOutputStream();
            var out = new DataOutputStream(bytes);
            out.writeByte(3);
            out.writeByte(STYLES.indexOf(design.style()));
            out.writeByte(COLOR_MODES.indexOf(design.colorMode()));
            out.writeByte(THIRD_PERSON.indexOf(design.thirdPerson()));
            out.writeByte(design.size()); out.writeByte(design.gap()); out.writeByte(design.thickness());
            out.writeInt(design.color()); out.writeInt(design.enemyColor()); out.writeInt(design.friendlyColor());
            out.writeDouble(design.opacity()); out.writeBoolean(design.outline()); out.writeBoolean(design.dot());
            out.writeByte(design.pixelScale());
            out.writeByte(SCALES.indexOf(design.scaleMode()));out.writeBoolean(design.independentDimensions());
            out.writeByte(design.width());out.writeByte(design.height());
            out.writeBoolean(design.dynamicBow());out.writeBoolean(design.dynamicAttack());
            out.writeBoolean(design.elytraMarker());out.writeBoolean(design.fireworkIndicator());
            out.writeByte(design.fireworkOffsetX());out.writeByte(design.fireworkOffsetY());out.writeBoolean(design.fireworkAlignment().equals("LEFT"));
            out.writeByte(CrosshairPattern.side(design.pattern()));
            for (int bit = 0; bit < design.pattern().length(); bit += 8) {
                int packed = 0;
                for (int i = 0; i < 8 && bit + i < design.pattern().length(); i++)
                    if (design.pattern().charAt(bit + i) == '#') packed |= 1 << i;
                out.writeByte(packed);
            }
            byte[] payload = bytes.toByteArray();
            var crc = new CRC32(); crc.update(payload);
            return "RCH3." + Base64.getUrlEncoder().withoutPadding().encodeToString(payload)
                + "." + String.format(Locale.ROOT, "%08x", crc.getValue());
        } catch (IOException impossible) { throw new IllegalStateException(impossible); }
    }
    public static Design decode(String code) {
        if (code == null || code.length() > 4096) throw new IllegalArgumentException("Use a Raichi or Lunar LCCH code");
        if(code.strip().startsWith("LCCH-"))return decodeLunar(code.strip());
        String[] parts = code.strip().split("\\.", -1);
        if (parts.length != 3 || !List.of("RCH1","RCH2","RCH3").contains(parts[0]) || !parts[2].matches("[0-9a-fA-F]{8}"))
            throw new IllegalArgumentException("Use a Raichi RCH1/RCH2/RCH3 or Lunar LCCH code");
        try {
            byte[] payload = Base64.getUrlDecoder().decode(parts[1]);
            var crc = new CRC32(); crc.update(payload);
            if (crc.getValue() != Long.parseUnsignedLong(parts[2], 16)) throw new IllegalArgumentException("Damaged crosshair code");
            var in = new DataInputStream(new ByteArrayInputStream(payload));
            int version=in.readUnsignedByte();
            if(version<1||version>3||!parts[0].equals("RCH"+version))throw new IllegalArgumentException("Unsupported code version");
            String style = STYLES.get(in.readUnsignedByte()), mode = COLOR_MODES.get(in.readUnsignedByte()), third = THIRD_PERSON.get(in.readUnsignedByte());
            int size = in.readUnsignedByte(), gap = in.readUnsignedByte(), thickness = in.readUnsignedByte();
            int color = in.readInt(), enemy = in.readInt(), friendly = in.readInt();
            double opacity = in.readDouble(); boolean outline = in.readBoolean(), dot = in.readBoolean();
            int scale = in.readUnsignedByte();String scaleMode=scale+"X";boolean independent=false,bow=false,attack=false,elytra=false,firework=false;int width=size,height=size,side=CrosshairPattern.SIDE;int offsetX=14,offsetY=14;String alignment="RIGHT";
            if(version>=2){scaleMode=SCALES.get(in.readUnsignedByte());independent=in.readBoolean();width=in.readUnsignedByte();height=in.readUnsignedByte();bow=in.readBoolean();attack=in.readBoolean();elytra=in.readBoolean();firework=in.readBoolean();if(version>=3){offsetX=in.readByte();offsetY=in.readByte();alignment=in.readBoolean()?"LEFT":"RIGHT";}side=in.readUnsignedByte();}
            if(side<1||side>CrosshairPattern.MAX_SIDE)throw new IllegalArgumentException("Unsupported drawing size");
            char[] pattern = CrosshairPattern.empty(side).toCharArray();
            for (int bit = 0; bit < pattern.length; bit += 8) {
                int packed = in.readUnsignedByte();
                if (bit + 8 > pattern.length && packed >>> (pattern.length - bit) != 0)
                    throw new IllegalArgumentException("Invalid pattern data");
                for (int i = 0; i < 8 && bit + i < pattern.length; i++) if ((packed & (1 << i)) != 0) pattern[bit + i] = '#';
            }
            if (in.available() != 0) throw new IllegalArgumentException("Unexpected code data");
            return new Design(style, mode, third, size, gap, thickness, color, enemy, friendly, opacity, outline, dot, scale, new String(pattern),scaleMode,independent,width,height,bow,attack,elytra,firework,offsetX,offsetY,alignment);
        } catch (IOException | IndexOutOfBoundsException | NumberFormatException error) {
            throw new IllegalArgumentException("Invalid crosshair code", error);
        }
    }
    /** LCCH shares a side length and a little-endian packed pixel mask, not all vendor settings. */
    private static Design decodeLunar(String code){
        try{
            String[] parts=code.split("-",3);if(parts.length!=3)throw new IllegalArgumentException("Invalid LCCH design");
            int side=Integer.parseInt(parts[1]);if(side<1||side>CrosshairPattern.MAX_SIDE)throw new IllegalArgumentException("LCCH grids support 1–64 pixels per side");
            byte[] packed=Base64.getDecoder().decode(parts[2]);int cells=side*side;
            if(packed.length>(cells+7)/8)throw new IllegalArgumentException("Too much LCCH pixel data");
            if(packed.length==(cells+7)/8&&cells%8!=0&&(Byte.toUnsignedInt(packed[packed.length-1])>>>(cells%8))!=0)throw new IllegalArgumentException("Invalid LCCH padding");
            char[] pattern=CrosshairPattern.empty(side).toCharArray();
            for(int n=0;n<cells;n++)if(n/8<packed.length&&(packed[n/8]&(1<<(n%8)))!=0)pattern[n]='#';
            return new Design("CUSTOM","STATIC","HIDE",5,3,1,0xFFFFFFFF,0xFFF18B9D,0xFF79DCC5,1,false,false,1,new String(pattern),"1X",false,5,5,false,false,false,false);
        }catch(NumberFormatException error){throw new IllegalArgumentException("Invalid LCCH size",error);}
    }
    public static String encodeLunar(String pattern){
        if(!CrosshairPattern.valid(pattern))throw new IllegalArgumentException("Invalid drawing");
        var bits=new java.util.BitSet(pattern.length());for(int n=0;n<pattern.length();n++)if(pattern.charAt(n)=='#')bits.set(n);
        return "LCCH-"+CrosshairPattern.side(pattern)+"-"+Base64.getEncoder().withoutPadding().encodeToString(bits.toByteArray());
    }
    public static Design capture(in.raichi.client.config.ClientConfig c){
        return new Design(c.crosshairStyle,c.crosshairColorMode,c.crosshairThirdPersonMode,c.crosshairSize,c.crosshairGap,c.crosshairThickness,c.crosshairArgb,c.crosshairEnemyArgb,c.crosshairFriendlyArgb,c.crosshairOpacity,c.crosshairOutline,c.crosshairDot,c.crosshairPixelScale,c.crosshairPattern,c.crosshairScaleMode,c.crosshairIndependentDimensions,c.crosshairWidth,c.crosshairHeight,c.crosshairDynamicBow,c.crosshairDynamicAttack,c.crosshairElytraMarker,c.crosshairFireworkIndicator,c.crosshairFireworkOffsetX,c.crosshairFireworkOffsetY,c.crosshairFireworkAlignment);
    }
    public static void apply(in.raichi.client.config.ClientConfig c,Design d){
        c.crosshairStyle=d.style();c.crosshairColorMode=d.colorMode();c.crosshairThirdPersonMode=d.thirdPerson();c.crosshairSize=d.size();c.crosshairGap=d.gap();c.crosshairThickness=d.thickness();
        c.crosshairArgb=d.color();c.crosshairEnemyArgb=d.enemyColor();c.crosshairFriendlyArgb=d.friendlyColor();c.crosshairOpacity=d.opacity();c.crosshairOutline=d.outline();c.crosshairDot=d.dot();c.crosshairPixelScale=d.pixelScale();c.crosshairPattern=d.pattern();
        c.crosshairScaleMode=d.scaleMode();c.crosshairIndependentDimensions=d.independentDimensions();c.crosshairWidth=d.width();c.crosshairHeight=d.height();
        c.crosshairFireworkOffsetX=d.fireworkOffsetX();c.crosshairFireworkOffsetY=d.fireworkOffsetY();c.crosshairFireworkAlignment=d.fireworkAlignment();
        c.crosshairDynamicBow=d.dynamicBow();c.crosshairDynamicAttack=d.dynamicAttack();c.crosshairElytraMarker=d.elytraMarker();c.crosshairFireworkIndicator=d.fireworkIndicator();
    }
}
