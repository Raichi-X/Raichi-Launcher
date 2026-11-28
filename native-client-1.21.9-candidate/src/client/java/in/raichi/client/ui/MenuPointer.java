package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import org.lwjgl.glfw.GLFW;
import org.lwjgl.glfw.GLFWImage;
import org.lwjgl.system.MemoryUtil;
import java.nio.ByteBuffer;
import java.util.HashMap;
import java.util.Map;

/** Context-aware menu pointers, independent from the captured gameplay crosshair. */
public final class MenuPointer {
    public static final String[] STYLES={"SYSTEM","BLACK","LIGHT","COMPACT","OUTLINE","CONTRAST","PURPLE"};
    private static final Map<String,Long> CURSORS=new java.util.LinkedHashMap<>();
    private static boolean changed;
    private static long installed=-1,window;
    private MenuPointer() { }
    public static String next(String style) {
        for(int i=0;i<STYLES.length;i++)if(STYLES[i].equals(style))return STYLES[(i+1)%STYLES.length];return "SYSTEM";
    }
    public static void render(Minecraft mc,Screen screen,int mx,int my) {
        if(mc.mouseHandler.isMouseGrabbed()||RaichiClient.CONFIG.vanillaLook){reset(mc);return;}
        String owner=screen.getClass().getName();
        // Third-party screens own their pointer. Release ours once when leaving.
        if(!in.raichi.client.compat.InterfaceOwnership.ownsScreen(owner)
            &&!(RaichiClient.CONFIG.styleVanillaMenus && owner.startsWith("net.minecraft."))){reset(mc);return;}
        if(screen instanceof StudioScreen studio){my=(int)studio.pointerY(mx,my);mx=(int)studio.pointerX(mx);}
        int shape=screen instanceof StudioScreen studio?studio.choicePointer(mx,my):0;
        if(shape==0)for(var child:screen.children())if(child instanceof StudioEditBox field&&field.visible&&field.colorSwatchHit(mx,my)){shape=GLFW.GLFW_HAND_CURSOR;break;}
        for(var child:screen.children())if(shape==0&&child instanceof AbstractWidget w && w.visible
            &&mx>=w.getX()&&mx<w.getX()+w.getWidth()&&my>=w.getY()&&my<w.getY()+w.getHeight()) {
            if(w instanceof net.minecraft.client.gui.components.AbstractSelectionList<?> list){
                var scroll=(in.raichi.client.mixin.NativeScrollPointerAccessor)(Object)list;
                if(scroll.raichi$isOverScrollbar(mx,my))shape=scroll.raichi$isScrolling()?GLFW.GLFW_RESIZE_NS_CURSOR:GLFW.GLFW_HAND_CURSOR;
                else if(list.getChildAt(mx,my).isPresent())shape=GLFW.GLFW_HAND_CURSOR;
                continue;
            }
            shape=!w.active?GLFW.GLFW_NOT_ALLOWED_CURSOR:w instanceof EditBox?GLFW.GLFW_IBEAM_CURSOR:w instanceof net.minecraft.client.gui.components.AbstractSliderButton?GLFW.GLFW_RESIZE_EW_CURSOR:GLFW.GLFW_HAND_CURSOR;
            break;
        }
        if(shape==0&&screen instanceof StudioSectionScreen section&&section.scrollbarHit(mx,my))shape=section.scrollbarDragging()?GLFW.GLFW_RESIZE_NS_CURSOR:GLFW.GLFW_HAND_CURSOR;
        if(shape==0&&screen instanceof StudioSectionScreen section)shape=section.pointerShape(mx,my);
        if(shape==0&&screen instanceof HudEditorScreen editor)shape=editor.pointerShape(mx,my);
        if(shape==0&&screen instanceof CrosshairStudioScreen crosshair)shape=crosshair.pointerShape(mx,my);
        if(shape==0&&screen instanceof RaichiScreen hub)shape=hub.pointerShape(mx,my);
        long cursor;
        if(shape==GLFW.GLFW_NOT_ALLOWED_CURSOR)cursor=CURSORS.computeIfAbsent("DISABLED",k->createDisabled());
        else if(shape!=0){final int selected=shape;cursor=CURSORS.computeIfAbsent("CONTEXT_"+shape,k->GLFW.glfwCreateStandardCursor(selected));}
        else {
            String style=RaichiClient.CONFIG.menuPointerStyle;
            if(style==null||style.equals("SYSTEM")){reset(mc);return;}
            String key=style+"_"+Math.round(RaichiClient.CONFIG.menuPointerScale*100);
            cursor=CURSORS.computeIfAbsent(key,k->createArrow(style));
            if(CURSORS.size()>24){var entries=CURSORS.entrySet().iterator();while(CURSORS.size()>24&&entries.hasNext()){var entry=entries.next();if(entry.getValue()!=installed&&entry.getValue()!=cursor){if(entry.getValue()!=0)GLFW.glfwDestroyCursor(entry.getValue());entries.remove();}}}
        }
        if(cursor==0){reset(mc);return;}
        long handle=mc.getWindow().handle();
        if(installed!=cursor||window!=handle){GLFW.glfwSetCursor(handle,cursor);installed=cursor;window=handle;}
        changed=true;
    }
    public static void tick(Minecraft mc){if(mc.screen==null||mc.mouseHandler.isMouseGrabbed())reset(mc);}
    public static void reset(Minecraft mc){if(changed){GLFW.glfwSetCursor(mc.getWindow().handle(),0);changed=false;installed=-1;}}
    public static void close(Minecraft mc){try{reset(mc);}finally{CURSORS.values().forEach(h->{if(h!=0)GLFW.glfwDestroyCursor(h);});CURSORS.clear();}}
    private static long createArrow(String style) {
        boolean light=style.equals("LIGHT"),contrast=style.equals("CONTRAST"),outline=style.equals("OUTLINE");
        int fill=light?0xF5F7FC:0x10151F,edge=light?0x202838:contrast||style.equals("PURPLE")?0xC4B5FD:0xF4F6FB;
        double scale=(style.equals("COMPACT")?.72:.92)*RaichiClient.CONFIG.menuPointerScale;
        int side=(int)Math.round(32*RaichiClient.CONFIG.menuPointerScale),samples=side*4;
        double[] px={3,3,10,16,20,14,24},py={2,26,20,29,27,18,18};
        boolean[][] mask=new boolean[samples][samples];
        for(int y=0;y<samples;y++)for(int x=0;x<samples;x++)mask[y][x]=inside((x+.5)/4/scale,(y+.5)/4/scale,px,py);
        ByteBuffer pixels=MemoryUtil.memCalloc(side*side*4);
        try(GLFWImage image=GLFWImage.malloc()) {
            for(int y=0;y<side;y++)for(int x=0;x<side;x++) {
                int fr=0,fg=0,fb=0,count=0;
                for(int sy=0;sy<4;sy++)for(int sx=0;sx<4;sx++) {
                    int xx=x*4+sx,yy=y*4+sy;boolean body=mask[yy][xx],border=false;
                    for(int dy=-4;dy<=4&&!border;dy++)for(int dx=-4;dx<=4;dx++) {
                        int cx=xx+dx,cy=yy+dy;if(cx<0||cx>=samples||cy<0||cy>=samples)continue;
                        if(mask[cy][cx]!=body){border=true;break;}
                    }
                    if(!body&&!border||outline&&body&&!border)continue;
                    int c=border?edge:fill;fr+=c>>16&255;fg+=c>>8&255;fb+=c&255;count++;
                }
                int at=(y*side+x)*4;if(count>0){pixels.put(at,(byte)(fr/count));pixels.put(at+1,(byte)(fg/count));pixels.put(at+2,(byte)(fb/count));pixels.put(at+3,(byte)(count*255/16));}
            }
            image.width(side).height(side).pixels(pixels);return GLFW.glfwCreateCursor(image,(int)(3*scale),(int)(2*scale));
        }finally{MemoryUtil.memFree(pixels);}
    }
    private static boolean inside(double x,double y,double[] px,double[] py) {
        boolean in=false;for(int i=0,j=px.length-1;i<px.length;j=i++)if((py[i]>y)!=(py[j]>y)&&x<(px[j]-px[i])*(y-py[i])/(py[j]-py[i])+px[i])in=!in;return in;
    }
    private static long createDisabled() {
        ByteBuffer pixels=MemoryUtil.memCalloc(32*32*4);
        try(GLFWImage image=GLFWImage.malloc()) {
            for(int y=0;y<32;y++)for(int x=0;x<32;x++) {
                int samples=0;
                for(int sy=0;sy<4;sy++)for(int sx=0;sx<4;sx++){
                    double dx=x+(sx+.5)/4-16,dy=y+(sy+.5)/4-16,r=Math.sqrt(dx*dx+dy*dy);
                    if(r>=9&&r<=12||Math.abs(dx-dy)<2&&r<=11)samples++;
                }
                if(samples>0){int i=(y*32+x)*4;pixels.put(i,(byte)239);pixels.put(i+1,(byte)105);pixels.put(i+2,(byte)115);pixels.put(i+3,(byte)(samples*255/16));}
            }image.width(32).height(32).pixels(pixels);return GLFW.glfwCreateCursor(image,16,16);
        }finally{MemoryUtil.memFree(pixels);}
    }
}
