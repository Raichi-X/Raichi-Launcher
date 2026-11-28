import in.raichi.client.tools.IdleHudPolicy;
import in.raichi.client.tools.IdleHudPolicy.Group;
import in.raichi.client.tools.IdleHudPolicy.Settings;
import in.raichi.client.tools.IdleHudPolicy.Status;
import in.raichi.client.tools.IdleHudPolicy.Observation;
import java.nio.file.*;

public final class IdleHudPolicyChecks {
    private static int assertions;private static final Object WORLD=new Object();
    private static final Status FULL=new Status(20,20,0,20,20,300,300,0,3,.5,0,false,false,false,false,false);
    private static void check(boolean value,String message){assertions++;if(!value)throw new AssertionError(message);}
    private static Observation view(Status status,boolean activity){return new Observation(WORLD,true,activity,status);}
    private static Settings all(boolean separate,boolean animated){return new Settings(true,separate,true,true,true,1,.2,animated);}
    private static void tick(IdleHudPolicy policy,long now,Status status,Settings settings){policy.update(now,view(status,false),settings);}
    private static IdleHudPolicy hidden(Settings settings){var policy=new IdleHudPolicy();tick(policy,0,FULL,settings);for(long now=50;now<=1300;now+=50)tick(policy,now,FULL,settings);return policy;}
    private static Status status(double health,double max,double absorption,int armor,int food,int air,int maxAir,int slot,int xp,double progress,long held,boolean using,boolean submerged,boolean hurt,boolean burning,boolean riding){return new Status(health,max,absorption,armor,food,air,maxAir,slot,xp,progress,held,using,submerged,hurt,burning,riding);}
    public static void main(String[] args)throws Exception{
        var defaults=Settings.defaults();check(!defaults.enabled()&&!defaults.hideHealthArmor()&&!defaults.hideFoodAir()&&defaults.hideHotbarXp(),"Defaults are opt-in and retain the health, food and air displays");
        var policy=new IdleHudPolicy();for(var group:Group.values())check(policy.visibility(group,Long.MAX_VALUE,false)==1,"Uninitialized policies preserve the native display");
        for(long now:new long[]{-5000,0,10000,Long.MAX_VALUE}){tick(policy,now,FULL,defaults);for(var group:Group.values())check(policy.visibility(group,now,false)==1,"Disabled master never hides a group");}
        var settings=all(true,true);policy=new IdleHudPolicy();tick(policy,0,FULL,settings);
        for(long now=50;now<=1000;now+=50){tick(policy,now,FULL,settings);check(policy.visibility(Group.HOTBAR_XP,now,false)==1,"The full idle delay remains visible");}
        double last=1;for(long now=1010;now<=1200;now+=10){tick(policy,now,FULL,settings);double current=policy.visibility(Group.HOTBAR_XP,now,false);check(current>=0&&current<=1&&current<=last,"Hide animation is bounded and monotonic");last=current;}
        check(policy.visibility(Group.HOTBAR_XP,1200,false)==0,"A completed animation hides only after the delay");
        policy.update(1250,view(FULL,true),settings);for(var group:Group.values())check(policy.visibility(group,1250,false)==1,"Direct observed activity wakes every group immediately");
        var half=hidden(settings);tick(half,1350,FULL,settings);half.update(1400,view(FULL,true),settings);tick(half,2400,FULL,settings);tick(half,2500,FULL,settings);check(Math.abs(half.visibility(Group.HOTBAR_XP,2500,false)-.5)<1e-9,"Animation midpoint uses a smooth reversible timing curve");
        check(half.visibility(Group.HOTBAR_XP,2500,true)==0,"Reduced motion skips the slide without shortening idle delay");
        var noAnimation=hidden(all(true,false));check(noAnimation.visibility(Group.HOTBAR_XP,1300,false)==0,"Explicit instant mode has no animated remainder");
        Status[] healthEvents={status(19,20,0,20,20,300,300,0,3,.5,0,false,false,false,false,false),status(20,20,2,20,20,300,300,0,3,.5,0,false,false,false,false,false),status(20,20,0,20,20,300,300,0,3,.5,0,false,false,true,false,false),status(20,20,0,20,20,300,300,0,3,.5,0,false,false,false,true,false)};
        for(var observed:healthEvents){policy=hidden(settings);for(long now=1350;now<=5000;now+=50)tick(policy,now,observed,settings);check(policy.visibility(Group.HEALTH_ARMOR,5000,false)==1,"Damage, absorption, hurt or fire keeps health and armor visible");check(policy.visibility(Group.FOOD_AIR,5000,false)==0&&policy.visibility(Group.HOTBAR_XP,5000,false)==0,"Separate mode does not wake unrelated stable groups");}
        Status[] airFoodEvents={status(20,20,0,20,19,300,300,0,3,.5,0,false,false,false,false,false),status(20,20,0,20,20,299,300,0,3,.5,0,false,false,false,false,false),status(20,20,0,20,20,300,300,0,3,.5,0,false,true,false,false,false),status(20,20,0,20,20,-20,300,0,3,.5,0,false,true,false,false,false)};
        for(var observed:airFoodEvents){policy=hidden(settings);for(long now=1350;now<=5000;now+=50)tick(policy,now,observed,settings);check(policy.visibility(Group.FOOD_AIR,5000,false)==1,"Hunger, missing air, submersion and drowning keep food/air visible");check(policy.visibility(Group.HEALTH_ARMOR,5000,false)==0,"Separate air/food exceptions retain independence");}
        Status[] hotbarEvents={status(20,20,0,20,20,300,300,0,3,.5,0,true,false,false,false,false),status(20,20,0,20,20,300,300,0,3,.5,0,false,false,false,false,true)};
        for(var observed:hotbarEvents){policy=hidden(settings);for(long now=1350;now<=5000;now+=50)tick(policy,now,observed,settings);check(policy.visibility(Group.HOTBAR_XP,5000,false)==1,"Using an item or riding keeps the hotbar context visible");}
        Status[] hotbarChanges={status(20,20,0,20,20,300,300,1,3,.5,0,false,false,false,false,false),status(20,20,0,20,20,300,300,0,4,.5,0,false,false,false,false,false),status(20,20,0,20,20,300,300,0,3,.6,0,false,false,false,false,false),status(20,20,0,20,20,300,300,0,3,.5,1,false,false,false,false,false)};
        for(var observed:hotbarChanges){policy=hidden(settings);tick(policy,1350,observed,settings);check(policy.visibility(Group.HOTBAR_XP,1350,false)==1,"Slot, XP or observed held-item changes wake their own group");check(policy.visibility(Group.HEALTH_ARMOR,1350,false)==0,"A separate hotbar update leaves stable health idle");}
        policy=hidden(all(false,true));for(long now=1350;now<=5000;now+=50)tick(policy,now,healthEvents[0],all(false,true));for(var group:Group.values())check(policy.visibility(group,5000,false)==1,"Combined mode keeps all groups visible during any safety exception");
        policy=hidden(all(false,true));tick(policy,1350,hotbarChanges[0],all(false,true));for(var group:Group.values())check(policy.visibility(group,1350,false)==1,"Combined mode shares every status wake event");
        policy=hidden(settings);policy.update(1350,new Observation(WORLD,false,false,FULL),settings);for(var group:Group.values())check(policy.visibility(group,1350,false)==1,"Menus, chat, death, spectator or debug contexts preserve native displays");tick(policy,1400,FULL,settings);check(policy.visibility(Group.HOTBAR_XP,1400,false)==1,"Returning to gameplay starts a fresh full idle delay");
        policy=hidden(settings);policy.update(1350,new Observation(new Object(),true,false,FULL),settings);check(policy.visibility(Group.HOTBAR_XP,1350,false)==1,"New worlds/players cannot inherit another context's hidden state");
        policy=hidden(settings);policy.update(1350,new Observation(null,true,false,FULL),settings);check(policy.visibility(Group.HOTBAR_XP,1350,false)==1,"Unknown contexts fail open");
        Status[] invalid={status(Double.NaN,20,0,20,20,300,300,0,3,.5,0,false,false,false,false,false),status(20,0,0,20,20,300,300,0,3,.5,0,false,false,false,false,false),status(20,20,0,20,-1,300,300,0,3,.5,0,false,false,false,false,false),status(20,20,0,20,20,300,0,0,3,.5,0,false,false,false,false,false),status(20,20,0,20,20,300,300,9,3,.5,0,false,false,false,false,false),status(20,20,0,20,20,300,300,0,3,Double.NaN,0,false,false,false,false,false)};
        for(var observed:invalid){policy=hidden(settings);tick(policy,1350,observed,settings);for(var group:Group.values())check(policy.visibility(group,1350,false)==1,"Invalid or missing observed values fail open rather than hide information");}
        policy=hidden(settings);policy.update(1350,null,settings);check(policy.visibility(Group.HOTBAR_XP,1350,false)==1,"A missing observation fails open");
        policy=hidden(settings);check(policy.visibility(Group.HOTBAR_XP,4000,false)==1,"A stale observer cannot keep a group hidden");tick(policy,4000,FULL,settings);check(policy.visibility(Group.HOTBAR_XP,4000,false)==1,"Resuming after a long stall starts with visible HUD");
        policy=hidden(settings);tick(policy,1000,FULL,settings);check(policy.visibility(Group.HOTBAR_XP,1000,false)==1,"A backwards monotonic-clock sample safely resets the idle epoch");
        policy=hidden(settings);tick(policy,1350,FULL,new Settings(true,true,true,true,true,2,.2,true));check(policy.visibility(Group.HOTBAR_XP,1350,false)==1,"Changing settings cannot immediately inherit an old hidden state");policy.reset();check(policy.visibility(Group.HOTBAR_XP,Long.MAX_VALUE,false)==1,"Explicit reset restores the untouched native display");
        var corrupt=new Settings(true,true,true,true,true,Double.NaN,Double.POSITIVE_INFINITY,true);check(corrupt.delaySeconds()==5&&corrupt.animationSeconds()==.22,"Corrupt timing values normalize to bounded defaults");
        for(boolean separate:new boolean[]{false,true})for(boolean animation:new boolean[]{false,true})for(double delay:new double[]{1,5,120})for(double duration:new double[]{.08,.22,1})for(int mask=0;mask<8;mask++){
            var selected=new Settings(true,separate,(mask&1)!=0,(mask&2)!=0,(mask&4)!=0,delay,duration,animation);policy=new IdleHudPolicy();tick(policy,0,FULL,selected);long end=Math.round((delay+duration+1)*1000);
            for(long now=50;now<=end;now+=50)tick(policy,now,FULL,selected);
            for(var group:Group.values()){double visible=policy.visibility(group,end,false);check(Double.isFinite(visible)&&visible>=0&&visible<=1,"All selections and timings remain bounded");check(visible==(selected.hides(group)?0:1),"Only explicitly selected native groups hide after the complete delay");}
        }
        String report="{\"result\":\"PASS\",\"assertions\":"+assertions+",\"scope\":\"Pure opt-in idle HUD timing, separate/combined groups, immediate wake, vital/context exceptions, animation/reduced motion, invalid/stale data and restart isolation. No Minecraft, rendering, inputs, network or player files.\"}";
        if(args.length>0)Files.writeString(Path.of(args[0]),report);System.out.println(report);
    }
}
