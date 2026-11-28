/** The 1.21.6–8 player renderer uses the original immediate rendering and skin records. */
import path from 'node:path';
import {promises as fs} from 'node:fs';

export function adaptSkin(source,name){
  let s=source.replaceAll('net.minecraft.world.entity.player.PlayerSkin','net.minecraft.client.resources.PlayerSkin')
    .replaceAll('net.minecraft.world.entity.player.PlayerModelType','net.minecraft.client.resources.PlayerSkin.Model')
    .replace(/\bPlayerModelType\b/g,'Model').replaceAll('AvatarRenderState','PlayerRenderState')
    .replaceAll('AvatarRenderer<?>','PlayerRenderer').replaceAll('AvatarRenderer','PlayerRenderer')
    .replaceAll('/world/entity/Avatar;','/client/player/AbstractClientPlayer;')
    .replace(/\.body\(\)\.texturePath\(\)/g,'.texture()')
    .replace(/\.createLookup\(([^,\r\n]+),false\)/g,'.lookupInsecure($1)');
  if(name==='Cosmetics.java'){
    s=s.replace('import net.minecraft.core.ClientAsset;\n','').replaceAll('ClientAsset.Texture','ResourceLocation')
      .replace(/private static final ResourceLocation LOCAL_SKIN_ASSET=new ResourceLocation\(\)\{\s*@Override public ResourceLocation id\(\)\{return LOCAL_SKIN_ID;\}\s*@Override public ResourceLocation texturePath\(\)\{return LOCAL_SKIN_ID;\}\s*\};/,'private static final ResourceLocation LOCAL_SKIN_ASSET=LOCAL_SKIN_ID;')
      .replaceAll('new PlayerSkin(LOCAL_SKIN_ASSET,fallback.cape(),fallback.elytra(),','new PlayerSkin(LOCAL_SKIN_ASSET,null,fallback.capeTexture(),fallback.elytraTexture(),')
      .replaceAll('new PlayerSkin(skin.asset(),original.cape(),original.elytra(),','new PlayerSkin(skin.asset(),null,original.capeTexture(),original.elytraTexture(),')
      .replaceAll('new ResourceLocation(){@Override public ResourceLocation id(){return id;}@Override public ResourceLocation texturePath(){return id;}}','id')
      .replaceAll('profile.name()','profile.getName()').replaceAll('profile.id()','profile.getId()').replaceAll('profile.properties()','profile.getProperties()')
      .replaceAll('state.skin.cape()','state.skin.capeTexture()')
      .replace(/ResourceLocation texture=CAPES\.computeIfAbsent\(c\.cosmeticsDesign,name->\{ResourceLocation id=.*?\}\);/,'ResourceLocation texture=CAPES.computeIfAbsent(c.cosmeticsDesign,name->ResourceLocation.fromNamespaceAndPath("raichi-client","textures/cosmetics/"+name.toLowerCase(java.util.Locale.ROOT)+"_cape.png"));')
      .replace('new PlayerSkin(skin.body(),texture,skin.elytra(),skin.model(),skin.secure())','new PlayerSkin(skin.texture(),skin.textureUrl(),texture,skin.elytraTexture(),skin.model(),skin.secure())');
  }
  if(name==='CosmeticLayer.java'||name==='SkinVoxelLayer.java'){
    s=s.replaceAll('net.minecraft.client.renderer.SubmitNodeCollector','net.minecraft.client.renderer.MultiBufferSource')
      .replaceAll('SubmitNodeCollector collector','MultiBufferSource collector')
      .replace('public void submit(PoseStack pose,','public void render(PoseStack pose,')
      .replace('collector.submitModelPart(model,pose,RenderType.entityCutoutNoCull(TEXTURE),light,OverlayTexture.NO_OVERLAY,null,false,false,Cosmetics.tint(),null,0)','model.render(pose,collector.getBuffer(RenderType.entityCutoutNoCull(TEXTURE)),light,OverlayTexture.NO_OVERLAY,Cosmetics.tint())')
      .replace('collector.submitModelPart(geometry,pose,RenderType.entityCutoutNoCull(state.skin.texture()),light,OverlayTexture.NO_OVERLAY,null,false,false,-1,null,0)','geometry.render(pose,collector.getBuffer(RenderType.entityCutoutNoCull(state.skin.texture())),light,OverlayTexture.NO_OVERLAY,-1)');
  }
  return s;
}

export async function adaptPremiumSkinTree(project){
  const root=path.join(project,'src/client/java/in/raichi/client'),changed=[];
  async function visit(folder){for(const row of await fs.readdir(folder,{withFileTypes:true})){
    const file=path.join(folder,row.name);
    if(row.isDirectory())await visit(file);else if(row.isFile()&&row.name.endsWith('.java')){
      const original=await fs.readFile(file,'utf8'),next=adaptSkin(original,row.name);
      if(next!==original){await fs.writeFile(file,next);changed.push(path.relative(root,file));}
    }
  }}
  await visit(root);return changed;
}
