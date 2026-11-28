package in.raichi.client.ui;

import in.raichi.client.launcher.ProfileSwitchBridge;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.ConfirmScreen;
import net.minecraft.network.chat.Component;
import java.util.*;

/** Saved launcher setups are distinct from live HUD/client layout profiles. */
public final class LauncherProfilesScreen extends StudioScreen {
    private final Screen parent;private final List<RaichiButton> buttons=new ArrayList<>();private int page;private Object shown;private String shownStatus="";private boolean shownBusy;
    public LauncherProfilesScreen(Screen parent){super(Component.literal("Raichi / Launcher profiles"));this.parent=parent;ProfileSwitchBridge.refresh();}
    private void button(String text,int x,int y,int w,Runnable action){var b=RaichiButton.create(Component.literal(text),ignored->action.run()).bounds(x,y,w,30).build();buttons.add(b);addRenderableWidget(b);}
    @Override protected void initStudio(){
        buttons.clear();StudioNavigation.add(this,parent,width,"Profiles",this::addRenderableWidget);
        button("Done",width-88,12,76,this::onClose);button("Refresh",width-184,12,88,()->{ProfileSwitchBridge.refresh();});headerSearch.setHint(Component.literal("Search launcher profiles…"));headerSearch.setResponder(value->{page=0;rebuild();});
        var view=ProfileSwitchBridge.view();shown=view;shownStatus=ProfileSwitchBridge.status();shownBusy=ProfileSwitchBridge.busy();var rows=view.profiles().stream().filter(p->(p.name()+" "+p.version()+" "+p.loader()).toLowerCase(Locale.ROOT).contains(headerSearch.getValue().toLowerCase(Locale.ROOT))).toList();
        int count=Math.max(1,(height-215)/58);page=Math.clamp(page,0,Math.max(0,(rows.size()-1)/count));
        for(int i=page*count;i<Math.min(rows.size(),(page+1)*count);i++){
            var row=rows.get(i);int y=140+(i-page*count)*58;
            button(row.name()+" · "+row.version()+" · "+row.loader()+(row.id().equals(view.current())?" · Current":""),16,y,width-32,()->confirm(row));
            buttons.getLast().active=view.available()&&!row.id().equals(view.current())&&!ProfileSwitchBridge.busy();
        }
        if(rows.size()>count){button("Previous",16,height-58,108,()->{page--;rebuild();});buttons.getLast().active=page>0;button("Next",132,height-58,108,()->{page++;rebuild();});buttons.getLast().active=(page+1)*count<rows.size();}
        if(ProfileSwitchBridge.busy())button("Cancel switch",width-164,height-58,148,()->{ProfileSwitchBridge.cancel();});
    }
    private void rebuild(){String search=headerSearch.getValue();clearStudioWidgets();initStudio();if(!headerSearch.getValue().equals(search))headerSearch.setValue(search);}
    private void confirm(ProfileSwitchBridge.Entry row){minecraft.setScreen(new ConfirmScreen(accepted->{minecraft.setScreen(this);if(accepted){ProfileSwitchBridge.begin(row.id());rebuild();}},Component.literal("Save and switch to "+row.name()+"?"),Component.literal("Minecraft will disconnect, save your current world and close. Raichi will then prepare and launch "+row.version()+" ("+row.loader()+"). Downloads may be needed. Your current world or server will not reopen automatically. Keep the launcher open."),Component.literal("Save & switch"),Component.literal("Stay here")));}
    @Override public void tick(){super.tick();if(shown!=ProfileSwitchBridge.view()||!shownStatus.equals(ProfileSwitchBridge.status())||shownBusy!=ProfileSwitchBridge.busy())rebuild();}
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        StudioText.heading(g,font,"Launcher profiles",16,55);var view=ProfileSwitchBridge.view();StudioText.draw(g,font,view.available()?"Save and restart into another Minecraft setup":"Launcher connection",16,82,StudioTheme.MUTED,false);
        String message=ProfileSwitchBridge.status().isBlank()?view.message():ProfileSwitchBridge.status();var lines=font.split(StudioText.component(message,false),Math.max(100,width-32));int y=104;for(var line:lines){g.drawString(font,line,16,y,StudioTheme.MUTED,false);y+=11;if(y>133)break;}
        for(var button:buttons)button.render(g,mx,my,dt);
        if(view.profiles().isEmpty())StudioText.draw(g,font,"Open Raichi, then use Refresh. Saved HUD layouts remain available.",16,160,StudioTheme.MUTED,false);
        if(view.total()>view.profiles().size())StudioText.draw(g,font,"Showing the first "+view.profiles().size()+" profiles. Open the launcher for the full library.",16,height-80,StudioTheme.MUTED,false);
    }
    @Override protected void closeStudio(){minecraft.setScreen(parent);}
}
