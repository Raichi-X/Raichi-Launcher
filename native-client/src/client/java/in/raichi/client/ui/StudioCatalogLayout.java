package in.raichi.client.ui;
/** Geometry shared by the catalog renderer and boundary checks. */
public record StudioCatalogLayout(int columns,int cardWidth,int gap,int top,int bottom) {
    public static final int CARD_HEIGHT=156,ROW_STEP=172;
    public static StudioCatalogLayout of(int width,int height,int top){
        int columns=width<680?1:width<960?2:3,gap=16;
        return new StudioCatalogLayout(columns,(width-64-gap*(columns-1))/columns,gap,top,height-30);
    }
    public int x(int index){return 24+index%columns*(cardWidth+gap);}
    public int y(int index){return top+index/columns*ROW_STEP;}
    public int maxScroll(int count){return Math.max(0,((count+columns-1)/columns)*ROW_STEP-gap-(bottom-top));}
}
