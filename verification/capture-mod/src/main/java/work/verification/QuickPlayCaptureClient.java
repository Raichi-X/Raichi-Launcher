package work.verification;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.world.level.storage.LevelResource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

/** Observes official QuickPlay only. It never opens/selects a world or sends input. */
public final class QuickPlayCaptureClient implements ClientModInitializer {
    private static final Path GAME=Path.of(java.util.Objects.requireNonNull(System.getProperty("raichi.verification.game"), "Pass a marked disposable game path"));
    private static final Path OUTPUT=GAME.resolveSibling("native-next-v71").resolve("quick-play");
    private long started;private int readyTicks;private boolean finished,pending;
    @Override public void onInitializeClient(){ClientTickEvents.END_CLIENT_TICK.register(this::tick);}
    private void tick(Minecraft mc){
        if(finished||pending)return;if(started==0)started=System.nanoTime();
        try{
            if(!mc.gameDirectory.toPath().toRealPath().equals(GAME.toRealPath())||!Files.isRegularFile(GAME.resolve("RAICHI_DISPOSABLE_VERIFICATION")))throw new AssertionError("QuickPlay refused outside marked disposable game");
            String expected=System.getProperty("raichi.verification.quickplay.world","");if(!expected.matches("Raichi-Premium-Verification-[0-9]+"))throw new AssertionError("QuickPlay requires a known generated fixture folder");
            if(System.nanoTime()-started>180_000_000_000L)throw new AssertionError("Official QuickPlay did not enter the selected world; screen="+(mc.screen==null?"none":mc.screen.getClass().getName()));
            if(mc.player==null||mc.level==null||mc.getSingleplayerServer()==null||mc.getOverlay()!=null)return;
            Path actual=mc.getSingleplayerServer().getWorldPath(LevelResource.ROOT).toAbsolutePath().normalize();Path target=GAME.resolve("saves").resolve(expected).toAbsolutePath().normalize();
            if(!actual.equals(target)||!actual.toRealPath().equals(target))throw new AssertionError("QuickPlay opened a different world");
            if(++readyTicks<40)return;
            Files.createDirectories(OUTPUT);pending=true;
            Screenshot.grab(mc.gameDirectory,"quick-play-selected-world.png",mc.getMainRenderTarget(),1,message->mc.execute(()->{
                try{Path image=OUTPUT.resolve("selected-world.png");if(Files.exists(image))throw new AssertionError("Preserve existing QuickPlay screenshot");Files.move(GAME.resolve("screenshots/quick-play-selected-world.png"),image);Files.writeString(OUTPUT.resolve("runtime-report.json"),new com.google.gson.GsonBuilder().setPrettyPrinting().create().toJson(Map.of("status","PASS","worldFolder",expected,"actualWorld",actual.toString(),"screenshot",image.toString(),"manualWorldOpeningPerformed",false,"scope","Official metadata-driven launch arguments reached the exact existing generated world without test input, title navigation or manual world opening."))+"\n");finished=true;pending=false;mc.stop();}catch(Throwable error){fail(mc,error);}
            }));
        }catch(Throwable error){fail(mc,error);}
    }
    private void fail(Minecraft mc,Throwable error){finished=true;pending=false;try{Files.createDirectories(OUTPUT);Files.writeString(OUTPUT.resolve("runtime-report.json"),new com.google.gson.Gson().toJson(Map.of("status","FAIL","error",error.toString())));}catch(Exception ignored){}mc.stop();}
}
