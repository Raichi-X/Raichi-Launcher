package in.raichi.client.cosmetic;

import in.raichi.client.RaichiClient;
import in.raichi.client.network.SkinBridgeUploadPayload;
import net.minecraft.client.Minecraft;
import net.minecraft.client.resources.DefaultPlayerSkin;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.core.ClientAsset;
import net.minecraft.core.UUIDUtil;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.player.PlayerModelType;
import net.minecraft.world.entity.player.PlayerSkin;
import net.minecraft.client.renderer.texture.DynamicTexture;
import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.authlib.GameProfile;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.io.InputStream;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.List;
import java.util.Set;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

/** Client-side cosmetics and skin lookup. Server-supplied player-profile skins keep priority. */
public final class Cosmetics {
    public static final List<String> DESIGNS=List.of("NONE","AURORA","EMBER","GLACIER","ECLIPSE");
    public static final List<String> HEADS=List.of("NONE","HALO","HORNS","CROWN");
    public static final List<String> EMOTES=List.of("WAVE","CELEBRATE","DANCE","BOW");
    private static final java.util.Map<String,ClientAsset.Texture> CAPES=new java.util.HashMap<>();
    private static final ResourceLocation LOCAL_SKIN_ID=ResourceLocation.fromNamespaceAndPath("raichi-client","local/player_skin");
    private static final ClientAsset.Texture LOCAL_SKIN_ASSET=new ClientAsset.Texture(){
        @Override public ResourceLocation id(){return LOCAL_SKIN_ID;}
        @Override public ResourceLocation texturePath(){return LOCAL_SKIN_ID;}
    };
    private static boolean localSkinTextureRegistered;
    private static volatile LocalSkinFiles.Selection localSelection;
    private static final java.util.concurrent.atomic.AtomicBoolean LOCAL_POLL_QUEUED=new java.util.concurrent.atomic.AtomicBoolean();
    private static long nextLocalSkinPoll,imageModified=-1,metadataModified=-1,imageSize=-1,metadataSize=-1;
    private record NetworkSkin(String hash,PlayerModelType model,ClientAsset.Texture asset,long refreshAt,long lastSeen){}
    private static final HttpClient SKIN_HTTP=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
    private static final ExecutorService SKIN_WORKERS=Executors.newFixedThreadPool(2,r->{Thread thread=new Thread(r,"Raichi-skin-network");thread.setDaemon(true);return thread;});
    private static final java.util.Map<String,NetworkSkin> NETWORK_SKINS=new ConcurrentHashMap<>();
    private static final java.util.Map<String,NetworkSkin> SERVER_RELAY_SKINS=new ConcurrentHashMap<>();
    private static final Set<String> NETWORK_PENDING=ConcurrentHashMap.newKeySet();
    private static String skinNetworkOrigin="";
    private static long networkConfigModified=-1,nextNetworkConfigPoll;
    private static String emote="";private static long emoteStarted;
    private Cosmetics(){ }
    /** Title-screen preview uses the same selected local skin as the in-world renderer. */
    public static PlayerSkin menuSkin(PlayerSkin fallback){
        refreshLocalSkin(Minecraft.getInstance());
        var selected=localSelection;return selected!=null?selectedSkin(fallback,selected):fallback;
    }
    /** One local-player skin for body rendering, renderer-model selection and first-person arms. */
    public static PlayerSkin playerSkin(PlayerSkin fallback){
        var mc=Minecraft.getInstance();
        if(mc.player==null||fallback==null)return fallback;
        refreshLocalSkin(mc);
        var selected=localSelection;return selected!=null&&localSkinTargetMatches(mc,selected)?selectedSkin(fallback,selected):fallback;
    }
    private static PlayerSkin selectedSkin(PlayerSkin fallback,LocalSkinFiles.Selection selected){return new PlayerSkin(LOCAL_SKIN_ASSET,fallback.cape(),fallback.elytra(),selected.model().equals("slim")?PlayerModelType.SLIM:PlayerModelType.WIDE,false);}
    public static String localRevision(){var selected=localSelection;return selected==null?"":selected.revision();}
    public static boolean isLocalSkin(PlayerSkin skin){return skin!=null&&skin.body().texturePath().equals(LOCAL_SKIN_ID);}
    public static boolean owns(AvatarRenderState state){var mc=Minecraft.getInstance();return mc.player!=null&&state.id==mc.player.getId()&&RaichiClient.effectiveEnabled("cosmetics")&&!state.isInvisible&&!state.isSpectator;}
    /** Apply the launcher-selected PNG to this client user's render state only. */
    public static void localSkin(AvatarRenderState state){
        var mc=Minecraft.getInstance();
        if(mc.player==null||state.id!=mc.player.getId()||state.isInvisible||state.isSpectator)return;
        state.skin=playerSkin(state.skin);
    }
    /** Resolve offline-name skins from the shared CustomSkinAPI without changing the server. */
    public static void networkSkin(AvatarRenderState state,Object rawEntity){
        var mc=Minecraft.getInstance();
        if(mc.player==null||mc.level==null||state==null||state.skin==null||state.isInvisible||state.isSpectator||!(rawEntity instanceof net.minecraft.world.entity.player.Player player)||state.id==mc.player.getId())return;
        GameProfile profile=player.getGameProfile();
        if(!acceptsSharedSkin(state.skin,profile))return;
        String username=profile.name();if(!username.matches("[A-Za-z0-9_]{3,16}"))return;
        String key=username.toLowerCase(Locale.ROOT);long now=System.currentTimeMillis();NetworkSkin relayed=SERVER_RELAY_SKINS.get(key);
        if(relayed!=null&&relayed.asset()!=null){SERVER_RELAY_SKINS.put(key,new NetworkSkin(relayed.hash(),relayed.model(),relayed.asset(),relayed.refreshAt(),now));applyNetworkSkin(state,relayed);return;}
        if(!UUIDUtil.createOfflinePlayerUUID(username).equals(profile.id()))return;
        refreshSkinNetworkConfig(mc);if(skinNetworkOrigin.isEmpty())return;
        NetworkSkin cached=NETWORK_SKINS.get(key);
        if(cached!=null){NETWORK_SKINS.put(key,new NetworkSkin(cached.hash(),cached.model(),cached.asset(),cached.refreshAt(),now));if(cached.asset()!=null)applyNetworkSkin(state,cached);if(cached.refreshAt()>now)return;}
        if(NETWORK_PENDING.add(key)){String origin=skinNetworkOrigin;SKIN_WORKERS.execute(()->fetchNetworkSkin(mc,username,key,origin));}
    }
    private static void applyNetworkSkin(AvatarRenderState state,NetworkSkin skin){
        PlayerSkin original=state.skin;if(original==null||skin.asset()==null)return;
        state.skin=new PlayerSkin(skin.asset(),original.cape(),original.elytra(),skin.model(),false);
    }
    /** Install a skin relayed directly by the joined Paper server to Raichi viewers. */
    public static void acceptServerRelaySkin(Minecraft mc,String username,boolean slim,byte[] png){
        if(mc==null||username==null||!username.matches("[A-Za-z0-9_]{3,16}")||png==null||png.length<24||png.length>SkinBridgeUploadPayload.MAX_BYTES)return;
        String key=username.toLowerCase(Locale.ROOT);
        try{
            byte[] signature={(byte)137,80,78,71,13,10,26,10};for(int i=0;i<signature.length;i++)if(png[i]!=signature[i])return;
            ByteBuffer header=ByteBuffer.wrap(png).order(ByteOrder.BIG_ENDIAN);if(header.getInt(16)!=64||header.getInt(20)!=64)return;
            NativeImage decoded=NativeImage.read(png);if(decoded.getWidth()!=64||decoded.getHeight()!=64){decoded.close();return;}
            ResourceLocation id=ResourceLocation.fromNamespaceAndPath("raichi-client","server/"+key);
            NetworkSkin previous=SERVER_RELAY_SKINS.remove(key);if(previous!=null)mc.getTextureManager().release(id);
            DynamicTexture texture=new DynamicTexture(()->"Raichi server skin "+username,decoded);mc.getTextureManager().register(id,texture);
            ClientAsset.Texture asset=new ClientAsset.Texture(){@Override public ResourceLocation id(){return id;}@Override public ResourceLocation texturePath(){return id;}};
            long now=System.currentTimeMillis();SERVER_RELAY_SKINS.put(key,new NetworkSkin(key,slim?PlayerModelType.SLIM:PlayerModelType.WIDE,asset,Long.MAX_VALUE,now));
        }catch(Exception error){RaichiClient.reportError("skin-server-relay",error);}
    }
    /** Drop server-specific relay textures on disconnect so another server cannot reuse them. */
    public static void clearServerRelaySkins(Minecraft mc){
        if(mc==null)return;
        for(var entry:SERVER_RELAY_SKINS.entrySet())if(SERVER_RELAY_SKINS.remove(entry.getKey(),entry.getValue()))
            mc.getTextureManager().release(ResourceLocation.fromNamespaceAndPath("raichi-client","server/"+entry.getKey()));
    }
    private static boolean acceptsSharedSkin(PlayerSkin skin,GameProfile profile){
        if(profile.properties().containsKey("textures"))return false;
        // Minecraft also marks its built-in default skin as secure.
        return !skin.secure()||skin.body().texturePath().equals(DefaultPlayerSkin.get(profile).body().texturePath());
    }
    private static void refreshSkinNetworkConfig(Minecraft mc){
        long now=System.nanoTime();if(now<nextNetworkConfigPoll)return;nextNetworkConfigPoll=now+2_000_000_000L;
        Path file=mc.gameDirectory.toPath().resolve("config").resolve("raichi-client").resolve("skin-network.json");
        try{
            if(!Files.isRegularFile(file)||Files.isSymbolicLink(file)){skinNetworkOrigin="";networkConfigModified=-1;return;}
            long modified=Files.getLastModifiedTime(file).toMillis();if(modified==networkConfigModified)return;networkConfigModified=modified;
            JsonObject config=JsonParser.parseString(Files.readString(file)).getAsJsonObject();String origin=config.has("origin")?config.get("origin").getAsString().trim():"";
            if(origin.isEmpty()){skinNetworkOrigin="";return;}
            URI uri=URI.create(origin);if(!"https".equalsIgnoreCase(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null||uri.getPort()!=-1||uri.getQuery()!=null||uri.getFragment()!=null||!(uri.getPath().isEmpty()||uri.getPath().equals("/"))){skinNetworkOrigin="";return;}
            skinNetworkOrigin=uri.getScheme()+"://"+uri.getHost();
        }catch(Exception error){skinNetworkOrigin="";RaichiClient.reportError("skin-network-config",error);}
    }
    private static byte[] readLimited(InputStream input,int maximum)throws IOException{
        try(input){byte[] bytes=input.readNBytes(maximum+1);if(bytes.length>maximum)throw new IOException("Skin network response exceeds its size limit.");return bytes;}
    }
    private static void fetchNetworkSkin(Minecraft mc,String username,String key,String origin){
        try{
            HttpRequest profileRequest=HttpRequest.newBuilder(URI.create(origin+"/csl/global/"+username+".json")).timeout(Duration.ofSeconds(8)).header("Accept","application/json").GET().build();
            HttpResponse<InputStream> profileResponse=SKIN_HTTP.send(profileRequest,HttpResponse.BodyHandlers.ofInputStream());
            if(profileResponse.statusCode()==404){try(InputStream ignored=profileResponse.body()){}NetworkSkin previous=NETWORK_SKINS.remove(key);if(previous!=null&&!previous.hash().isEmpty())mc.execute(()->mc.getTextureManager().release(ResourceLocation.fromNamespaceAndPath("raichi-client","network/"+previous.hash())));NETWORK_SKINS.put(key,new NetworkSkin("",PlayerModelType.WIDE,null,System.currentTimeMillis()+30_000,System.currentTimeMillis()));return;}
            if(profileResponse.statusCode()!=200){try(InputStream ignored=profileResponse.body()){}throw new IOException("Skin network profile lookup returned "+profileResponse.statusCode()+".");}
            JsonObject profile=JsonParser.parseString(new String(readLimited(profileResponse.body(),64_000),java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject();
            if(!profile.has("username")||!profile.get("username").getAsString().equalsIgnoreCase(username)||!profile.has("textures")||!profile.get("textures").isJsonObject())throw new IOException("Skin network profile is invalid.");
            JsonObject textures=profile.getAsJsonObject("textures");boolean slim=textures.has("slim")&&textures.get("slim").isJsonPrimitive();String hash=slim?textures.get("slim").getAsString():textures.has("default")?textures.get("default").getAsString():"";
            if(!hash.matches("[a-fA-F0-9]{64}"))throw new IOException("Skin network texture reference is invalid.");
            String normalizedHash=hash.toLowerCase(Locale.ROOT);NetworkSkin previous=NETWORK_SKINS.get(key);
            if(previous!=null&&normalizedHash.equals(previous.hash())&&previous.asset()!=null){long now=System.currentTimeMillis();NETWORK_SKINS.put(key,new NetworkSkin(normalizedHash,slim?PlayerModelType.SLIM:PlayerModelType.WIDE,previous.asset(),now+20_000,now));return;}
            HttpRequest imageRequest=HttpRequest.newBuilder(URI.create(origin+"/csl/global/textures/"+normalizedHash)).timeout(Duration.ofSeconds(10)).header("Accept","image/png").GET().build();
            HttpResponse<InputStream> imageResponse=SKIN_HTTP.send(imageRequest,HttpResponse.BodyHandlers.ofInputStream());
            if(imageResponse.statusCode()!=200){try(InputStream ignored=imageResponse.body()){}throw new IOException("Skin network texture lookup returned "+imageResponse.statusCode()+".");}
            byte[] png=readLimited(imageResponse.body(),2_000_000);NativeImage decoded=NativeImage.read(png);
            if(decoded.getWidth()!=64||decoded.getHeight()!=64){decoded.close();throw new IOException("Skin network texture must be 64 by 64 pixels.");}
            ResourceLocation id=ResourceLocation.fromNamespaceAndPath("raichi-client","network/"+normalizedHash);
            mc.execute(()->{
                try{
                    DynamicTexture texture=new DynamicTexture(()->"Raichi shared skin "+username,decoded);mc.getTextureManager().register(id,texture);
                    ClientAsset.Texture asset=new ClientAsset.Texture(){@Override public ResourceLocation id(){return id;}@Override public ResourceLocation texturePath(){return id;}};
                    long now=System.currentTimeMillis();NetworkSkin replaced=NETWORK_SKINS.put(key,new NetworkSkin(normalizedHash,slim?PlayerModelType.SLIM:PlayerModelType.WIDE,asset,now+20_000,now));if(replaced!=null&&!replaced.hash().isEmpty()&&!replaced.hash().equals(normalizedHash))mc.getTextureManager().release(ResourceLocation.fromNamespaceAndPath("raichi-client","network/"+replaced.hash()));trimNetworkSkins(mc);
                }catch(Exception error){decoded.close();RaichiClient.reportError("skin-network-register",error);}
            });
        }catch(InterruptedException error){Thread.currentThread().interrupt();}
        catch(Exception error){long now=System.currentTimeMillis();NETWORK_SKINS.compute(key,(ignored,current)->current!=null&&current.asset()!=null?new NetworkSkin(current.hash(),current.model(),current.asset(),now+10_000,now):new NetworkSkin("",PlayerModelType.WIDE,null,now+10_000,now));RaichiClient.reportError("skin-network-fetch",error);}
        finally{NETWORK_PENDING.remove(key);}
    }
    private static void trimNetworkSkins(Minecraft mc){
        if(NETWORK_SKINS.size()<=256)return;
        NETWORK_SKINS.entrySet().stream().filter(entry->System.currentTimeMillis()-entry.getValue().lastSeen()>300_000).limit(NETWORK_SKINS.size()-224L).toList().forEach(entry->{NETWORK_SKINS.remove(entry.getKey(),entry.getValue());if(!entry.getValue().hash().isEmpty())mc.getTextureManager().release(ResourceLocation.fromNamespaceAndPath("raichi-client","network/"+entry.getValue().hash()));});
    }
    /** Return the selected global/server skin for the authenticated bridge only. */
    public static SkinBridgeUploadPayload selectedSkinForBridge(Minecraft mc){
        if(mc==null||mc.player==null)return null;
        refreshLocalSkin(mc);
        var selected=localSelection;if(selected==null||!localSkinTargetMatches(mc,selected)||!Set.of("global","servers").contains(selected.target())||selected.png().length>SkinBridgeUploadPayload.MAX_BYTES)return null;
        return new SkinBridgeUploadPayload(selected.png().clone(),selected.model().equals("slim"));
    }
    /** Cheap revision probe so a connected bridge can notice a skin changed in the launcher. */
    public static String selectedSkinRevision(Minecraft mc){
        if(mc==null||mc.player==null)return "";
        refreshLocalSkin(mc);
        var selected=localSelection;return selected!=null&&localSkinTargetMatches(mc,selected)&&Set.of("global","servers").contains(selected.target())?selected.hash()+":"+selected.model()+":"+selected.revision():"";
    }
    private static boolean localSkinTargetMatches(Minecraft mc,LocalSkinFiles.Selection selected){
        if(selected.target().equals("singleplayer"))return mc.hasSingleplayerServer();
        if(selected.target().equals("servers")){
            var server=mc.getCurrentServer();
            return server!=null&&selected.servers().contains(normalizeAddress(server.ip));
        }
        return true;
    }
    private static String normalizeAddress(String address){
        String value=address==null?"":address.trim().toLowerCase(Locale.ROOT);
        if(value.endsWith(":25565"))value=value.substring(0,value.length()-6);
        return value;
    }
    private static void refreshLocalSkin(Minecraft mc){
        if(!mc.isSameThread()){if(LOCAL_POLL_QUEUED.compareAndSet(false,true))mc.execute(()->{LOCAL_POLL_QUEUED.set(false);refreshLocalSkin(mc);});return;}
        long now=System.nanoTime();if(now<nextLocalSkinPoll)return;nextLocalSkinPoll=now+1_000_000_000L;
        Path folder=mc.gameDirectory.toPath().resolve("config").resolve("raichi-client");
        try{
            var result=LocalSkinFiles.read(folder);if(result.waiting())return;
            var selected=result.selection();if(selected==null){localSelection=null;releaseLocalSkin(mc);return;}
            var previous=localSelection;if(previous!=null&&previous.hash().equals(selected.hash())){localSelection=selected;return;}
            NativeImage decoded=NativeImage.read(selected.png());
            if(decoded.getWidth()!=64||decoded.getHeight()!=64){decoded.close();throw new IOException("Local skin has invalid dimensions.");}
            try{
                DynamicTexture texture=new DynamicTexture(()->"Raichi selected player skin",decoded);
                mc.getTextureManager().register(LOCAL_SKIN_ID,texture);
                localSkinTextureRegistered=true;
            }catch(Exception error){decoded.close();throw error;}
            localSelection=selected;
        }catch(Exception error){
            // Keep a complete previous revision while an external writer or
            // interrupted commit is being repaired. Never mix PNG and model.
            RaichiClient.reportError("local-skin",error);
        }
    }
    private static void releaseLocalSkin(Minecraft mc){
        if(localSkinTextureRegistered){mc.getTextureManager().release(LOCAL_SKIN_ID);localSkinTextureRegistered=false;}
    }
    public static void cape(AvatarRenderState state){
        var c=RaichiClient.CONFIG;if(!owns(state)||!c.cosmeticsCape||c.cosmeticsDesign.equals("NONE")||state.skin==null||state.skin.cape()!=null&&!c.cosmeticsReplaceCape)return;
        ClientAsset.Texture texture=CAPES.computeIfAbsent(c.cosmeticsDesign,name->{ResourceLocation id=ResourceLocation.fromNamespaceAndPath("raichi-client","cosmetics/"+name.toLowerCase(java.util.Locale.ROOT)+"_cape");return new ClientAsset.Texture(){public ResourceLocation id(){return id;}public ResourceLocation texturePath(){return ResourceLocation.fromNamespaceAndPath("raichi-client","textures/cosmetics/"+name.toLowerCase(java.util.Locale.ROOT)+"_cape.png");}};});
        var skin=state.skin;state.skin=new PlayerSkin(skin.body(),texture,skin.elytra(),skin.model(),skin.secure());
        // Keep the player's vanilla skin-part choice; disabling capes there still works.
    }
    public static String play(String name){if(!EMOTES.contains(name))return "Unknown emote";if(Minecraft.getInstance().player==null)return "Join a world first";if(!RaichiClient.effectiveEnabled("cosmetics")||!RaichiClient.CONFIG.cosmeticsEmotes)return "Enable local cosmetics and emotes first";emote=name;emoteStarted=System.nanoTime();return name.charAt(0)+name.substring(1).toLowerCase(java.util.Locale.ROOT)+" emote started";}
    public static void stop(){emote="";}
    public static String emote(){if((System.nanoTime()-emoteStarted)>4_000_000_000L)emote="";return emote;}
    public static float progress(){return (float)((System.nanoTime()-emoteStarted)/1_000_000_000.0);}
    public static int tint(){return switch(RaichiClient.CONFIG.cosmeticsDesign){case "EMBER"->0xFFFF927B;case "GLACIER"->0xFF8FDFF5;case "AURORA"->0xFF8ADFC8;default->0xFFB199EE;};}
    public static void tick(Minecraft mc){if(mc.player==null||!RaichiClient.effectiveEnabled("cosmetics"))stop();}
}
