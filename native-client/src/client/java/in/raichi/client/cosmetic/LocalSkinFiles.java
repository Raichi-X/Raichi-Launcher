package in.raichi.client.cosmetic;

import com.google.gson.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/** A stable committed skin revision. An interrupted write never clears the last good texture. */
public final class LocalSkinFiles {
    public record Selection(byte[] png,String model,String target,Set<String> servers,String revision,String hash) { }
    public record Read(boolean waiting,Selection selection) { }
    private LocalSkinFiles() { }
    public static String hash(byte[] bytes)throws Exception{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));}
    private static byte[] read(Path file,int maximum)throws Exception{
        if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||Files.size(file)>maximum)throw new IllegalArgumentException("Unsupported local skin file.");
        byte[] bytes=Files.readAllBytes(file);if(bytes.length>maximum)throw new IllegalArgumentException("Oversized local skin file.");return bytes;
    }
    public static Read read(Path folder)throws Exception{
        Path marker=folder.resolve("local-skin-commit.pending"),metadata=folder.resolve("local-skin.json"),image=folder.resolve("local-skin.png");
        if(Files.exists(marker,LinkOption.NOFOLLOW_LINKS))return new Read(true,null);
        if(!Files.exists(metadata,LinkOption.NOFOLLOW_LINKS))return new Read(false,null);
        byte[] meta=read(metadata,64000);String text=new String(meta,StandardCharsets.UTF_8);if(text.startsWith("\ufeff"))text=text.substring(1);
        JsonObject config=JsonParser.parseString(text).getAsJsonObject();
        int schema=config.has("schema")?config.get("schema").getAsInt():2;
        if(schema!=2&&schema!=3)throw new IllegalArgumentException("Unsupported local skin settings.");
        var enabled=config.get("enabled");if(enabled==null||!enabled.isJsonPrimitive()||!enabled.getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("Invalid local skin enabled state.");
        String revision=schema==3?config.get("revision").getAsString():"";
        if(schema==3&&!revision.matches("[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}"))throw new IllegalArgumentException("Invalid committed local skin revision.");
        if(!enabled.getAsBoolean())return stable(marker,metadata,meta)?new Read(false,null):new Read(true,null);
        String model=config.has("model")?config.get("model").getAsString():"classic",target=config.has("target")?config.get("target").getAsString():"profile";
        if(!Set.of("classic","slim").contains(model)||!Set.of("profile","singleplayer","servers","global").contains(target))throw new IllegalArgumentException("Invalid local skin model or scope.");
        Set<String> servers=new HashSet<>();if(config.has("serverAddresses")){
            var addresses=config.getAsJsonArray("serverAddresses");if(addresses.size()>64)throw new IllegalArgumentException("Too many skin server addresses.");
            for(var value:addresses){if(!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isString())throw new IllegalArgumentException("Invalid skin server address.");String address=value.getAsString().toLowerCase(Locale.ROOT);if(address.length()>253||!address.matches("[a-z0-9.\\[\\]:-]+"))throw new IllegalArgumentException("Invalid skin server address.");servers.add(normalize(address));}
        }
        byte[] png=read(image,2_000_000);if(png.length<24)throw new IllegalArgumentException("Incomplete local skin.");
        byte[] signature={(byte)137,80,78,71,13,10,26,10};for(int i=0;i<8;i++)if(png[i]!=signature[i])throw new IllegalArgumentException("Local skin is not PNG.");
        var header=java.nio.ByteBuffer.wrap(png);if(header.getInt(16)!=64||header.getInt(20)!=64)throw new IllegalArgumentException("Local skin must be 64 by 64.");
        String hash=hash(png);if(schema==3&&(!config.has("pngSha256")||!hash.equals(config.get("pngSha256").getAsString())))return new Read(true,null);
        if(!stable(marker,metadata,meta)||!Arrays.equals(png,read(image,2_000_000)))return new Read(true,null);
        return new Read(false,new Selection(png,model,target,Set.copyOf(servers),revision,hash));
    }
    private static boolean stable(Path marker,Path metadata,byte[] before)throws Exception{return !Files.exists(marker,LinkOption.NOFOLLOW_LINKS)&&Arrays.equals(before,read(metadata,64000));}
    public static String normalize(String address){String value=address.trim().toLowerCase(Locale.ROOT);return value.endsWith(":25565")?value.substring(0,value.length()-6):value;}
}
