import in.raichi.client.ui.StudioFeatureIndex;
import in.raichi.client.ui.StudioFullscreenToolbar;
import in.raichi.client.ui.StudioHubViewState;
import java.util.List;

/** Production library/state/overlay checks without booting Minecraft. */
public final class StudioLibraryChecks {
    private static int checks;
    private static void require(boolean result,String description){checks++;if(!result)throw new AssertionError(description);}
    public static void main(String[] args){
        var entries=List.of(
            new StudioFeatureIndex.Entry("Zoom","Smooth camera transitions","module:zoom","Gameplay Camera"),
            new StudioFeatureIndex.Entry("Armor","Vanilla equipment icons","module:armor","HUD Equipment"),
            new StudioFeatureIndex.Entry("Client appearance","Text cards and motion","Appearance","Client"),
            new StudioFeatureIndex.Entry("Ignored alias","Duplicate route","MODULE:ARMOR",""),
            new StudioFeatureIndex.Entry("Positional audio","Mumble Link controls","module:positional_audio","Client Audio"));
        var all=StudioFeatureIndex.search(entries,"");
        require(all.size()==4,"Routes are deduplicated, including case aliases");
        require(all.getFirst().title().equals("Armor")&&all.getLast().title().equals("Zoom"),"Full library is alphabetical");
        require(StudioFeatureIndex.search(entries,"GAMEPLAY smooth").getFirst().route().equals("module:zoom"),"Search matches category plus description words in any case");
        require(StudioFeatureIndex.search(entries,"positional audio").size()==1,"Module IDs and multiword names are discoverable");
        require(StudioFeatureIndex.search(entries,"nonexistent").isEmpty(),"A miss has an empty result set");
        require(StudioFeatureIndex.search(entries,"   ").size()==4,"Clearing search restores the whole list");
        var hud=new StudioHubViewState.State(2,"scoreboard","Layout","",125.5);
        StudioHubViewState.save("HUD",hud);
        StudioHubViewState.save("Gameplay",new StudioHubViewState.State(1,"zoom","Appearance","",0));
        require(StudioHubViewState.get("HUD").equals(hud),"Leaving HUD for Gameplay cannot replace HUD selection, tab or scroll");
        var library=new StudioHubViewState.State(0,"direction","Appearance","audio",246);
        StudioHubViewState.save("All features",library);
        require(StudioHubViewState.get("HUD").equals(hud)&&StudioHubViewState.get("All features").equals(library),"Library query and scroll belong to their own destination");
        for(int width:new int[]{160,240,320,426,640,854,1280,1920})for(int height:new int[]{90,180,240,360,720}){
            var layout=StudioFullscreenToolbar.of(width,height);
            require(layout.margin()>=0&&layout.height()>0,"Overlay dimensions are valid");
            require(layout.margin()+layout.backWidth()+layout.gap()<=layout.styleX(),"Back and Style never overlap");
            require(layout.styleX()+layout.styleWidth()+layout.gap()<=layout.saveX(),"Style and Save never overlap");
            require(layout.saveX()+layout.saveWidth()<=width-layout.margin(),"All controls fit inside the actual GUI width");
            require(layout.margin()+layout.height()<height,"Toolbar fits the actual GUI height");
        }
        System.out.println("PASS: "+checks+" library, per-category view state and fullscreen toolbar checks");
    }
}
