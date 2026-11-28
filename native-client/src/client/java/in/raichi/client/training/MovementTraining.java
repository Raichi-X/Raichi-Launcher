package in.raichi.client.training;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.AABB;
import java.util.List;
import java.util.Locale;

/** Passive, session-only practice feedback. No packets, synthetic input or movement writes. */
public final class MovementTraining {
    private static final JumpTrainingModel MODEL=new JumpTrainingModel();
    private MovementTraining(){ }
    public static JumpTrainingModel model(){return MODEL;}
    public static boolean available(Minecraft mc){return mc.player!=null&&mc.level!=null&&mc.player.isAlive()&&!mc.player.isSpectator();}
    public static void start(Minecraft mc){if(available(mc)&&RaichiClient.effectiveEnabled("movement_training"))MODEL.start(mc.level);}
    public static void tick(Minecraft mc){
        MODEL.changeContext(mc.level);
        if(!RaichiClient.effectiveEnabled("movement_training")||!available(mc)){MODEL.pause();return;}
        var p=mc.player;
        boolean usable=!mc.isPaused()&&mc.screen==null&&!p.isPassenger()&&!p.isFallFlying()&&!p.getAbilities().flying&&!p.isInWater()&&!p.onClimbable();
        MODEL.sample(mc.level,usable,mc.options.keyJump.isDown(),usable&&MODEL.running()?groundHeight(mc):Double.NaN,RaichiClient.CONFIG.trainingWindowTicks);
    }
    public static void damaged(int victim,int cause){
        var mc=Minecraft.getInstance();if(!MODEL.running()||!available(mc)||mc.screen!=null||mc.isPaused()||!RaichiClient.effectiveEnabled("movement_training")||MODEL.context()!=mc.level||victim!=mc.player.getId()||cause==victim)return;
        var attacker=mc.level.getEntity(cause);
        if(!(attacker instanceof LivingEntity)||!RaichiClient.CONFIG.trainingIncludeMobs&&!(attacker instanceof Player))return;
        if(mc.player.isPassenger()||mc.player.isFallFlying()||mc.player.getAbilities().flying||mc.player.isInWater()||mc.player.onClimbable())return;
        MODEL.hit(!mc.player.onGround()&&mc.player.getDeltaMovement().y<0,RaichiClient.CONFIG.trainingWindowTicks);
    }
    /** At most the loaded player-width column, eight blocks down. Unknown is a gap. */
    public static double groundHeight(Minecraft mc){
        if(!available(mc))return Double.NaN;var box=mc.player.getBoundingBox();double feet=box.minY;
        int minX=(int)Math.floor(box.minX),maxX=(int)Math.floor(Math.nextDown(box.maxX));
        int minZ=(int)Math.floor(box.minZ),maxZ=(int)Math.floor(Math.nextDown(box.maxZ));
        if(maxX-minX>2||maxZ-minZ>2)return Double.NaN;
        for(int x=minX;x<=maxX;x++)for(int z=minZ;z<=maxZ;z++)if(!mc.level.hasChunk(x>>4,z>>4))return Double.NaN;
        double highest=Double.NEGATIVE_INFINITY;int visited=0,boundsVisited=0;
        for(var shape:mc.level.getBlockCollisions(mc.player,new AABB(box.minX,feet-8,box.minZ,box.maxX,feet+.001,box.maxZ))){
            if(++visited>128)return Double.NaN;
            for(var bounds:shape.toAabbs()){if(++boundsVisited>256)return Double.NaN;if(bounds.maxY<=feet+.001&&bounds.maxY>=feet-8&&bounds.maxX>box.minX&&bounds.minX<box.maxX&&bounds.maxZ>box.minZ&&bounds.minZ<box.maxZ)highest=Math.max(highest,bounds.maxY);}
        }
        return highest==Double.NEGATIVE_INFINITY?Double.NaN:Math.max(0,feet-highest);
    }
    public static String timing(JumpTrainingModel.Hit hit){return switch(hit.timing()){case EARLY->"Early "+Math.abs(hit.errorTicks())+" ticks";case LATE->"Late "+hit.errorTicks()+" ticks";case ON_TICK->"Same observed tick";case NO_JUMP->"No jump in window";};}
    public static List<String> lines(String id){
        if(!RaichiClient.effectiveEnabled("movement_training"))return List.of();
        if(id.equals("jump_timing")){var hit=MODEL.feedback((int)Math.round(RaichiClient.CONFIG.trainingFeedbackSeconds*20));return hit==null?List.of():List.of(timing(hit),"Observed client timing");}
        if(id.equals("ground_trace"))return List.of(MODEL.running()?"Height above loaded ground":"Training paused");
        var stats=MODEL.stats();
        return List.of(MODEL.running()?"Training · recording":"Training · paused","Hits "+stats.hits()+" · paired "+stats.paired(),"On tick "+stats.onTick()+" · best streak "+stats.best(),stats.paired()==0?"Mean error —":String.format(Locale.ROOT,"Mean error %.2f ticks",stats.meanAbsoluteError()));
    }
    public static String summary(){var s=MODEL.stats();return "Raichi training (observed client ticks)\nHits: "+s.hits()+"; paired: "+s.paired()+"; early: "+s.early()+"; on tick: "+s.onTick()+"; late: "+s.late()+"; no jump: "+s.missed()+"; falling: "+s.falling()+"; best streak: "+s.best()+"; mean absolute error: "+(s.paired()==0?"unavailable":String.format(Locale.ROOT,"%.2f ticks",s.meanAbsoluteError()));}
}
