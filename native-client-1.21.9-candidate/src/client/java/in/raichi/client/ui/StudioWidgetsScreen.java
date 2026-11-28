package in.raichi.client.ui;
import net.minecraft.client.gui.screens.Screen;
/** Widget library is separate from the composition canvas. */
public final class StudioWidgetsScreen extends StudioCatalogScreen {
    public StudioWidgetsScreen(Screen parent){this(parent,null);}
    public StudioWidgetsScreen(Screen parent,String query){super(parent,true,query);}
}
