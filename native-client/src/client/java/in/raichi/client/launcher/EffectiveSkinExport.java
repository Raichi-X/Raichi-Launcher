package in.raichi.client.launcher;

import com.google.gson.*;
import com.mojang.blaze3d.platform.NativeImage;
import in.raichi.client.cosmetic.Cosmetics;
import in.raichi.client.cosmetic.LocalSkinFiles;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.world.entity.player.PlayerSkin;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Exports only this process's actual resolved skin to its live, launcher-owned context. */
public final class EffectiveSkinExport {
    private record Owner(Path file,String session,String nonce,String profile,long pid) { }
    private static volatile Owner owner;
    private static final AtomicBoolean WORKING=new AtomicBoolean();
    private static final ExecutorService IO=Executors.newSingleThreadExecutor(r->{var t=new Thread(r,"Raichi effective skin");t.setDaemon(true);return t;});
    private static long nextPoll;private static String previous="",revision="";
    private static java.util.function.Supplier<PlayerSkin> menuLookup;
    private EffectiveSkinExport() { }
    static void connect(Path file,JsonObject contract){
        owner=new Owner(file.toAbsolutePath().normalize(),contract.get("sessionId").getAsString(),contract.get("nonce").getAsString(),contract.get("currentProfileId").getAsString(),ProcessHandle.current().pid());
    }
    public static void tick(Minecraft mc){
        var identity=owner;long now=System.nanoTime();if(identity==null||now<nextPoll||mc.getOverlay()!=null||!WORKING.compareAndSet(false,true))return;nextPoll=now+2_000_000_000L;
        NativeImage copy=null;String model="classic",source="provider",localRevision="";
        try{
            PlayerSkin skin;if(mc.player!=null)skin=mc.player.getSkin();else{if(menuLookup==null)menuLookup=mc.getSkinManager().createLookup(mc.getGameProfile(),false);skin=Cosmetics.menuSkin(menuLookup.get());}
            model=skin.model()==net.minecraft.world.entity.player.PlayerModelType.SLIM?"slim":"classic";
            if(Cosmetics.isLocalSkin(skin)){source="local";localRevision=Cosmetics.localRevision();}
            else if(skin.body().texturePath().getNamespace().equals("minecraft")&&skin.body().texturePath().getPath().startsWith("textures/entity/player/"))source="default";
            var texture=mc.getTextureManager().getTexture(skin.body().texturePath());
            if(texture instanceof DynamicTexture dynamic){var pixels=dynamic.getPixels();if(pixels!=null&&pixels.getWidth()==64&&pixels.getHeight()==64){copy=new NativeImage(64,64,false);copy.copyFrom(pixels);}}
            else{
                var resource=mc.getResourceManager().getResource(skin.body().texturePath());if(resource.isPresent())try(var input=resource.get().open()){
                    byte[] bytes=input.readNBytes(2_000_001);if(bytes.length<=2_000_000)try(var pixels=NativeImage.read(bytes)){if(pixels.getWidth()==64&&pixels.getHeight()==64){copy=new NativeImage(64,64,false);copy.copyFrom(pixels);}}
                }
            }
        }catch(Exception unavailable){if(copy!=null)copy.close();copy=null;}
        final NativeImage image=copy;String selectedModel=model,selectedSource=source,selectedRevision=localRevision;
        IO.execute(()->{try{publish(identity,image,selectedModel,selectedSource,selectedRevision);}catch(Exception ignored){/* No live owned context means no export authority. */}finally{if(image!=null)image.close();WORKING.set(false);}});
    }
    private static void plain(Path file,boolean directory)throws Exception{
        for(Path p=file;p!=null;p=p.getParent())if(Files.isSymbolicLink(p))throw new IllegalStateException("Linked skin export path.");
        if(!file.toRealPath().equals(file)||(directory?!Files.isDirectory(file,LinkOption.NOFOLLOW_LINKS):!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)))throw new IllegalStateException("Invalid skin export path.");
    }
    private static long number(JsonObject object,String name){return object.get(name).getAsBigDecimal().longValueExact();}
    private static void verify(Owner expected)throws Exception{
        if(!expected.equals(owner)||!expected.file().isAbsolute()||!expected.file().getFileName().toString().equals("context.json")||!expected.file().getParent().getParent().getFileName().toString().equals("profile-handoff"))throw new IllegalStateException("Unowned skin export.");
        plain(expected.file(),false);if(Files.size(expected.file())>262144)throw new IllegalStateException("Oversized launcher context.");
        var value=JsonParser.parseString(Files.readString(expected.file())).getAsJsonObject();long now=System.currentTimeMillis(),updated=number(value,"updated"),expires=number(value,"expires");
        if(number(value,"protocol")!=1||number(value,"pid")!=expected.pid()||!value.get("active").getAsBoolean()||!value.get("sessionId").getAsString().equals(expected.session())||!value.get("nonce").getAsString().equals(expected.nonce())||!value.get("currentProfileId").getAsString().equals(expected.profile())||updated>now+5000||now-updated>15000||expires<now||expires>now+30000)throw new IllegalStateException("Expired skin export context.");
    }
    private static void replace(Path temporary,Path destination)throws Exception{
        for(int attempt=0;;attempt++)try{if(Files.exists(destination,LinkOption.NOFOLLOW_LINKS))plain(destination,false);Files.move(temporary,destination,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);return;}catch(AccessDeniedException busy){if(attempt>=12)throw busy;Thread.sleep(25);}
    }
    private static void publish(Owner identity,NativeImage image,String model,String source,String localRevision)throws Exception{
        verify(identity);Path folder=identity.file().getParent();String hash="",name="";
        if(image!=null){
            Path pending=folder.resolve(UUID.randomUUID()+".skin-pending");try{
                image.writeToFile(pending);byte[] png=Files.readAllBytes(pending);if(png.length>2_000_000)throw new IllegalStateException("Oversized skin image.");hash=LocalSkinFiles.hash(png);name="skin-render-"+hash+".png";Path destination=folder.resolve(name);verify(identity);
                if(Files.exists(destination,LinkOption.NOFOLLOW_LINKS)){plain(destination,false);if(Files.size(destination)>2_000_000||!LocalSkinFiles.hash(Files.readAllBytes(destination)).equals(hash))throw new IllegalStateException("Skin export image changed.");}else Files.move(pending,destination,StandardCopyOption.ATOMIC_MOVE);
            }finally{Files.deleteIfExists(pending);}
        }
        String key=identity.session()+":"+identity.nonce()+":"+identity.profile()+":"+hash+":"+model+":"+source+":"+localRevision;if(!key.equals(previous)){previous=key;revision=UUID.randomUUID().toString();}
        var state=new JsonObject();state.addProperty("protocol",1);state.addProperty("sessionId",identity.session());state.addProperty("nonce",identity.nonce());state.addProperty("pid",identity.pid());state.addProperty("currentProfileId",identity.profile());state.addProperty("updated",System.currentTimeMillis());state.addProperty("status",image==null?"unavailable":"ready");state.addProperty("revision",revision);
        if(image!=null){state.addProperty("model",model);state.addProperty("pngSha256",hash);state.addProperty("image",name);state.addProperty("source",source);if(source.equals("local")&&!localRevision.isBlank())state.addProperty("localRevision",localRevision);}
        verify(identity);Path pending=folder.resolve(UUID.randomUUID()+".pending");try{Files.writeString(pending,state.toString(),StandardOpenOption.CREATE_NEW);replace(pending,folder.resolve("skin-render-state.json"));}finally{Files.deleteIfExists(pending);}
    }
}
