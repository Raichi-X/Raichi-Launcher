package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.*;
import java.util.function.Supplier;

/** Dedicated, consistent category pages sharing a live preview and eased content rail. */
public final class StudioSectionScreen extends StudioScreen {
    private final Screen parent;
    private final String page;
    private final String moduleId;
    private static String appearanceTab="Text";
    private static String debugTab="Display";private static long debugVisit=-1;
    private static String toastTab="Position";private static long toastVisit=-1;
    private static String idleTab="Timing";private static long idleVisit=-1;
    private static String logCareTab="Settings";private static long logCareVisit=-1;
    private static String trainingTab="Settings";private static long trainingVisit=-1;
    private static String visibleItemTab="Labels";private static long visibleItemVisit=-1;
    private static final Map<String,String> moduleTabs=new HashMap<>();
    private static long moduleTabsVisit=-1;
    private String waypointDeletePending="";
    private final List<AbstractWidget> body=new ArrayList<>();
    private final IdentityHashMap<AbstractWidget,Integer> baseY=new IdentityHashMap<>();
    private final SmoothValue scroll=new SmoothValue();
    private final Map<RaichiButton,Supplier<String>> labels=new IdentityHashMap<>();
    private final Map<RaichiButton,Supplier<Boolean>> selections=new IdentityHashMap<>();
    private final Map<StudioEditBox,String> colorLabels=new IdentityHashMap<>();
    private final SmoothValue entrance=new SmoothValue();
    private int contentX,contentWidth,contentEnd,maxScroll;
    private long lastFrame,fieldChangedAt;
    private boolean fieldsDirty;
    private boolean barDragging,previewDragging;
    private final Map<AbstractWidget,Supplier<Boolean>> availability=new IdentityHashMap<>();
    private StudioEditBox crosshairHex;
    private String toast="";private long toastUntil;
    public StudioSectionScreen(Screen parent,String page){this(parent,page,defaultPageModule(page));}
    public StudioSectionScreen(Screen parent,String page,String moduleId){super(Component.literal("Raichi / "+page));this.parent=parent;this.page=page;this.moduleId=moduleId;}
    private static String defaultPageModule(String page){return switch(page){case "Coordinates"->"coordinates";case "Movement"->"walking";case "Input"->"keystrokes";default->null;};}
    private boolean groupedGeneralPage(){return Set.of("Coordinates","Movement","Input").contains(page);}
    private String pageTitle(){var module=moduleId==null?null:RaichiClient.MODULES.get(moduleId);return module==null?StudioPages.title(page):module.name();}
    private String pageDescription(){var module=moduleId==null?null:RaichiClient.MODULES.get(moduleId);return module==null?StudioPages.description(page):module.description();}
    private boolean hudModule(){return moduleId!=null&&RaichiClient.HUD.widget(moduleId)!=null;}
    private String moduleTab(){return moduleTabs.getOrDefault(moduleId,"General");}
    private List<String> moduleTabNames(){
        if(hudModule())return List.of("General","Appearance","Layout");
        return hasModuleAppearance()?List.of("General","Appearance"):List.of("General");
    }
    private boolean hasModuleAppearance(){
        return moduleId!=null&&(appearancePage()!=null||Set.of("crosshair","nametag","tnt_countdown","hotbar_keys","held_items","shields","glint","hitboxes","mob_size","damage_tint","totem_animation","worldedit_cui","world_markers").contains(moduleId));
    }
    private String appearancePage(){
        if(moduleId==null)return null;
        return switch(moduleId){
            case "cosmetics"->"Cosmetics";case "legacy_animations"->"Animations";
            case "world_visuals"->"World";case "block_outline"->"BlockOutline";
            case "chunk_borders"->"ChunkBorders";case "item_physics"->"DroppedItems";
            case "particles"->"Particles";default->null;
        };
    }
    private boolean dedicatedVisualControls(){return moduleId!=null&&Set.of("held_items","shields","glint","hitboxes","mob_size","damage_tint","totem_animation","worldedit_cui","world_markers","legacy_animations","cosmetics").contains(moduleId);}
    private int bodyTop(){return page.equals("VisibleItems")||page.equals("Training")||page.equals("Appearance")||page.equals("LogCare")||page.equals("Debug")||page.equals("Notifications")||page.equals("IdleHud")||moduleId!=null?190:152;}
    @Override protected void initStudio() {
        if(visibleItemVisit!=StudioSession.visit()){visibleItemVisit=StudioSession.visit();visibleItemTab="Labels";}
        if(trainingVisit!=StudioSession.visit()){trainingVisit=StudioSession.visit();trainingTab="Settings";}
        if(logCareVisit!=StudioSession.visit()){logCareVisit=StudioSession.visit();logCareTab="Settings";}
        if(idleVisit!=StudioSession.visit()){idleVisit=StudioSession.visit();idleTab="Timing";}
        if(debugVisit!=StudioSession.visit()){debugVisit=StudioSession.visit();debugTab="Display";}
        if(toastVisit!=StudioSession.visit()){toastVisit=StudioSession.visit();toastTab="Position";}
        if(moduleTabsVisit!=StudioSession.visit()){moduleTabs.clear();moduleTabsVisit=StudioSession.visit();}
        if(moduleId!=null&&!moduleTabNames().contains(moduleTab()))moduleTabs.put(moduleId,"General");
        body.clear();baseY.clear();labels.clear();availability.clear();selections.clear();colorLabels.clear();entrance.jump(0);entrance.target(1);StudioNavigation.add(this,parent,width,page.equals("ServerProfiles")?"Profiles":page,this::addRenderableWidget);
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-88,12,76,30).build());
        var resetScope=SettingsResets.feature(page,moduleId,moduleId==null?"General":moduleTab());
        var defaults=RaichiButton.create(Component.literal(SettingsResets.canUndo(resetScope)?"Undo reset":"Defaults"),b->{
            flushFields();for(var widget:body)if(widget instanceof StudioValueSlider slider)slider.flush();
            var scope=SettingsResets.feature(page,moduleId,moduleId==null?"General":moduleTab());
            rebuildPage(SettingsResets.canUndo(scope)?SettingsResets.undo(scope):SettingsResets.apply(scope));
        }).bounds(width-224,12,124,30).variant(RaichiButton.Variant.NAV).build();
        defaults.setIcon("Reset");defaults.active=resetScope.available();
        defaults.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(resetScope.available()?"Restore this "+resetScope.label()+" to defaults. Undo is available; saved layouts, drawings, skins and player data are kept.":"This page manages saved data. Use each item's own controls; nothing is removed by a reset.")));
        addRenderableWidget(defaults);
        var layout=StudioSectionLayout.of(width);contentX=layout.contentX();contentWidth=layout.contentWidth();
        int y=bodyTop();
        if(page.equals("Appearance")){
            int x=contentX,gap=5,w=(contentWidth-3*gap)/4;
            for(String tab:List.of("Text","Card","Effects","Motion")){
                var button=RaichiButton.create(Component.literal(tab),b->{appearanceTab=tab;minecraft.setScreen(new StudioSectionScreen(parent,"Appearance"));}).bounds(x,152,w,28).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(appearanceTab));addRenderableWidget(button);x+=w+gap;
            }
        }
        if(page.equals("LogCare")){
            int gap=8,x=contentX,w=(contentWidth-gap*2)/3;
            for(String tab:List.of("Settings","Review","Recovery")){
                var button=RaichiButton.create(Component.literal(tab),clicked->{if(!tab.equals(logCareTab)){logCareTab=tab;rebuildPage("");}}).bounds(x,152,w,30).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(logCareTab));addRenderableWidget(button);x+=w+gap;
            }
        }
        if(page.equals("Training")){
            int gap=8,x=contentX,w=(contentWidth-gap*2)/3;
            for(String tab:List.of("Settings","Session","History")){
                var button=RaichiButton.create(Component.literal(tab),clicked->{if(!tab.equals(trainingTab)){trainingTab=tab;rebuildPage("");}}).bounds(x,152,w,30).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(trainingTab));addRenderableWidget(button);x+=w+gap;
            }
        }
        if(page.equals("VisibleItems")){
            int gap=8,x=contentX,w=(contentWidth-gap*2)/3;
            for(String tab:List.of("Labels","Markers","Range and warning")){
                var button=RaichiButton.create(Component.literal(tab),clicked->{if(!tab.equals(visibleItemTab)){visibleItemTab=tab;rebuildPage("");}}).bounds(x,152,w,30).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(visibleItemTab));addRenderableWidget(button);x+=w+gap;
            }
        }
        if(page.equals("IdleHud")){
            int gap=8,x=contentX,w=(contentWidth-gap*2)/3;
            for(String tab:List.of("Timing","Groups","Preview")){
                var button=RaichiButton.create(Component.literal(tab),clicked->{if(!tab.equals(idleTab)){idleTab=tab;rebuildPage("");}}).bounds(x,152,w,30).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(idleTab));addRenderableWidget(button);x+=w+gap;
            }
        }
        if(page.equals("Notifications")){
            int gap=8,x=contentX,w=(contentWidth-gap*2)/3;
            for(String tab:List.of("Position","Types","Timing")){
                var button=RaichiButton.create(Component.literal(tab),clicked->{if(!tab.equals(toastTab)){toastTab=tab;rebuildPage("");}}).bounds(x,152,w,30).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(toastTab));addRenderableWidget(button);x+=w+gap;
            }
        }
        if(page.equals("Debug")){
            int gap=8,x=contentX,w=(contentWidth-gap*2)/3;
            for(String tab:List.of("Display","Fields","Controls")){
                var button=RaichiButton.create(Component.literal(tab),clicked->{if(!tab.equals(debugTab)){debugTab=tab;rebuildPage("");}}).bounds(x,152,w,30).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(debugTab));addRenderableWidget(button);x+=w+gap;
            }
        }
        if(moduleId!=null){
            var tabs=moduleTabNames();int gap=5,x=contentX;
            int[] tabWidths=StudioInspectorModel.tabWidths(contentWidth-gap*(tabs.size()-1),tabs.stream().mapToInt(t->StudioText.width(font,t)).toArray());
            for(int i=0;i<tabs.size();i++){
                String tab=tabs.get(i);
                var button=RaichiButton.create(Component.literal(tab),b->{
                    if(!tab.equals(moduleTab())){moduleTabs.put(moduleId,tab);rebuildPage("");}
                }).bounds(x,152,tabWidths[i],28).variant(RaichiButton.Variant.NAV).build();
                button.setSelected(tab.equals(moduleTab()));
                button.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(switch(tab){case "Appearance"->"Independent presentation settings for "+pageTitle();case "Layout"->"Position, scale and visibility for "+pageTitle();default->"Module behavior and content";})));
                addRenderableWidget(button);x+=tabWidths[i]+gap;
            }
        }
        boolean general=moduleId==null||moduleTab().equals("General");
        if(page.equals("HurtColor"))y=HurtColorPages.build(this,y);
        if(page.equals("Scene"))y=ScenePages.build(this,y);
        if(page.equals("NativeMusic"))y=NativeMusicPages.build(this,y);
        if(page.equals("NativeSurface"))y=NativeSurfacePages.build(this,y);
        if(page.equals("Elytra"))y=ElytraPages.build(this,y);
        if(page.equals("ItemPresentation"))y=ItemPresentationPages.build(this,y);
        if(page.equals("SkinLayers"))y=SkinLayerPages.build(this,y);
        if(page.equals("AttackFeedback"))y=AttackFeedbackPages.build(this,y);
        if(page.equals("VisibleItems"))y=VisibleItemPages.build(this,visibleItemTab,y);
        if(page.equals("Training"))y=TrainingPages.build(this,trainingTab,y);
        if(page.equals("AutoPerspective"))y=AutoPerspectivePages.build(this,y);
        if(page.equals("LogCare"))y=LogCarePages.build(this,logCareTab,y);
        if(page.equals("IdleHud"))y=IdleHudPages.build(this,idleTab,y);
        if(page.equals("Debug"))y=DebugPages.build(this,debugTab,y);
        if(page.equals("Notifications"))y=ToastPages.build(this,toastTab,y);
        if(general&&RecoveryPages.handles(page))y=RecoveryPages.build(this,page,y);
        if(general&&!dedicatedVisualControls()&&CheckpointPages.handles(page))y=CheckpointPages.build(this,page,y);
        if(general&&!dedicatedVisualControls()&&CreatorPages.handles(page))y=CreatorPages.build(this,page,y);
        switch(moduleId==null||general&&groupedGeneralPage()?page:"Module") {
            case "Module"->{
                if(moduleTab().equals("Appearance")){y=buildModuleAppearance(y);break;}
                if(moduleTab().equals("Layout")){y=buildModuleLayout(y);break;}
                var c=RaichiClient.CONFIG;
                if(moduleId!=null&&Set.of("jump_timing","training_stats","ground_trace").contains(moduleId))y=button(()->"Open training sessions and settings",()->minecraft.setScreen(new StudioSectionScreen(this,"Training")),y);
                y=toggle("Enabled",()->c.enabled(moduleId),()->c.setEnabled(moduleId,!c.enabled(moduleId)),y);
                y=toggle("Favorite",()->c.favorite(moduleId),()->c.toggleFavorite(moduleId),y);
                y=selector("Key behavior",List.of("TOGGLE","HOLD","PRESS"),()->c.keyModes.getOrDefault(moduleId,"TOGGLE"),StudioSectionScreen::pretty,v->c.keyModes.put(moduleId,v),y);
                y=button(()->"Set key in Minecraft Controls",()->minecraft.setScreen(new net.minecraft.client.gui.screens.options.controls.KeyBindsScreen(this,minecraft.options)),y);
                if(!dedicatedVisualControls()){
                    y=EventFamilyPages.build(this,moduleId,y);
                    y=OwnedToolPages.build(this,moduleId,y);
                    y=WaypointPages.build(this,moduleId,y);
                }
                switch(moduleId){
                    case "team_view"->y=TeamViewPages.build(this,y);
                    case "cosmetics"->y=button(()->"Open Cosmetic Locker",()->minecraft.setScreen(new StudioSectionScreen(this,"Cosmetics")),y);
                    case "minimap"->{y=slider("Map size",66,198,3,c.minimapSize,v->c.minimapSize=(int)v,v->(int)v+" px",y);y=button(()->"Position and appearance",()->minecraft.setScreen(new HudEditorScreen(this,"minimap","Properties")),y);}
                    case "freelook","snaplook"->y=button(()->"Open Camera page",()->minecraft.setScreen(new StudioSectionScreen(this,"Camera")),y);
                    case "block_outline","chunk_borders","item_physics"->y=button(()->"Open World appearance",()->minecraft.setScreen(new StudioSectionScreen(this,"World")),y);
                    case "particles"->y=button(()->"Open particle editor",()->minecraft.setScreen(new StudioSectionScreen(this,"Particles")),y);
                    case "world_visuals"->y=button(()->"Open World page",()->minecraft.setScreen(new StudioSectionScreen(this,"World")),y);
                    case "chat_tools"->y=button(()->"Open Chat page",()->minecraft.setScreen(new StudioSectionScreen(this,"Chat")),y);
                    case "inventory_tools","item_tooltips"->y=button(()->"Open Inventory page",()->minecraft.setScreen(new StudioSectionScreen(this,"Inventory")),y);
                    case "tnt_countdown"->{
                        y=slider("Label distance",8,96,1,c.tntLabelDistance,v->c.tntLabelDistance=v,v->Math.round(v)+" blocks",y);
                        y=slider("Fuse warning",0,4,.1,c.tntWarningSeconds,v->c.tntWarningSeconds=v,v->String.format(Locale.ROOT,"%.1f seconds",v),y);
                    }
                    case "audio_subtitles"->{
                        y=toggle("Minecraft audio subtitles",()->minecraft.options.showSubtitles().get(),()->{minecraft.options.showSubtitles().set(!minecraft.options.showSubtitles().get());minecraft.options.save();},y);
                        y=button(()->"Position and appearance",()->minecraft.setScreen(new HudEditorScreen(this,"audio_subtitles","Properties")),y);
                    }
                    case "target_info"->y=toggle("Block and entity details",()->c.targetDetails,()->c.targetDetails=!c.targetDetails,y);
                    case "fov"->{
                        y=slider("FOV multiplier",.5,1.5,.01,c.fovMultiplier,v->c.fovMultiplier=v,v->Math.round(v*100)+"% of Minecraft FOV",y);
                        y=toggle("Movement FOV effects",()->c.fovMovementEffects,()->c.fovMovementEffects=!c.fovMovementEffects,y);
                    }
                    case "hurt_cam"->y=slider("Damage camera motion",0,1,.01,c.hurtCamStrength,v->c.hurtCamStrength=v,v->Math.round(v*100)+"%",y);
                    case "lighting"->y=slider("Minimum brightness",0,1,.01,c.minimumLight,v->c.minimumLight=v,v->Math.round(v*100)+"%",y);
                    case "scoreboard","bossbar","titles"->{
                        y=toggle("Clean native HUD font",()->c.nativeHudCleanFont,()->c.nativeHudCleanFont=!c.nativeHudCleanFont,y);
                        if(moduleId.equals("scoreboard"))y=toggle("Score numbers",()->c.scoreboardNumbers,()->c.scoreboardNumbers=!c.scoreboardNumbers,y);
                        y=button(()->"Position & appearance",()->minecraft.setScreen(new HudEditorScreen(this,moduleId,"Properties")),y);
                    }
                    case "tab"->{
                        y=button(()->"Placement and size",()->minecraft.setScreen(new HudEditorScreen(this,"tab","Layout")),y);
                        y=toggle("Clean native HUD font",()->c.nativeHudCleanFont,()->c.nativeHudCleanFont=!c.nativeHudCleanFont,y);
                        y=toggle("Toggle Tab key",()->c.tabToggleKey,()->c.tabToggleKey=!c.tabToggleKey,y);
                        y=toggle("Show player heads",()->c.tabHeads,()->c.tabHeads=!c.tabHeads,y);
                        y=toggle("Hide server header",()->c.tabHideHeader,()->c.tabHideHeader=!c.tabHideHeader,y);
                        y=toggle("Hide server footer",()->c.tabHideFooter,()->c.tabHideFooter=!c.tabHideFooter,y);
                        y=toggle("Your name first",()->c.tabOwnFirst,()->c.tabOwnFirst=!c.tabOwnFirst,y);
                        y=toggle("Highlight your name",()->c.tabHighlightOwn,()->c.tabHighlightOwn=!c.tabHighlightOwn,y);
                        y=selector("Ping display",List.of("BARS","NUMBER","HIDDEN"),()->c.tabPingMode,StudioSectionScreen::pretty,v->c.tabPingMode=v,y);
                        y=toggle("Hide ping above 500 ms",()->c.tabHideHighPing,()->c.tabHideHighPing=!c.tabHideHighPing,y);
                        y=toggle("Ping quality colors",()->c.tabDynamicPingColor,()->c.tabDynamicPingColor=!c.tabDynamicPingColor,y);
                    }
                    case "nametag"->{
                        y=toggle("Hide nametags",()->c.nametagHide,()->c.nametagHide=!c.nametagHide,y);
                        y=toggle("Your nametag in third person",()->c.nametagOwnThirdPerson,()->c.nametagOwnThirdPerson=!c.nametagOwnThirdPerson,y);
                        y=toggle("Hide in F1",()->c.nametagHideF1,()->c.nametagHideF1=!c.nametagHideF1,y);
                        y=toggle("Include named mobs",()->c.nametagIncludeMobs,()->c.nametagIncludeMobs=!c.nametagIncludeMobs,y);
                        y=toggle("Player latency",()->c.nametagPing,()->c.nametagPing=!c.nametagPing,y);
                        y=toggle("Hide own tag with passengers",()->c.nametagHideOwnWithPassenger,()->c.nametagHideOwnWithPassenger=!c.nametagHideOwnWithPassenger,y);
                    }
                    case "armor"->{
                        y=selector("Orientation",List.of("HORIZONTAL","VERTICAL"),()->c.armorOrientation,StudioSectionScreen::pretty,v->c.armorOrientation=v,y);
                        y=toggle("Durability percentage",()->c.armorPercent,()->c.armorPercent=!c.armorPercent,y);
                        y=toggle("Durability bars",()->c.armorBars,()->c.armorBars=!c.armorBars,y);
                        y=toggle("Show empty equipment slots",()->c.armorShowEmpty,()->c.armorShowEmpty=!c.armorShowEmpty,y);
                        y=toggle("Helmet",()->c.armorHelmet,()->c.armorHelmet=!c.armorHelmet,y);
                        y=toggle("Chestplate / elytra",()->c.armorChest,()->c.armorChest=!c.armorChest,y);
                        y=toggle("Leggings",()->c.armorLeggings,()->c.armorLeggings=!c.armorLeggings,y);
                        y=toggle("Boots",()->c.armorBoots,()->c.armorBoots=!c.armorBoots,y);
                        y=toggle("Main-hand item",()->c.armorMainHand,()->c.armorMainHand=!c.armorMainHand,y);
                        y=toggle("Offhand item",()->c.armorOffHand,()->c.armorOffHand=!c.armorOffHand,y);
                        y=toggle("Held item counts",()->c.armorItemCounts,()->c.armorItemCounts=!c.armorItemCounts,y);
                        y=toggle("Protection enchantment levels",()->c.armorProtection,()->c.armorProtection=!c.armorProtection,y);
                    }
                    case "potions"->{
                        y=toggle("Effect icons",()->c.potionIcons,()->c.potionIcons=!c.potionIcons,y);
                        y=toggle("Effect timers",()->c.potionTimers,()->c.potionTimers=!c.potionTimers,y);
                        y=toggle("Effect names",()->c.potionNames,()->c.potionNames=!c.potionNames,y);
                        y=toggle("Amplifier levels",()->c.potionLevels,()->c.potionLevels=!c.potionLevels,y);
                        y=toggle("Beneficial effects",()->c.potionBeneficial,()->c.potionBeneficial=!c.potionBeneficial,y);
                        y=toggle("Harmful effects",()->c.potionHarmful,()->c.potionHarmful=!c.potionHarmful,y);
                        y=toggle("Neutral effects",()->c.potionNeutral,()->c.potionNeutral=!c.potionNeutral,y);
                        y=selector("Order",List.of("NAME","DURATION","CATEGORY"),()->c.potionSort,StudioSectionScreen::pretty,v->c.potionSort=v,y);
                        y=selector("Timer format",List.of("CLOCK","SECONDS"),()->c.potionTimerFormat,StudioSectionScreen::pretty,v->c.potionTimerFormat=v,y);
                        y=toggle("Effect-specific color",()->c.potionEffectColor,()->c.potionEffectColor=!c.potionEffectColor,y);
                        y=slider("Visible effects",1,32,1,c.potionLimit,v->c.potionLimit=(int)v,v->(int)v+" effects",y);
                        y=slider("Expiry warning",0,60,1,c.potionWarningSeconds,v->c.potionWarningSeconds=(int)v,v->(int)v==0?"Off":(int)v+" seconds",y);
                    }
                    case "direction"->y=selector("Display",List.of("STRIP","TEXT"),()->c.directionDisplay,StudioSectionScreen::pretty,v->c.directionDisplay=v,y);
                    case "clock"->y=toggle("24-hour clock",()->c.clock24Hour,()->c.clock24Hour=!c.clock24Hour,y);
                    case "tps"->{
                        y=toggle("Show native target rate",()->c.serverTimingShowTarget,()->c.serverTimingShowTarget=!c.serverTimingShowTarget,y);
                        y=toggle("Show local average tick work",()->c.serverTimingShowWork,()->c.serverTimingShowWork=!c.serverTimingShowWork,y);
                        y=button(()->"How server timing is measured",()->message("Observed rate includes packet delivery and client scheduling. Local measured rate uses the owned server's tick counter. Announced target and tick-work milliseconds are separate values."),y);
                    }
                    case "reach","combo"->{
                        y=toggle("Include non-player targets",()->c.combatIncludeMobs,()->c.combatIncludeMobs=!c.combatIncludeMobs,y);
                        if(moduleId.equals("combo")){
                            y=toggle("Show longest combo",()->c.comboShowLongest,()->c.comboShowLongest=!c.comboShowLongest,y);
                            y=button(()->"Reset longest combo",()->{RaichiClient.HUD_TELEMETRY.resetLongestCombo();notifySaved("Longest combo reset");},y);
                        }
                        y=slider("Combo interval",.5,5,.1,c.comboTimeoutSeconds,v->c.comboTimeoutSeconds=v,v->String.format(Locale.ROOT,"%.1f seconds",v),y);
                    }
                    case "item_counter"->{
                        y=toggle("Arrows",()->c.counterArrows,()->c.counterArrows=!c.counterArrows,y);
                        y=toggle("Ender pearls",()->c.counterPearls,()->c.counterPearls=!c.counterPearls,y);
                        y=toggle("Totems in inventory",()->c.counterTotems,()->c.counterTotems=!c.counterTotems,y);
                        y=toggle("Golden apples",()->c.counterGoldenApples,()->c.counterGoldenApples=!c.counterGoldenApples,y);
                        y=toggle("Enchanted golden apples",()->c.counterEnchantedApples,()->c.counterEnchantedApples=!c.counterEnchantedApples,y);
                        y=toggle("Hide zero counts",()->c.counterHideZero,()->c.counterHideZero=!c.counterHideZero,y);
                        var items=new StudioEditBox(font,contentX,y+15,contentWidth,30,Component.literal("Extra item IDs, separated by commas"));
                        colorLabels.put(items,"Extra installed item IDs");items.setMaxLength(2048);items.setHint(Component.literal("minecraft:diamond, mod:item"));items.setValue(String.join(", ",c.trackedItemIds));
                        items.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Up to 16 installed item IDs; commas separate entries. Unknown IDs are ignored by the live counter.")));items.setTooltipDelay(java.time.Duration.ofMillis(350));
                        items.setResponder(value->{var ids=value.isBlank()?List.<String>of():java.util.Arrays.stream(value.split(",")).map(String::strip).toList();if(ids.size()<=16&&ids.stream().allMatch(id->id.length()<=128&&net.minecraft.resources.ResourceLocation.tryParse(id)!=null)){c.trackedItemIds=new ArrayList<>(ids.stream().distinct().toList());deferFieldSave();items.setTextColor(StudioTheme.TEXT);}else{items.setTextColor(0xFFE991A9);}});addBody(items);y+=55;
                    }
                    case "potion_counter"->y=toggle("Hide zero counts",()->c.counterHideZero,()->c.counterHideZero=!c.counterHideZero,y);
                    case "totem_counter"->y=button(()->"Reset observed totem uses",()->{RaichiClient.HUD_TELEMETRY.resetTotems();notifySaved("Observed uses reset");},y);
                    case "pack_display"->y=button(()->"Open resource packs",()->minecraft.setScreen(new net.minecraft.client.gui.screens.packs.PackSelectionScreen(minecraft.getResourcePackRepository(),repo->{minecraft.options.updateResourcePacks(repo);minecraft.setScreen(this);},minecraft.getResourcePackDirectory(),Component.translatable("resourcePack.title"))),y);
                    case "zoom"->{
                        y=slider("Zoom strength",2,8,.25,c.zoomFactor,v->c.zoomFactor=v,v->String.format(Locale.ROOT,"%.2fx",v),y);
                        y=toggle("Smooth zoom",()->c.smoothZoom,()->c.smoothZoom=!c.smoothZoom,y);
                        y=toggle("Adjust mouse sensitivity",()->c.zoomSensitivity,()->c.zoomSensitivity=!c.zoomSensitivity,y);
                    }
                    case "sprint"->y=toggle("Toggle sprint",()->c.toggleSprint,()->c.toggleSprint=!c.toggleSprint,y);
                    case "inventory"->{
                        y=slider("Inventory rows",1,3,1,c.inventoryRows,v->c.inventoryRows=(int)v,v->(int)v+" rows",y);
                        y=toggle("Item counts",()->c.inventoryShowCounts,()->c.inventoryShowCounts=!c.inventoryShowCounts,y);
                        y=toggle("Hide empty slots",()->c.inventoryHideEmpty,()->c.inventoryHideEmpty=!c.inventoryHideEmpty,y);
                    }
                    case "action_bar"->{
                        y=toggle("Use custom position",()->c.actionBarCustomPosition,()->c.actionBarCustomPosition=!c.actionBarCustomPosition,y);
                        y=slider("Action-bar scale",.5,2,.05,c.actionBarScale,v->c.actionBarScale=v,v->Math.round(v*100)+"%",y);
                    }
                    case "light_overlay"->{
                        y=slider("Block-light threshold",0,15,1,c.lightOverlayThreshold,v->c.lightOverlayThreshold=(int)v,v->"≤ "+(int)v,y);
                        y=slider("Scan radius",3,9,1,c.lightOverlayRadius,v->c.lightOverlayRadius=(int)v,v->(int)v+" blocks",y);
                        y=slider("Map cell size",2,5,1,c.lightOverlayCellSize,v->c.lightOverlayCellSize=(int)v,v->(int)v+" px",y);
                    }
                    case "replay_status","voice_status","creator_status"->{
                        y=button(()->"Recording controls & library",()->minecraft.setScreen(new StudioSectionScreen(this,"Recording")),y);
                        y=toggle("Replay integration",()->c.replayIntegrationEnabled,()->c.replayIntegrationEnabled=!c.replayIntegrationEnabled,y);
                        y=toggle("Voice integration",()->c.voiceIntegrationEnabled,()->c.voiceIntegrationEnabled=!c.voiceIntegrationEnabled,y);
                        y=button(()->"Refresh integration detection",()->{RaichiClient.INTEGRATIONS.refresh();notifySaved("Integration detection refreshed");},y);
                    }
                    case "waypoints"->{
                        y=button(()->waypointDeletePending.equals(c.activeWaypointId)&&!waypointDeletePending.isBlank()?"Confirm remove selected waypoint":"Remove selected waypoint",()->{
                            if(!c.activeWaypointId.isBlank()&&waypointDeletePending.equals(c.activeWaypointId)){String id=c.activeWaypointId;c.waypoints.removeIf(w->w.id.equals(id));c.activeWaypointId="";rebuildPage("Waypoint removed");}
                            else{waypointDeletePending=c.activeWaypointId;notifySaved(waypointDeletePending.isBlank()?"No selected waypoint":"Click again to remove this waypoint");}
                        },y);
                    }
                    case "performance","fps_average","fps_low","frame_time","memory"->{
                        y=toggle("Performance mode",()->c.hudEffectsPerformanceMode,()->c.hudEffectsPerformanceMode=!c.hudEffectsPerformanceMode,y);
                        y=toggle("Cache slower HUD values",()->c.hudCacheEnabled,()->c.hudCacheEnabled=!c.hudCacheEnabled,y);
                    }
                    default->{ }
                }
            }
            case "Appearance"->{
                var global=RaichiClient.CONFIG.globalHudAppearance;
                y=button(()->"Apply graphite theme",()->{
                    in.raichi.client.hud.HudAppearance.copy(in.raichi.client.hud.HudAppearance.reference(),global);
                    RaichiClient.CONFIG.refreshGlobalHudAppearance();
                    RaichiClient.CONFIG.save();minecraft.setScreen(new StudioSectionScreen(parent,"Appearance"));
                },y);
                if(appearanceTab.equals("Motion")){
                    y=toggle("Reduced motion",()->RaichiClient.CONFIG.reducedMotion,()->RaichiClient.CONFIG.reducedMotion=!RaichiClient.CONFIG.reducedMotion,y);
                    y=toggle("Performance mode",()->RaichiClient.CONFIG.hudEffectsPerformanceMode,()->RaichiClient.CONFIG.hudEffectsPerformanceMode=!RaichiClient.CONFIG.hudEffectsPerformanceMode,y);
                }
                if(appearanceTab.equals("Text")){
                y=selector("Font",in.raichi.client.hud.HudAppearance.FAMILIES,()->global.fontFamily,in.raichi.client.hud.HudAppearance::familyName,v->{global.fontFamily=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=selector("Font weight",List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD"),()->in.raichi.client.hud.HudAppearance.weight(global,false),StudioSectionScreen::pretty,v->{global.fontWeight=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=slider("Text size",.6,2,.01,RaichiClient.CONFIG.globalHudAppearance.textSize,v->{RaichiClient.CONFIG.globalHudAppearance.textSize=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->Math.round(v*100)+"%",y);
                y=globalColor("Value color",()->global.textArgb,v->global.textArgb=v,y);
                y=slider("Text opacity",0,1,.01,global.textOpacity,v->{global.textOpacity=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->Math.round(v*100)+"%",y);
                y=toggle("Show label",()->global.labelVisible,()->{global.labelVisible=!global.labelVisible;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=toggle("Separate label appearance",()->global.separateLabelStyle,()->{global.separateLabelStyle=!global.separateLabelStyle;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=selector("Label weight",List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD"),()->in.raichi.client.hud.HudAppearance.weight(global,true),StudioSectionScreen::pretty,v->{global.labelWeight=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=globalColor("Label color",()->global.labelArgb,v->global.labelArgb=v,y);
                y=selector("Label placement",List.of("PREFIX","SUFFIX"),()->global.labelStyle,StudioSectionScreen::pretty,v->{global.labelStyle=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=selector("Alignment",List.of("LEFT","CENTER","RIGHT"),()->global.textAlignment,StudioSectionScreen::pretty,v->{global.textAlignment=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=toggle("Show icons",()->global.iconVisible,()->{global.iconVisible=!global.iconVisible;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=slider("Line spacing",0,8,1,global.lineSpacing,v->{global.lineSpacing=(int)v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->(int)v+" px",y);
                }
                if(appearanceTab.equals("Card")){
                y=toggle("Card background",()->global.background,()->{global.background=!global.background;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=globalColor("Background color",()->global.backgroundArgb,v->global.backgroundArgb=v,y);
                y=slider("Background opacity",0,1,.01,RaichiClient.CONFIG.globalHudAppearance.opacity,v->{RaichiClient.CONFIG.globalHudAppearance.opacity=v;RaichiClient.CONFIG.globalHudAppearance.background=v>0;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->Math.round(v*100)+"%",y);
                y=slider("Background blur",0,12,1,global.backgroundBlur,v->{global.backgroundBlur=(int)v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->v==0?"Off":(int)v+" px",y);
                y=slider("Corner radius",0,12,1,RaichiClient.CONFIG.globalHudAppearance.cornerRadius,v->{RaichiClient.CONFIG.globalHudAppearance.cornerRadius=(int)v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->(int)v+" px",y);
                y=slider("Padding",0,16,1,global.padding,v->{global.padding=(int)v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->(int)v+" px",y);
                y=toggle("Border",()->global.outline,()->{global.outline=!global.outline;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=globalColor("Border color",()->global.borderArgb,v->global.borderArgb=v,y);
                y=slider("Border opacity",0,1,.01,global.borderOpacity,v->{global.borderOpacity=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->Math.round(v*100)+"%",y);
                }
                if(appearanceTab.equals("Effects")){
                y=toggle("Text shadow",()->global.shadow,()->{global.shadow=!global.shadow;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=toggle("Card shadow",()->global.cardShadow,()->{global.cardShadow=!global.cardShadow;RaichiClient.CONFIG.refreshGlobalHudAppearance();},y);
                y=globalColor("Shadow color",()->global.shadowArgb,v->global.shadowArgb=v,y);
                y=slider("Shadow opacity",0,1,.01,global.shadowOpacity,v->{global.shadowOpacity=v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->Math.round(v*100)+"%",y);
                y=slider("Shadow softness",0,12,1,global.shadowRadius,v->{global.shadowRadius=(int)v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->(int)v+" px",y);
                y=slider("Shadow offset",-8,8,1,global.shadowOffset,v->{global.shadowOffset=(int)v;RaichiClient.CONFIG.refreshGlobalHudAppearance();},v->(int)v+" px",y);
                }
                if(appearanceTab.equals("Text"))y=button(()->"Purple graphite palette",()->{var p=RaichiClient.CONFIG.globalHudAppearance;p.textArgb=0xFFF6F3FC;p.labelArgb=StudioTheme.ACCENT;p.backgroundArgb=0xFF0F1014;p.borderArgb=StudioTheme.ACCENT;p.shadowArgb=0xFF7845CF;p.shadowOpacity=.15;p.shadowRadius=5;p.separateLabelStyle=true;RaichiClient.CONFIG.refreshGlobalHudAppearance();notifySaved("Global palette updated");},y);
                y=button(()->"Apply appearance to all widgets",()->{for(var p:RaichiClient.CONFIG.hud.values())if(p!=null)p.appearanceOverride=false;RaichiClient.CONFIG.refreshGlobalHudAppearance();notifySaved("Appearance applied · positions retained");},y);
            }
            case "Profiles"->{
                for(String preset:List.of("Clean","Minimal","PvP","Survival","Streamer"))y=button(()->preset+" layout",()->{RaichiClient.LAYOUTS.apply(RaichiClient.CONFIG,preset);notifySaved(preset+" applied · fully editable");},y);
                var name=new StudioEditBox(font,contentX,y,contentWidth,24,Component.literal("Layout name"));name.setHint(Component.literal("Name this layout…"));addBody(name);y+=30;
                y=button(()->"Save named layout",()->{if(name.getValue().isBlank())notifySaved("Enter a layout name");else{RaichiClient.CONFIG.saveHudLayout(name.getValue());notifySaved("Named layout saved");}},y);
                for(String saved:List.copyOf(RaichiClient.CONFIG.savedHudLayouts.keySet()))y=button(()->"Load: "+saved,()->{RaichiClient.CONFIG.applyHudLayout(saved);notifySaved("Layout loaded");},y);
                y=button(()->"Import / export layouts",()->minecraft.setScreen(new StudioProfilesScreen(parent)),y);
            }
            case "ServerProfiles"->{
                var c=RaichiClient.CONFIG;
                y=toggle("Switch layouts on joining",()->c.autoServerProfiles,()->c.autoServerProfiles=!c.autoServerProfiles,y);
                y=toggle("Streamer privacy",()->c.streamerMode,()->c.streamerMode=!c.streamerMode,y);
                y=button(()->"Save current for this server/world",()->notifySaved(RaichiClient.SMART.saveCurrentServerProfile()?"Current layout bound to this server/world":"Join a world first"),y);
                y=button(()->"Save complete client for this server/world",()->notifySaved(RaichiClient.SMART.saveCurrentServerProfile(true)?"Client settings and layout bound to this server/world":"Join a world first"),y);
                for(var entry:List.copyOf(c.serverProfiles.entrySet())){
                    var key=entry.getKey();var profile=entry.getValue();
                    if(profile==null)continue;
                    y=button(()->"Load: "+profile.name,()->{
                        c.applyServerLayout(profile);notifySaved("Loaded "+profile.name);
                    },y);
                }
            }
            case "Compatibility"->{
                y=toggle("Native menu style",()->RaichiClient.CONFIG.styleVanillaMenus,()->RaichiClient.CONFIG.styleVanillaMenus=!RaichiClient.CONFIG.styleVanillaMenus,y);
                y=toggle("Vanilla look",()->RaichiClient.CONFIG.vanillaLook,()->RaichiClient.CONFIG.vanillaLook=!RaichiClient.CONFIG.vanillaLook,y);
                y=button(()->"Minecraft GUI scale: "+(minecraft.options.guiScale().get()==0?"Auto / vanilla baseline":minecraft.options.guiScale().get()+"×"),()->{
                    int max=minecraft.getWindow().calculateScale(0,minecraft.options.forceUnicodeFont().get());
                    minecraft.options.guiScale().set((minecraft.options.guiScale().get()+1)%(max+1));minecraft.options.save();minecraft.resizeDisplay();
                },y);
                y=button(()->"Vanilla GUI scale (Auto)",()->{minecraft.options.guiScale().set(0);minecraft.options.save();minecraft.resizeDisplay();},y);
                y=button(()->"Open Mod Menu",()->in.raichi.client.compat.ModMenuBridge.open(this),y);
                body.get(body.size()-1).active=in.raichi.client.compat.ModMenuBridge.available();
                y=button(()->"Search installed mods",()->minecraft.setScreen(new InstalledModsScreen(this)),y);
                y=button(()->"Move Raichi overlays",()->minecraft.setScreen(new HudEditorScreen(parent)),y);
                var mods=net.fabricmc.loader.api.FabricLoader.getInstance().getAllMods().stream()
                    .map(net.fabricmc.loader.api.ModContainer::getMetadata)
                    .filter(m->!m.getId().startsWith("fabric-")&&!m.getId().equals("fabric-api"))
                    .sorted(java.util.Comparator.comparing(net.fabricmc.loader.api.metadata.ModMetadata::getName,String.CASE_INSENSITIVE_ORDER)).toList();
                for(var mod:mods) {
                    String label=mod.getName();
                    RaichiButton item=RaichiButton.create(Component.literal(label),clicked->minecraft.setScreen(new ModInfoScreen(this,mod)))
                        .bounds(contentX,y,contentWidth,34).build();
                    addBody(item);y+=42;
                }
            }
            case "Coordinates"->{
                y=toggle("Dimension label",()->RaichiClient.CONFIG.coordinatesDimensionLabel,()->RaichiClient.CONFIG.coordinatesDimensionLabel=!RaichiClient.CONFIG.coordinatesDimensionLabel,y);
                y=button(()->"Copy current XYZ",()->{var p=minecraft.player;if(p==null){notifySaved("Join a world first");return;}minecraft.keyboardHandler.setClipboard(String.format(Locale.ROOT,"X %d Y %d Z %d",(long)Math.floor(p.getX()),(long)Math.floor(p.getY()),(long)Math.floor(p.getZ())));notifySaved("Current coordinates copied");},y);
                y=button(()->"Save current coordinates as waypoint",()->notifySaved(RaichiClient.WAYPOINTS.addCurrent(minecraft,"")==null?"Join a world first":"Waypoint saved"),y);
                y=toggle("Show connected XYZ",()->RaichiClient.CONFIG.enabled("coordinates"),()->{RaichiClient.CONFIG.modules.put("coordinates",!RaichiClient.CONFIG.enabled("coordinates"));},y);
                y=choices(List.of("CURRENT","OVERWORLD","NETHER","END"),()->RaichiClient.CONFIG.coordinatePrimaryDimension,v->RaichiClient.CONFIG.coordinatePrimaryDimension=v,y);
                y=toggle("Show comparison",()->RaichiClient.CONFIG.coordinatesComparison,()->RaichiClient.CONFIG.coordinatesComparison=!RaichiClient.CONFIG.coordinatesComparison,y);
                y=selector("Compare",List.of("AUTO","OVERWORLD","NETHER","END"),()->RaichiClient.CONFIG.coordinateComparisonDimension,StudioSectionScreen::pretty,v->RaichiClient.CONFIG.coordinateComparisonDimension=v,y);
                for(String axis:List.of("X","Y","Z"))y=toggle("Show "+axis,()->switch(axis){case "X"->RaichiClient.CONFIG.coordinatesShowX;case "Y"->RaichiClient.CONFIG.coordinatesShowY;default->RaichiClient.CONFIG.coordinatesShowZ;},()->{switch(axis){case "X"->RaichiClient.CONFIG.coordinatesShowX=!RaichiClient.CONFIG.coordinatesShowX;case "Y"->RaichiClient.CONFIG.coordinatesShowY=!RaichiClient.CONFIG.coordinatesShowY;default->RaichiClient.CONFIG.coordinatesShowZ=!RaichiClient.CONFIG.coordinatesShowZ;}},y);
                y=button(()->"Style and position",()->minecraft.setScreen(new HudEditorScreen(parent,"coordinates","Appearance")),y);
            }
            case "Movement"->{
                y=toggle("Hide movement while idle",()->RaichiClient.CONFIG.movementHideIdle,()->RaichiClient.CONFIG.movementHideIdle=!RaichiClient.CONFIG.movementHideIdle,y);
                y=selector("Speed units",List.of("BLOCKS","KMH"),()->RaichiClient.CONFIG.speedUnits,v->v.equals("KMH")?"km/h":"Blocks / second",v->RaichiClient.CONFIG.speedUnits=v,y);
                y=toggle("Movement indicator",()->RaichiClient.CONFIG.enabled("walking"),()->RaichiClient.CONFIG.modules.put("walking",!RaichiClient.CONFIG.enabled("walking")),y);
                y=slider("Falling after",1,10,1,RaichiClient.CONFIG.fallingThresholdBlocks,v->RaichiClient.CONFIG.fallingThresholdBlocks=v,v->(int)v+" blocks",y);
                y=toggle("Smooth animations",()->!RaichiClient.CONFIG.reducedMotion,()->RaichiClient.CONFIG.reducedMotion=!RaichiClient.CONFIG.reducedMotion,y);
                y=button(()->"Style and position",()->minecraft.setScreen(new HudEditorScreen(parent,"walking","Appearance")),y);
                y=button(()->"Performance center",()->minecraft.setScreen(new StudioSectionScreen(this,"Module","performance")),y);
            }
            case "Input"->{
                for(String id:List.of("keystrokes","cps","cps_left","cps_right")) {
                    String label=RaichiClient.HUD.widget(id).label();
                    y=toggle(label,()->RaichiClient.CONFIG.enabled(id),()->RaichiClient.CONFIG.modules.put(id,!RaichiClient.CONFIG.enabled(id)),y);
                }
                y=button(()->"Minecraft controls",()->minecraft.setScreen(new net.minecraft.client.gui.screens.options.controls.KeyBindsScreen(this,minecraft.options)),y);
                y=button(()->"Style key tiles",()->minecraft.setScreen(new HudEditorScreen(parent,"keystrokes","Appearance")),y);
            }
            case "Cursors"->{
                y=slider("Arrow size",.75,2,.05,RaichiClient.CONFIG.menuPointerScale,v->{RaichiClient.CONFIG.menuPointerScale=v;MenuPointer.close(minecraft);},v->Math.round(v*100)+"%",y);
                y=choices(List.of(MenuPointer.STYLES),()->RaichiClient.CONFIG.menuPointerStyle,v->RaichiClient.CONFIG.menuPointerStyle=v,y);
                var sample=new StudioEditBox(font,contentX,y,contentWidth,23,Component.literal("Text cursor sample"));sample.setHint(Component.literal("Text cursor sample"));addBody(sample);y+=30;
                RaichiButton disabled=RaichiButton.create(Component.literal("Inactive sample"),b->{}).bounds(contentX,y,contentWidth,23).build();disabled.active=false;addBody(disabled);y+=30;
                y=button(()->"Crosshair Studio",()->minecraft.setScreen(new CrosshairStudioScreen(parent)),y);
            }
            case "Crosshair"->{
                y=toggle("Custom crosshair",()->RaichiClient.CONFIG.enabled("crosshair"),()->RaichiClient.CONFIG.modules.put("crosshair",!RaichiClient.CONFIG.enabled("crosshair")),y);
                y=choices(CrosshairRenderer.STYLES,()->RaichiClient.CONFIG.crosshairStyle,v->RaichiClient.CONFIG.crosshairStyle=v,y);
                y=slider("Size",1,16,1,RaichiClient.CONFIG.crosshairSize,v->RaichiClient.CONFIG.crosshairSize=(int)v,v->(int)v+" px",y);
                y=slider("Gap",0,12,1,RaichiClient.CONFIG.crosshairGap,v->RaichiClient.CONFIG.crosshairGap=(int)v,v->(int)v+" px",y);
                y=slider("Thickness",1,6,1,RaichiClient.CONFIG.crosshairThickness,v->RaichiClient.CONFIG.crosshairThickness=(int)v,v->(int)v+" px",y);
                y=slider("Opacity",.1,1,.01,RaichiClient.CONFIG.crosshairOpacity,v->RaichiClient.CONFIG.crosshairOpacity=v,v->Math.round(v*100)+"%",y);
                y=toggle("Outline",()->RaichiClient.CONFIG.crosshairOutline,()->RaichiClient.CONFIG.crosshairOutline=!RaichiClient.CONFIG.crosshairOutline,y);
                y=toggle("Center dot",()->RaichiClient.CONFIG.crosshairDot,()->RaichiClient.CONFIG.crosshairDot=!RaichiClient.CONFIG.crosshairDot,y);
                y=button(()->"Color preset",()->{int[] colors={0xFFFFFFFF,StudioTheme.ACCENT,0xFF79DCC5,0xFF8FC6EF,0xFFE9C78F};int index=0;for(int i=0;i<colors.length;i++)if(colors[i]==RaichiClient.CONFIG.crosshairArgb)index=i+1;RaichiClient.CONFIG.crosshairArgb=colors[index%colors.length];if(crosshairHex!=null)crosshairHex.setValue(String.format(java.util.Locale.ROOT,"#%06X",RaichiClient.CONFIG.crosshairArgb&0xFFFFFF));},y);
                var hex=new StudioEditBox(font,contentX,y,contentWidth,24,Component.literal("Crosshair color HEX"));hex.setMaxLength(7);hex.setValue(String.format(java.util.Locale.ROOT,"#%06X",RaichiClient.CONFIG.crosshairArgb&0xFFFFFF));
                hex.setColorField();hex.setResponder(v->{if(v.matches("#?[0-9a-fA-F]{6}")){RaichiClient.CONFIG.crosshairArgb=0xFF000000|Integer.parseInt(v.replace("#",""),16);deferFieldSave();}});crosshairHex=hex;addBody(hex);y+=30;
                y=selector("Third person",List.of("HIDE","VANILLA","CUSTOM"),()->RaichiClient.CONFIG.crosshairThirdPersonMode,StudioSectionScreen::pretty,v->RaichiClient.CONFIG.crosshairThirdPersonMode=v,y);
            }
        }
        contentEnd=y;maxScroll=Math.max(0,y-(height-20));scroll.clamp(0,maxScroll);
    }
    /** Controls write to the same placement used by the live HUD and full editor. */
    private int buildModuleAppearance(int y){
        var c=RaichiClient.CONFIG;
        if(hudModule()){
            var p=c.placement(moduleId);
            y=toggle("Use global appearance",()->!p.appearanceOverride,()->{
                p.appearanceOverride=!p.appearanceOverride;
                if(!p.appearanceOverride)in.raichi.client.hud.HudAppearance.copy(c.globalHudAppearance,p);
                rebuildPage("");
            },y);
            if(!Set.of("inventory","minimap").contains(moduleId)){
            y=selector("Font",in.raichi.client.hud.HudAppearance.FAMILIES,()->p.fontFamily,in.raichi.client.hud.HudAppearance::familyName,v->{p.fontFamily=v;p.appearanceOverride=true;},y);
            y=selector("Font weight",List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD"),()->in.raichi.client.hud.HudAppearance.weight(p,false),StudioSectionScreen::pretty,v->{p.fontWeight=v;p.appearanceOverride=true;},y);
            y=slider("Text size",.6,2,.05,p.textSize,v->{p.textSize=v;p.appearanceOverride=true;},v->Math.round(v*100)+"%",y);
            y=globalColor("Text color",()->p.textArgb,v->{p.textArgb=v;p.appearanceOverride=true;},y);
            y=slider("Text opacity",0,1,.01,p.textOpacity,v->{p.textOpacity=v;p.appearanceOverride=true;},v->Math.round(v*100)+"%",y);
            y=toggle("Text shadow",()->p.shadow,()->{p.shadow=!p.shadow;p.appearanceOverride=true;},y);
            }
            if(moduleId.equals("tab"))y=globalColor("Custom ping color",()->c.tabPingArgb,v->c.tabPingArgb=v,y);
            if(!moduleId.equals("titles")){
            y=toggle("Card background",()->p.background,()->{p.background=!p.background;p.appearanceOverride=true;},y);
            y=globalColor("Background color",()->p.backgroundArgb,v->{p.backgroundArgb=v;p.appearanceOverride=true;},y);
            y=slider("Background opacity",0,1,.01,p.opacity,v->{p.opacity=v;p.background=v>0;p.appearanceOverride=true;},v->Math.round(v*100)+"%",y);
            y=slider("Corner radius",0,12,1,p.cornerRadius,v->{p.cornerRadius=(int)v;p.appearanceOverride=true;},v->(int)v+" px",y);
            y=slider("Padding",0,16,1,p.padding,v->{p.padding=(int)v;p.appearanceOverride=true;},v->(int)v+" px",y);
            y=toggle("Card border",()->p.outline,()->{p.outline=!p.outline;p.appearanceOverride=true;},y);
            y=globalColor("Border color",()->p.borderArgb,v->{p.borderArgb=v;p.appearanceOverride=true;},y);
            y=toggle("Card shadow",()->p.cardShadow,()->{p.cardShadow=!p.cardShadow;p.appearanceOverride=true;},y);
            }
            y=button(()->"Open full widget inspector",()->minecraft.setScreen(new HudEditorScreen(this,moduleId,"Properties")),y);
            return y;
        }
        String dedicated=appearancePage();
        if(dedicated!=null){
            if(CheckpointPages.handles(dedicated))return CheckpointPages.build(this,dedicated,y);
            if(CreatorPages.handles(dedicated))return CreatorPages.build(this,dedicated,y);
        }
        y=EventFamilyPages.build(this,moduleId,y);
        y=OwnedToolPages.build(this,moduleId,y);
        y=WaypointPages.build(this,moduleId,y);
        switch(moduleId){
            case "crosshair"->y=button(()->"Open precision crosshair editor",()->minecraft.setScreen(new CrosshairStudioScreen(this)),y);
            case "nametag"->{
                var p=c.placement("nametag");
                y=toggle("Text shadow",()->c.nametagShadow,()->c.nametagShadow=!c.nametagShadow,y);
                y=toggle("Override your name color",()->c.nametagReplaceOwnColor,()->c.nametagReplaceOwnColor=!c.nametagReplaceOwnColor,y);
                y=globalColor("Your name color",()->c.nametagOwnArgb,v->c.nametagOwnArgb=v,y);
                y=slider("Nameplate scale",.5,2,.05,c.nametagScale,v->c.nametagScale=v,v->Math.round(v*100)+"%",y);
                y=slider("Background opacity",0,1,.01,c.nametagBackgroundOpacity,v->c.nametagBackgroundOpacity=v,v->Math.round(v*100)+"%",y);
                y=toggle("Clean native HUD font",()->c.nativeHudCleanFont,()->c.nativeHudCleanFont=!c.nativeHudCleanFont,y);
                y=selector("Font",in.raichi.client.hud.HudAppearance.FAMILIES,()->p.fontFamily,in.raichi.client.hud.HudAppearance::familyName,v->{p.fontFamily=v;p.appearanceOverride=true;},y);
                y=selector("Font weight",List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD"),()->in.raichi.client.hud.HudAppearance.weight(p,false),StudioSectionScreen::pretty,v->{p.fontWeight=v;p.appearanceOverride=true;},y);
            }
            case "tnt_countdown"->{
                y=globalColor("Fuse label",()->c.tntLabelArgb,v->c.tntLabelArgb=v,y);
                y=globalColor("Fuse warning color",()->c.tntWarningArgb,v->c.tntWarningArgb=v,y);
            }
            case "hotbar_keys"->{
                y=slider("Key text size",.4,1.2,.05,c.hotbarKeyScale,v->c.hotbarKeyScale=v,v->Math.round(v*100)+"%",y);
                y=slider("Vertical offset",-8,8,1,c.hotbarKeyOffset,v->c.hotbarKeyOffset=(int)v,v->(int)v+" px",y);
                y=globalColor("Key labels",()->c.hotbarKeyArgb,v->c.hotbarKeyArgb=v,y);
                y=globalColor("Selected slot key",()->c.hotbarSelectedArgb,v->c.hotbarSelectedArgb=v,y);
            }
            default->{ }
        }
        return y;
    }
    private int gameWidth(){return minecraft.getWindow().getGuiScaledWidth();}
    private int gameHeight(){return minecraft.getWindow().getGuiScaledHeight();}
    private void placementEditable(){availability.put(body.get(body.size()-1),()->!RaichiClient.CONFIG.placement(moduleId).locked);}
    private int buildModuleLayout(int y){
        var widget=RaichiClient.HUD.widget(moduleId);
        if(widget==null)return y;
        var c=RaichiClient.CONFIG;var p=c.placement(moduleId);
        y=toggle("Visible in game",()->!p.hidden,()->p.hidden=!p.hidden,y);
        y=selector("Show when",in.raichi.client.hud.HudVisibility.MODES,()->p.visibilityMode,in.raichi.client.hud.HudVisibility::label,v->p.visibilityMode=v,y);
        y=toggle("Lock position and size",()->p.locked,()->p.locked=!p.locked,y);
        y=liveSlider("Widget scale",.35,2.5,.05,()->p.scale,v->p.scale=v,v->String.format(Locale.ROOT,"%.2f×",v),y);placementEditable();
        y=selector("Screen anchor",List.of("TOP_LEFT","TOP_CENTER","TOP_RIGHT","MIDDLE_LEFT","MIDDLE_CENTER","MIDDLE_RIGHT","BOTTOM_LEFT","BOTTOM_CENTER","BOTTOM_RIGHT"),()->p.anchor,StudioSectionScreen::pretty,v->{
            var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth(),gameHeight());p.anchor=v;
            RaichiClient.HUD.setAbsolutePosition(widget,bounds.x(),bounds.y(),gameWidth(),gameHeight());
        },y);placementEditable();
        y=liveSlider("Horizontal position",0,Math.max(1,gameWidth()),1,()->RaichiClient.HUD.placementBounds(widget,gameWidth(),gameHeight()).x(),v->{
            var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth(),gameHeight());
            RaichiClient.HUD.setAbsolutePosition(widget,(int)v,bounds.y(),gameWidth(),gameHeight());
        },v->(int)v+" px",y);placementEditable();
        y=liveSlider("Vertical position",0,Math.max(1,gameHeight()),1,()->RaichiClient.HUD.placementBounds(widget,gameWidth(),gameHeight()).y(),v->{
            var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth(),gameHeight());
            RaichiClient.HUD.setAbsolutePosition(widget,bounds.x(),(int)v,gameWidth(),gameHeight());
        },v->(int)v+" px",y);placementEditable();
        y=button(()->"Center on screen",()->{
            var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth(),gameHeight());
            RaichiClient.HUD.setAbsolutePosition(widget,(gameWidth()-bounds.width())/2,(gameHeight()-bounds.height())/2,gameWidth(),gameHeight());
        },y);placementEditable();
        y=button(()->"Open drag-and-resize editor",()->minecraft.setScreen(new HudEditorScreen(this,moduleId,"Layout")),y);
        return y;
    }
    private void deferFieldSave(){fieldsDirty=true;fieldChangedAt=System.nanoTime();}
    private void flushFields(){if(fieldsDirty){RaichiClient.CONFIG.save();fieldsDirty=false;}}
    public int pointerShape(double x,double y){
        if(previewDragging)return org.lwjgl.glfw.GLFW.GLFW_RESIZE_ALL_CURSOR;
        if(page.equals("Cosmetics")&&minecraft.player!=null&&x>=22&&x<contentX-26&&y>=134&&y<height-71)return org.lwjgl.glfw.GLFW.GLFW_RESIZE_ALL_CURSOR;
        if(page.equals("Cursors")&&x>=8&&x<contentX){int pw=contentX-28,cw=(pw-34)/3,ch=Math.max(32,Math.min(94,(height-190)/3));
            for(int i=0;i<MenuPointer.STYLES.length;i++){int px=20+i%3*(cw+10),py=144+i/3*(ch+10);if(x>=px&&x<px+cw&&y>=py&&y<py+ch)return org.lwjgl.glfw.GLFW.GLFW_HAND_CURSOR;}}
        return 0;
    }
    public boolean scrollbarHit(double x,double y){return maxScroll>0&&x>=width-16&&x<width&&y>=bodyTop()-4&&y<height-17;}
    public boolean scrollbarDragging(){return barDragging;}
    private String controlIcon(String label){
        String key=label.toLowerCase(Locale.ROOT);
        if(key.contains("color")||key.contains("font")||key.contains("weight")||key.contains("opacity"))return "Appearance";
        if(key.contains("key")||key.contains("control")||key.contains("binding"))return "Bindings";
        if(key.contains("size")||key.contains("scale")||key.contains("position")||key.contains("padding"))return "Properties";
        if(key.contains("shadow")||key.contains("blur")||key.contains("motion"))return "Effects";
        if(key.contains("save")||key.contains("load")||key.contains("collection"))return "Profiles";
        return moduleId==null?page:moduleId;
    }
    int textField(String label,String value,int limit,java.util.function.Consumer<String> change,int y){
        var field=new StudioEditBox(font,contentX,y+28,contentWidth,30,Component.literal(label));
        field.setMaxLength(limit);field.setValue(value);colorLabels.put(field,label);
        field.setResponder(text->{change.accept(text);deferFieldSave();});
        field.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(label)));field.setTooltipDelay(java.time.Duration.ofMillis(350));addBody(field);return y+70;
    }
    net.minecraft.client.Minecraft client(){return minecraft;}
    void message(String value){notifySaved(value);}
    void rebuildPage(String feedback){RaichiClient.CONFIG.save();var next=new StudioSectionScreen(parent,page,moduleId);minecraft.setScreen(next);if(!feedback.isBlank())next.message(feedback);}
    private void addBody(AbstractWidget widget){body.add(widget);baseY.put(widget,widget.getY());addRenderableWidget(widget);}
    int globalColor(String label,java.util.function.IntSupplier value,java.util.function.IntConsumer change,int y){
        var field=new StudioEditBox(font,contentX,y+28,contentWidth,30,Component.literal(label));field.setMaxLength(7);field.setValue(String.format(java.util.Locale.ROOT,"#%06X",value.getAsInt()&0xFFFFFF));colorLabels.put(field,label);
        field.setColorField();field.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(label+" · choose a named color; Ctrl-click for a custom color")));field.setTooltipDelay(java.time.Duration.ofMillis(350));
        field.setResponder(text->{if(text.matches("#?[0-9a-fA-F]{6}")){change.accept(0xFF000000|Integer.parseInt(text.replace("#",""),16));RaichiClient.CONFIG.refreshGlobalHudAppearance();deferFieldSave();}});addBody(field);return y+70;
    }
    int liveSlider(String label,double min,double max,double step,java.util.function.DoubleSupplier current,java.util.function.DoubleConsumer change,java.util.function.DoubleFunction<String> format,int y){
        var control=new StudioValueSlider(contentX,y,contentWidth,label,min,max,step,current.getAsDouble(),change,format);control.bind(current);addBody(control);return y+56;
    }
    int slider(String label,double min,double max,double step,double initial,java.util.function.DoubleConsumer change,java.util.function.DoubleFunction<String> format,int y){addBody(new StudioValueSlider(contentX,y,contentWidth,label,min,max,step,initial,change,format));return y+56;}
    int button(Supplier<String> label,Runnable action,int y) {
        RaichiButton b=RaichiButton.create(Component.literal(label.get()),clicked->{action.run();if(minecraft.screen==this)RaichiClient.CONFIG.save();})
            .bounds(contentX,y,contentWidth,42).build();b.setIcon(controlIcon(label.get()));labels.put(b,label);addBody(b);return y+50;
    }
    int availableButton(Supplier<String> label,Runnable action,Supplier<Boolean> enabled,int y){
        int next=button(label,action,y);var b=(RaichiButton)body.get(body.size()-1);availability.put(b,enabled);b.active=enabled.get();return next;
    }
    int providerButton(Supplier<String> label,Runnable action,Supplier<Boolean> enabled,int y){
        int next=button(label,action,y);var b=(RaichiButton)body.get(body.size()-1);availability.put(b,enabled);b.active=enabled.get();
        b.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(label.get()+" · requires the installed provider and an available session")));return next;
    }
    int selector(String name,List<String> values,Supplier<String> selected,java.util.function.Function<String,String> label,java.util.function.Consumer<String> action,int y){
        RaichiButton b=RaichiButton.create(Component.literal(name+": "+label.apply(selected.get())),clicked->{
            choose(contentX,clicked.getY()+49,contentWidth,values,selected.get(),label,v->{action.accept(v);RaichiClient.CONFIG.save();});
        }).bounds(contentX,y,contentWidth,48).build();
        b.setIcon(controlIcon(name));b.setSetting(name,null,()->label.apply(selected.get()));
        b.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(name+": "+label.apply(selected.get()))));
        labels.put(b,()->name+": "+label.apply(selected.get()));addBody(b);return y+56;
    }
    int toggle(String label,Supplier<Boolean> value,Runnable action,int y){
        RaichiButton b=RaichiButton.create(Component.literal(label),clicked->{action.run();if(minecraft.screen==this)RaichiClient.CONFIG.save();}).bounds(contentX,y,contentWidth,48).build();
        b.setIcon(controlIcon(label));b.setSetting(label,null,null);b.setToggle(value);
        b.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(label+" · change this setting independently")));
        addBody(b);return y+56;
    }
    private int choices(List<String> values,Supplier<String> selected,java.util.function.Consumer<String> action,int y) {
        int gap=4,w=(contentWidth-gap)/2;
        for(int i=0;i<values.size();i++) {
            String value=values.get(i);RaichiButton b=RaichiButton.create(Component.literal(pretty(value)),clicked->{action.accept(value);RaichiClient.CONFIG.save();})
                .bounds(contentX+i%2*(w+gap),y+i/2*39,w,32).variant(RaichiButton.Variant.SURFACE).build();
            addBody(b);selections.put(b,()->value.equalsIgnoreCase(selected.get()));
        }return y+(values.size()+1)/2*39+7;
    }
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt) {
        long now=System.nanoTime();double seconds=lastFrame==0?0:(now-lastFrame)/1_000_000_000.0;scroll.advance(seconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));entrance.advance(seconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));lastFrame=now;
        g.fill(16,48,width-16,49,StudioTheme.alpha(StudioTheme.STROKE,90));
        StudioIcons.draw(g,page,16,64,22,StudioTheme.ACCENT);
        StudioText.heading(g,font,pageTitle(),48,60);
        StudioText.draw(g,font,StudioText.fit(font,pageDescription(),width-32,false),16,92,StudioTheme.MUTED,false);
        int previewX=8,previewW=contentX-28;
        int stageX=previewX+12,stageY=158,stageW=previewW-24,stageH=Math.max(40,height-182);
        StudioText.rounded(g,previewX,116,previewW,height-126,8,StudioTheme.PANEL);
        StudioText.roundedOutline(g,previewX,116,previewW,height-126,8,StudioTheme.STROKE);
        StudioText.draw(g,font,page.equals("LogCare")?"Summary":"Preview",previewX+16,131,StudioTheme.TEXT,false);
        String widget=moduleId!=null&&RaichiClient.HUD.widget(moduleId)!=null?moduleId:page.equals("Coordinates")?"coordinates":page.equals("Movement")?"walking":page.equals("Input")?"keystrokes":"fps";
        String previewState=page.equals("LogCare")?"Local files":page.equals("IdleHud")?"Sample conditions":page.equals("Debug")?(minecraft.player==null?"Sample data":"Live"):RecoveryPages.handles(page)?"Local settings":RaichiClient.HUD.previewUsesSample(widget)?"Sample data":"Live";
        StudioText.draw(g,font,previewState,previewX+previewW-16-StudioText.width(font,previewState),132,StudioTheme.FAINT,false);
        if(!page.equals("LogCare")){
            StudioText.rounded(g,stageX,stageY,stageW,stageH,5,0xFF0E1014);
            StudioText.roundedOutline(g,stageX,stageY,stageW,stageH,5,0xFF23262D);
        }
        if(page.equals("ServerProfiles")){
            StudioIcons.draw(g,"Profiles",previewX+previewW/2-24,height/2-53,48,StudioTheme.ACCENT);
            StudioText.center(g,font,"Server & world layouts",previewX+previewW/2,height/2+5,StudioTheme.TEXT);
            String label=RaichiClient.CONFIG.streamerMode?"Private session":RaichiClient.SMART.serverLabel();
            if(font.width(StudioText.component(label,false))>previewW-24)label="Current session";
            StudioText.center(g,font,label,previewX+previewW/2,height/2+24,StudioTheme.MUTED);
        }else if(page.equals("HurtColor")){
            HurtColorPages.preview(g,font,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(LocalFeaturePreview.handles(page)){
            LocalFeaturePreview.draw(g,font,page,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(page.equals("VisibleItems")){
            VisibleItemPages.preview(g,font,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(page.equals("Training")){
            TrainingPages.preview(g,font,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(page.equals("LogCare")){
            LogCarePages.preview(g,font,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(page.equals("IdleHud")){
            IdleHudPages.preview(g,font,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(page.equals("Notifications")){
            ToastPages.preview(g,font,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(page.equals("Debug")){
            DebugPages.preview(g,font,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(RecoveryPages.handles(page)){
            RecoveryPages.preview(g,font,page,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(CreatorPages.handles(page)){
            CreatorPages.preview(g,font,page,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(CheckpointPages.handles(page)){
            CheckpointPages.preview(g,font,page,stageX+12,stageY+12,stageW-24,stageH-24);
        }else if(page.equals("Compatibility")) {
            int count=net.fabricmc.loader.api.FabricLoader.getInstance().getAllMods().size();
            StudioText.draw(g,font,count+" loaded modules",stageX+12,stageY+15,StudioTheme.TEXT,true);
            String[] policy={"External menus keep control","External HUDs remain visible","Unknown mod screens stay original","Only identical copies auto-repair"};
            for(int i=0;i<policy.length&&stageY+47+i*32+23<height-28;i++){
                StudioText.draw(g,font,StudioText.fit(font,policy[i],stageW-30,false),stageX+12,stageY+47+i*32,StudioTheme.MUTED,false);
            }
        }else if(page.equals("Cursors")) {
            String[] styles=MenuPointer.STYLES;int gap=10,cw=(previewW-34)/3,top=144,ch=Math.max(32,Math.min(94,(height-190)/3));
            for(int i=0;i<styles.length;i++){
                int x=previewX+12+i%3*(cw+gap),y=top+i/3*(ch+gap);boolean active=styles[i].equals(RaichiClient.CONFIG.menuPointerStyle);
                StudioText.rounded(g,x,y,cw,ch,8,active?StudioTheme.SELECTED:StudioTheme.RAISED);
                StudioText.roundedOutline(g,x,y,cw,ch,8,active?StudioTheme.ACCENT:StudioTheme.STROKE);
                StudioText.shape(g,"pointer_"+styles[i].toLowerCase(Locale.ROOT),x+cw/2-18,y+10,36,36,0xFFFFFFFF);
                StudioText.center(g,font,pretty(styles[i]),x+cw/2,y+ch-19,active?StudioTheme.TEXT:StudioTheme.MUTED);
            }
        }else if(page.equals("Crosshair")) {
            int cx=stageX+stageW/2,cy=stageY+(stageH-116)/2;
            if(RaichiClient.CONFIG.crosshairStyle.equals("VANILLA"))g.blitSprite(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED,net.minecraft.resources.ResourceLocation.withDefaultNamespace("hud/crosshair"),cx-7,cy-7,15,15);
            else CrosshairRenderer.draw(g,cx,cy);
            int gap=8,cw=(previewW-32)/3,top=height-160;
            for(int i=0;i<CrosshairRenderer.STYLES.size();i++){
                String shape=CrosshairRenderer.STYLES.get(i);int x=previewX+8+i%3*(cw+gap),y=top+i/3*41;
                StudioText.rounded(g,x,y,cw,34,5,shape.equals(RaichiClient.CONFIG.crosshairStyle)?StudioTheme.SELECTED:StudioTheme.RAISED);
                CrosshairRenderer.preview(g,x+16,y+17,shape);StudioText.draw(g,font,pretty(shape),x+30,y+13,StudioTheme.TEXT,false);
            }
        }else if(moduleId!=null&&RaichiClient.HUD.widget(moduleId)==null){
            StudioIcons.draw(g,moduleId,previewX+previewW/2-16,height/2-26,32,StudioTheme.MUTED);
            StudioText.center(g,font,pageTitle(),previewX+previewW/2,height/2+26,StudioTheme.TEXT);
            if(moduleId.equals("light_overlay"))StudioText.center(g,font,RaichiClient.LIGHT.snapshot().darkCount()+" dark candidate spaces",previewX+previewW/2,height/2+43,StudioTheme.MUTED);
        }else {
            RaichiClient.HUD.renderStyledPreview(g,widget,stageX+16,stageY+16,stageW-32,stageH-32,page.equals("Appearance")?RaichiClient.CONFIG.globalHudAppearance:null);
        }
        StudioText.rounded(g,contentX-8,116,contentWidth+16,height-126,7,StudioTheme.PANEL);
        StudioText.draw(g,font,moduleId==null?"SETTINGS":moduleTab().toUpperCase(Locale.ROOT),contentX+2,127,StudioTheme.ACCENT,true);
        int offset=(int)Math.round(scroll.value()-6*(1-entrance.value()));
        int viewTop=bodyTop()-4;
        for(var w:body){w.setY(baseY.get(w)-offset);w.visible=w.getBottom()>viewTop&&w.getY()<height-17;}
        for(var e:labels.entrySet())e.getKey().setMessage(Component.literal(e.getValue().get()));
        for(var e:selections.entrySet())e.getKey().setSelected(e.getValue().get());
        for(var e:availability.entrySet())e.getKey().active=e.getValue().get();
        for(var child:children())if(child instanceof AbstractWidget w&&!isPresentationChrome(w)&&!body.contains(w))w.render(g,mx,my,dt);
        g.enableScissor(contentX-3,viewTop,width-13,height-17);try{for(var w:body)if(w.visible){if(w instanceof StudioEditBox box&&colorLabels.containsKey(box))StudioText.draw(g,font,colorLabels.get(box),contentX+3,w.getY()-22,StudioTheme.MUTED,false);w.render(g,mx,my,dt);}}finally{g.disableScissor();}
        if(maxScroll>0)StudioText.scrollbar(g,width-10,viewTop,height-17,offset,maxScroll);
        if(System.nanoTime()<toastUntil){int tw=Math.min(width-16,StudioText.width(font,toast)+24);StudioText.rounded(g,(width-tw)/2,height-30,tw,23,6,StudioTheme.SELECTED);StudioText.center(g,font,StudioText.fit(font,toast,tw-16,true),width/2,height-23,StudioTheme.TEXT);}
    }
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){if(x>=contentX&&y>=bodyTop()-4&&y<height-17){scroll.target(scroll.target()-v*32);scroll.clamp(0,maxScroll);return true;}return super.studioMouseScrolled(x,y,h,v);}
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){
        if(e.button()==0&&page.equals("Cosmetics")&&minecraft.player!=null&&e.x()>=22&&e.x()<contentX-26&&e.y()>=134&&e.y()<height-71){previewDragging=true;return true;}
        if(e.button()==0&&page.equals("Cursors")&&e.x()>=8&&e.x()<contentX){
            int previewW=contentX-28,gap=10,cw=(previewW-34)/3,top=144,ch=Math.max(32,Math.min(94,(height-190)/3));
            for(int i=0;i<MenuPointer.STYLES.length;i++){int x=20+i%3*(cw+gap),y=top+i/3*(ch+gap);if(e.x()>=x&&e.x()<x+cw&&e.y()>=y&&e.y()<y+ch){RaichiClient.CONFIG.menuPointerStyle=MenuPointer.STYLES[i];RaichiClient.CONFIG.save();return true;}}
        }
        if(e.button()==0&&page.equals("Crosshair")&&e.x()>=8&&e.x()<contentX){
            int previewW=contentX-28,gap=8,cw=(previewW-32)/3,top=height-160;
            for(int i=0;i<CrosshairRenderer.STYLES.size();i++){int x=16+i%3*(cw+gap),y=top+i/3*41;if(e.x()>=x&&e.x()<x+cw&&e.y()>=y&&e.y()<y+34){RaichiClient.CONFIG.crosshairStyle=CrosshairRenderer.STYLES.get(i);RaichiClient.CONFIG.save();return true;}}
        }
        if(e.button()==0&&maxScroll>0&&e.x()>=width-16&&e.y()>=bodyTop()-4&&e.y()<height-17){barDragging=true;dragBar(e.y());return true;}
        if(e.y()<bodyTop()-4||e.y()>=height-17){
            for(var child:children())if(!body.contains(child)&&child.mouseClicked(e,twice))return true;return false;
        }
        return super.studioMouseClicked(e,twice);
    }
    private void dragBar(double y){int top=bodyTop()-4;var m=ScrollbarMetrics.of(top,height-17,(int)scroll.value(),maxScroll,height-17-top,contentEnd-top);scroll.jump(m.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(previewDragging){var c=RaichiClient.CONFIG;c.cosmeticsPreviewYaw=((c.cosmeticsPreviewYaw+dx*.9+540)%360)-180;c.cosmeticsPreviewPitch=Math.max(-35,Math.min(35,c.cosmeticsPreviewPitch+dy*.5));deferFieldSave();return true;}if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(previewDragging){previewDragging=false;flushFields();return true;}if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override public void tick(){super.tick();if(fieldsDirty&&System.nanoTime()-fieldChangedAt>=300_000_000L)flushFields();for(var w:body)if(w instanceof StudioValueSlider s)s.flushIfIdle();}
    @Override public void removed(){flushFields();for(var w:body)if(w instanceof StudioValueSlider s)s.flush();super.removed();}
    @Override protected void closeStudio(){minecraft.setScreen(parent);}
    private void notifySaved(String text){toast=text;toastUntil=System.nanoTime()+1_800_000_000L;}
    private static String pretty(String value){String v=value.toLowerCase(Locale.ROOT).replace('_',' ');return Character.toUpperCase(v.charAt(0))+v.substring(1);}
    private static String next(List<String> values,String current){return values.get((values.indexOf(current)+1)%values.size());}
    private static int cycle(int value,int min,int max){return value>=max?min:value+1;}
}
