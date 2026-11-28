package work.verification;
import net.minecraft.network.chat.Component;

import in.raichi.client.RaichiClient;
import in.raichi.client.hud.HudVisualRenderer;
import in.raichi.client.ui.CrosshairStudioScreen;
import in.raichi.client.ui.HudEditorScreen;
import in.raichi.client.ui.StudioModulesScreen;
import in.raichi.client.ui.StudioSectionScreen;
import in.raichi.client.ui.StudioWidgetsScreen;
import in.raichi.client.ui.StudioHubScreen;
import in.raichi.client.ui.StudioNavigation;
import in.raichi.client.ui.StudioFontPipeline;
import in.raichi.client.ui.ModuleSettingsScreen;
import in.raichi.client.ui.RaichiButton;
import in.raichi.client.ui.StudioScreen;
import in.raichi.client.ui.StudioColors;
import com.google.gson.JsonParser;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.KeyMapping;
import com.mojang.blaze3d.platform.InputConstants;
import org.lwjgl.glfw.GLFW;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.core.component.DataComponents;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;
import java.util.IdentityHashMap;
import java.util.Map;
import java.util.function.Supplier;
import java.util.function.BooleanSupplier;

/** Disposable verification mod. Never package this in the client deliverable. */
public final class NativeCaptureClient implements ClientModInitializer {
    private record Capture(String file,Supplier<Screen> screen,String tab,String route,int width,int height) {
        Capture(String file,Supplier<Screen> screen,String tab,String route){this(file,screen,tab,route,1600,900);}
    }
    private final List<Capture> captures=List.of(
        new Capture("00-title-menu.png",()->new TitleScreen(),null,null),
        new Capture("00a-title-cursor-left.png",()->new TitleScreen(),"$cursor:left",null),
        new Capture("00a-title-cursor-right.png",()->new TitleScreen(),"$cursor:right",null),
        new Capture("00b-options-fov.png",()->{var mc=Minecraft.getInstance();mc.options.fov().set(90);return new net.minecraft.client.gui.screens.options.OptionsScreen(new TitleScreen(),mc.options);},null,null),
        new Capture("00c-accessibility-sprint.png",()->new net.minecraft.client.gui.screens.options.AccessibilityOptionsScreen(new TitleScreen(),Minecraft.getInstance().options),null,null),
        new Capture("00-multiplayer-menu.png",()->new net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen(new TitleScreen()),null,null),
        new Capture("01-hud-hub.png",()->new StudioHubScreen(null,"HUD"),null,"Edit layout"),
        new Capture("01b-hud-compass-inspector.png",()->new StudioHubScreen(null,"HUD"),"Equipment and location|Compass",null),
        new Capture("01c-hud-armor-inspector.png",()->new StudioHubScreen(null,"HUD"),"Equipment and location|Armor","Widget settings"),
        new Capture("01d-hud-layout-inspector.png",()->new StudioHubScreen(null,"HUD"),"Equipment and location|Compass|Layout",null),
        new Capture("01e-hud-server-elements.png",()->new StudioHubScreen(null,"HUD"),"Server elements",null),
        new Capture("01f-hud-status-detail.png",()->new StudioHubScreen(null,"HUD"),"Status and detail",null),
        new Capture("01g-hud-fullscreen-preview.png",()->new StudioHubScreen(null,"HUD"),"Preview fullscreen","Back"),
        new Capture("02-gameplay-hub.png",()->new StudioHubScreen(null,"Gameplay"),null,"Crosshair"),
        new Capture("02b-gameplay-keyboard-navigation.png",()->new StudioHubScreen(null,"HUD"),"$keyboard:Gameplay",null),
        new Capture("02c-gameplay-tools.png",()->new StudioHubScreen(null,"Gameplay"),"Tools for play","Timers"),
        new Capture("03-visuals-hub.png",()->new StudioHubScreen(null,"Visuals"),null,"Particles"),
        new Capture("03b-visuals-items-motion.png",()->new StudioHubScreen(null,"Visuals"),"Items and motion",null),
        new Capture("03c-visuals-effects-models.png",()->new StudioHubScreen(null,"Visuals"),"Effects and models",null),
        new Capture("03d-visuals-selection.png",()->new StudioHubScreen(null,"Visuals"),"Selection displays",null),
        new Capture("04-client-hub.png",()->new StudioHubScreen(null,"Client"),null,"Client appearance"),
        new Capture("04b-client-communication.png",()->new StudioHubScreen(null,"Client"),"Communication and comfort",null),
        new Capture("04c-client-create.png",()->new StudioHubScreen(null,"Client"),"Create and personalize",null),
        new Capture("04d-client-resources.png",()->new StudioHubScreen(null,"Client"),"Resources and advanced options",null),
        new Capture("04e-connection-recovery.png",()->new StudioSectionScreen(null,"Connection"),null,null),
        new Capture("04f-death-history.png",()->new StudioSectionScreen(null,"Deaths"),null,null),
        new Capture("04g-debug-display.png",()->new StudioSectionScreen(null,"Debug"),null,null),
        new Capture("04h-debug-fields.png",()->new StudioSectionScreen(null,"Debug"),"Fields",null),
        new Capture("04i-debug-controls.png",()->new StudioSectionScreen(null,"Debug"),"Controls",null),
        new Capture("04j-notifications-position.png",()->new StudioSectionScreen(null,"Notifications"),null,null),
        new Capture("04k-notifications-types.png",()->new StudioSectionScreen(null,"Notifications"),"Types",null),
        new Capture("04l-notifications-timing.png",()->new StudioSectionScreen(null,"Notifications"),"Timing",null),
        new Capture("04m-idle-hud.png",()->new StudioSectionScreen(null,"IdleHud"),null,null),
        new Capture("05-armor-general.png",()->ModuleSettingsScreen.forModule(null,"armor"),"General",null),
        new Capture("06-potions-general.png",()->ModuleSettingsScreen.forModule(null,"potions"),"General",null),
        new Capture("07-compass-general.png",()->ModuleSettingsScreen.forModule(null,"direction"),"General",null),
        new Capture("08-scoreboard-general.png",()->ModuleSettingsScreen.forModule(null,"scoreboard"),"General",null),
        new Capture("09-hud-editor.png",()->new HudEditorScreen(null,"armor"),null,null),
        new Capture("10-crosshair.png",()->new CrosshairStudioScreen(null),null,null),
        new Capture("11-armor-appearance.png",()->ModuleSettingsScreen.forModule(null,"armor"),"Appearance",null),
        new Capture("12-potions-layout.png",()->ModuleSettingsScreen.forModule(null,"potions"),"Layout",null),
        new Capture("13-widget-library.png",()->new StudioWidgetsScreen(null),null,"Settings"),
        new Capture("14-module-library.png",()->new StudioModulesScreen(null),null,"Settings"),
        new Capture("15-mod-controls.png",()->new OptionalControlsScreen(),null,null),
        new Capture("16-hud-small-960x540.png",()->new StudioHubScreen(null,"HUD"),null,null,960,540),
        new Capture("17-widget-library-scrolled.png",()->new StudioWidgetsScreen(null),"$scroll",null,960,540),
        new Capture("18-widget-card-palette.png",()->new HudEditorScreen(null,"armor","Properties"),"Card|$palette:Card color","$paletteCommit"),
        new Capture("19-widget-card-background.png",()->new HudEditorScreen(null,"armor","Properties"),"Card",null)
    );
    private int index=-1,ticks,total,assertions,prepareIndex,checkAt;
    private boolean pending,failed,controlsChecked,prepared,scrollRequired;
    private final Map<AbstractWidget,Integer> beforeScroll=new IdentityHashMap<>();
    private Path output;
    private long startedAt;
    private DisposableWorldCapture world;private RecoveryCapture recovery;private ToolsCapture tools;private boolean toolsDone;private IdleHudCapture idle;private boolean idleDone;private DebugDetailsCapture debugDetails;private boolean debugDetailsDone;
    private LogCareCapture logCare;private boolean logCareDone;
    private ServerTimingCapture serverTiming;private boolean serverTimingDone;
    private SettingsResetCapture settingsReset;private boolean settingsResetDone;
    private TrainingCapture training;private boolean trainingDone;
    private VanillaAppearanceCapture vanillaAppearance;private boolean vanillaAppearanceDone;
    private PositiveProfileSwitchCapture positiveProfileSwitch;
    private VisibleItemsCapture visibleItems;private boolean visibleItemsDone;
    private HurtColorCapture hurtColor;private boolean hurtColorDone;
    private TeamViewCapture teamView;private boolean teamViewDone;
    private ExpandedLocalCapture expandedLocal;private boolean expandedLocalDone;
    private final boolean expansionOnly="true".equalsIgnoreCase(System.getenv("RAICHI_VERIFY_EXPANSION_ONLY"));
    private final boolean inheritedOnly="true".equalsIgnoreCase(System.getenv("RAICHI_VERIFY_INHERITED_ONLY"));
    private int worldStage,worldTicks,worldCaptures;

    @Override public void onInitializeClient(){
        if(LauncherWorldCreationCapture.enabled()){new LauncherWorldCreationCapture().onInitializeClient();return;}
        if(inheritedOnly)vanillaAppearanceDone=trainingDone=visibleItemsDone=hurtColorDone=teamViewDone=expandedLocalDone=true;
        InventoryTooltipChecks.firstLoad();
        ClientTickEvents.END_CLIENT_TICK.register(this::tick);
    }

    private void tick(Minecraft mc){
        if(failed)return;
        if(startedAt==0)startedAt=System.nanoTime();
        ++total;
        if(System.nanoTime()-startedAt>(expansionOnly?600_000_000_000L:900_000_000_000L)){fail(mc,"Client did not finish within the bounded focused/full verification time");return;}
        if(output==null){
            output=mc.gameDirectory.toPath();
            // Guard against accidentally loading this instrumentation in a user game.
            if(!Files.exists(output.resolve("RAICHI_DISPOSABLE_VERIFICATION"))){
                failed=true;
                System.err.println("RAICHI_CAPTURE_REFUSED: disposable verification marker missing");
                return;
            }
        }
        if(mc.getOverlay()!=null||pending)return;
        if(PositiveProfileSwitchCapture.enabled()){try{if(positiveProfileSwitch==null)positiveProfileSwitch=new PositiveProfileSwitchCapture();positiveProfileSwitch.tick(mc,this::check,(file,next)->captureWorld(mc,file,next));}catch(Throwable error){fail(mc,error.toString());}return;}
        if(index<0){
            if(!(mc.screen instanceof TitleScreen)||++ticks<80)return;
            check(InventoryTooltipChecks.firstLoadPassed(),"Native ClientTextTooltip constructor transformed before the first menu tooltip");
            // Explicit sample state only, inside this marked disposable session.
            for(String id:List.of("fps","coordinates","keystrokes","armor","potions","direction","scoreboard"))RaichiClient.CONFIG.modules.put(id,true);
            RaichiClient.CONFIG.armorDisplay="ITEMS";RaichiClient.CONFIG.armorShowNames=false;
            RaichiClient.CONFIG.armorPercent=true;RaichiClient.CONFIG.armorBars=true;RaichiClient.CONFIG.potionIcons=true;
            var samples=HudVisualRenderer.armor(mc,true);
            for(int i=0;i<samples.size();i++)samples.get(i).setDamageValue(samples.get(i).getMaxDamage()*i/6);
            if(samples.size()>1)samples.get(1).set(DataComponents.ENCHANTMENT_GLINT_OVERRIDE,true);
            if(expansionOnly){toolsDone=debugDetailsDone=idleDone=logCareDone=serverTimingDone=settingsResetDone=true;index=captures.size();return;}
            index=0;open(mc);return;
        }
        if(index>=captures.size()){
            try{tickWorld(mc);}catch(Throwable error){fail(mc,error.toString());}
            return;
        }
        ++ticks;
        var target=captures.get(index);
        // Physical pointer movement outside this test window must not replace
        // the fixture move while the independently eased head is settling.
        if(prepared&&target.tab()!=null&&target.tab().startsWith("$cursor:"))TitlePreviewChecks.pointer(mc,target.tab().endsWith("left"));
        if(mc.getWindow().getWidth()!=target.width()||mc.getWindow().getHeight()!=target.height()){
            if(ticks==1||ticks%20==0)NativeUiActions.resize(mc,target.width(),target.height());
            if(ticks>160)fail(mc,"Framebuffer resize did not settle: requested "+target.width()+"x"+target.height()+", actual "+mc.getWindow().getWidth()+"x"+mc.getWindow().getHeight()+", window "+mc.getWindow().getScreenWidth()+"x"+mc.getWindow().getScreenHeight());
            return;
        }
        if(!prepared&&ticks>=10+prepareIndex*8){
            try{preparePage(mc);}catch(Throwable error){fail(mc,error.toString());return;}
        }
        if(prepared&&ticks>=Math.max(30,checkAt)&&!controlsChecked){
            controlsChecked=true;
            try{checkPageControls(mc);}catch(Throwable error){fail(mc,error.toString());return;}
        }
        if(!controlsChecked||ticks<Math.max(60,checkAt+20))return;
        pending=true;
        String filename=captures.get(index).file();
        // Called on Minecraft's render/client thread; the API reads its own framebuffer.
        Screenshot.grab(mc.gameDirectory,filename,mc.getMainRenderTarget(),1,message->mc.execute(()->{
            try{
            if(!Files.isRegularFile(output.resolve("screenshots").resolve(filename))){fail(mc,"Screenshot failed: "+filename);return;}
            append("CAPTURED "+filename+" | "+mc.getWindow().getWidth()+"x"+mc.getWindow().getHeight());
            append(StudioFontPipeline.diagnostics());
            if(filename.equals("19-widget-card-background.png")){
                check(saved("armor","background")&&saved("armor","appearanceOverride"),"Editor background activation is persisted by its deferred native save");
                check(Math.abs(savedNumber("armor","opacity")-.66)<.011,"Editor drag, keyboard, Undo and Redo result is persisted");
            }
            String route=captures.get(index).route();
            if("$paletteCommit".equals(route)){
                commitPalette(mc);
            }else if(route!=null){
                Screen before=mc.screen;press(mc,route);
                check(mc.screen!=before,filename+": "+route+" opens its functional dedicated screen");
                check(mc.screen instanceof StudioScreen,filename+": "+route+" stays in the unified Studio");
                if(route.equals("Crosshair"))check(mc.screen instanceof CrosshairStudioScreen,"Gameplay hub uses the dedicated crosshair editor");
                if(route.equals("Widget settings"))check(mc.screen.getTitle().getString().contains("Equipment"),"Armor inspector routes to actual Equipment settings");
            }
            pending=false;index++;ticks=0;
            if(index<captures.size())open(mc);
            }catch(Throwable error){fail(mc,error.toString());}
        }));
    }

    private void open(Minecraft mc){
        TitlePreviewChecks.clear();
        ticks=0;prepareIndex=0;checkAt=30;controlsChecked=false;prepared=false;scrollRequired=false;beforeScroll.clear();
        try{
            NativeUiActions.resize(mc,captures.get(index).width(),captures.get(index).height());
            if(captures.get(index).file().equals("00-multiplayer-menu.png"))ServerMenuFixture.prepare(mc);
            mc.setScreen(captures.get(index).screen().get());
            if(mc.screen instanceof net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen servers)ServerMenuFixture.apply(servers);
            append("OPENED "+captures.get(index).file());
        }
        catch(Throwable error){fail(mc,error.toString());}
    }
    private void preparePage(Minecraft mc){
        String actions=captures.get(index).tab();
        if(actions==null){prepared=true;return;}
        String[] steps=actions.split("\\|");prepareAction(mc,steps[prepareIndex++]);
        checkAt=ticks+16;prepared=prepareIndex>=steps.length;
    }
    private void prepareAction(Minecraft mc,String action){
        if(action.startsWith("$cursor:")){TitlePreviewChecks.pointer(mc,action.endsWith("left"));return;}
        if(action.startsWith("$keyboard:")){NativeUiActions.keyboardNavigate(mc,action.substring(10));return;}
        if(action.startsWith("$palette:")){
            check(NativeUiActions.click(mc,NativeUiActions.field(mc,action.substring(9))),"Named color field accepts its native pointer click");
            check(mc.screen instanceof StudioScreen studio&&studio.hasChoicePopup(),"Named color field opens the real choice palette");return;
        }
        if(action.equals("$scroll")){
            for(var child:mc.screen.children())if(child instanceof AbstractWidget widget&&widget.getX()>=0){beforeScroll.put(widget,widget.getY());if(widget.getY()+widget.getHeight()>mc.screen.height-30)scrollRequired=true;}
            boolean accepted=NativeUiActions.scroll(mc,mc.screen.width*.45,mc.screen.height-80,-20);
            if(scrollRequired)check(accepted,"Hub content accepts native wheel input when overflow exists");
            return;
        }
        press(mc,action);
    }
    private void checkPageControls(Minecraft mc) throws Exception {
        String file=captures.get(index).file();
        if(mc.screen instanceof OptionalControlsScreen controls){
            controls.verifyCallbacks();check(true,"Standard and optional-mod callbacks remain functional");
            if(net.fabricmc.loader.api.FabricLoader.getInstance().isModLoaded("replaymod")){
                check(controls.replayButtonCount()==3,"Real installed Replay GUI supplies all three recording buttons");
                check(in.raichi.client.compat.ReplayButtonPresentation.rendered()>0,"Replay Mod's real button renderer uses the premium adapter");
            }
        }
        if(mc.screen instanceof TitleScreen){
            check(mc.screen.children().stream().filter(c->c instanceof net.minecraft.client.gui.components.AbstractWidget).map(c->((net.minecraft.client.gui.components.AbstractWidget)c).getMessage().getString()).noneMatch(text->text.contains("Raichi")||text.contains("Studio")),"Title menu has no added Raichi or Studio shortcut");
            var preview=mc.screen.children().stream().filter(c->c instanceof net.minecraft.client.gui.components.PlayerSkinWidget).map(c->(net.minecraft.client.gui.components.PlayerSkinWidget)c).findFirst().orElseThrow();
            check(preview.getX()>mc.screen.width/2+100&&preview.getRight()<mc.screen.width&&preview.getBottom()<mc.screen.height-20,"Native rotatable player preview occupies the free right-side area without covering menu controls");
            var titleWidgets=mc.screen.children().stream().filter(c->c instanceof AbstractWidget).map(c->(AbstractWidget)c).toList();
            var singleplayer=titleWidgets.stream().filter(w->w.getMessage().getString().equals(Component.translatable("menu.singleplayer").getString())).findFirst().orElseThrow();
            var quit=titleWidgets.stream().filter(w->w.getMessage().getString().equals(Component.translatable("menu.quit").getString())).findFirst().orElseThrow();
            TitlePreviewChecks.verify(mc,file,this::check);
            var tooltipField=AbstractWidget.class.getDeclaredField("tooltip");tooltipField.setAccessible(true);
            check(((net.minecraft.client.gui.components.WidgetTooltipHolder)tooltipField.get(preview)).get()==null,"Title player preview has no hover instruction overlay");
            var styled=in.raichi.client.ui.NativeMenuText.component(Component.literal("Raichi ").append(Component.literal("SMP").withStyle(net.minecraft.ChatFormatting.BOLD,net.minecraft.ChatFormatting.LIGHT_PURPLE)),false);
            boolean[] synthetic={false},boldFace={false};
            styled.visit((style,value)->{synthetic[0]|=style.isBold();if(value.equals("SMP"))boldFace[0]=style.getFont().equals(new net.minecraft.network.chat.FontDescription.Resource(net.minecraft.resources.Identifier.fromNamespaceAndPath("raichi","native_bold")))&&style.getColor()!=null;return java.util.Optional.empty();},net.minecraft.network.chat.Style.EMPTY);
            check(!synthetic[0]&&boldFace[0]&&styled.getString().equals("Raichi SMP"),"Server-style colored bold runs use the actual semibold face without synthetic blurred bold or lost text");
            NativeTypographyChecks.verify(mc.font,this::check);
        }
        if(mc.screen instanceof net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen multiplayer){
            ServerMenuFixture.verify(multiplayer,mc.font);
            check(true,"Server MOTD padding is centered using the actual menu font; ordinary text, colors, content and ping state are preserved");
        }
        if(mc.screen instanceof StudioHubScreen hub){
            if(file.equals("01-hud-hub.png"))DashboardPreviewChecks.verify(mc,this::check);
            if(!hub.category().equals("HUD")){
                var featureCards=mc.screen.children().stream().filter(c->c instanceof AbstractWidget w&&w.getClass().getSimpleName().equals("StudioFeatureCard")).map(c->(AbstractWidget)c).toList();
                check(!featureCards.isEmpty()&&featureCards.stream().allMatch(card->card.getHeight()<=108),"Feature tiles keep a compact fixed height instead of stretching into empty page space");
                if(mc.screen.width>=620)check(featureCards.stream().allMatch(card->card.getWidth()<mc.screen.width*.6),"A single feature keeps its grid slot instead of spanning the whole page");
            }
            check(NativeUiActions.button(mc,hub.sectionTitle()).getHeight()>=40,"Focused section tabs have a separate comfortable40pixel target");
            for(var child:mc.screen.children())if(child instanceof RaichiButton button&&button.getMessage().getString().equals("Edit layout"))
                check(mc.font.width(in.raichi.client.ui.StudioText.component("Edit layout",true))+38<=button.getWidth(),"Edit layout label and icon fit without truncation");
            var categories=mc.screen.children().stream().filter(c->c instanceof RaichiButton).map(c->(RaichiButton)c)
                .filter(b->b.getX()<0&&StudioNavigation.categories().contains(b.getMessage().getString())).map(b->b.getMessage().getString()).toList();
            check(categories.size()==4&&categories.containsAll(List.of("HUD","Gameplay","Visuals","Client")),hub.category()+" hub has exactly the four primary navigation choices");
            check(mc.screen.children().stream().filter(c->c instanceof RaichiButton).map(c->(RaichiButton)c).filter(b->b.getX()<0).count()==4,"Primary rail contains no second page list");
            for(var child:mc.screen.children())if(child instanceof AbstractWidget widget&&widget.visible&&widget.getX()>=0){check(widget.getX()+widget.getWidth()<=mc.screen.width,hub.category()+" visible control fits the logical content width: "+widget.getMessage().getString());}
            if(file.contains("keyboard-navigation"))check(hub.category().equals("Gameplay"),"Enter on primary Gameplay navigation opens the Gameplay hub");
            if(file.contains("small"))check(mc.getWindow().getWidth()==960&&mc.getWindow().getHeight()==540,"Small-window capture uses an actual 960×540 Minecraft framebuffer (actual "+mc.getWindow().getWidth()+"x"+mc.getWindow().getHeight()+", window "+mc.getWindow().getScreenWidth()+"x"+mc.getWindow().getScreenHeight()+")");
            if(file.contains("small-scrolled")&&scrollRequired)check(beforeScroll.entrySet().stream().anyMatch(entry->entry.getKey().getY()<entry.getValue()),"Native wheel input scrolls real hub controls into view");
            if(file.equals("01-hud-hub.png")){
                mc.screen.setFocused(null);NativeUiActions.key(mc,258);
                check(mc.screen.getFocused() instanceof AbstractWidget focused&&focused.visible&&focused.active,"Tab reaches a visible enabled native control");mc.screen.setFocused(null);
                check(hub.sectionIndex()==0&&hub.sectionTitle().equals("Arrange your screen"),"HUD opens on its focused arrangement dashboard");
                check(!NativeUiActions.hasButton(mc,"Armor")&&!NativeUiActions.hasButton(mc,"Enabled"),"Arrange shows its own actions without equipment cards or an inspector");
                check(NativeUiActions.hasButton(mc,"Edit layout")&&NativeUiActions.hasButton(mc,"Choose widgets"),"Arrange exposes working layout and widget actions");
            }
            assertSection(mc,hub);
            if(file.equals("01b-hud-compass-inspector.png")){
                check(hub.selectedWidgetId().equals("direction"),"Compass card changes the selected widget in the same HUD hub");
                moduleToggleRoundTrip(mc,"Enabled","direction");
                var placement=RaichiClient.CONFIG.placement("direction");double opacity=placement.opacity;boolean override=placement.appearanceOverride,background=placement.background;
                double target=opacity>.5?.25:.75;NativeUiActions.sliderFraction(mc,"Background",target);
                check(Math.abs(placement.opacity-target)<.011,"Inspector Background slider changes the actual selected placement opacity");
                check(placement.background&&placement.appearanceOverride,"Inspector Background slider enables its visible independent card");
                check(Math.abs(savedNumber("direction","opacity")-placement.opacity)<.001,"Inspector Background slider persists its changed value");
                NativeUiActions.sliderFraction(mc,"Background",opacity);
                check(Math.abs(placement.opacity-opacity)<.011,"Inspector Background slider restores opacity through native pointer input");
                check(Math.abs(savedNumber("direction","opacity")-opacity)<.011,"Inspector Background slider persists its restored value");
                placement.background=background;placement.appearanceOverride=override;RaichiClient.CONFIG.save();
            }
            if(file.equals("01c-hud-armor-inspector.png"))check(hub.selectedWidgetId().equals("armor"),"Armor card opens the inline Armor inspector");
            if(file.equals("01d-hud-layout-inspector.png"))check(hub.inspectorTab().equals("Layout")&&NativeUiActions.slider(mc,"Position X")!=null,"Layout tab exposes the selected widget's real position controls");
        }
        if(file.equals("13-widget-library.png")||file.equals("14-module-library.png"))checkCatalogFilters(mc,file.startsWith("13"));
        if(file.equals("01g-hud-fullscreen-preview.png")){
            check(mc.screen instanceof in.raichi.client.ui.StudioHudPreviewScreen,"Fullscreen preview opens as an unobstructed full-window native screen");
            check(NativeUiActions.hasButton(mc,"Back")&&NativeUiActions.hasButton(mc,"Edit layout"),"Fullscreen preview keeps clear Back and Edit layout controls");
            check(NativeUiActions.button(mc,"Back").getY()>=mc.screen.height-40,"Fullscreen controls overlay the bottom center without reserving a shorter HUD viewport");
        }
        if(file.equals("17-widget-library-scrolled.png")){
            check(scrollRequired,"The real widget library contains controls below the viewport");
            check(beforeScroll.entrySet().stream().anyMatch(entry->entry.getKey().getY()<entry.getValue()),"Native wheel input moves widget-library controls into view");
        }
        if(file.equals("18-widget-card-palette.png"))check(mc.screen instanceof StudioScreen studio&&studio.hasChoicePopup(),"Color palette remains open for its screenshot");
        if(file.equals("19-widget-card-background.png"))checkEditorBackground(mc);
        String diagnostics=StudioFontPipeline.diagnostics();
        append("FONT DIAGNOSTICS "+file+": "+diagnostics);
        check(diagnostics.contains("usable=true")&&diagnostics.matches(".*requests=[1-9][0-9]*,.*"),file+": owned-font coverage shader is compiled and used ("+diagnostics+")");
        if(mc.screen instanceof StudioHubScreen||file.contains("hud-editor")){
            String label=mc.screen instanceof StudioHubScreen?"Done":"Reset";
            var control=mc.screen.children().stream().filter(c->c instanceof RaichiButton).map(c->(RaichiButton)c)
                .filter(b->b.getMessage().getString().equals(label)).findFirst().orElseThrow();
            int text=mc.font.width(in.raichi.client.ui.StudioText.component(label,true));
            check(text+(label.equals("Reset")?38:16)<=control.getWidth(),label+" label fits the rendered menu font");
        }
        if(file.contains("armor-appearance")){
            var p=RaichiClient.CONFIG.placement("armor");boolean originalOverride=p.appearanceOverride;
            toggleRoundTrip(mc,"Text shadow",()->p.shadow,"armor","shadow");
            check(p.appearanceOverride,"armor shadow callback creates an independent appearance override");
            p.appearanceOverride=originalOverride;RaichiClient.CONFIG.save();
        }
        if(file.contains("potions-layout")){
            var p=RaichiClient.CONFIG.placement("potions");
            toggleRoundTrip(mc,"Lock position and size",()->p.locked,"potions","locked");
        }
    }
    private long catalogActions(Minecraft mc,boolean widgets){return mc.screen.children().stream().filter(c->c instanceof Button button&&button.getMessage().getString().equals(widgets?"Show on HUD":"Enabled")).count();}
    private void catalogChoice(Minecraft mc,String label,int index){
        press(mc,label);check(mc.screen instanceof StudioScreen studio&&studio.hasChoicePopup(),label+" opens the real native choice popup");
        NativeUiActions.key(mc,GLFW.GLFW_KEY_HOME);
        for(int i=0;i<index;i++)NativeUiActions.key(mc,GLFW.GLFW_KEY_DOWN);
        check(NativeUiActions.key(mc,GLFW.GLFW_KEY_ENTER),label+" commits through native keyboard input");
    }
    private void checkCatalogFilters(Minecraft mc,boolean widgets){
        var field=NativeUiActions.field(mc,"Search features");
        check(field.getX()-23==24,"Library search surface aligns with heading and cards");
        check(NativeUiActions.button(mc,"All states").getX()-(field.getX()+field.getWidth()+5)==16,"Library search and state filter have a separate 16 pixel gap");
        long all=catalogActions(mc,widgets);
        long expected=widgets?RaichiClient.HUD.widgets().stream().filter(w->RaichiClient.CONFIG.enabled(w.id())).count():RaichiClient.MODULES.all().stream().filter(m->RaichiClient.CONFIG.enabled(m.id())).count();
        catalogChoice(mc,"All states",1);
        check(catalogActions(mc,widgets)==expected,"Enabled-only filter shows the actual enabled catalog entries");
        catalogChoice(mc,"Enabled only",0);
        check(catalogActions(mc,widgets)==all,"All-states selection restores the complete catalog");
        catalogChoice(mc,"Default order",1);
        check(NativeUiActions.hasButton(mc,"Name: A–Z"),"Library sorting changes its visible state");
        catalogChoice(mc,"Name: A–Z",0);
        field.setValue("fps");long searched=catalogActions(mc,widgets);
        check(searched>0&&searched<all,"Typing a feature name filters the actual catalog cards");
        field.setValue("");check(catalogActions(mc,widgets)==all,"Clearing search restores all catalog entries");
        var library=mc.screen;
        long before=widgets?RaichiClient.HUD.widgets().stream().filter(w->RaichiClient.CONFIG.enabled(w.id())).count():RaichiClient.MODULES.all().stream().filter(m->RaichiClient.CONFIG.enabled(m.id())).count();
        press(mc,widgets?"Show on HUD":"Enabled");
        long after=widgets?RaichiClient.HUD.widgets().stream().filter(w->RaichiClient.CONFIG.enabled(w.id())).count():RaichiClient.MODULES.all().stream().filter(m->RaichiClient.CONFIG.enabled(m.id())).count();
        check(mc.screen==library&&Math.abs(after-before)==1,"Card header switch changes its module without opening card settings");
        press(mc,widgets?"Show on HUD":"Enabled");
        var setting=NativeUiActions.button(mc,"Settings");
        check(NativeUiActions.clickAt(mc,setting.getX()-35,setting.getY()-30),"Card content opens its settings using native pointer input");
        var detail=mc.screen;check(detail!=library,"Card body opens a focused settings page");
        check(library!=null&&detail.mouseClicked(new net.minecraft.client.input.MouseButtonEvent(0,0,new net.minecraft.client.input.MouseButtonInfo(3,0)),false)&&mc.screen==library,"Mouse Back returns to the same native library page");
        check(mc.screen.mouseClicked(new net.minecraft.client.input.MouseButtonEvent(0,0,new net.minecraft.client.input.MouseButtonInfo(4,0)),false)&&mc.screen==detail,"Mouse Forward restores the same focused settings page");
        mc.screen.mouseClicked(new net.minecraft.client.input.MouseButtonEvent(0,0,new net.minecraft.client.input.MouseButtonInfo(3,0)),false);
    }
    private void toggleRoundTrip(Minecraft mc,String label,BooleanSupplier value,String module,String field) throws Exception {
        boolean original=value.getAsBoolean();press(mc,label);
        check(value.getAsBoolean()!=original,label+" changes its actual placement field");
        check(saved(module,field)==!original,label+" persists its changed value");
        press(mc,label);
        check(value.getAsBoolean()==original,label+" restores its original field through the same callback");
        check(saved(module,field)==original,label+" persists the restored value");
    }
    private void assertSection(Minecraft mc,StudioHubScreen hub){
        String section=hub.sectionTitle();
        Map<String,List<String>> expected=Map.ofEntries(
            Map.entry("Arrange your screen",List.of("Choose widgets","Widget appearance")),
            Map.entry("Equipment and location",List.of("Armor","Compass")),
            Map.entry("Server elements",List.of("Scoreboard","Player list")),
            Map.entry("Status and detail",List.of("Frame rate","Performance")),
            Map.entry("Movement and controls",List.of("Movement","Crosshair")),
            Map.entry("Tools for play",List.of("Timers","Inventory")),
            Map.entry("World appearance",List.of("World","Particles")),
            Map.entry("Items and motion",List.of("Dropped items","First-person animations")),
            Map.entry("Effects and models",List.of("Low-health tint","Totem animation")),
            Map.entry("Selection displays",List.of("WorldEdit selection","World markers")),
            Map.entry("Make it yours",List.of("Client appearance","Profiles")),
            Map.entry("Communication and comfort",List.of("Chat","Name privacy")),
            Map.entry("Create and personalize",List.of("Recording","Voice")),
            Map.entry("Resources and advanced options",List.of("Resource packs","Installed mods")));
        check(expected.containsKey(section),"Hub exposes a recognized horizontal section: "+section);
        for(String label:expected.get(section))check(NativeUiActions.hasButton(mc,label),section+" exposes its focused action: "+label);
        for(var other:expected.entrySet())if(!other.getKey().equals(section))for(String label:other.getValue())
            if(!expected.get(section).contains(label))check(!NativeUiActions.hasButton(mc,label),section+" does not mix in "+other.getKey()+" action "+label);
    }
    private void commitPalette(Minecraft mc) throws Exception {
        check(mc.screen instanceof StudioScreen studio&&studio.hasChoicePopup(),"Named palette is keyboard operable");
        check(NativeUiActions.key(mc,GLFW.GLFW_KEY_HOME),"Palette accepts Home");
        for(int i=0;i<10;i++)NativeUiActions.key(mc,GLFW.GLFW_KEY_DOWN);
        check(NativeUiActions.key(mc,GLFW.GLFW_KEY_ENTER),"Palette accepts Enter to commit the named Slate color");
        check(RaichiClient.CONFIG.placement("armor").backgroundArgb==0xFF20202B,"Named Slate choice updates the real armor card color");
        check(StudioColors.name("#20202B").equals("Slate"),"Normal color display uses its plain name");
        check(!((StudioScreen)mc.screen).hasChoicePopup(),"Committing a color dismisses the real palette");
        mc.setScreen(new TitleScreen());
        check((int)savedNumber("armor","backgroundArgb")==0xFF20202B,"Named color is saved by the editor's own close handler");
    }
    private void checkEditorBackground(Minecraft mc){
        var p=RaichiClient.CONFIG.placement("armor");p.background=false;p.appearanceOverride=false;
        var opacity=NativeUiActions.control(mc,"opacity");mc.screen.setFocused(opacity);
        NativeUiActions.dragControl(mc,opacity,.2,.67,42);
        check(p.background&&p.appearanceOverride,"Editor opacity drag enables its background and independent appearance");
        check(Math.abs(p.opacity-.67)<.011,"Editor opacity drag changes the actual background strength");
        mc.screen.setFocused(opacity);NativeUiActions.key(mc,GLFW.GLFW_KEY_LEFT);
        check(Math.abs(RaichiClient.CONFIG.placement("armor").opacity-.66)<.011,"Focused editor opacity accepts keyboard adjustment");
        NativeUiActions.key(mc,GLFW.GLFW_KEY_Z,GLFW.GLFW_MOD_CONTROL);
        check(Math.abs(RaichiClient.CONFIG.placement("armor").opacity-.67)<.011,"Undo restores the editor's previous opacity");
        NativeUiActions.key(mc,GLFW.GLFW_KEY_Y,GLFW.GLFW_MOD_CONTROL);
        check(Math.abs(RaichiClient.CONFIG.placement("armor").opacity-.66)<.011,"Redo restores the editor's keyboard adjustment");
        for(var child:mc.screen.children())if(child instanceof AbstractWidget widget&&widget.visible&&widget.getX()>=0)
            check(widget.getX()+widget.getWidth()<=mc.screen.width-12,"Editor control remains within the content boundary: "+widget.getMessage().getString());
    }
    private void tickWorld(Minecraft mc) throws Exception {
        if(world==null){
            NativeUiActions.resize(mc,1600,900);world=new DisposableWorldCapture();world.start(mc);worldStage=1;worldTicks=0;
            append("GENERATING disposable fixed-seed world "+world.folderName());return;
        }
        if(worldStage==1){
            if(!world.ready(mc))return;
            check(mc.player!=null&&mc.level!=null,"Disposable normal world has a real local player and terrain");
            var slots=List.of(net.minecraft.world.entity.EquipmentSlot.HEAD,net.minecraft.world.entity.EquipmentSlot.CHEST,net.minecraft.world.entity.EquipmentSlot.LEGS,net.minecraft.world.entity.EquipmentSlot.FEET);
            int[] remaining={82,65,48,30};
            for(int i=0;i<slots.size();i++){
                var stack=mc.player.getItemBySlot(slots.get(i));int percent=(int)Math.round(100.0*(stack.getMaxDamage()-stack.getDamageValue())/stack.getMaxDamage());
                check(percent>=0&&percent<=100&&Math.abs(percent-remaining[i])<=1,"Live "+slots.get(i)+" armor has its expected actual durability percentage "+percent+"%");
            }
            check(!RaichiClient.HUD.previewUsesSample("armor")&&!RaichiClient.HUD.previewUsesSample("potions"),"Actual equipped armor and Speed effect replace preview sample data");
            LocalSkinChecks.verify(mc,this::check);
            mc.setScreen(null);worldStage=13;worldTicks=0;return;
        }
        if(++worldTicks<70)return;
        switch(worldStage){
            case 13->{
                LocalSkinChecks.verifyHands(this::check);
                if(expansionOnly){LocalSkinChecks.clearMap(mc);worldStage=12;worldTicks=0;return;}
                captureWorld(mc,"20a-live-local-skin-hands.png",()->{LocalSkinChecks.clearMap(mc);worldStage=2;worldTicks=0;});
            }
            case 2->captureWorld(mc,"20-live-vanilla-hud.png",()->{
                KeyMapping.click(InputConstants.Type.KEYSYM.getOrCreate(GLFW.GLFW_KEY_RIGHT_SHIFT));worldStage=3;worldTicks=0;
            });
            case 3->{
                check(mc.screen instanceof StudioHubScreen hub&&hub.category().equals("HUD")&&hub.sectionIndex()==0,"Real Right Shift key mapping opens the HUD arrangement hub from gameplay");
                captureWorld(mc,"21-live-hud-arrange.png",()->{press(mc,"Equipment and location");worldStage=4;worldTicks=0;});
            }
            case 4->{
                check(mc.screen instanceof StudioHubScreen hub&&hub.selectedWidgetId().equals("armor"),"Equipment section opens the live Armor inspector");
                check(!RaichiClient.HUD.previewUsesSample("armor"),"Armor inspector uses the actual damaged diamond equipment");
                captureWorld(mc,"22-live-armor-inspector.png",()->{press(mc,"Compass");worldStage=5;worldTicks=0;});
            }
            case 5->captureWorld(mc,"23-live-compass-inspector.png",()->{press(mc,"Potion effects");worldStage=6;worldTicks=0;});
            case 6->{
                check(!RaichiClient.HUD.previewUsesSample("potions"),"Potion inspector uses the actual vanilla Speed MobEffect");
                captureWorld(mc,"24-live-potion-inspector.png",()->{press(mc,"Edit layout");worldStage=7;worldTicks=0;});
            }
            case 7->{
                check(mc.screen instanceof HudEditorScreen,"Live HUD Edit layout action opens the real composition editor");
                captureWorld(mc,"25-live-hud-editor.png",()->{worldStage=8;worldTicks=0;});
            }
            case 8->{
                InventoryTooltipChecks.armor(mc,this::check);
                InventoryTooltipChecks.openCreative(mc);worldStage=9;worldTicks=0;
            }
            case 9->{
                InventoryTooltipChecks.rendered(mc,this::check);
                captureWorld(mc,"26-live-creative-inventory-tooltip.png",()->{InventoryTooltipChecks.requestSurvival(mc);worldStage=10;worldTicks=0;});
            }
            case 10->{
                if(!InventoryTooltipChecks.survivalReady(mc))return;
                InventoryTooltipChecks.openSurvival(mc);worldStage=11;worldTicks=0;
            }
            case 11->{
                InventoryTooltipChecks.rendered(mc,this::check);
                captureWorld(mc,"27-live-survival-inventory-tooltip.png",()->{worldStage=12;worldTicks=0;});
            }
            case 12->{
                if(!toolsDone){if(tools==null)tools=new ToolsCapture();if(!tools.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;toolsDone=true;}
                if(!debugDetailsDone){if(debugDetails==null)debugDetails=new DebugDetailsCapture();if(!debugDetails.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;debugDetailsDone=true;}
                if(!idleDone){if(idle==null)idle=new IdleHudCapture();if(!idle.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;idleDone=true;}
                if(!logCareDone){if(logCare==null)logCare=new LogCareCapture();if(!logCare.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;logCareDone=true;}
                if(!serverTimingDone){if(serverTiming==null)serverTiming=new ServerTimingCapture();if(!serverTiming.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;serverTimingDone=true;}
                if(!settingsResetDone){if(settingsReset==null)settingsReset=new SettingsResetCapture();if(!settingsReset.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;settingsResetDone=true;}
                if(!vanillaAppearanceDone){if(vanillaAppearance==null)vanillaAppearance=new VanillaAppearanceCapture();if(!vanillaAppearance.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;vanillaAppearanceDone=true;}
                if(!trainingDone){if(training==null)training=new TrainingCapture();if(!training.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;trainingDone=true;}
                if(!visibleItemsDone){if(visibleItems==null)visibleItems=new VisibleItemsCapture();if(!visibleItems.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;visibleItemsDone=true;}
                if(!hurtColorDone){if(hurtColor==null)hurtColor=new HurtColorCapture();if(!hurtColor.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;hurtColorDone=true;}
                if(!expandedLocalDone){if(expandedLocal==null)expandedLocal=new ExpandedLocalCapture();if(!expandedLocal.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;expandedLocalDone=true;}
                if(!teamViewDone){if(teamView==null)teamView=new TeamViewCapture();if(!teamView.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;teamViewDone=true;}
                if(recovery==null)recovery=new RecoveryCapture();if(!recovery.tick(mc,this::check,(file,next)->captureWorld(mc,file,next)))return;
                LocalSkinChecks.restore();
                var completion=new java.util.LinkedHashMap<String,Object>();completion.put("status","PASS");completion.put("count",worldCaptures+(expansionOnly?0:captures.size()));completion.put("callbackAssertions",assertions);completion.put("world",world.folderName());completion.put("smoothFont",StudioFontPipeline.diagnostics());completion.put("mode",expansionOnly?"FOCUSED_EXPANSION":inheritedOnly?"INHERITED_REGRESSION":"FULL_DEVELOPMENT");completion.put("scope",expansionOnly?"Focused newly added local native features: one-click vanilla presentation/font pixels; training/camera; visible items/hurt/team; scene/skin/attack/item/Elytra/audio/Mumble; original local skin getters/hands and scoped own-death/reconnect. Inherited menu/tool/log/timing/reset regression receipts are separate; this mode does not rerun them.":inheritedOnly?"Current exact-native inherited menu, original item/effect, tool, debug, idle HUD, log care, server timing, reset and own-death/reconnect regression sequence. New local feature helpers have their separate exact-native focused acceptance receipt.":"Full native menu and generated-world development sequence including focused local feature helpers. Exact per-assertion status and helper receipts define acceptance; no external multiplayer/service or performance claim.");Files.writeString(output.resolve("verification-complete.json"),new com.google.gson.GsonBuilder().setPrettyPrinting().create().toJson(completion));
                append("COMPLETE menu and actual-world visual verification");mc.stop();
            }
            default->throw new IllegalStateException("Unknown world capture stage "+worldStage);
        }
    }
    private void captureWorld(Minecraft mc,String filename,Runnable next){
        pending=true;
        Screenshot.grab(mc.gameDirectory,filename,mc.getMainRenderTarget(),1,message->mc.execute(()->{
            try{
                check(Files.isRegularFile(output.resolve("screenshots").resolve(filename)),"Actual-world screenshot saved: "+filename);
                String fixtureName=positiveProfileSwitch!=null?positiveProfileSwitch.folderName():world.folderName();
                append("CAPTURED "+filename+" | isolated fixture "+fixtureName);worldCaptures++;pending=false;next.run();
            }catch(Throwable error){fail(mc,error.toString());}
        }));
    }
    private boolean saved(String module,String field) throws Exception {
        return JsonParser.parseString(Files.readString(output.resolve("config/raichi-client.json")))
            .getAsJsonObject().getAsJsonObject("hud").getAsJsonObject(module).get(field).getAsBoolean();
    }
    private double savedNumber(String module,String field) throws Exception {return JsonParser.parseString(Files.readString(output.resolve("config/raichi-client.json"))).getAsJsonObject().getAsJsonObject("hud").getAsJsonObject(module).get(field).getAsDouble();}
    private void moduleToggleRoundTrip(Minecraft mc,String label,String module) throws Exception {
        boolean original=RaichiClient.CONFIG.enabled(module);press(mc,label);
        check(RaichiClient.CONFIG.enabled(module)!=original,"Inspector Enabled controls its selected module");
        check(JsonParser.parseString(Files.readString(output.resolve("config/raichi-client.json"))).getAsJsonObject().getAsJsonObject("modules").get(module).getAsBoolean()==!original,"Inspector Enabled persists its changed module state");
        press(mc,label);check(RaichiClient.CONFIG.enabled(module)==original,"Inspector Enabled restores its module through the same pointer handler");
        check(JsonParser.parseString(Files.readString(output.resolve("config/raichi-client.json"))).getAsJsonObject().getAsJsonObject("modules").get(module).getAsBoolean()==original,"Inspector Enabled persists its restored module state");
    }
    private void press(Minecraft mc,String label){
        NativeUiActions.press(mc,label);
    }
    private void check(boolean success,String label){if(!success)throw new AssertionError(label);assertions++;append("PASS "+label);}
    private void append(String message){
        System.out.println("RAICHI_CAPTURE: "+message);
        try{Files.writeString(output.resolve("capture-status.txt"),message+System.lineSeparator(),StandardOpenOption.CREATE,StandardOpenOption.APPEND);}
        catch(Exception ignored){ }
    }
    private void fail(Minecraft mc,String message){
        failed=true;pending=false;append("FAILED "+message);
        try{if(expandedLocal!=null)expandedLocal.restore(mc);}catch(Exception error){append("Fixture expanded-local restoration failed: "+error.getClass().getSimpleName());}
        try{if(teamView!=null)teamView.restore(mc);}catch(Exception error){append("Fixture team-view restoration failed: "+error.getClass().getSimpleName());}
        try{if(hurtColor!=null)hurtColor.restore(mc);}catch(Exception error){append("Fixture hurt-color restoration failed: "+error.getClass().getSimpleName());}
        try{if(visibleItems!=null)visibleItems.restore(mc);}catch(Exception error){append("Fixture visible-item restoration failed: "+error.getClass().getSimpleName());}
        try{if(training!=null)training.restore(mc);}catch(Exception error){append("Fixture training restoration failed: "+error.getClass().getSimpleName());}
        try{if(vanillaAppearance!=null)vanillaAppearance.restore(mc);}catch(Exception error){append("Fixture vanilla appearance restoration failed: "+error.getClass().getSimpleName());}
        try{if(settingsReset!=null)settingsReset.restore(mc);}catch(Exception error){append("Fixture defaults restoration failed: "+error.getClass().getSimpleName());}
        try{if(serverTiming!=null)serverTiming.restore(mc);}catch(Exception error){append("Fixture timing restoration failed: "+error.getClass().getSimpleName());}
        try{if(logCare!=null)logCare.restore(mc);}catch(Exception error){append("Fixture log-care restoration failed: "+error.getClass().getSimpleName());}
        try{if(idle!=null)idle.restore(mc);}catch(Exception error){append("Fixture idle-HUD restoration failed: "+error.getClass().getSimpleName());}
        try{LocalSkinChecks.restore();}catch(Exception error){append("Fixture skin restoration failed: "+error.getClass().getSimpleName());}
        mc.stop();
    }
}
