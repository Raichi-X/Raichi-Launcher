package work.verification;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.IdleHudController;
import in.raichi.client.tools.IdleHudPolicy.Group;
import in.raichi.client.ui.StudioSectionScreen;
import net.minecraft.client.Minecraft;
import java.nio.file.Files;
import java.util.EnumMap;
import java.util.function.BiConsumer;

/** Actual input/status observation and native HUD scope callbacks, generated world only. */
final class IdleHudCapture {
    private int stage,ticks;private boolean enabled,separate,health,food,hotbar,animated,reduced,keyUp,overlay;
    private double delay,animation;private float playerHealth,saturation;private int playerFood;
    private net.minecraft.world.Difficulty difficulty;private boolean captured;
    private final EnumMap<Group,Long> before=new EnumMap<>(Group.class);
    private boolean hidden(){for(var group:Group.values())if(IdleHudController.visibility(group)!=0)return false;return true;}
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        var c=RaichiClient.CONFIG;if(++ticks>500)throw new AssertionError("Idle native HUD phase timed out: "+stage+" active="+mc.isWindowActive()+" health="+(mc.player==null?"none":mc.player.getHealth()+"/"+mc.player.getMaxHealth())+" food="+(mc.player==null?-1:mc.player.getFoodData().getFoodLevel())+" hotbar="+IdleHudController.visibility(Group.HOTBAR_XP));
        switch(stage){
            case 0->{
                check.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.getSingleplayerServer()!=null&&mc.getSingleplayerServer().getPlayerList().getPlayers().size()==1,"Idle HUD actions are restricted to the one-player generated world");
                enabled=c.enabled("idle_hud");separate=c.idleHudSeparate;health=c.idleHudHealthArmor;food=c.idleHudFoodAir;hotbar=c.idleHudHotbarXp;animated=c.idleHudAnimation;reduced=c.reducedMotion;delay=c.idleHudDelaySeconds;animation=c.idleHudAnimationSeconds;keyUp=mc.options.keyUp.isDown();overlay=mc.debugEntries.isOverlayVisible();
                playerHealth=mc.player.getHealth();playerFood=mc.player.getFoodData().getFoodLevel();saturation=mc.player.getFoodData().getSaturationLevel();
                difficulty=mc.level.getDifficulty();captured=true;
                c.modules.put("idle_hud",true);c.idleHudSeparate=true;c.idleHudHealthArmor=c.idleHudFoodAir=c.idleHudHotbarXp=true;c.idleHudAnimation=false;c.idleHudDelaySeconds=1;c.reducedMotion=true;mc.options.keyUp.setDown(false);mc.debugEntries.setOverlayVisible(false);mc.setScreen(null);
                org.lwjgl.glfw.GLFW.glfwFocusWindow(mc.getWindow().handle());IdleHudController.reset();for(var group:Group.values())before.put(group,IdleHudController.scopeCalls(group));stage=1;ticks=0;
            }
            case 1->{
                if(!mc.isWindowActive()&&ticks%30==0)org.lwjgl.glfw.GLFW.glfwFocusWindow(mc.getWindow().handle());
                if(ticks<45||!hidden())return false;
                check.accept(hidden(),"All three explicitly selected native HUD groups hide after real observed idle time");
                for(var group:Group.values())check.accept(IdleHudController.scopeCalls(group)>before.get(group)+20,"Hidden native "+group+" scopes continue executing their original render callbacks");
                capture.accept("38-idle-native-hud-hidden.png",()->{mc.options.keyUp.setDown(true);IdleHudController.observe();for(var group:Group.values())check.accept(IdleHudController.visibility(group)==1,"Actual movement key wakes native "+group+" immediately");mc.options.keyUp.setDown(false);c.idleHudDelaySeconds=5;stage=2;ticks=0;});
            }
            case 2->{
                if(ticks<8)return false;capture.accept("39-idle-native-input-wake.png",()->{var server=mc.getSingleplayerServer();var uuid=mc.player.getUUID();server.execute(()->{server.setDifficulty(net.minecraft.world.Difficulty.NORMAL,true);var player=server.getPlayerList().getPlayer(uuid);if(player!=null){player.setHealth(Math.max(1,player.getMaxHealth()-2));player.getFoodData().setFoodLevel(16);player.getFoodData().setSaturation(0);}});c.idleHudDelaySeconds=1;stage=3;ticks=0;});
            }
            case 3->{
                if(ticks<50||mc.player.getHealth()>=mc.player.getMaxHealth()||mc.player.getFoodData().getFoodLevel()>=20||IdleHudController.visibility(Group.HOTBAR_XP)!=0)return false;
                check.accept(IdleHudController.visibility(Group.HEALTH_ARMOR)==1&&IdleHudController.visibility(Group.FOOD_AIR)==1,"Real missing health and hunger keep their native status groups visible while an idle hotbar hides");
                capture.accept("40-idle-native-status-needed.png",()->{mc.setScreen(new StudioSectionScreen(null,"IdleHud"));IdleHudController.observe();for(var group:Group.values())check.accept(IdleHudController.visibility(group)==1,"Opening a client menu preserves native "+group+" visibility");stage=4;ticks=0;});
            }
            case 4->{
                if(ticks<20)return false;capture.accept("41-idle-native-hud-settings.png",()->{mc.setScreen(null);mc.debugEntries.setOverlayVisible(true);IdleHudController.observe();for(var group:Group.values())check.accept(IdleHudController.visibility(group)==1,"Native F3 keeps "+group+" visible instead of hiding diagnostics context");mc.debugEntries.setOverlayVisible(overlay);
                    restore(mc);stage=5;ticks=0;
                });
            }
            case 5->{Files.writeString(mc.gameDirectory.toPath().resolve("idle-hud-verification.json"),"{\"result\":\"PASS\",\"scope\":\"Actual observed idle, native render scopes, movement-key wake, health/hunger exceptions, menus and F3 in a generated world. No synthetic native alpha or performance claim.\"}");return true;}
            default->throw new AssertionError("Unknown idle HUD stage");
        }return false;
    }
    void restore(Minecraft mc){
        if(!captured)return;captured=false;var c=RaichiClient.CONFIG;
        c.modules.put("idle_hud",enabled);c.idleHudSeparate=separate;c.idleHudHealthArmor=health;c.idleHudFoodAir=food;c.idleHudHotbarXp=hotbar;c.idleHudAnimation=animated;c.idleHudDelaySeconds=delay;c.idleHudAnimationSeconds=animation;c.reducedMotion=reduced;mc.options.keyUp.setDown(keyUp);IdleHudController.reset();
        var server=mc.getSingleplayerServer();if(server!=null&&mc.player!=null){var uuid=mc.player.getUUID();server.execute(()->{server.setDifficulty(difficulty,true);var player=server.getPlayerList().getPlayer(uuid);if(player!=null){player.setHealth(playerHealth);player.getFoodData().setFoodLevel(playerFood);player.getFoodData().setSaturation(saturation);}});}c.save();
    }
}
