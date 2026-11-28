package in.raichi.client.cosmetic;

import in.raichi.client.RaichiClient;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.geom.PartPose;
import net.minecraft.client.model.geom.builders.*;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.Identifier;

/** Small baked models, submitted only for the local player. No particle or network loop. */
public final class CosmeticLayer extends RenderLayer<AvatarRenderState,PlayerModel> {
    private final ModelPart left=wing(false),right=wing(true),halo=head("HALO"),horns=head("HORNS"),crown=head("CROWN"),pack=pack();
    private static final Identifier TEXTURE=Identifier.fromNamespaceAndPath("raichi-client","textures/cosmetics/material.png");
    public CosmeticLayer(RenderLayerParent<AvatarRenderState,PlayerModel> parent){super(parent);}
    private static ModelPart bake(CubeListBuilder boxes){var mesh=new MeshDefinition();mesh.getRoot().addOrReplaceChild("piece",boxes,PartPose.ZERO);return LayerDefinition.create(mesh,16,16).bakeRoot().getChild("piece");}
    private static ModelPart wing(boolean mirrored){var b=CubeListBuilder.create().texOffs(0,0);for(int i=0;i<7;i++){float x=mirrored?-5-i*2:3+i*2;b.addBox(x,-5+i*1.2f,0,2,12-i,1);}return bake(b);}
    private static ModelPart head(String shape){var b=CubeListBuilder.create().texOffs(0,0);switch(shape){
        case "HALO"->{b.addBox(-6,-12,-6,12,1,1).addBox(-6,-12,5,12,1,1).addBox(-6,-12,-5,1,1,10).addBox(5,-12,-5,1,1,10);}
        case "HORNS"->{for(int i=0;i<3;i++)b.addBox(-5-i*.35f,-9-i*2,0,2,2,2).addBox(3+i*.35f,-9-i*2,0,2,2,2);}
        default->{b.addBox(-4.5f,-8.5f,-4.5f,9,1,1).addBox(-4.5f,-8.5f,3.5f,9,1,1).addBox(-4.5f,-8.5f,-3.5f,1,1,7).addBox(3.5f,-8.5f,-3.5f,1,1,7);for(int i=-4;i<=4;i+=4)b.addBox(i-.5f,-10.5f,-4.5f,1,2,1);}
    }return bake(b);}
    private static ModelPart pack(){return bake(CubeListBuilder.create().texOffs(0,0).addBox(-3.5f,2,2.6f,7,8,3).addBox(-2.5f,6,5.6f,5,3,1));}
    private void part(ModelPart model,PoseStack pose,SubmitNodeCollector collector,int light){collector.submitModelPart(model,pose,RenderTypes.entityCutoutNoCull(TEXTURE),light,OverlayTexture.NO_OVERLAY,null,false,false,Cosmetics.tint(),null,0);}
    @Override public void submit(PoseStack pose,SubmitNodeCollector collector,int light,AvatarRenderState state,float yaw,float pitch){
        if(!Cosmetics.owns(state))return;var c=RaichiClient.CONFIG;boolean elytra=!state.chestEquipment.isEmpty()&&state.chestEquipment.is(net.minecraft.world.item.Items.ELYTRA);
        float scale=(float)c.cosmeticsScale;
        if(c.cosmeticsWings&&!(c.cosmeticsHideWithElytra&&elytra)){
            pose.pushPose();getParentModel().body.translateAndRotate(pose);pose.translate(0,0,.2);pose.scale(scale,scale,scale);
            float motion=c.cosmeticsAnimate&&!c.reducedMotion?(float)Math.sin(state.ageInTicks*.09)*.12f:0;
            left.yRot=-.35f-motion;right.yRot=.35f+motion;part(left,pose,collector,light);part(right,pose,collector,light);pose.popPose();
        }
        if(!c.cosmeticsHead.equals("NONE")){pose.pushPose();getParentModel().head.translateAndRotate(pose);pose.scale(scale,scale,scale);part(c.cosmeticsHead.equals("HORNS")?horns:c.cosmeticsHead.equals("CROWN")?crown:halo,pose,collector,light);pose.popPose();}
        if(c.cosmeticsBackpack&&!(c.cosmeticsHideWithElytra&&elytra)){pose.pushPose();getParentModel().body.translateAndRotate(pose);pose.scale(scale,scale,scale);part(pack,pose,collector,light);pose.popPose();}
    }
    public static void animate(PlayerModel model,AvatarRenderState state){
        if(!Cosmetics.owns(state)||!RaichiClient.CONFIG.cosmeticsEmotes)return;String emote=Cosmetics.emote();float t=Cosmetics.progress();
        // An emote is an explicit render-only action; never changes aim, motion or packets.
        switch(emote){case "WAVE"->{model.rightArm.xRot=-2.7f;model.rightArm.zRot=-.3f+(float)Math.sin(t*9)*.22f;}
            case "CELEBRATE"->{model.leftArm.xRot=model.rightArm.xRot=-2.8f;model.leftArm.zRot=-.35f;model.rightArm.zRot=.35f;}
            case "DANCE"->{model.leftArm.zRot=(float)Math.sin(t*6)*.45f;model.rightArm.zRot=-model.leftArm.zRot;}
            case "BOW"->{model.head.xRot=.65f;model.body.xRot=.25f;}}
    }
}
