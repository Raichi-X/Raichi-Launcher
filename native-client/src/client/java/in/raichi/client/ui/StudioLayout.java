package in.raichi.client.ui;

/** Compact rails reserve most available width for the actual HUD canvas. */
public record StudioLayout(int libraryX,int libraryWidth,int inspectorX,int inspectorWidth,
                           int canvasLeft,int canvasRight) {
    public static StudioLayout of(int width) {
        int lib=Math.max(66,Math.min(112,(int)(width*.14)));
        int inspector=Math.max(90,Math.min(146,(int)(width*.19)));
        int right=width-inspector-8;
        return new StudioLayout(8,lib,right,inspector,lib+24,right-8);
    }
}
