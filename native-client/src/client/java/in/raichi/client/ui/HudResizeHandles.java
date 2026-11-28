package in.raichi.client.ui;

import net.minecraft.client.gui.GuiGraphics;
import org.lwjgl.glfw.GLFW;

/** Shared geometry for the eight visible handles, hit areas and semantic pointer. */
public final class HudResizeHandles {
    private static final int[][] DIRECTIONS={{-1,-1},{0,-1},{1,-1},{-1,0},{1,0},{-1,1},{0,1},{1,1}};
    private HudResizeHandles(){}
    public static int horizontal(int handle){return DIRECTIONS[handle][0];}
    public static int vertical(int handle){return DIRECTIONS[handle][1];}
    private static int coordinate(int origin,int size,int direction){return direction<0?origin:direction>0?origin+size:origin+size/2;}
    public static int hit(double mx,double my,int x,int y,int width,int height){
        return hit(mx,my,x,y,width,height,4);
    }
    public static int hit(double mx,double my,int x,int y,int width,int height,double radius){
        for(int i=0;i<DIRECTIONS.length;i++)if(Math.abs(mx-coordinate(x,width,horizontal(i)))<=radius&&Math.abs(my-coordinate(y,height,vertical(i)))<=radius)return i;
        return -1;
    }
    public static void draw(GuiGraphics g,int x,int y,int width,int height){
        for(int i=0;i<DIRECTIONS.length;i++){int hx=coordinate(x,width,horizontal(i)),hy=coordinate(y,height,vertical(i));g.fill(hx-2,hy-2,hx+2,hy+2,StudioTheme.PRIMARY);g.fill(hx-1,hy-1,hx+1,hy+1,StudioTheme.TEXT);}
    }
    public static int cursor(int handle){
        int x=horizontal(handle),y=vertical(handle);
        if(x==0)return GLFW.GLFW_RESIZE_NS_CURSOR;if(y==0)return GLFW.GLFW_RESIZE_EW_CURSOR;
        return x==y?GLFW.GLFW_RESIZE_NWSE_CURSOR:GLFW.GLFW_RESIZE_NESW_CURSOR;
    }
    public static double ratio(int handle,double dx,double dy,int width,int height){
        int x=horizontal(handle),y=vertical(handle);double fx=1+dx*x/Math.max(1,width),fy=1+dy*y/Math.max(1,height);
        if(x==0)return fy;if(y==0)return fx;
        // Project the pointer onto the aspect-ratio diagonal. One stationary axis
        // must not prevent a corner from shrinking the module.
        double w=Math.max(1,width),h=Math.max(1,height);
        return 1+(dx*x*w+dy*y*h)/(w*w+h*h);
    }
}
