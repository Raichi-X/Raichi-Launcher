package in.raichi.client.hud;

/** Shared measured geometry for painting, editor hitboxes and centered previews. */
public final class HudContentLayout {
    private HudContentLayout(){ }
    /** Match the float pose used to paint structured content, including icons. */
    public static int scaledExtent(int natural,double requestedScale){
        float scale=(float)(Double.isFinite(requestedScale)?Math.clamp(requestedScale,.6,2):1);
        return Math.max(1,(int)Math.ceil(Math.max(1,natural)*(double)scale));
    }
    public record EffectRows(int iconColumn,int nameWidth,int timerWidth,int rowHeight,int width,int height){ }
    public static EffectRows effects(int nameWidth,int timerWidth,int textHeight,boolean icons,int count){
        int name=Math.clamp(nameWidth,0,180),timer=Math.max(0,timerWidth),icon=icons?26:0;
        int gap=name>0&&timer>0?24:0,row=Math.max(icons?18:0,Math.max(1,textHeight))+6;
        return new EffectRows(icon,name,timer,row,Math.max(icons?18:24,icon+name+gap+timer),Math.max(1,count)*row);
    }
    public record ArmorGrid(int cellWidth,int rowHeight,int iconColumn,int nameWidth,int numberWidth,int width,int height){ }
    public static ArmorGrid armor(boolean vertical,int count,int numberWidth,int nameWidth,int textHeight,boolean icons,boolean protection){
        int n=Math.max(1,count),number=Math.max(0,numberWidth),name=Math.clamp(nameWidth,0,180),line=Math.max(1,textHeight);
        int second=protection?line+4:0;
        int cell=Math.max(icons?24:0,number+6),height=(icons?21:0)+line+second;
        if(vertical){
            int row=Math.max(16,height)+6;
            return new ArmorGrid(Math.max(16,cell),row,0,0,number,Math.max(16,cell),n*row-6);
        }
        return new ArmorGrid(Math.max(16,cell),height,0,0,number,n*Math.max(16,cell)+(n-1)*6,Math.max(16,height));
    }
    public record Preview(float scale,float x,float y){ }
    public static Preview preview(int x,int y,int width,int height,int contentWidth,int contentHeight){
        float scale=(float)Math.max(.01,Math.min(1.5,Math.min(Math.max(1,width)/(double)Math.max(1,contentWidth),Math.max(1,height)/(double)Math.max(1,contentHeight))));
        return new Preview(scale,x+(width-contentWidth*scale)/2f,y+(height-contentHeight*scale)/2f);
    }
}
