package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import java.util.function.Supplier;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.PlayerSkinWidget;
import net.minecraft.client.model.geom.EntityModelSet;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.world.entity.player.PlayerModelType;
import net.minecraft.world.entity.player.PlayerSkin;

/** Native skin rendering with an attentive head, gentle breathing and a small float. */
public final class TitlePlayerWidget extends PlayerSkinWidget {
    private final Supplier<PlayerSkin> skin;
    private final PlayerModel wide,slim;
    private final TitlePlayerMotion motion=new TitlePlayerMotion();
    private final long started=System.nanoTime();
    private long previous=started;
    private TitlePlayerMotion.Pose current;
    public TitlePlayerWidget(int width,int height,EntityModelSet models,Supplier<PlayerSkin> skin){
        super(width,height,models,skin);this.skin=skin;
        wide=new PlayerModel(models.bakeLayer(ModelLayers.PLAYER),false);
        slim=new PlayerModel(models.bakeLayer(ModelLayers.PLAYER_SLIM),true);
    }
    @Override protected void renderWidget(GuiGraphics graphics,int mouseX,int mouseY,float partialTick){
        long now=System.nanoTime();
        current=motion.sample(mouseX,mouseY,getX()+getWidth()/2.0,getY()+getHeight()*.17,getHeight(),
            (now-started)/1_000_000_000.0,(now-previous)/1_000_000_000.0,RaichiClient.CONFIG.reducedMotion);
        previous=now;
        PlayerSkin selected=skin.get();
        PlayerModel model=selected.model()==PlayerModelType.SLIM?slim:wide;
        model.resetPose();
        model.head.yRot=(float)Math.toRadians(-current.headYaw());
        model.head.xRot=(float)Math.toRadians(current.headPitch());
        model.rightArm.zRot=.035f+current.armSway();
        model.leftArm.zRot=-.035f-current.armSway();
        float scale=.97f*getHeight()/2.125f;
        model.root().y+=current.bob()*16/scale;
        graphics.submitSkinRenderState(model,selected.body().texturePath(),scale,
            -2,current.bodyYaw(),-1.0625f,getX(),getY(),getRight(),getBottom());
    }
    /** Verification reads the same pose that the native model renderer receives. */
    public TitlePlayerMotion.Pose pose(){return current;}
}
