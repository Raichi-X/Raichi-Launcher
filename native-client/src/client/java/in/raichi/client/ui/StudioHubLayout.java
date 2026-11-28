package in.raichi.client.ui;

/** Shared dashboard geometry keeps the preview, cards, and inspector aligned. */
public record StudioHubLayout(int left,int centerWidth,int inspectorX,int inspectorWidth,
                              int previewTop,int previewHeight,int cardsTop,int cardWidth,int cardHeight,int columns) {
    public static StudioHubLayout of(int width,int height) {
        return of(width,height,5);
    }
    public static StudioHubLayout of(int width,int height,int count) {
        int left=16,inspector=252,inspectorX=width-inspector-12;
        int center=inspectorX-left-16;
        int previewHeight=Math.max(154,Math.min(232,height-430));
        int cardsTop=174+previewHeight+42;
        int columns=count<=4?2:3;
        return new StudioHubLayout(left,center,inspectorX,inspector,174,previewHeight,cardsTop,(center-(columns-1)*12)/columns,80,columns);
    }
    public int cardX(int index){return left+index%columns*(cardWidth+12);}
    public int cardY(int index){return cardsTop+index/columns*(cardHeight+12);}
    public int bottom(){return cardsTop+cardHeight*2+12;}
}
