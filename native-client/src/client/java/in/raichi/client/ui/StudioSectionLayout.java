package in.raichi.client.ui;

/** A dedicated settings page balances a large preview with readable complete controls. */
public record StudioSectionLayout(int contentX,int contentWidth,int previewWidth) {
    public static StudioSectionLayout of(int width) {
        // Keep long setting names readable while leaving about half the workspace
        // for the selected module's live preview.
        int controls=Math.max(300,Math.min(480,(int)Math.round(width*.47)));
        int x=width-controls-20;
        return new StudioSectionLayout(x,controls,x-28);
    }
}
