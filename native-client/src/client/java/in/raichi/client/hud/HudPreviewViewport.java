package in.raichi.client.hud;

/** One aspect-preserving transform shared by dashboard painting and hit testing. */
public record HudPreviewViewport(float x,float y,float scale,int viewportWidth,int viewportHeight) {
    public static HudPreviewViewport fit(int x,int y,int width,int height,int viewportWidth,int viewportHeight){
        viewportWidth=Math.max(1,viewportWidth);viewportHeight=Math.max(1,viewportHeight);
        float scale=Math.min(Math.max(1,width)/(float)viewportWidth,Math.max(1,height)/(float)viewportHeight);
        return new HudPreviewViewport(x+(width-viewportWidth*scale)/2,y+(height-viewportHeight*scale)/2,scale,viewportWidth,viewportHeight);
    }
    public double projectX(double value){return x+value*scale;}
    public double projectY(double value){return y+value*scale;}
    public double localX(double value){return (value-x)/scale;}
    public double localY(double value){return (value-y)/scale;}
    public boolean contains(double mouseX,double mouseY){return localX(mouseX)>=0&&localY(mouseY)>=0&&localX(mouseX)<viewportWidth&&localY(mouseY)<viewportHeight;}
}
