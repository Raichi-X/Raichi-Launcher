package in.raichi.client.layout;
import in.raichi.client.config.ClientConfig;
import java.util.List;
import java.util.Set;
import java.util.Locale;
/** Explicit visual presets; gameplay modules and named layouts stay independent. */
public final class HudLayoutManager {
 private static final List<String> LEGACY_HUD=List.of("info_panel","coordinates","fps","fps_average","fps_low","frame_time","cps","cps_left","cps_right","x_coordinate","y_coordinate","z_coordinate","keystrokes","ping","armor","potions","walking","sprint_status","crouch_status","clock","direction","biome","speed","session","memory","performance","inventory","action_bar","waypoints","server_status","replay_status","voice_status","creator_status");
 public static List<String> layouts(){return List.of("Clean","Minimal","PvP","Survival","Streamer","Premium","Movement only","Walking only","Creator","Compact");}
 public void apply(ClientConfig c,String requested){
  String name=layouts().stream().filter(x->x.equalsIgnoreCase(requested==null?"":requested.trim())).findFirst().orElse("Premium");
  for(String id:LEGACY_HUD)c.hud.remove(id);for(var widget:in.raichi.client.RaichiClient.HUD.widgets())c.hud.remove(widget.id());
   for(String id:ClientConfig.knownModules())c.placement(id);
  Set<String> visible=switch(name.toLowerCase(Locale.ROOT)){
   case "pvp" -> Set.of("fps","cps","keystrokes","ping","armor");
   case "survival" -> Set.of("coordinates","direction","biome","armor","clock");
   case "walking only", "movement only" -> Set.of("walking");
   case "creator", "streamer" -> Set.of("fps","session","replay_status","voice_status");
   case "clean" -> Set.of("fps","walking","coordinates");
   default -> Set.of("fps");
  };
  for(String id:LEGACY_HUD)c.modules.put(id,visible.contains(id));
   for(var widget:in.raichi.client.RaichiClient.HUD.widgets())c.modules.put(widget.id(),visible.contains(widget.id()));
  c.hudSmartInfoPanel=false;c.hudGlobalScale=1;c.hudAccentBar=false;
  c.globalHudAppearance=in.raichi.client.hud.HudAppearance.reference();
  place(c,"fps",12,12,"TOP_RIGHT",1);
  place(c,"walking",0,12,"TOP_CENTER",1);
  place(c,"cps",12,37,"TOP_LEFT",1);
  place(c,"keystrokes",12,12,"BOTTOM_LEFT",.9);
  place(c,"ping",12,38,"TOP_RIGHT",1);
  place(c,"armor",12,70,"TOP_RIGHT",1);
  place(c,"potions",12,132,"TOP_RIGHT",1);
  place(c,"x_coordinate",12,12,"TOP_LEFT",1);
  place(c,"coordinates",12,12,"TOP_LEFT",1);
  place(c,"y_coordinate",12,37,"TOP_LEFT",1);
  place(c,"z_coordinate",12,62,"TOP_LEFT",1);
  place(c,"direction",0,12,"TOP_CENTER",1);
  place(c,"biome",12,62,"TOP_LEFT",1);
  place(c,"clock",12,12,"TOP_RIGHT",1);
  place(c,"session",12,12,"BOTTOM_RIGHT",.9);
  place(c,"replay_status",12,38,"TOP_RIGHT",.9);
  place(c,"voice_status",12,64,"TOP_RIGHT",.9);
  if(name.equals("PvP"))place(c,"fps",12,12,"TOP_LEFT",1);
  if(name.equals("Compact"))c.placement("fps").scale=.8;
  // Stack each preset column with measured sizes instead of fixed overlapping offsets.
   int viewportWidth=net.minecraft.client.Minecraft.getInstance().getWindow().getGuiScaledWidth();
   int viewportHeight=net.minecraft.client.Minecraft.getInstance().getWindow().getGuiScaledHeight();
   in.raichi.client.RaichiClient.HUD.freezeEditor(false);
   java.util.Map<String,Integer> stacks=new java.util.HashMap<>();
   for(var widget:in.raichi.client.RaichiClient.HUD.widgets())if(visible.contains(widget.id())){
    var p=c.placement(widget.id());String column=p.anchor;int next=stacks.getOrDefault(column,12);
    int h=in.raichi.client.RaichiClient.HUD.placementBounds(widget,viewportWidth,viewportHeight).height();
    p.y=next;stacks.put(column,next+h+8);
   }
   c.hudProfile=name;c.save();
 }
 private static void place(ClientConfig c,String id,int x,int y,String anchor,double scale){
  ClientConfig.HudPlacement p=c.placement(id);p.x=x;p.y=y;p.anchor=anchor;p.scale=scale;
  in.raichi.client.hud.HudAppearance.copy(c.globalHudAppearance,p);
  p.appearanceOverride=false;
 }
}
