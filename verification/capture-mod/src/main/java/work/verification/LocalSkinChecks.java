package work.verification;

import com.mojang.blaze3d.platform.NativeImage;
import in.raichi.client.cosmetic.Cosmetics;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.EnumMap;
import java.util.function.BiConsumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.core.component.DataComponents;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.player.PlayerModelType;
import net.minecraft.world.entity.player.PlayerSkin;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.saveddata.maps.MapId;

/** Real local-player getters and hand render calls, in the marked disposable world only. */
public final class LocalSkinChecks {
    private static final Path GAME=Path.of(java.util.Objects.requireNonNull(System.getProperty("raichi.verification.game"), "Pass a marked disposable game path"));
    private static final Path SAMPLE=Path.of(java.util.Objects.requireNonNull(System.getProperty("raichi.verification.skin"), "Pass a fixture PNG path"));
    private static final EnumMap<HumanoidArm,Integer> HANDS=new EnumMap<>(HumanoidArm.class);
    private static byte[] oldImage,oldMetadata;
    private static boolean observing;
    private static Path image,metadata;
    private static ItemStack oldMain,oldOff;
    private LocalSkinChecks(){}

    static void verify(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        if(!mc.gameDirectory.toPath().toRealPath().equals(GAME.toRealPath())||!Files.isRegularFile(GAME.resolve("RAICHI_DISPOSABLE_VERIFICATION")))
            throw new IllegalStateException("Skin checks refused outside marked disposable game");
        var folder=GAME.resolve("config/raichi-client");Files.createDirectories(folder);
        image=folder.resolve("local-skin.png");metadata=folder.resolve("local-skin.json");
        oldImage=Files.exists(image)?Files.readAllBytes(image):null;oldMetadata=Files.exists(metadata)?Files.readAllBytes(metadata):null;
        // Distinctive test arms make the actual first-person screenshot easy to inspect.
        try(var png=NativeImage.read(Files.readAllBytes(SAMPLE))){
            for(int y=16;y<32;y++)for(int x=40;x<56;x++)png.setPixel(x,y,0xFF2BE1B0);
            for(int y=48;y<64;y++)for(int x=32;x<48;x++)png.setPixel(x,y,0xFF2BE1B0);
            png.writeToFile(image);
        }
        // Prior interrupted fixture runs may leave their selected skin enabled.
        // Establish Minecraft's unmodified getter as the baseline explicitly.
        configure("classic","global",false);
        PlayerSkin original=mc.player.getSkin();
        check.accept(!selected(original),"Skin scope checks start from the original Minecraft asset even after an interrupted fixture run");
        if(Boolean.getBoolean("raichi.verification.publicSkin"))verifyCommitted(mc,original,check);
        configure("classic","global",true);PlayerSkin wide=mc.player.getSkin();
        check.accept(selected(wide)&&wide.model()==PlayerModelType.WIDE,"Actual local-player getSkin returns selected classic texture and wide arm model");
        var wideRenderer=mc.getEntityRenderDispatcher().getPlayerRenderer(mc.player);
        configure("slim","global",true);PlayerSkin slim=mc.player.getSkin();
        check.accept(selected(slim)&&slim.model()==PlayerModelType.SLIM,"Actual local-player getSkin updates both texture and slim arm model");
        check.accept(mc.getEntityRenderDispatcher().getPlayerRenderer(mc.player)!=wideRenderer,"Actual Minecraft renderer dispatch switches to the slim player renderer");
        var body=new AvatarRenderState();body.id=mc.player.getId();body.skin=original;Cosmetics.localSkin(body);
        check.accept(body.skin.body().texturePath().equals(slim.body().texturePath())&&body.skin.model()==slim.model(),"Third-person body and first-person skin getter use the same selected asset and arm model");
        check.accept(slim.cape()==original.cape()&&slim.elytra()==original.elytra(),"Selected body skin preserves existing cape and elytra assets");
        configure("classic","singleplayer",true);
        check.accept(selected(mc.player.getSkin()),"Singleplayer skin target applies in a real local world");
        configure("classic","servers",true);
        check.accept(mc.player.getSkin().body().texturePath().equals(original.body().texturePath()),"A server-only skin does not leak into singleplayer hands");
        configure("classic","global",false);
        check.accept(mc.player.getSkin().body().texturePath().equals(original.body().texturePath()),"Disabling the selected skin restores the original first-person asset");
        configure("classic","profile",true);
        check.accept(selected(mc.player.getSkin()),"Re-enabling the profile skin refreshes the actual player getter");
        configure("classic","global",true);HANDS.clear();observing=true;
        oldMain=mc.player.getMainHandItem().copy();oldOff=mc.player.getOffhandItem().copy();
        var map=new ItemStack(Items.FILLED_MAP);map.set(DataComponents.MAP_ID,new MapId(0));
        mc.player.setItemSlot(EquipmentSlot.MAINHAND,map);
        mc.player.setItemSlot(EquipmentSlot.OFFHAND,ItemStack.EMPTY);mc.setScreen(null);
    }
    private static void configure(String model,String target,boolean enabled)throws Exception{
        Files.writeString(metadata,"{\"schema\":2,\"enabled\":"+enabled+",\"model\":\""+model+"\",\"target\":\""+target+"\",\"serverAddresses\":[\"fixture.invalid\"]}");
        var poll=Cosmetics.class.getDeclaredField("nextLocalSkinPoll");poll.setAccessible(true);poll.setLong(null,0);
    }
    private static void verifyCommitted(Minecraft mc,PlayerSkin original,BiConsumer<Boolean,String> check)throws Exception{
        var own=mc.getConnection().getPlayerInfo(mc.player.getUUID());
        check.accept(own!=null,"Actual connected own PlayerInfo exists for the native TAB renderer");
        byte[] base=Files.readAllBytes(image);var marker=image.getParent().resolve("local-skin-commit.pending");
        if(Files.exists(marker))throw new IllegalStateException("An interrupted fixture marker must be preserved and reviewed before this run");
        byte[] a,b;try(var png=NativeImage.read(base)){png.setPixel(8,8,0xFFFF4040);a=encoded(png);png.setPixel(8,8,0xFF4080FF);b=encoded(png);}
        String first=java.util.UUID.randomUUID().toString(),second=java.util.UUID.randomUUID().toString();
        try{
            Files.write(image,a);commit(first,a,"classic",true);var wide=mc.player.getSkin();
            check.accept(selected(wide)&&wide.model()==PlayerModelType.WIDE,"Schema3 committed PNG selects the actual Classic body and arms");
            check.accept(selected(own.getSkin())&&own.getSkin().model()==wide.model(),"Own TAB PlayerInfo resolves the same committed Classic skin as body and hands");
            check.accept(Cosmetics.localRevision().equals(first)&&pixel(mc)==0xFFFF4040,"The registered native texture contains the exact first committed face pixels and revision");
            var remote=new net.minecraft.client.multiplayer.PlayerInfo(new com.mojang.authlib.GameProfile(java.util.UUID.fromString("00000000-0000-0000-0000-000000007777"),"OtherFixture"),false);
            var remoteBefore=remote.getSkin();
            Files.writeString(marker,"owned skin transaction");Files.write(image,b);forcePoll();
            check.accept(mc.player.getSkin().model()==PlayerModelType.WIDE&&pixel(mc)==0xFFFF4040&&Cosmetics.localRevision().equals(first),"An in-progress image replacement retains the complete previous body texture and model");
            commit(second,b,"slim",true);
            check.accept(own.getSkin().model()==PlayerModelType.WIDE&&pixel(mc)==0xFFFF4040,"TAB also retains the old committed face while the shared transaction marker exists");
            Files.delete(marker);forcePoll();var slim=mc.player.getSkin();
            check.accept(slim.model()==PlayerModelType.SLIM&&own.getSkin().model()==PlayerModelType.SLIM,"Completing the transaction updates actual body and TAB model together");
            check.accept(pixel(mc)==0xFF4080FF&&Cosmetics.localRevision().equals(second),"A newer commit replaces the actual texture pixels and content identity");
            check.accept(remote.getSkin().body().texturePath().equals(remoteBefore.body().texturePath())&&remote.getSkin().model()==remoteBefore.model(),"Another player's native PlayerInfo retains its own provider skin and arm model");
            Files.write(image,a);forcePoll();
            check.accept(mc.player.getSkin().model()==PlayerModelType.SLIM&&own.getSkin().model()==PlayerModelType.SLIM&&pixel(mc)==0xFF4080FF,"Hash-mismatched PNG and metadata cannot split body, TAB face and arm selection");
            Files.write(image,b);commit(java.util.UUID.randomUUID().toString(),b,"classic",false);
            check.accept(!selected(mc.player.getSkin())&&!selected(own.getSkin()),"Reset clears the override from both the actual body and native TAB getter");
            check.accept(mc.player.getSkin().body().texturePath().equals(original.body().texturePath()),"Reset restores the original actual provider/default texture rather than an invented skin");
        }finally{Files.deleteIfExists(marker);Files.write(image,base);configure("classic","global",false);}
    }
    private static void commit(String revision,byte[] png,String model,boolean enabled)throws Exception{
        var value=new com.google.gson.JsonObject();value.addProperty("schema",3);value.addProperty("revision",revision);value.addProperty("pngSha256",in.raichi.client.cosmetic.LocalSkinFiles.hash(png));value.addProperty("enabled",enabled);value.addProperty("model",model);value.addProperty("target","profile");value.add("serverAddresses",new com.google.gson.JsonArray());Files.writeString(metadata,value.toString());forcePoll();
    }
    private static void forcePoll()throws Exception{var poll=Cosmetics.class.getDeclaredField("nextLocalSkinPoll");poll.setAccessible(true);poll.setLong(null,0);}
    private static byte[] encoded(NativeImage png)throws Exception{var temporary=Files.createTempFile(image.getParent(),"owned-skin-check-",".png");try{png.writeToFile(temporary);return Files.readAllBytes(temporary);}finally{Files.deleteIfExists(temporary);}}
    private static int pixel(Minecraft mc){var texture=mc.getTextureManager().getTexture(mc.player.getSkin().body().texturePath());if(!(texture instanceof net.minecraft.client.renderer.texture.DynamicTexture dynamic)||dynamic.getPixels()==null)throw new AssertionError("Selected native skin texture is not available");return dynamic.getPixels().getPixel(8,8);}
    private static boolean selected(PlayerSkin skin){return skin.body().texturePath().toString().equals("raichi-client:local/player_skin");}
    public static void observe(HumanoidArm arm,PlayerSkin skin){
        if(!observing)return;
        if(!selected(skin)||skin.model()!=PlayerModelType.WIDE)throw new AssertionError("First-person "+arm+" used a different skin/model from the selected body");
        HANDS.merge(arm,1,Integer::sum);
    }
    static void verifyHands(BiConsumer<Boolean,String> check){
        check.accept(HANDS.getOrDefault(HumanoidArm.RIGHT,0)>0,"Actual first-person right-hand renderer consumed the selected local skin");
        check.accept(HANDS.getOrDefault(HumanoidArm.LEFT,0)>0,"Actual first-person left-hand renderer consumed the selected local skin");
    }
    static void clearMap(Minecraft mc){observing=false;mc.player.setItemSlot(EquipmentSlot.MAINHAND,oldMain);mc.player.setItemSlot(EquipmentSlot.OFFHAND,oldOff);}
    static void restore()throws Exception{
        observing=false;
        if(image==null)return;
        if(oldImage==null)Files.deleteIfExists(image);else Files.write(image,oldImage);
        if(oldMetadata==null)Files.deleteIfExists(metadata);else Files.write(metadata,oldMetadata);
        var poll=Cosmetics.class.getDeclaredField("nextLocalSkinPoll");poll.setAccessible(true);poll.setLong(null,0);
    }
}
