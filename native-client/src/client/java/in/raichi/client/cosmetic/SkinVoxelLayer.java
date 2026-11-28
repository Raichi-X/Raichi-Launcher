package in.raichi.client.cosmetic;

import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.vertex.PoseStack;
import in.raichi.client.RaichiClient;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.Direction;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.player.PlayerModelType;
import java.util.*;

/** Original per-pixel outer skin geometry. The selected native skin, body model and equipment keep ownership. */
public final class SkinVoxelLayer extends RenderLayer<AvatarRenderState,PlayerModel> {
    private record Key(Identifier skin,PlayerModelType model,Object texture,int thickness){}
    private record Mesh(ModelPart hat,ModelPart jacket,ModelPart rightSleeve,ModelPart leftSleeve,ModelPart rightPants,ModelPart leftPants,int pixels){}
    private static final Map<Key,Mesh> meshes=new LinkedHashMap<>();
    private static final Set<Identifier> unavailable=new HashSet<>();
    private static int submitted,pixels;
    public SkinVoxelLayer(RenderLayerParent<AvatarRenderState,PlayerModel> parent){super(parent);}
    public static boolean externalOwner(){return FabricLoader.getInstance().isModLoaded("skinlayers3d");}
    private static boolean requested(AvatarRenderState state){var mc=Minecraft.getInstance();return !externalOwner()&&RaichiClient.presentationEnabled("skin_layers")&&mc.player!=null&&state.id==mc.player.getId()&&state.skin!=null&&!state.isInvisible&&!state.isSpectator;}
    private static Mesh mesh(AvatarRenderState state){if(!requested(state))return null;
        var mc=Minecraft.getInstance();var id=state.skin.body().texturePath();var texture=mc.getTextureManager().getTexture(id);
        var key=new Key(id,state.skin.model(),texture,(int)Math.round(RaichiClient.CONFIG.skinLayerThickness*100));var cached=meshes.get(key);if(cached!=null)return cached;if(unavailable.contains(id))return null;
        NativeImage image=null;boolean owned=false;
        try{
            if(texture instanceof DynamicTexture dynamic)image=dynamic.getPixels();
            else {var resource=mc.getResourceManager().getResource(id);if(resource.isPresent()){try(var input=resource.get().open()){image=NativeImage.read(input);owned=true;}}}
            if(image==null||image.getWidth()<64||image.getHeight()<64){unavailable.add(id);return null;}
            float t=key.thickness/100f;boolean slim=key.model==PlayerModelType.SLIM;int arm=slim?3:4;
            var hat=part(image,32,0,-4,-8,-4,8,8,8,t);
            var jacket=part(image,16,32,-4,0,-2,8,12,4,t);
            var right=part(image,40,32,slim?-2:-3,-2,-2,arm,12,4,t);
            var left=part(image,48,48,-1,-2,-2,arm,12,4,t);
            var rp=part(image,0,32,-2,0,-2,4,12,4,t);var lp=part(image,0,48,-2,0,-2,4,12,4,t);
            var result=new Mesh(hat.part,jacket.part,right.part,left.part,rp.part,lp.part,hat.pixels+jacket.pixels+right.pixels+left.pixels+rp.pixels+lp.pixels);
            meshes.put(key,result);while(meshes.size()>4)meshes.remove(meshes.keySet().iterator().next());pixels=result.pixels;return result;
        }catch(Exception error){unavailable.add(id);RaichiClient.reportError("skin-layer-mesh",error);return null;}
        finally{if(owned&&image!=null)image.close();}
    }
    private record Piece(ModelPart part,int pixels){}
    private static Piece part(NativeImage image,int u,int v,float x,float y,float z,int w,int h,int d,float t){
        var cubes=new ArrayList<ModelPart.Cube>();
        for(int j=0;j<h;j++)for(int i=0;i<w;i++){
            voxel(cubes,image,u+d+i,v+d+j,x+i,y+j,z-t,1,1,t);
            voxel(cubes,image,u+d+w+d+i,v+d+j,x+w-i-1,y+j,z+d,1,1,t);
        }
        for(int j=0;j<h;j++)for(int i=0;i<d;i++){
            voxel(cubes,image,u+i,v+d+j,x-t,y+j,z+d-i-1,t,1,1);
            voxel(cubes,image,u+d+w+i,v+d+j,x+w,y+j,z+i,t,1,1);
        }
        for(int j=0;j<d;j++)for(int i=0;i<w;i++){
            voxel(cubes,image,u+d+i,v+j,x+i,y-t,z+d-j-1,1,t,1);
            voxel(cubes,image,u+d+w+i,v+j,x+i,y+h,z+j,1,t,1);
        }
        return new Piece(new ModelPart(cubes,Map.of()),cubes.size());
    }
    private static void voxel(List<ModelPart.Cube> cubes,NativeImage image,int u,int v,float x,float y,float z,float w,float h,float d){
        int px=Math.min(image.getWidth()-1,(int)((u+.5)*image.getWidth()/64)),py=Math.min(image.getHeight()-1,(int)((v+.5)*image.getHeight()/64));
        if((image.getPixel(px,py)>>>24)<20)return;
        var cube=new ModelPart.Cube(0,0,x,y,z,w,h,d,0,0,0,false,64,64,EnumSet.allOf(Direction.class));
        for(int face=0;face<cube.polygons.length;face++){var polygon=cube.polygons[face];var source=polygon.vertices();var remapped=new ModelPart.Vertex[source.length];for(int i=0;i<source.length;i++)remapped[i]=source[i].remap((u+.5f)/64,(v+.5f)/64);cube.polygons[face]=new ModelPart.Polygon(remapped,polygon.normal());}
        cubes.add(cube);
    }
    public static void hideOriginal(PlayerModel model,AvatarRenderState state){if(mesh(state)==null)return;var c=RaichiClient.CONFIG;
        if(c.skinLayerHead)model.hat.visible=false;
        if(c.skinLayerBody)model.jacket.visible=false;
        if(c.skinLayerArms){model.rightSleeve.visible=false;model.leftSleeve.visible=false;}
        if(c.skinLayerLegs){model.rightPants.visible=false;model.leftPants.visible=false;}
    }
    private static void submit(ModelPart geometry,ModelPart anchor,PoseStack pose,SubmitNodeCollector collector,int light,AvatarRenderState state){
        pose.pushPose();try{anchor.translateAndRotate(pose);collector.submitModelPart(geometry,pose,RenderTypes.entityCutoutNoCull(state.skin.body().texturePath()),light,OverlayTexture.NO_OVERLAY,null,false,false,-1,null,0);submitted++;}finally{pose.popPose();}
    }
    @Override public void submit(PoseStack pose,SubmitNodeCollector collector,int light,AvatarRenderState state,float yaw,float pitch){var mesh=mesh(state);if(mesh==null)return;var c=RaichiClient.CONFIG;var model=getParentModel();
        if(c.skinLayerHead&&state.showHat&&(!c.skinLayerHideArmor||state.headEquipment.isEmpty()))submit(mesh.hat,model.head,pose,collector,light,state);
        if(c.skinLayerBody&&state.showJacket&&(!c.skinLayerHideArmor||state.chestEquipment.isEmpty()))submit(mesh.jacket,model.body,pose,collector,light,state);
        if(c.skinLayerArms&&(!c.skinLayerHideArmor||state.chestEquipment.isEmpty())){if(state.showRightSleeve)submit(mesh.rightSleeve,model.rightArm,pose,collector,light,state);if(state.showLeftSleeve)submit(mesh.leftSleeve,model.leftArm,pose,collector,light,state);}
        if(c.skinLayerLegs&&(!c.skinLayerHideArmor||state.legsEquipment.isEmpty())){if(state.showRightPants)submit(mesh.rightPants,model.rightLeg,pose,collector,light,state);if(state.showLeftPants)submit(mesh.leftPants,model.leftLeg,pose,collector,light,state);}
    }
    public static void clear(){meshes.clear();unavailable.clear();pixels=0;}
    public static int generatedPixels(){return pixels;}
    public static int submittedParts(){return submitted;}
    public static String status(){return externalOwner()?"Installed 3D Skin Layers provider owns geometry":pixels>0?pixels+" selected-skin pixels extruded":"Ready for a decoded selected skin; native fallback retained";}
}
