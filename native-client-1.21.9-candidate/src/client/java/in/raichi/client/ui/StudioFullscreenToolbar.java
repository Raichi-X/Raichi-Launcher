package in.raichi.client.ui;

/** Bounded overlay controls for the game's actual GUI size, including large GUI scale. */
public record StudioFullscreenToolbar(int margin,int gap,int backWidth,int styleX,int styleWidth,int saveX,int saveWidth,int height,boolean title) {
    public static StudioFullscreenToolbar of(int width,int height){
        int margin=Math.min(12,Math.max(2,width/40)),gap=Math.min(8,Math.max(2,width/50));
        int available=Math.max(6,width-margin*2-gap*2),back=Math.min(112,available/3),style=Math.min(76,available/3),save=Math.min(84,available-back-style);
        return new StudioFullscreenToolbar(margin,gap,back,width-margin-save-gap-style,style,width-margin-save,save,Math.min(30,Math.max(14,height/8)),width-margin*2-back-style-save-gap*2>190);
    }
}
