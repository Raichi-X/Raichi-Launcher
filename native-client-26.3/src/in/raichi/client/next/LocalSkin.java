package in.raichi.client.next;

import com.mojang.blaze3d.platform.NativeImage;
import in.raichi.client.cosmetic.LocalSkinFiles;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.core.ClientAsset;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.player.PlayerModelType;
import net.minecraft.world.entity.player.PlayerSkin;
import org.slf4j.LoggerFactory;

/** One committed Skin Studio appearance for the local player's body, hands and TAB. */
public final class LocalSkin {
    private static final Identifier ID=Identifier.fromNamespaceAndPath("raichi-client","local/player_skin");
    private static final ClientAsset.Texture ASSET=new ClientAsset.Texture(){
        public Identifier id(){return ID;}
        public Identifier texturePath(){return ID;}
    };
    private static LocalSkinFiles.Selection selection;
    private static boolean registered;
    private static long nextPoll;
    private static String lastError="";
    private LocalSkin(){}

    public static void tick(Minecraft client){
        if(!client.isSameThread())return;
        long now=System.nanoTime();if(now<nextPoll)return;nextPoll=now+1_000_000_000L;
        try{
            var result=LocalSkinFiles.read(client.gameDirectory.toPath().resolve("config/raichi-client"));
            if(result.waiting())return;
            var chosen=result.selection();
            if(chosen==null){
                if(registered){client.getTextureManager().release(ID);registered=false;}
                selection=null;
            }else if(selection!=null&&selection.hash().equals(chosen.hash())){
                // Only scope/model changed, the texture is already the same.
                selection=chosen;
            }else{
                NativeImage decoded=NativeImage.read(chosen.png());
                if(decoded.getWidth()!=64||decoded.getHeight()!=64){decoded.close();throw new IllegalArgumentException("Invalid skin dimensions");}
                DynamicTexture texture;
                try{texture=new DynamicTexture(()->"Raichi Skin Studio",decoded);}catch(RuntimeException error){decoded.close();throw error;}
                try{client.getTextureManager().register(ID,texture);}catch(RuntimeException error){texture.close();throw error;}
                registered=true;selection=chosen;
            }
            lastError="";
        }catch(Exception error){
            // A partially written or invalid revision must never replace the last good skin.
            String detail=error.toString();if(!detail.equals(lastError)){lastError=detail;LoggerFactory.getLogger("Raichi").warn("Local appearance is unchanged: {}",detail);}
        }
    }

    public static PlayerSkin resolve(PlayerSkin vanilla){
        var client=Minecraft.getInstance();
        if(vanilla==null||!client.isSameThread()||client.player==null)return vanilla;
        tick(client);
        var chosen=selection;if(chosen==null||!registered)return vanilla;
        if(chosen.target().equals("singleplayer")&&!client.hasSingleplayerServer())return vanilla;
        if(chosen.target().equals("servers")){
            var server=client.getCurrentServer();
            if(server==null||!chosen.servers().contains(LocalSkinFiles.normalize(server.ip)))return vanilla;
        }
        return new PlayerSkin(ASSET,vanilla.cape(),vanilla.elytra(),
            chosen.model().equals("slim")?PlayerModelType.SLIM:PlayerModelType.WIDE,false);
    }
}
