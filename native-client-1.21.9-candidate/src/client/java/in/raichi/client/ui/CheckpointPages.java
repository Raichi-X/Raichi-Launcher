package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ChatTools;
import in.raichi.client.tools.InventoryTools;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import java.util.List;

/** Dedicated pages for the checkpoint's native menus, camera, world and player tools. */
final class CheckpointPages {
    private static String particleId="minecraft:crit";
    private static String particleName(String id){return id.substring(id.indexOf(':')+1).replace('_',' ');}
    private CheckpointPages(){ }
    static boolean handles(String page){return List.of("Menus","Camera","World","Particles","BlockOutline","ChunkBorders","DroppedItems","Chat","Inventory","Tools","Animations").contains(page);}
    static int build(StudioSectionScreen screen,String page,int y){
        var c=RaichiClient.CONFIG;var mc=screen.client();
        switch(page){
            case "Menus"->{
                y=screen.button(()->"Native menu shade and accent",()->mc.setScreen(new StudioSectionScreen(screen,"NativeSurface")),y);
                y=screen.button(()->"Raichi accessibility settings",()->mc.setScreen(new AccessibilityScreen(screen)),y);
                y=screen.toggle("Vanilla menus & HUD · keep client tools",()->c.vanillaLook,()->c.vanillaLook=!c.vanillaLook,y);
                y=screen.toggle("Premium Minecraft controls",()->c.premiumGameButtons,()->c.premiumGameButtons=!c.premiumGameButtons,y);
                y=screen.toggle("Style native menus",()->c.styleVanillaMenus,()->c.styleVanillaMenus=!c.styleVanillaMenus,y);
                y=screen.selector("Game GUI size",List.of("0","1","2","3","4","5","6","7","8"),()->String.valueOf(mc.options.guiScale().get()),value->value.equals("0")?"Auto (Minecraft default)":value,value->{mc.options.guiScale().set(Integer.parseInt(value));mc.options.save();mc.resizeDisplay();},y);
                y=screen.button(()->"Minecraft video settings",()->mc.setScreen(new net.minecraft.client.gui.screens.options.VideoSettingsScreen(screen,mc,mc.options)),y);
                y=screen.button(()->"Minecraft controls & bindings",()->mc.setScreen(new net.minecraft.client.gui.screens.options.controls.KeyBindsScreen(screen,mc.options)),y);
                y=screen.button(()->"Minecraft narration & accessibility",()->mc.setScreen(new net.minecraft.client.gui.screens.options.AccessibilityOptionsScreen(screen,mc.options)),y);
                y=screen.button(()->"Resource packs",()->mc.setScreen(new net.minecraft.client.gui.screens.packs.PackSelectionScreen(mc.getResourcePackRepository(),repo->{mc.options.updateResourcePacks(repo);mc.setScreen(screen);},mc.getResourcePackDirectory(),net.minecraft.network.chat.Component.translatable("resourcePack.title"))),y);
                y=screen.toggle("Reduced motion",()->c.reducedMotion,()->c.reducedMotion=!c.reducedMotion,y);
            }
            case "Animations"->{
                y=module(screen,"First-person animation options","legacy_animations",y);
                y=screen.selector("Attack swing style",List.of("VANILLA","CLASSIC","SOFT","SHARP"),()->c.legacyAnimationStyle,CheckpointPages::pretty,v->c.legacyAnimationStyle=v,y);
                y=screen.toggle("Instant item swaps",()->c.legacyInstantItemSwap,()->c.legacyInstantItemSwap=!c.legacyInstantItemSwap,y);
            }
            case "Camera"->{
                y=module(screen,"Freelook","freelook",y);y=module(screen,"Snaplook","snaplook",y);
                y=screen.slider("Snaplook yaw",-180,180,5,c.snaplookYaw,v->c.snaplookYaw=v,v->Math.round(v)+"°",y);
                y=screen.slider("Snaplook pitch",-90,90,5,c.snaplookPitch,v->c.snaplookPitch=v,v->Math.round(v)+"°",y);
                y=screen.button(()->"Set camera bindings",()->mc.setScreen(new StudioBindingsScreen(screen)),y);
                y=module(screen,"FOV controls","fov",y);
                y=screen.slider("FOV multiplier",.5,1.5,.01,c.fovMultiplier,v->c.fovMultiplier=v,v->Math.round(v*100)+"%",y);
                y=screen.toggle("Movement FOV effects",()->c.fovMovementEffects,()->c.fovMovementEffects=!c.fovMovementEffects,y);
                y=module(screen,"Damage camera controls","hurt_cam",y);
                y=screen.slider("Damage camera strength",0,1,.01,c.hurtCamStrength,v->c.hurtCamStrength=v,v->Math.round(v*100)+"%",y);
            }
            case "World"->{
                y=module(screen,"World appearance","world_visuals",y);
                y=screen.toggle("Fixed sun / moon angle",()->c.worldTimeOverride,()->c.worldTimeOverride=!c.worldTimeOverride,y);
                y=screen.toggle("Match lighting to visual time",()->c.worldTimeLighting,()->c.worldTimeLighting=!c.worldTimeLighting,y);
                y=screen.slider("Visual time",0,23999,100,c.worldVisualTime,v->c.worldVisualTime=(int)v,v->Math.round(v)+" ticks",y);
                y=screen.selector("Weather",List.of("SERVER","CLEAR","RAIN","THUNDER"),()->c.worldWeather,CheckpointPages::pretty,v->c.worldWeather=v,y);
                y=screen.slider("Distance fog",.25,2,.05,c.worldFogDistance,v->c.worldFogDistance=v,v->Math.round(v*100)+"% of native distance",y);
                y=screen.toggle("Override sky color",()->c.worldSkyOverride,()->c.worldSkyOverride=!c.worldSkyOverride,y);
                y=screen.globalColor("Sky color",()->c.worldSkyArgb,v->c.worldSkyArgb=v,y);
                y=screen.toggle("Override fog color",()->c.worldFogOverride,()->c.worldFogOverride=!c.worldFogOverride,y);
                y=screen.globalColor("Fog color",()->c.worldFogArgb,v->c.worldFogArgb=v,y);
                y=screen.button(()->"Block outline settings",()->mc.setScreen(new StudioSectionScreen(screen,"BlockOutline")),y);
                y=screen.button(()->"Chunk border settings",()->mc.setScreen(new StudioSectionScreen(screen,"ChunkBorders")),y);
                y=screen.button(()->"Dropped item settings",()->mc.setScreen(new StudioSectionScreen(screen,"DroppedItems")),y);
                y=screen.button(()->"Particle editor",()->mc.setScreen(new StudioSectionScreen(screen,"Particles")),y);
                y=module(screen,"Minimum lighting","lighting",y);
                y=screen.slider("Minimum brightness",0,1,.01,c.minimumLight,v->c.minimumLight=v,v->Math.round(v*100)+"%",y);
            }
            case "BlockOutline"->{
                y=module(screen,"Block outline","block_outline",y);
                y=screen.toggle("Translucent block faces",()->c.blockOutlineFill,()->c.blockOutlineFill=!c.blockOutlineFill,y);
                y=screen.globalColor("Face color",()->c.blockFillArgb,v->c.blockFillArgb=v,y);
                y=screen.slider("Face opacity",0,.75,.01,c.blockFillOpacity,v->c.blockFillOpacity=v,v->Math.round(v*100)+"%",y);
                y=screen.globalColor("Outline color",()->c.blockOutlineArgb,v->c.blockOutlineArgb=v,y);
                y=screen.slider("Outline opacity",0,1,.01,c.blockOutlineOpacity,v->c.blockOutlineOpacity=v,v->Math.round(v*100)+"%",y);
                y=screen.slider("Outline thickness",.5,4,.25,c.blockOutlineWidth,v->c.blockOutlineWidth=v,v->v+"× native",y);
            }
            case "ChunkBorders"->{
                y=module(screen,"Chunk borders","chunk_borders",y);
                y=screen.slider("Surrounding chunk grid",0,2,1,c.chunkGridRadius,v->c.chunkGridRadius=(int)v,v->(int)v+" chunks each side",y);
                y=screen.toggle("All vertical sections",()->c.chunkAllSections,()->c.chunkAllSections=!c.chunkAllSections,y);
                y=screen.slider("Nearby band range",0,4,1,c.chunkBandRange,v->c.chunkBandRange=(int)v,v->(int)v+" sections each side",y);
                y=screen.toggle("Nearby section bands",()->c.chunkSectionBands,()->c.chunkSectionBands=!c.chunkSectionBands,y);
                y=screen.globalColor("Chunk border color",()->c.chunkBorderArgb,v->c.chunkBorderArgb=v,y);
                y=screen.slider("Chunk border opacity",0,1,.01,c.chunkBorderOpacity,v->c.chunkBorderOpacity=v,v->Math.round(v*100)+"%",y);
                y=screen.slider("Chunk border thickness",.5,4,.25,c.chunkBorderWidth,v->c.chunkBorderWidth=v,v->v+" px",y);
            }
            case "DroppedItems"->{
                y=module(screen,"Dropped item appearance","item_physics",y);
                y=screen.selector("Motion style",List.of("PHYSICS","SPIN","STATIC"),()->c.itemPhysicsMode,CheckpointPages::pretty,v->c.itemPhysicsMode=v,y);
                y=screen.toggle("Rest flat on the ground",()->c.itemPhysicsTilt,()->c.itemPhysicsTilt=!c.itemPhysicsTilt,y);
                y=screen.toggle("Buoyant motion in water",()->c.itemPhysicsWater,()->c.itemPhysicsWater=!c.itemPhysicsWater,y);
                y=screen.slider("Airborne item spin",0,3,.1,c.itemPhysicsSpin,v->c.itemPhysicsSpin=v,v->Math.round(v*100)+"%",y);
                y=screen.slider("Dropped item size",.5,2,.05,c.droppedItemScale,v->c.droppedItemScale=v,v->Math.round(v*100)+"%",y);
            }
            case "Particles"->{
                y=module(screen,"Particle appearance","particles",y);
                y=screen.selector("Particle",in.raichi.client.visual.ParticleAppearance.IDS,()->particleId,CheckpointPages::particleName,v->{particleId=v;mc.setScreen(new StudioSectionScreen(screen,"Particles"));},y);
                var rule=c.particleRules.get(particleId);
                y=screen.toggle("Customize this particle",()->rule.enabled,()->rule.enabled=!rule.enabled,y);
                y=screen.toggle("Hide this particle",()->rule.hidden,()->rule.hidden=!rule.hidden,y);
                y=screen.slider("Size",.25,3,.05,rule.scale,v->rule.scale=v,v->Math.round(v*100)+"%",y);
                y=screen.slider("Opacity",0,1,.01,rule.opacity,v->rule.opacity=v,v->Math.round(v*100)+"%",y);
                y=screen.toggle("Blend original color with tint",()->rule.tint,()->rule.tint=!rule.tint,y);
                y=screen.globalColor("Tint color",()->rule.argb,v->rule.argb=v,y);
                y=screen.slider("Amount",1,4,1,rule.multiplier,v->rule.multiplier=(int)v,v->(int)v+"× · extras capped at 160/sec",y);
                y=screen.button(()->"Reset this particle",()->{c.particleRules.put(particleId,new in.raichi.client.visual.ParticleRule());c.save();screen.message("Particle reset");mc.setScreen(new StudioSectionScreen(screen,"Particles"));},y);
            }
            case "Chat"->{
                y=module(screen,"Chat tools","chat_tools",y);
                y=screen.toggle("Message timestamps",()->c.chatTimestamps,()->c.chatTimestamps=!c.chatTimestamps,y);
                y=screen.textField("Aliases · !gg=Good game; /l=/login",c.chatAliases,2048,v->c.chatAliases=v,y);
                for(int i=0;i<8;i++){
                    final int index=i;
                    y=screen.textField("Quick message "+(i+1)+" · binding opens composer",ChatTools.template(i),256,v->{var values=new java.util.ArrayList<String>();for(int j=0;j<8;j++)values.add(j==index?v.replace('|',' '):ChatTools.template(j));c.chatTemplates=String.join("|",values);},y);
                }
                y=screen.button(()->"Search / copy session messages",()->mc.setScreen(new StudioChatHistoryScreen(screen)),y);
                y=screen.button(()->"Configure message bindings",()->mc.setScreen(new StudioBindingsScreen(screen)),y);
                y=screen.button(()->"Clear Raichi session history",()->{ChatTools.clear();screen.message("Session history cleared");},y);
            }
            case "Inventory"->{
                y=module(screen,"Inventory tools","inventory_tools",y);
                y=screen.textField("Find an item · name or installed item ID",InventoryTools.query,96,v->InventoryTools.query=v,y);
                y=screen.textField("Locked player slots · 0–8 hotbar, 9–35 inventory",c.inventoryLockedSlots,128,v->c.inventoryLockedSlots=v,y);
                y=screen.toggle("Protect selected items from drops",()->c.inventoryDropGuard,()->c.inventoryDropGuard=!c.inventoryDropGuard,y);
                y=screen.textField("Protected item IDs · separated by commas",c.inventoryProtectedItems,2048,v->c.inventoryProtectedItems=v,y);
                y=screen.textField("Preferred hotbar targets · player slot=hotbar slot (0–8)",c.inventorySwapBindings,512,v->c.inventorySwapBindings=v,y);
                y=module(screen,"Container content previews","item_tooltips",y);
                y=screen.button(()->"Assign hovered-slot lock key",()->mc.setScreen(new StudioBindingsScreen(screen)),y);
                y=screen.button(()->"Unlock all player slots",()->{c.inventoryLockedSlots="";c.save();mc.setScreen(new StudioSectionScreen(screen,"Inventory"));},y);
                y=screen.button(()->"Inventory HUD appearance",()->mc.setScreen(new HudEditorScreen(screen,"inventory","Properties")),y);
            }
            case "Tools"->{
                y=module(screen,"Surface minimap","minimap",y);
                y=screen.slider("Minimap size",66,198,3,c.minimapSize,v->c.minimapSize=(int)v,v->(int)v+" px",y);
                y=screen.button(()->"Minimap position & appearance",()->mc.setScreen(new HudEditorScreen(screen,"minimap","Properties")),y);
                y=module(screen,"Target information","target_info",y);
                y=screen.toggle("Block states and entity details",()->c.targetDetails,()->c.targetDetails=!c.targetDetails,y);
                y=module(screen,"Mount information","horse_stats",y);
                y=module(screen,"Waypoints","waypoints",y);
                y=screen.button(()->"Save a waypoint here",()->{var result=RaichiClient.WAYPOINTS.addCurrent(mc,"");screen.message(result==null?"Join a world to create a waypoint":"Waypoint saved");},y);
                y=screen.button(()->"Waypoint manager",()->mc.setScreen(new StudioSectionScreen(screen,"Module","waypoints")),y);
                y=module(screen,"Light-level overlay","light_overlay",y);
                y=screen.button(()->"Light overlay settings",()->mc.setScreen(new StudioSectionScreen(screen,"Module","light_overlay")),y);
                y=screen.button(()->"Installed tools & mod settings",()->mc.setScreen(new InstalledModsScreen(screen)),y);
            }
        }return y;
    }
    private static int module(StudioSectionScreen s,String label,String id,int y){return s.toggle(label,()->RaichiClient.CONFIG.enabled(id),()->RaichiClient.CONFIG.setEnabled(id,!RaichiClient.CONFIG.enabled(id)),y);}
    private static String pretty(String value){return value.charAt(0)+value.substring(1).toLowerCase(java.util.Locale.ROOT);}
    private static void particlePreview(GuiGraphics g,Font font,int x,int y,int w,int h){
        var rule=RaichiClient.CONFIG.particleRules.get(particleId);int cx=x+w/2,cy=y+h/2;
        StudioText.center(g,font,"PARTICLE APPEARANCE",cx,y+16,StudioTheme.TEXT);
        StudioText.center(g,font,particleName(particleId),cx,y+40,StudioTheme.MUTED);
        StudioText.rounded(g,x+12,y+74,w-24,Math.max(40,h-118),12,StudioTheme.RAISED);
        if(rule!=null&&!rule.hidden){int color=((int)(rule.opacity*255)<<24)|(rule.tint?rule.argb&0xFFFFFF:0xEEE9FF);int size=(int)Math.round(4*rule.scale);for(int i=0;i<24;i++){int px=cx+(int)(Math.sin(i*2.399)*(20+i*2)),py=cy+(int)(Math.cos(i*2.399)*(20+i));g.fill(px-size/2,py-size/2,px+size/2+1,py+size/2+1,color);}}
        StudioText.center(g,font,rule!=null&&rule.hidden?"Hidden · preview only":"Style preview · original in-game sprites retained",cx,y+h-22,StudioTheme.MUTED);
    }
    static void preview(GuiGraphics g,Font font,String page,int x,int y,int w,int h){
        if(page.equals("Particles")){particlePreview(g,font,x,y,w,h);return;}
        StudioIcons.draw(g,page,x+w/2-24,y+Math.max(0,h/4-48),48,StudioTheme.ACCENT);
        String[] lines=switch(page){
            case "Camera"->new String[]{"CAMERA, INDEPENDENT","Player aim remains unchanged","Bindings are unassigned by default","Release Hold to return instantly"};
            case "World"->new String[]{"YOUR VIEW OF THE WORLD","Local sun, moon, sky and weather","Server state stays authoritative","Water / lava fog remains native"};
            case "BlockOutline"->new String[]{"A CLEAR TARGET","Independent outline color and opacity","Thickness stays configurable","Original hit selection is retained"};
            case "ChunkBorders"->new String[]{"KNOW YOUR BOUNDARIES","Local chunk and section guides","Independent color and thickness","No chunk or world changes"};
            case "DroppedItems"->new String[]{"ITEMS WITH CHARACTER","Local item size and airborne spin","Original pickup and physics rules","Presentation only"};
            case "Chat"->new String[]{"CHAT, ORGANIZED","[12:34] Player: Good game!","Exact !aliases · eight composers","200 session messages · local only"};
            case "Inventory"->new String[]{"YOUR ITEMS, YOUR CONTROL","Search highlights matching slots","Locked slots keep their contents","Existing tooltip images are retained"};
            case "Tools"->new String[]{"WORLD-AWARE TOOLS","Target and mount information","World / dimension waypoints","Other mods retain their own tools"};
            default->new String[]{"MINECRAFT, YOUR WAY","Bold graphite presentation","Original actions and Mods entry","Vanilla and GUI size remain yours"};
        };
        int top=y+h/2;for(int i=0;i<lines.length;i++)StudioText.center(g,font,StudioText.fit(font,lines[i],w,i==0),x+w/2,top+i*24,i==0?StudioTheme.TEXT:StudioTheme.MUTED);
    }
}
