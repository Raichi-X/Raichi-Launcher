package in.raichi.client.ui;
import net.minecraft.client.gui.screens.Screen;
/** Dedicated module library with complete feature cards. */
public final class StudioModulesScreen extends StudioCatalogScreen {
    public StudioModulesScreen(Screen parent){this(parent,null);}
    public StudioModulesScreen(Screen parent,String query){super(parent,false,query);}
}
