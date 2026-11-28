package in.raichi.client.hud;
import java.util.List;

/** Stable geometry keeps pointer hitboxes identical to the rendered key tiles. */
public final class KeyTileLayout {
    public record Tile(String action,int x,int y,int width,int height) { }
    public static final int WIDTH=72, HEIGHT=119;
    public static final List<Tile> TILES=List.of(
        new Tile("forward",25,0,22,22),new Tile("left",0,25,22,22),
        new Tile("back",25,25,22,22),new Tile("right",50,25,22,22),
        new Tile("jump",0,50,72,19),new Tile("sneak",0,72,34,22),new Tile("sprint",38,72,34,22),
        new Tile("mouse_left",0,97,34,22),new Tile("mouse_right",38,97,34,22));
    private KeyTileLayout() { }
}
