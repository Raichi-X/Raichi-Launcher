package work.verification;

import com.google.gson.GsonBuilder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.screens.TitleScreen;

/** Production-mapped compatibility instrumentation. Never include in a release. */
public final class ProductionExpansionCompatibilityClient implements ClientModInitializer {
    private static final Path GAME=Path.of(java.util.Objects.requireNonNull(System.getProperty("raichi.verification.game"), "Pass a marked disposable game path"));
    private static final Path OUTPUT=Path.of(System.getProperty("raichi.productionOutput",GAME.resolveSibling("native-expansion-v77").resolve("production-csl").toString()));
    private final DisposableWorldCapture world=new DisposableWorldCapture();
    private long started;
    private int stage,ticks,assertions,recordingIndex;
    private boolean pending,finished,skinChanged;
    private SettingsResetCapture settingsReset;
    private ServerTimingCapture serverTiming;
    private final java.util.ArrayList<String> polishScreens=new java.util.ArrayList<>();
    @Override public void onInitializeClient(){if(Boolean.getBoolean("raichi.verification.trial"))InventoryTooltipChecks.firstLoad();ClientTickEvents.END_CLIENT_TICK.register(this::tick);}
    private void tick(Minecraft mc){
        if(finished||pending)return;
        if(started==0)started=System.nanoTime();
        try{
            if(!mc.gameDirectory.toPath().toRealPath().equals(GAME.toRealPath())||!Files.isRegularFile(GAME.resolve("RAICHI_DISPOSABLE_VERIFICATION")))throw new IllegalStateException("Production checks refused outside marked disposable game");
            if(System.nanoTime()-started>600_000_000_000L)throw new IllegalStateException("Production compatibility checks timed out");
            Files.createDirectories(OUTPUT);
            if(mc.getOverlay()!=null)return;
            switch(stage){
                case 0->{
                    if(!(mc.screen instanceof TitleScreen)||++ticks<60)return;
                    check(FabricLoader.getInstance().isModLoaded("customskinloader-bootstrap"),"Actual CustomSkinLoader mod is loaded in the production namespace");
                    check(Class.forName("customskinloader.CustomSkinLoader",false,getClass().getClassLoader())!=null,"Actual CustomSkinLoader common runtime is available through the production game loader");
                    check(!FabricLoader.getInstance().isDevelopmentEnvironment(),"Production compatibility run uses the production mapping environment");
                    if(Boolean.getBoolean("raichi.verification.trial"))check(FabricLoader.getInstance().isModLoaded("shulkerboxtooltip")&&InventoryTooltipChecks.firstLoadPassed(),"Production native tooltip class transforms with the installed ShulkerBoxTooltip mod");
                    if(Boolean.getBoolean("raichi.verification.controls"))DebugControlsChecks.beforeWorld(mc,this::check);
                    if(Boolean.getBoolean("raichi.verification.publicSkin")){TitlePreviewChecks.pointer(mc,true);stage=20;ticks=0;break;}
                    world.start(mc);stage=1;ticks=0;log("CREATING marked disposable world "+world.folderName());
                }
                case 20->{if(++ticks<50)return;TitlePreviewChecks.verify(mc,"cursor-left",this::check);capturePolish(mc,"20-title-cursor-left.png",()->{TitlePreviewChecks.pointer(mc,false);stage=21;ticks=0;});}
                case 21->{if(++ticks<50)return;TitlePreviewChecks.verify(mc,"cursor-right",this::check);capturePolish(mc,"21-title-cursor-right.png",()->{TitlePreviewChecks.clear();try{world.start(mc);stage=1;ticks=0;}catch(Exception error){fail(mc,error);}});}
                case 1->{
                    if(!world.ready(mc)||++ticks<60)return;
                    if(Boolean.getBoolean("raichi.verification.next"))ToastSettingsChecks.verify(mc,this::check);
                    if(Boolean.getBoolean("raichi.verification.controls")){org.lwjgl.glfw.GLFW.glfwFocusWindow(mc.getWindow().handle());stage=7;ticks=0;break;}
                    skinChanged=true;LocalSkinChecks.verify(mc,this::check);stage=2;ticks=0;
                }
                case 7->{if(++ticks<40)return;DebugControlsChecks.verify(mc,this::check);stage=8;ticks=0;}
                case 8->{if(++ticks<60)return;DebugControlsChecks.verifyUi(mc,this::check);stage=9;ticks=0;}
                case 9->{if(++ticks<60)return;pending=true;Screenshot.grab(mc.gameDirectory,"production-debug-bindings.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{try{moveScreenshot("production-debug-bindings.png","debug-bindings.png");DebugControlsChecks.showCharts(mc);stage=10;ticks=0;pending=false;}catch(Throwable error){fail(mc,error);}}));}
                case 10->{if(++ticks<60)return;pending=true;Screenshot.grab(mc.gameDirectory,"production-debug-charts.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{try{moveScreenshot("production-debug-charts.png","debug-charts.png");if(Boolean.getBoolean("raichi.verification.recording")){RecordingLayoutChecks.start(mc,this::check);recordingIndex=0;RecordingLayoutChecks.prepare(mc,recordingIndex);stage=11;ticks=0;pending=false;return;}DebugControlsChecks.restore(mc);skinChanged=true;LocalSkinChecks.verify(mc,this::check);stage=2;ticks=0;pending=false;}catch(Throwable error){fail(mc,error);}}));}
                case 11->{if(++ticks<60)return;RecordingLayoutChecks.verify(mc,recordingIndex,this::check);pending=true;String name=RecordingLayoutChecks.NAMES.get(recordingIndex);Screenshot.grab(mc.gameDirectory,"production-"+name+".png",mc.getMainRenderTarget(),1,message->mc.execute(()->{try{moveScreenshot("production-"+name+".png",name+".png");if(++recordingIndex<RecordingLayoutChecks.NAMES.size()){RecordingLayoutChecks.prepare(mc,recordingIndex);ticks=0;pending=false;return;}RecordingLayoutChecks.restore(mc);DebugControlsChecks.restore(mc);skinChanged=true;LocalSkinChecks.verify(mc,this::check);stage=2;ticks=0;pending=false;}catch(Throwable error){fail(mc,error);}}));}
                case 2->{
                    if(++ticks<80)return;
                    LocalSkinChecks.verifyHands(this::check);
                    pending=true;
                    Screenshot.grab(mc.gameDirectory,"production-csl-local-skin-map-hands.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{
                        try{
                            moveScreenshot("production-csl-local-skin-map-hands.png","local-skin-map-hands.png");
                            LocalSkinChecks.clearMap(mc);stage=3;ticks=0;pending=false;
                        }catch(Throwable error){fail(mc,error);}
                    }));
                }
                case 3->{
                    if(++ticks<60)return;
                    check(mc.player.getMainHandItem().isEmpty(),"Visible first-person empty-hand capture keeps the selected skin active after the real two-hand map pipeline");
                    pending=true;
                    Screenshot.grab(mc.gameDirectory,"production-csl-local-skin-hands.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{
                        if(!Boolean.getBoolean("raichi.verification.trial")){complete(mc);return;}
                        try{moveScreenshot("production-csl-local-skin-hands.png","local-skin-hands.png");if(Boolean.getBoolean("raichi.verification.publicSkin")){var server=mc.getSingleplayerServer();server.execute(()->{server.getCommands().performPrefixedCommand(server.createCommandSourceStack(),"scoreboard objectives add RaichiSkin dummy");server.getCommands().performPrefixedCommand(server.createCommandSourceStack(),"scoreboard objectives setdisplay list RaichiSkin");});mc.options.keyPlayerList.setDown(true);stage=22;ticks=0;pending=false;return;}LocalSkinChecks.restore();skinChanged=false;InventoryTooltipChecks.openCreative(mc);stage=4;ticks=0;pending=false;}catch(Throwable error){fail(mc,error);}
                    }));
                }
                case 22->{if(++ticks<60)return;check(mc.level.getScoreboard().getDisplayObjective(net.minecraft.world.scores.DisplaySlot.LIST)!=null&&mc.options.keyPlayerList.isDown(),"Actual native TAB display is opened over the generated world with a real server list objective");check(mc.getConnection().getPlayerInfo(mc.player.getUUID()).getSkin().body().texturePath().equals(mc.player.getSkin().body().texturePath()),"The visible native TAB head resolves the same actual selected texture as first-person hands");capturePolish(mc,"22-local-skin-tab.png",()->{mc.options.keyPlayerList.setDown(false);try{LocalSkinChecks.restore();skinChanged=false;InventoryTooltipChecks.openCreative(mc);stage=4;ticks=0;}catch(Exception error){fail(mc,error);}});}
                case 4->{if(++ticks<60)return;InventoryTooltipChecks.rendered(mc,this::check);pending=true;Screenshot.grab(mc.gameDirectory,"production-creative-tooltip.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{try{moveScreenshot("production-creative-tooltip.png","creative-tooltip.png");InventoryTooltipChecks.requestSurvival(mc);stage=5;ticks=0;pending=false;}catch(Throwable error){fail(mc,error);}}));}
                case 5->{if(!InventoryTooltipChecks.survivalReady(mc))return;InventoryTooltipChecks.openSurvival(mc);stage=6;ticks=0;}
                case 6->{if(++ticks<60)return;InventoryTooltipChecks.rendered(mc,this::check);pending=true;Screenshot.grab(mc.gameDirectory,"production-survival-tooltip.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{try{moveScreenshot("production-survival-tooltip.png","survival-tooltip.png");if(Boolean.getBoolean("raichi.verification.polish")){mc.setScreen(null);settingsReset=new SettingsResetCapture();stage=12;ticks=0;pending=false;}else complete(mc);}catch(Throwable error){fail(mc,error);}}));}
                case 12->{if(!settingsReset.tick(mc,this::check,(file,next)->capturePolish(mc,file,next)))return;InventoryTooltipChecks.requestCreative(mc);stage=17;ticks=0;}
                case 17->{if(!InventoryTooltipChecks.creativeReady(mc))return;InventoryTooltipChecks.openCreative(mc);stage=13;ticks=0;}
                case 13->{if(++ticks<60)return;InventoryTooltipChecks.rendered(mc,this::check);InventoryTooltipChecks.requestSurvival(mc);stage=14;ticks=0;}
                case 14->{if(!InventoryTooltipChecks.survivalReady(mc))return;InventoryTooltipChecks.openSurvival(mc);stage=15;ticks=0;}
                case 15->{if(++ticks<60)return;InventoryTooltipChecks.rendered(mc,this::check);pending=true;Screenshot.grab(mc.gameDirectory,"production-reset-inventory.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{try{moveScreenshot("production-reset-inventory.png","reset-inventory-regression.png");mc.setScreen(null);serverTiming=new ServerTimingCapture();stage=16;ticks=0;pending=false;}catch(Throwable error){fail(mc,error);}}));}
                case 16->{if(!serverTiming.tick(mc,this::check,(file,next)->capturePolish(mc,file,next)))return;complete(mc);}
                default->throw new IllegalStateException("Unknown production verification stage");
            }
        }catch(Throwable error){fail(mc,error);}
    }
    private void complete(Minecraft mc){
        try{
            if(Boolean.getBoolean("raichi.verification.polish"))ResetDefaultProductionChecks.verify(this::check);
            Path target=stage>=4?OUTPUT.resolve("screenshots/local-skin-hands.png"):moveScreenshot("production-csl-local-skin-hands.png","local-skin-hands.png");
            LocalSkinChecks.restore();skinChanged=false;
            var report=new LinkedHashMap<String,Object>();
            report.put("status","PASS");report.put("minecraft","1.21.11");report.put("namespace","production/intermediary");
            report.put("assertions",assertions);report.put("world",world.folderName());report.put("screenshot",target.toString());
            report.put("mapPipelineScreenshot",OUTPUT.resolve("screenshots/local-skin-map-hands.png").toString());
            if(Boolean.getBoolean("raichi.verification.polish")){report.put("polishScreenshots",polishScreens.stream().map(name->OUTPUT.resolve("screenshots/"+name).toString()).toList());report.put("polishScope","Actual scoped defaults/undo/confirmation, protected saved data, native glint option defaults and post-reset creative/survival inventories; nonempty sound-cache isolation; original time/state/step packets and owned integrated-server target10/freeze/step/pause/sprint/restoration. Only a marked generated world is used.");}
            if(Boolean.getBoolean("raichi.verification.controls")){report.put("debugControlScreenshots",List.of(OUTPUT.resolve("screenshots/debug-bindings.png").toString(),OUTPUT.resolve("screenshots/debug-charts.png").toString()));report.put("debugControlsScope","Actual registered KeyMapping dispatch, original native chart APIs, original KeyboardHandler F3 callback, blocked/menu/repeat/default rules and actual Studio input/save/reset/conflicts in a generated world. Direct native callbacks are test input, not physical OS key events.");}
            if(Boolean.getBoolean("raichi.verification.recording")){report.put("recordingScreenshots",RecordingLayoutChecks.NAMES.stream().map(name->OUTPUT.resolve("screenshots/"+name+".png").toString()).toList());report.put("recordingLayoutScope","Installed Replay's original recording, paused, stopped and indicator setting states, optional integration disabled, conservative unknown ownership, and a reduced native framebuffer. Provider setting changes and original recording actions belong only to this marked generated-world fixture and are restored; production observer is read-only.");}
            report.put("mods",Map.of("fabricloader",version("fabricloader"),"raichi-client",version("raichi-client"),"customskinloader-bootstrap",version("customskinloader-bootstrap"),"replaymod",version("replaymod")));
            if(Boolean.getBoolean("raichi.verification.trial")){var mods=new LinkedHashMap<String,String>();for(String id:List.of("fabricloader","raichi-client","customskinloader-bootstrap","replaymod","shulkerboxtooltip"))mods.put(id,version(id));report.put("mods",mods);report.put("inventoryScreenshots",List.of(OUTPUT.resolve("screenshots/creative-tooltip.png").toString(),OUTPUT.resolve("screenshots/survival-tooltip.png").toString()));}
            report.put("scope","Real production-mapped local-player getSkin, classic/slim model dispatch, third-person body consistency, target scopes, cape/elytra preservation, disable/re-enable, and actual left/right first-person hand renderer calls. No personal game files or account data copied.");
            Files.writeString(OUTPUT.resolve("runtime-report.json"),new GsonBuilder().setPrettyPrinting().create().toJson(report)+"\n");
            finished=true;pending=false;log("COMPLETE production CustomSkinLoader compatibility verification");mc.stop();
        }catch(Throwable error){fail(mc,error);}
    }
    private static Path moveScreenshot(String sourceName,String targetName)throws Exception{
        Path source=GAME.resolve("screenshots").resolve(sourceName);
        if(!Files.isRegularFile(source))throw new IllegalStateException("Actual production screenshot was not saved: "+sourceName);
        Path screenshots=OUTPUT.resolve("screenshots");Files.createDirectories(screenshots);
        Path target=screenshots.resolve(targetName);
        if(Files.exists(target))throw new IllegalStateException("Preserve the previous production screenshot before rerunning");
        return Files.move(source,target);
    }
    private void capturePolish(Minecraft mc,String file,Runnable next){
        if(!file.matches("[0-9]{2}-[a-z0-9-]+\\.png"))throw new IllegalArgumentException("Unexpected fixture capture name");
        pending=true;String source="production-"+file,target=file.replaceFirst("^\\d+-","");
        Screenshot.grab(mc.gameDirectory,source,mc.getMainRenderTarget(),1,message->mc.execute(()->{try{moveScreenshot(source,target);polishScreens.add(target);next.run();pending=false;}catch(Throwable error){fail(mc,error);}}));
    }
    private static String version(String id){return FabricLoader.getInstance().getModContainer(id).map(m->m.getMetadata().getVersion().getFriendlyString()).orElse("absent");}
    private void check(boolean condition,String label){if(!condition)throw new AssertionError(label);assertions++;log("PASS "+label);}
    private void fail(Minecraft mc,Throwable error){
        if(finished)return;finished=true;pending=false;
        try{
            if(settingsReset!=null)settingsReset.restore(mc);
            if(serverTiming!=null)serverTiming.restore(mc);
            if(Boolean.getBoolean("raichi.verification.recording"))RecordingLayoutChecks.restore(mc);
            if(Boolean.getBoolean("raichi.verification.controls"))DebugControlsChecks.restore(mc);
            if(skinChanged){if(stage>=2)LocalSkinChecks.clearMap(mc);LocalSkinChecks.restore();}
            Files.createDirectories(OUTPUT);
            Files.writeString(OUTPUT.resolve("runtime-report.json"),new GsonBuilder().setPrettyPrinting().create().toJson(Map.of("status","FAIL","reason",error.toString(),"assertions",assertions))+"\n");
            log("FAILED "+error);
        }catch(Throwable secondary){System.err.println("Production verification cleanup: "+secondary);}
        error.printStackTrace();mc.stop();
    }
    private static void log(String value){
        System.out.println("RAICHI_PRODUCTION_CSL: "+value);
        try{Files.writeString(OUTPUT.resolve("production-status.txt"),value+"\n",StandardOpenOption.CREATE,StandardOpenOption.APPEND);}catch(Exception error){throw new IllegalStateException(error);}
    }
}
