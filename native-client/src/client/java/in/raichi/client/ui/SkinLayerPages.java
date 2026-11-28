package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
final class SkinLayerPages {
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("Extruded outer skin pixels",()->c.enabled("skin_layers"),()->c.setEnabled("skin_layers",!c.enabled("skin_layers")),y);
        y=s.slider("Pixel thickness",.05,.65,.05,c.skinLayerThickness,v->{c.skinLayerThickness=v;in.raichi.client.cosmetic.SkinVoxelLayer.clear();},v->String.format(java.util.Locale.ROOT,"%.2f skin pixels",v),y);
        y=s.toggle("Head outer layer",()->c.skinLayerHead,()->c.skinLayerHead=!c.skinLayerHead,y);
        y=s.toggle("Jacket outer layer",()->c.skinLayerBody,()->c.skinLayerBody=!c.skinLayerBody,y);
        y=s.toggle("Sleeve outer layers",()->c.skinLayerArms,()->c.skinLayerArms=!c.skinLayerArms,y);
        y=s.toggle("Trouser outer layers",()->c.skinLayerLegs,()->c.skinLayerLegs=!c.skinLayerLegs,y);
        y=s.toggle("Hide under equipped armor and Elytra",()->c.skinLayerHideArmor,()->c.skinLayerHideArmor=!c.skinLayerHideArmor,y);
        return s.button(in.raichi.client.cosmetic.SkinVoxelLayer::status,()->s.message("Local player only. Uses the selected classic/slim skin and transparent pixels; unavailable decoded textures keep native layers. Installed skinlayers3d owns its own geometry."),y);
    }
}
