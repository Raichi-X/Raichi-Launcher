package work.verification;
import in.raichi.client.RaichiClient;
import in.raichi.client.debug.CompactDebug;
import in.raichi.client.debug.CompactDebugModel;
import in.raichi.client.tools.ToastAppearance;
import in.raichi.client.ui.StudioSectionScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.toasts.*;
import net.minecraft.network.chat.Component;
import java.nio.file.Files;
import java.util.*;
import java.util.function.BiConsumer;

/** Actual debug rendering and original toast objects, in the disposable world only. */
final class ToolsCapture {
    private int stage,ticks;private boolean debug,toast,streamer,hideCoordinates,hideServer,overlay,system,sound,recipes,keepHud;
    private String anchor,motion;private boolean background;private int slots,margin;private double duration,animation;
    private List<String> fields;private SystemToast original;
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        var c=RaichiClient.CONFIG;if(++ticks>500)throw new AssertionError("Tools capture timeout "+stage);
        switch(stage){
            case 0->{
                check.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.hasSingleplayerServer(),"Debug/toast actions are restricted to the marked generated world");
                debug=c.enabled("compact_debug");toast=c.enabled("toast_controls");streamer=c.streamerMode;hideCoordinates=c.hideCoordinatesInStreamer;hideServer=c.hideServerInStreamer;overlay=mc.debugEntries.isOverlayVisible();fields=new ArrayList<>(c.compactDebugFields);
                keepHud=c.compactDebugKeepHud;c.compactDebugKeepHud=false;
                system=c.toastSystem;sound=c.toastSound;recipes=c.toastRecipes;anchor=c.toastAnchor;slots=c.toastVisibleSlots;margin=c.toastMargin;duration=c.toastDisplayMultiplier;animation=c.toastAnimationMillis;
                motion=c.toastMotion;background=c.toastBackground;
                c.modules.put("compact_debug",true);c.compactDebugFields=new ArrayList<>(CompactDebugModel.DEFAULT_FIELDS);c.streamerMode=false;mc.setScreen(null);mc.debugEntries.setOverlayVisible(true);stage=1;ticks=0;
            }
            case 1->{
                if(ticks<30)return false;check.accept(CompactDebug.active(),"Compact debug is active under the actual native F3 overlay");
                check.accept(CompactDebug.hidesHud(),"Compact F3 suppresses overlapping Raichi HUD widgets by default");c.compactDebugKeepHud=true;check.accept(!CompactDebug.hidesHud(),"Keeping HUD widgets alongside compact F3 is an explicit independent choice");c.compactDebugKeepHud=false;
                var snapshot=CompactDebug.snapshot();String rows=String.join("|",CompactDebugModel.lines(snapshot,c.compactDebugFields,CompactDebug.privacy(),32));
                check.accept(rows.contains("Minecraft 1.21.11")&&rows.contains("XYZ ")&&rows.contains("singleplayer")&&!rows.contains("sample"),"Live debug rows use the actual game, local position and connection");
                check.accept(!mc.getDebugOverlay().showFpsCharts(),"Native FPS chart begins disabled in this isolated fixture");mc.getDebugOverlay().toggleFpsCharts();check.accept(mc.getDebugOverlay().showFpsCharts(),"Native FPS chart can still be toggled while compact debug is active");
                capture.accept("33-live-compact-debug.png",()->{c.streamerMode=true;c.hideCoordinatesInStreamer=true;c.hideServerInStreamer=true;stage=2;ticks=0;});
            }
            case 2->{
                if(ticks<25)return false;String rows=String.join("|",CompactDebugModel.lines(CompactDebug.snapshot(),c.compactDebugFields,CompactDebug.privacy(),32));
                check.accept(!rows.contains("XYZ ")&&!rows.contains("Dimension ")&&rows.contains("Location hidden")&&rows.contains("private session"),"Streamer privacy immediately hides debug position, dimension and connection details");
                capture.accept("34-live-debug-privacy.png",()->{mc.getDebugOverlay().toggleFpsCharts();c.modules.put("compact_debug",false);stage=3;ticks=0;});
            }
            case 3->{
                if(ticks<20)return false;check.accept(!CompactDebug.active()&&mc.debugEntries.isOverlayVisible(),"Disabling compact debug leaves the original F3 overlay visible");
                ToastSettingsChecks.verify(mc,check);
                c.modules.put("compact_debug",debug);c.compactDebugKeepHud=keepHud;c.compactDebugFields=fields;c.streamerMode=streamer;c.hideCoordinatesInStreamer=hideCoordinates;c.hideServerInStreamer=hideServer;mc.debugEntries.setOverlayVisible(overlay);
                var manager=mc.getToastManager();manager.clear();c.modules.put("toast_controls",true);c.toastSound=false;c.toastSystem=true;c.toastRecipes=false;c.toastVisibleSlots=1;c.toastAnchor="BOTTOM_LEFT";c.toastMargin=12;c.toastDisplayMultiplier=2;c.toastAnimationMillis=200;
                c.toastMotion="FROM_TOP";c.toastBackground=false;
                var id=new SystemToast.SystemToastId();original=new SystemToast(id,Component.literal("Native toast example"),Component.literal("Original Minecraft notification"));manager.addToast(original);
                check.accept(manager.getToast(SystemToast.class,id)==original,"Native toast lookup retains the exact original object and token");
                var hiddenId=new SystemToast.SystemToastId();c.toastSystem=false;manager.addToast(new SystemToast(hiddenId,Component.literal("Hidden fixture"),Component.literal("Hidden fixture")));check.accept(manager.getToast(SystemToast.class,hiddenId)==null,"A disabled native category is filtered before queue admission");c.toastSystem=true;
                var constructor=RecipeToast.class.getDeclaredConstructor();constructor.setAccessible(true);var recipe=constructor.newInstance();manager.addToast(recipe);check.accept(manager.getToast(RecipeToast.class,recipe.getToken())==null,"Native recipe category has its own independent queue switch");
                check.accept(!ToastAppearance.sound(),"The enabled toast preferences suppress notification sound");
                var visible=ToastManager.class.getDeclaredField("visibleToasts");visible.setAccessible(true);var queued=ToastManager.class.getDeclaredField("queued");queued.setAccessible(true);
                for(int i=0;i<2;i++)manager.addToast(new SystemToast(new SystemToast.SystemToastId(),Component.literal("Queued native notification "+i),Component.literal("Waits for the selected row")));
                mc.setScreen(null);stage=4;ticks=0;
            }
            case 4->{
                if(ticks<30)return false;var manager=mc.getToastManager();var visible=ToastManager.class.getDeclaredField("visibleToasts");visible.setAccessible(true);var queued=ToastManager.class.getDeclaredField("queued");queued.setAccessible(true);
                check.accept(((List<?>)visible.get(manager)).size()==1&&((Deque<?>)queued.get(manager)).size()==2,"One selected native row queues additional notifications without dropping them");
                c.modules.put("toast_controls",false);double nativeDuration=manager.getNotificationDisplayTimeMultiplier();c.modules.put("toast_controls",true);check.accept(Math.abs(manager.getNotificationDisplayTimeMultiplier()-nativeDuration*2)<.00001,"Toast duration multiplies the original accessibility setting");
                capture.accept("35-live-native-toast-position.png",()->{c.toastSystem=false;stage=5;ticks=0;});
            }
            case 5->{
                if(ticks<30)return false;var manager=mc.getToastManager();var visible=ToastManager.class.getDeclaredField("visibleToasts");visible.setAccessible(true);var queued=ToastManager.class.getDeclaredField("queued");queued.setAccessible(true);
                check.accept(((List<?>)visible.get(manager)).isEmpty()&&((Deque<?>)queued.get(manager)).isEmpty(),"Changing a toast category also clears its pending and already visible notifications");
                c.modules.put("toast_controls",toast);c.toastSystem=system;c.toastSound=sound;c.toastRecipes=recipes;c.toastAnchor=anchor;c.toastVisibleSlots=slots;c.toastMargin=margin;c.toastDisplayMultiplier=duration;c.toastAnimationMillis=animation;c.toastMotion=motion;c.toastBackground=background;c.save();
                Files.writeString(mc.gameDirectory.toPath().resolve("tools-verification.json"),"{\"result\":\"PASS\",\"scope\":\"Actual native F3, live data/privacy/chart toggle; native toast object/token, independent system/recipe category admission, visible slot queue, duration/accessibility and bottom-left screenshot. No claim of every sound-provider or mod-toast combination.\"}");return true;
            }
            default->throw new AssertionError("Unknown tools stage");
        }return false;
    }
}
