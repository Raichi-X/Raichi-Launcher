package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.player.Player;
import net.minecraft.client.renderer.entity.state.EntityRenderState;
import net.minecraft.world.phys.Vec3;

public final class NametagPresentation {
    private static final ThreadLocal<Boolean> SUBMIT=new ThreadLocal<>();
    private NametagPresentation() { }
    public static boolean submitting(){return Boolean.TRUE.equals(SUBMIT.get());}
    public static void submit(EntityRenderState state,Runnable original){
        boolean owned=RaichiClient.presentationEnabled("nametag")&&(state.entityType==EntityType.PLAYER||RaichiClient.CONFIG.nametagIncludeMobs);
        var previous=SUBMIT.get();if(owned)SUBMIT.set(true);
        try{original.run();}finally{if(previous==null)SUBMIT.remove();else SUBMIT.set(previous);}
    }
    public static void extract(Entity entity,EntityRenderState state){
        if(entity instanceof Player&&state.nameTag!=null)state.nameTag=in.raichi.client.hud.NamePrivacy.label(state.nameTag,entity==Minecraft.getInstance().player,false);
        if(!RaichiClient.presentationEnabled("nametag")||(!(entity instanceof Player)&&!RaichiClient.CONFIG.nametagIncludeMobs))return;
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        boolean own=entity==mc.player;
        if(c.nametagHide||(c.nametagHideF1&&mc.options.hideGui)||(own&&c.nametagHideOwnWithPassenger&&!entity.getPassengers().isEmpty())){state.nameTag=null;return;}
        if(own&&c.nametagOwnThirdPerson&&!mc.options.getCameraType().isFirstPerson()&&!entity.isInvisible()){
            state.nameTag=in.raichi.client.hud.NamePrivacy.label(entity.getDisplayName(),true,false);
            if(state.nameTagAttachment==null)state.nameTagAttachment=new Vec3(0,entity.getBbHeight()+.5,0);
        }
        if(state.nameTag==null)return;
        var text=state.nameTag.copy();
        if(own&&c.nametagReplaceOwnColor)text.withStyle(s->s.withColor(c.nametagOwnArgb));
        if(c.nametagPing&&entity instanceof Player&&mc.getConnection()!=null){var info=mc.getConnection().getPlayerInfo(entity.getUUID());if(info!=null&&info.getLatency()>=0)text.append(Component.literal("  "+info.getLatency()+" ms").withStyle(s->s.withColor(0x79DCC5)));}
        if(c.nativeHudCleanFont&&HudAppearance.outline(c.placement("nametag"))&&FontDescription.DEFAULT.equals(text.getStyle().getFont()))text.withStyle(s->s.withFont(new FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi",HudAppearance.font(c.placement("nametag"),false)))).withBold(false));
        state.nameTag=text;
    }
    public static boolean ownedFont(Component text){return text.getStyle().getFont() instanceof FontDescription.Resource font&&font.id().getNamespace().equals("raichi");}
}
