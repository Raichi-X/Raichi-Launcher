package in.raichi.client.ui;
/** Pure geometry: preview coordinates are separate from gameplay coordinates. */
public record HudPreviewTransform(double x, double y, double scale, double width, double height) {
    public static HudPreviewTransform fit(int gameWidth, int gameHeight, int left, int top, int right, int bottom) {
        double s=Math.min(Math.max(1,right-left)/(double)Math.max(1,gameWidth),Math.max(1,bottom-top)/(double)Math.max(1,gameHeight));
        double w=gameWidth*s,h=gameHeight*s;
        return new HudPreviewTransform(left+(right-left-w)/2,top+(bottom-top-h)/2,s,w,h);
    }
    public double hudX(double pointerX) { return (pointerX-x)/scale; }
    public double hudY(double pointerY) { return (pointerY-y)/scale; }
    public boolean contains(double px,double py) { return px>=x&&px<=x+width&&py>=y&&py<=y+height; }
}
