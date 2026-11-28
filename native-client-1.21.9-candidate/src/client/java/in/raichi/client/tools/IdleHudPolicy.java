package in.raichi.client.tools;

import java.util.EnumMap;

/** Pure display timing for three native HUD groups. No input, game or renderer mutation. */
public final class IdleHudPolicy {
    public enum Group { HEALTH_ARMOR, FOOD_AIR, HOTBAR_XP }
    public record Settings(boolean enabled,boolean separate,boolean hideHealthArmor,boolean hideFoodAir,boolean hideHotbarXp,double delaySeconds,double animationSeconds,boolean animated){
        public Settings{
            delaySeconds=Double.isFinite(delaySeconds)?Math.clamp(delaySeconds,1,120):5;
            animationSeconds=Double.isFinite(animationSeconds)?Math.clamp(animationSeconds,.08,1):.22;
        }
        public static Settings defaults(){return new Settings(false,true,false,false,true,5,.22,true);}
        public boolean hides(Group group){return switch(group){case HEALTH_ARMOR->hideHealthArmor;case FOOD_AIR->hideFoodAir;case HOTBAR_XP->hideHotbarXp;};}
    }
    /** Values must come from the local player. heldItemRevision changes only after an observed held-stack change. */
    public record Status(double health,double maximumHealth,double absorption,int armor,int food,int air,int maximumAir,int selectedSlot,int experienceLevel,double experienceProgress,long heldItemRevision,boolean usingItem,boolean submerged,boolean hurt,boolean burning,boolean riding){
        public boolean valid(){return Double.isFinite(health)&&Double.isFinite(maximumHealth)&&Double.isFinite(absorption)&&Double.isFinite(experienceProgress)&&maximumHealth>0&&health>=0&&absorption>=0&&armor>=0&&food>=0&&food<=20&&maximumAir>0&&selectedSlot>=0&&selectedSlot<=8&&experienceLevel>=0&&experienceProgress>=0&&experienceProgress<=1;}
    }
    /** A new context reference means a new player/world; menus, chat, death, F3 and spectator set gameplay false. */
    public record Observation(Object context,boolean gameplay,boolean activity,Status status){ }
    private final EnumMap<Group,Long> changedAt=new EnumMap<>(Group.class);
    private final EnumMap<Group,Boolean> critical=new EnumMap<>(Group.class);
    private Observation previous;private Settings settings=Settings.defaults();private long updatedAt;
    private boolean initialized,allowed;

    public IdleHudPolicy(){reset();}
    public void reset(){previous=null;initialized=false;allowed=false;updatedAt=0;for(var group:Group.values()){changedAt.put(group,0L);critical.put(group,false);}}
    public void update(long now,Observation observation,Settings requested){
        Settings next=requested==null?Settings.defaults():requested;
        boolean usable=observation!=null&&observation.context!=null&&observation.gameplay&&observation.status!=null&&observation.status.valid();
        boolean restart=!initialized||previous==null||observation==null||previous.context!=observation.context||!settings.equals(next)||!allowed||!usable||elapsed(now,updatedAt)>2000||now<updatedAt;
        settings=next;allowed=usable&&settings.enabled;updatedAt=now;initialized=true;
        if(restart||!allowed){wakeAll(now);}
        if(usable){
            var current=observation.status;var before=previous==null?null:previous.status;
            critical.put(Group.HEALTH_ARMOR,current.health<current.maximumHealth||current.absorption>0||current.hurt||current.burning);
            critical.put(Group.FOOD_AIR,current.food<20||current.submerged||current.air<current.maximumAir);
            critical.put(Group.HOTBAR_XP,current.usingItem||current.riding);
            boolean health=before==null||Double.compare(current.health,before.health)!=0||Double.compare(current.maximumHealth,before.maximumHealth)!=0||Double.compare(current.absorption,before.absorption)!=0||current.armor!=before.armor||current.hurt!=before.hurt||current.burning!=before.burning;
            boolean food=before==null||current.food!=before.food||current.air!=before.air||current.maximumAir!=before.maximumAir||current.submerged!=before.submerged;
            boolean hotbar=before==null||current.selectedSlot!=before.selectedSlot||current.experienceLevel!=before.experienceLevel||Double.compare(current.experienceProgress,before.experienceProgress)!=0||current.heldItemRevision!=before.heldItemRevision||current.usingItem!=before.usingItem||current.riding!=before.riding;
            if(observation.activity||!settings.separate&&(health||food||hotbar||anyCritical()))wakeAll(now);
            else{if(health||critical.get(Group.HEALTH_ARMOR))wake(Group.HEALTH_ARMOR,now);if(food||critical.get(Group.FOOD_AIR))wake(Group.FOOD_AIR,now);if(hotbar||critical.get(Group.HOTBAR_XP))wake(Group.HOTBAR_XP,now);}
        }else for(var group:Group.values())critical.put(group,false);
        previous=observation;
    }
    /** 1 = native display unchanged; 0 = hidden scope. Wake-ups and safety exceptions are immediate. */
    public double visibility(Group group,long now,boolean reducedMotion){
        if(group==null||!initialized||!allowed||!settings.hides(group)||critical.get(group)||!settings.separate&&anyCritical())return 1;
        if(now<updatedAt||elapsed(now,updatedAt)>2000)return 1;
        long idle=elapsed(now,changedAt.get(group)),delay=Math.round(settings.delaySeconds*1000);
        if(idle<=delay)return 1;
        if(!settings.animated||reducedMotion)return 0;
        double progress=Math.clamp((idle-delay)/(settings.animationSeconds*1000),0,1);
        return 1-progress*progress*(3-2*progress);
    }
    private boolean anyCritical(){for(var group:Group.values())if(critical.get(group))return true;return false;}
    private void wake(Group group,long now){changedAt.put(group,now);}
    private void wakeAll(long now){for(var group:Group.values())wake(group,now);}
    /** Saturating elapsed time also handles synthetic overflow/backwards-clock tests. */
    private static long elapsed(long now,long previous){long difference=now-previous;if(((now^previous)&(now^difference))<0)return now>=previous?Long.MAX_VALUE:0;return Math.max(0,difference);}
}
