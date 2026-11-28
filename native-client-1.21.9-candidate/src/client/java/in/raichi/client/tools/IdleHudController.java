package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.tags.FluidTags;
import net.minecraft.world.item.ItemStack;
import java.util.EnumMap;

/** Own-player observations and narrowly scoped presentation of the original native bars. */
public final class IdleHudController {
    private static final IdleHudPolicy POLICY=new IdleHudPolicy();
    private static final EnumMap<IdleHudPolicy.Group,Long> CALLS=new EnumMap<>(IdleHudPolicy.Group.class);
    private static Object context;private static ItemStack main=ItemStack.EMPTY,off=ItemStack.EMPTY;
    private static long heldRevision;private static double x,y,z;private static float yaw,pitch;private static boolean observed,failed;
    private static final boolean EXTERNAL=FabricLoader.getInstance().isModLoaded("customhud")||FabricLoader.getInstance().isModLoaded("betterhud");
    private IdleHudController(){ }
    public static IdleHudPolicy.Settings settings(){var c=RaichiClient.CONFIG;return new IdleHudPolicy.Settings(RaichiClient.presentationEnabled("idle_hud"),c.idleHudSeparate,c.idleHudHealthArmor,c.idleHudFoodAir,c.idleHudHotbarXp,c.idleHudDelaySeconds,c.idleHudAnimationSeconds,c.idleHudAnimation);}
    public static void normalize(in.raichi.client.config.ClientConfig c){
        var settings=new IdleHudPolicy.Settings(false,c.idleHudSeparate,c.idleHudHealthArmor,c.idleHudFoodAir,c.idleHudHotbarXp,c.idleHudDelaySeconds,c.idleHudAnimationSeconds,c.idleHudAnimation);
        c.idleHudDelaySeconds=settings.delaySeconds();c.idleHudAnimationSeconds=settings.animationSeconds();
    }
    public static boolean externalProvider(){return EXTERNAL;}
    private static long now(){return System.nanoTime()/1_000_000L;}
    public static void observe(){
        if(failed||EXTERNAL||!RaichiClient.presentationEnabled("idle_hud")){reset();return;}
        try{
            var mc=Minecraft.getInstance();var player=mc.player;
            if(player==null||mc.level==null){reset();return;}
            if(context!=mc.level){context=mc.level;observed=false;main=off=ItemStack.EMPTY;heldRevision=0;POLICY.reset();}
            if(!ItemStack.matches(main,player.getMainHandItem())||!ItemStack.matches(off,player.getOffhandItem())){main=player.getMainHandItem().copy();off=player.getOffhandItem().copy();heldRevision++;}
            var camera=mc.gameRenderer.getMainCamera();float currentYaw=camera.getYRot(),currentPitch=camera.getXRot();
            boolean moved=observed&&(Math.abs(player.getX()-x)+Math.abs(player.getY()-y)+Math.abs(player.getZ()-z)>.0001||Math.abs(currentYaw-yaw)+Math.abs(currentPitch-pitch)>.01);
            var o=mc.options;boolean input=o.keyUp.isDown()||o.keyDown.isDown()||o.keyLeft.isDown()||o.keyRight.isDown()||o.keyJump.isDown()||o.keyShift.isDown()||o.keySprint.isDown()||o.keyAttack.isDown()||o.keyUse.isDown()||o.keyPickItem.isDown()||o.keyPlayerList.isDown();
            boolean gameplay=mc.screen==null&&mc.isWindowActive()&&player.isAlive()&&!player.isSpectator()&&!player.isSleeping()&&!mc.debugEntries.isF3Visible();
            boolean hurt=player.hurtTime>0||player.hasEffect(MobEffects.POISON)||player.hasEffect(MobEffects.WITHER)||player.getTicksFrozen()>0;
            var status=new IdleHudPolicy.Status(player.getHealth(),player.getMaxHealth(),player.getAbsorptionAmount(),player.getArmorValue(),player.getFoodData().getFoodLevel(),player.getAirSupply(),player.getMaxAirSupply(),player.getInventory().getSelectedSlot(),player.experienceLevel,player.experienceProgress,heldRevision,player.isUsingItem(),player.isEyeInFluid(FluidTags.WATER),hurt,player.isOnFire(),player.isPassenger());
            POLICY.update(now(),new IdleHudPolicy.Observation(context,gameplay,input||moved,status),settings());
            x=player.getX();y=player.getY();z=player.getZ();yaw=currentYaw;pitch=currentPitch;observed=true;
        }catch(Throwable error){failure(error);}
    }
    public static double visibility(IdleHudPolicy.Group group){return failed||EXTERNAL?1:POLICY.visibility(group,now(),RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);}
    public static void reset(){POLICY.reset();context=null;observed=false;main=off=ItemStack.EMPTY;heldRevision=0;}
    private static void failure(Throwable error){if(!failed){failed=true;reset();RaichiClient.reportError("idle-native-hud",error);}}
    public static long scopeCalls(IdleHudPolicy.Group group){return CALLS.getOrDefault(group,0L);}
    /** Every native callback still executes; no cancellation of health, air, sound or provider bookkeeping. */
    public static void render(GuiGraphics graphics,IdleHudPolicy.Group group,int top,int bottom,Runnable original){
        long count=CALLS.getOrDefault(group,0L);CALLS.put(group,count==Long.MAX_VALUE?count:count+1);
        var plan=IdleHudReveal.plan(visibility(group),top,bottom,graphics.guiHeight());if(!plan.modified()){original.run();return;}
        IdleHudReveal.render(new IdleHudReveal.Scope(){
            public void clip(int top,int bottom,boolean hidden){graphics.enableScissor(0,hidden?0:top,hidden?0:graphics.guiWidth(),hidden?0:bottom);}
            public void push(){graphics.pose().pushMatrix();}
            public void translate(double y){graphics.pose().translate(0,(float)y);}
            public void pop(){graphics.pose().popMatrix();}
            public void unclip(){graphics.disableScissor();}
        },plan,original);
    }
}
