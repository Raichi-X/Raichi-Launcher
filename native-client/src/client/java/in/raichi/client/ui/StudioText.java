package in.raichi.client.ui;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.resources.Identifier;
/** Font and flat control primitives shared by client screens. */
public final class StudioText {
    /** Measured line box for the 14-point Studio roles, independent of vanilla type. */
    public static final int LINE_HEIGHT=14;
    public static int centeredY(int top,int height){return top+(height-LINE_HEIGHT)/2;}
    private record TextKey(String text,boolean bold) { }
    private static final java.util.Map<TextKey,Component> TEXT=new java.util.LinkedHashMap<>(256,.75f,true) {
        @Override protected boolean removeEldestEntry(java.util.Map.Entry<TextKey,Component> entry){return size()>512;}
    };
    private static final Identifier ROUNDED=Identifier.fromNamespaceAndPath("raichi","textures/ui/rounded.png");
    private static final Identifier BORDER=Identifier.fromNamespaceAndPath("raichi","textures/ui/rounded_border.png");
    private static final Identifier SHADOW=Identifier.fromNamespaceAndPath("raichi","textures/ui/shadow.png");
    private static final FontDescription BOLD = new FontDescription.Resource(Identifier.fromNamespaceAndPath("raichi", "studio_bold"));
    private static final FontDescription CLEAN = new FontDescription.Resource(Identifier.fromNamespaceAndPath("raichi", "studio_body"));
    private static final FontDescription DISPLAY = new FontDescription.Resource(Identifier.fromNamespaceAndPath("raichi", "studio_heading"));
    private static final FontDescription NAV = new FontDescription.Resource(Identifier.fromNamespaceAndPath("raichi", "studio_nav"));
    private StudioText() { }
    public static Component navigation(String text){return Component.literal(text).withStyle(s->s.withFont(NAV).withBold(false));}
    public static String fitNavigation(Font font,String text,int available){
        if(text==null||available<=0)return "";
        if(font.width(navigation(text))<=available)return text;
        if(font.width(navigation("…"))>available)return "";
        while(!text.isEmpty()&&font.width(navigation(text+"…"))>available)text=text.substring(0,text.offsetByCodePoints(text.length(),-1));
        return text+"…";
    }
    public static void sectionHeading(GuiGraphics g,Font font,String text,int x,int y){g.drawString(font,navigation(text),x,y,StudioTheme.TEXT,false);}
    public static Component component(String text, boolean bold) {
        var key=new TextKey(text==null?"":text,bold);
        return TEXT.computeIfAbsent(key,k->Component.literal(k.text()).withStyle(s->s.withFont(k.bold()?BOLD:CLEAN).withBold(false)));
    }
    public static Component component(Component text, boolean bold) { return text.copy().withStyle(s -> s.withFont(bold ? BOLD : CLEAN).withBold(false)); }
    public static Component tooltip(String text){return Component.literal(text).withStyle(s->s.withFont(new FontDescription.Resource(Identifier.fromNamespaceAndPath("raichi","clean_tooltip"))).withBold(false));}
    public static int width(Font font, String text) { return font.width(component(text, false)); }
    public static String fit(Font font,String text,int available,boolean bold){
        if(text==null||available<=0)return "";
        if(font.width(component(text,bold))<=available)return text;
        if(font.width(component("…",bold))>available)return "";
        while(!text.isEmpty()&&font.width(component(text+"…",bold))>available)text=text.substring(0,text.offsetByCodePoints(text.length(),-1));
        return text+"…";
    }
    public static void paragraph(GuiGraphics g,Font font,String text,int x,int y,int available,int maxLines,int lineHeight,int color){
        String[] words=text.split("\\s+");String line="";int row=0;
        for(int i=0;i<words.length;i++){
            String next=line.isEmpty()?words[i]:line+" "+words[i];
            if(width(font,next)>available&&!line.isEmpty()){
                if(row==maxLines-1){draw(g,font,fit(font,line+" "+String.join(" ",java.util.Arrays.copyOfRange(words,i,words.length)),available,false),x,y+row*lineHeight,color,false);return;}
                draw(g,font,line,x,y+row++*lineHeight,color,false);line=words[i];
            }else line=next;
        }if(row<maxLines)draw(g,font,fit(font,line,available,false),x,y+row*lineHeight,color,false);
    }
    public static void scrollbar(GuiGraphics g,int x,int top,int bottom,int offset,int maxScroll){
        var metrics=ScrollbarMetrics.of(top,bottom,offset,maxScroll,bottom-top,bottom-top+maxScroll);
        rounded(g,x,top,5,bottom-top,2,StudioTheme.FIELD);
        rounded(g,x,metrics.thumbTop(),5,metrics.thumbHeight(),2,StudioTheme.FAINT);
    }
    public static void draw(GuiGraphics g, Font font, String text, int x, int y, int color, boolean bold) { g.drawString(font, component(text, bold), x, y, color, false); }
    public static void heading(GuiGraphics g, Font font, String text, int x, int y) {
        // Rasterize the heading at its actual role size rather than enlarging a
        // small body atlas. This retains the outline's detail at every GUI scale.
        g.drawString(font,Component.literal(text).withStyle(s->s.withFont(DISPLAY).withBold(false)),x,y,StudioTheme.TEXT,false);
    }
    public static void center(GuiGraphics g, Font font, String text, int x, int y, int color) { center(g,font,Component.literal(text),x,y,color); }
    public static void center(GuiGraphics g, Font font, Component text, int x, int y, int color) { var styled=component(text,true); g.drawString(font,styled,x-font.width(styled)/2,y,color,false); }
    public static void shape(GuiGraphics g, String name, int x, int y, int w, int h, int color) {
        var id=Identifier.fromNamespaceAndPath("raichi","textures/ui/"+name+".png");
        smoothTexture(id);
        g.blit(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED,
            id,x,y,0f,0f,w,h,128,128,128,128,color);
    }
    /** Native items and effect sprites retain Minecraft's pixel-art sampling. */
    static void smoothTexture(Identifier id){
        if(!id.getNamespace().equals("raichi")||!id.getPath().startsWith("textures/ui/"))return;
        var texture=net.minecraft.client.Minecraft.getInstance().getTextureManager().getTexture(id);
        if(texture instanceof in.raichi.client.mixin.StudioTextureAccess access)
            access.raichi$setSampler(com.mojang.blaze3d.systems.RenderSystem.getSamplerCache().getClampToEdge(com.mojang.blaze3d.textures.FilterMode.LINEAR));
    }
    public static void rounded(GuiGraphics g,int x,int y,int w,int h,int radius,int color) {
        if(w<=0||h<=0)return;
        int r=Math.max(0,Math.min(radius,Math.min(w,h)/2));
        if(r==0){g.fill(x,y,x+w,y+h,color);return;}
        nine(g,"rounded",x,y,w,h,r,color);
    }
    public static void roundedOutline(GuiGraphics g,int x,int y,int w,int h,int radius,int color) {
        if(w<=0||h<=0)return;
        int r=Math.max(0,Math.min(radius,Math.min(w,h)/2));
        if(r==0){g.renderOutline(x,y,w,h,color);return;}
        nine(g,"rounded_border",x,y,w,h,r,color);
    }
    /** A cached alpha texture, rather than rebuilding multiple shadow rings per card. */
    public static void shadow(GuiGraphics g,int x,int y,int w,int h,int radius,int color){
        int spread=Math.max(0,Math.min(12,radius));if(spread==0){rounded(g,x,y,w,h,4,color);return;}
        nine(g,"shadow",x-spread,y-spread,w+spread*2,h+spread*2,Math.min(Math.min(w,h)/2+spread,spread+5),color);
    }
    private static void nine(GuiGraphics g,String name,int x,int y,int w,int h,int r,int color) {
        var id=name.equals("rounded")?ROUNDED:name.equals("shadow")?SHADOW:BORDER;
        smoothTexture(id);
        for(int row=0;row<3;row++)for(int col=0;col<3;col++) {
            int dx=col==0?x:col==1?x+r:x+w-r,dy=row==0?y:row==1?y+r:y+h-r;
            int dw=col==1?w-2*r:r,dh=row==1?h-2*r:r;
            int ux=col==0?0:col==1?32:96,uy=row==0?0:row==1?32:96;
            if(dw>0&&dh>0)g.blit(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED,id,dx,dy,(float)ux,(float)uy,dw,dh,col==1?64:32,row==1?64:32,128,128,color);
        }
    }
    public static void toggle(GuiGraphics g, int x, int y, boolean enabled) { rounded(g,x,y,24,12,6,enabled?StudioTheme.PRIMARY:StudioTheme.TRACK); shape(g,"circle",x+(enabled?14:2),y+2,8,8,StudioTheme.THUMB); }
}
