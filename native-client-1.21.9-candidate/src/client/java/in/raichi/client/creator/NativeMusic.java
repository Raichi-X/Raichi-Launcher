package in.raichi.client.creator;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.client.resources.sounds.SoundInstance;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.sounds.SoundSource;
import net.minecraft.util.RandomSource;
import java.nio.file.*;
import java.util.*;

/** Explicit native playback through the installed sound engine. Local imports use a normal owned resource pack. */
public final class NativeMusic {
    private static final ResourceLocation LOCAL=ResourceLocation.fromNamespaceAndPath("raichi_local","local_track");
    private static SoundInstance owned;private static String status="Stopped";private static long starts;private static int grace;
    private NativeMusic(){}
    public static List<String> tracks(){var tracks=new TreeSet<String>();Minecraft.getInstance().getSoundManager().getAvailableSounds().forEach(id->{if(id.getPath().startsWith("music.")||id.equals(LOCAL))tracks.add(id.toString());});return List.copyOf(tracks);}
    public static boolean play(){var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;if(!RaichiClient.effectiveEnabled("native_music")){status="Enable native music first";return false;}
        var id=ResourceLocation.tryParse(c.nativeMusicTrack);if(id==null||!mc.getSoundManager().getAvailableSounds().contains(id)){status="Selected track is unavailable in the active resource packs";return false;}
        stop();mc.getMusicManager().stopPlaying();owned=new SimpleSoundInstance(id,SoundSource.MUSIC,(float)c.nativeMusicVolume,1,RandomSource.create(),c.nativeMusicLoop,0,SoundInstance.Attenuation.NONE,0,0,0,true);
        mc.getSoundManager().play(owned);grace=40;status="Playing · "+(id.equals(LOCAL)?c.nativeMusicName:id.getPath());starts++;return true;
    }
    public static void stop(){if(owned!=null){Minecraft.getInstance().getSoundManager().stop(owned);owned=null;}grace=0;status="Stopped";}
    public static void tick(){if(owned==null)return;if(!RaichiClient.effectiveEnabled("native_music")){stop();return;}if(grace>0){grace--;return;}if(!Minecraft.getInstance().getSoundManager().isActive(owned)){owned=null;status="Finished";}}
    public static boolean active(){return owned!=null&&(grace>0||Minecraft.getInstance().getSoundManager().isActive(owned));}
    public static String status(){return status;}
    public static long starts(){return starts;}
    public static String positionalProvider(){var loader=net.fabricmc.loader.api.FabricLoader.getInstance();for(var id:List.of("mumblelink","mumble_link","mumble-link"))if(loader.isModLoaded(id))return id;return "";}
    public static String positionalStatus(){String id=positionalProvider();return id.isEmpty()?"Mumble positional link · provider not installed":"Mumble positional link · installed provider "+id+" owns its connection";}
    public static void chooseOgg(){
        try(var stack=org.lwjgl.system.MemoryStack.stackPush()){
            var filters=stack.mallocPointer(1);filters.put(stack.UTF8("*.ogg")).flip();
            String chosen=org.lwjgl.util.tinyfd.TinyFileDialogs.tinyfd_openFileDialog("Import a local OGG music file",null,filters,"Ogg Vorbis audio",false);
            if(chosen==null)return;var mc=Minecraft.getInstance();stop();status="Importing selected OGG…";
            java.util.concurrent.CompletableFuture.runAsync(()->{try{importOgg(Path.of(chosen));mc.execute(()->activateLocal());}catch(Exception error){mc.execute(()->status="Import failed · "+error.getMessage());}});
        }
    }
    public static void importOgg(Path source)throws java.io.IOException{
        if(!Files.isRegularFile(source)||Files.size(source)<4||Files.size(source)>67_108_864L)throw new java.io.IOException("Choose an OGG file below 64 MB");
        try(var input=Files.newInputStream(source)){if(!Arrays.equals(input.readNBytes(4),new byte[]{'O','g','g','S'}))throw new java.io.IOException("The selected file is not an OGG stream");}
        var mc=Minecraft.getInstance();Path packs=mc.getResourcePackDirectory().toAbsolutePath().normalize(),folder=packs.resolve("raichi-local-music");
        if(!folder.getParent().equals(packs)||Files.isSymbolicLink(folder))throw new java.io.IOException("Local music pack path unavailable");
        var marker=folder.resolve("RAICHI_LOCAL_MUSIC");if(Files.exists(folder)&&!Files.isRegularFile(marker))throw new java.io.IOException("An unrelated pack already uses this name");
        Files.createDirectories(folder.resolve("assets/raichi_local/sounds"));Files.writeString(marker,"User-selected local music only\n");
        var version=net.minecraft.SharedConstants.getCurrentVersion().packVersion(net.minecraft.server.packs.PackType.CLIENT_RESOURCES);
        var metadata=new net.minecraft.server.packs.metadata.pack.PackMetadataSection(net.minecraft.network.chat.Component.literal("Raichi user-selected local music"),new net.minecraft.util.InclusiveRange<>(version));
        var document=new com.google.gson.JsonObject();
        document.add("pack",net.minecraft.server.packs.metadata.pack.PackMetadataSection.CLIENT_TYPE.codec().encodeStart(com.mojang.serialization.JsonOps.INSTANCE,metadata).getOrThrow());
        Files.writeString(folder.resolve("pack.mcmeta"),new com.google.gson.Gson().toJson(document));
        Files.writeString(folder.resolve("assets/raichi_local/sounds.json"),"{\"local_track\":{\"sounds\":[{\"name\":\"raichi_local:track\",\"stream\":true}]}}");
        Files.copy(source,folder.resolve("assets/raichi_local/sounds/track.ogg"),StandardCopyOption.REPLACE_EXISTING);
        RaichiClient.CONFIG.nativeMusicName=source.getFileName().toString().replaceAll("[\\p{Cntrl}]","");RaichiClient.CONFIG.nativeMusicTrack=LOCAL.toString();RaichiClient.CONFIG.save();
    }
    private static void activateLocal(){var mc=Minecraft.getInstance();var repository=mc.getResourcePackRepository();repository.reload();var id="file/raichi-local-music";if(repository.getPack(id)==null){status="Local pack created; select it in Minecraft Resource Packs";return;}
        var selected=new ArrayList<>(repository.getSelectedIds());if(!selected.contains(id))selected.add(id);repository.setSelected(selected);mc.options.updateResourcePacks(repository);status="Local track imported · resource reload requested. Press Play after reload.";
    }
}
