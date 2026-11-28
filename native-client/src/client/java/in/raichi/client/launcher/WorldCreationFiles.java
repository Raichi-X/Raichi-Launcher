package in.raichi.client.launcher;

import com.google.gson.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.UUID;

/** Filesystem ownership for the one-use request; never edits an existing world. */
public final class WorldCreationFiles {
    public record Owner(Path context,String sessionId,String nonce,long pid) { }
    private WorldCreationFiles() { }
    public static Owner owner(Path context,JsonObject contract,long pid,long now)throws IOException {
        Path file=context.toAbsolutePath().normalize();
        if(!context.isAbsolute()||!file.getFileName().toString().equals("context.json")||file.getParent()==null||file.getParent().getParent()==null||!file.getParent().getParent().getFileName().toString().equals("profile-handoff"))throw new IOException("Invalid launcher world context.");
        String session=string(contract,"sessionId",80),nonce=string(contract,"nonce",64);
        if(!nonce.matches("[a-f0-9]{64}")||session.isEmpty()||number(contract,"protocol")!=1||number(contract,"pid")!=pid||!bool(contract,"active")||!fresh(contract,now))throw new IOException("The launcher world request expired.");
        return new Owner(file,session,nonce,pid);
    }
    public static JsonObject read(Path file)throws IOException {
        plain(file,false);if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||Files.size(file)>262144)throw new IOException("Invalid launcher world request.");
        byte[] bytes=Files.readAllBytes(file);if(bytes.length>262144)throw new IOException("Oversized launcher world request.");
        try{return JsonParser.parseString(new String(bytes,StandardCharsets.UTF_8)).getAsJsonObject();}catch(RuntimeException invalid){throw new IOException("Invalid launcher world request.",invalid);}
    }
    public static void verify(Owner owner,boolean requireFresh)throws IOException {
        var document=read(owner.context());
        if(number(document,"protocol")!=1||number(document,"pid")!=owner.pid()||!string(document,"sessionId",80).equals(owner.sessionId())||!string(document,"nonce",64).equals(owner.nonce())||requireFresh&&(!bool(document,"active")||!fresh(document,System.currentTimeMillis())))throw new IOException("The launcher world request changed or expired.");
    }
    public static Path reserve(Owner owner,WorldCreationSpec spec,Path game,Path saves)throws IOException {
        verify(owner,true);
        try{if(!WorldCreationSpec.parse(read(owner.context()).getAsJsonObject("worldCreation")).equals(spec))throw new IOException("The launcher world request changed or expired.");}catch(RuntimeException invalid){throw new IOException("The launcher world request changed or expired.");}
        Path root=game.toAbsolutePath().normalize(),base=saves.toAbsolutePath().normalize();
        plain(root,true);if(!base.equals(root.resolve("saves")))throw new IOException("Choose a game folder with its own worlds directory.");
        if(!Files.exists(base,LinkOption.NOFOLLOW_LINKS))Files.createDirectory(base);plain(base,true);
        Path target=base.resolve(spec.folder()).normalize();
        if(!target.getParent().equals(base)||Files.exists(target,LinkOption.NOFOLLOW_LINKS))throw new IOException("The new world folder already exists. Existing files were kept.");
        var claim=identity(owner,spec);claim.addProperty("claimed",System.currentTimeMillis());
        Files.writeString(owner.context().getParent().resolve("world-creation-claim.json"),claim.toString(),StandardCharsets.UTF_8,StandardOpenOption.CREATE_NEW);
        Files.createDirectory(target);plain(target,true);
        Files.writeString(target.resolve("RAICHI_CREATED_WORLD"),"Created through Minecraft's normal world generator by Raichi.\nRequest "+spec.id()+"\n",StandardCharsets.UTF_8,StandardOpenOption.CREATE_NEW);
        return target;
    }
    public static void result(Owner owner,WorldCreationSpec spec,String state,String message)throws IOException {
        result(owner,new WorldCreationSpec.Identity(spec.id(),spec.folder()),state,message);
    }
    public static void rejected(Owner owner,WorldCreationSpec.Identity identity,String message)throws IOException {result(owner,identity,"error",message);}
    private static synchronized void result(Owner owner,WorldCreationSpec.Identity identity,String state,String message)throws IOException {
        if(!java.util.Set.of("creating","created","error").contains(state))throw new IOException("Invalid creation state.");verify(owner,false);
        Path folder=owner.context().getParent(),destination=folder.resolve("world-creation-result.json"),temporary=folder.resolve(UUID.randomUUID()+".pending");
        if(Files.exists(destination,LinkOption.NOFOLLOW_LINKS)){var previous=read(destination);if(!string(previous,"id",36).equals(identity.id())||!string(previous,"nonce",64).equals(owner.nonce())||!string(previous,"sessionId",80).equals(owner.sessionId())||number(previous,"pid")!=owner.pid())throw new IOException("The launcher world result changed.");}
        var value=identity(owner,identity.id(),identity.folder());String clean=message.replaceAll("[\\p{Cntrl}]"," ");value.addProperty("status",state);value.addProperty("message",clean.substring(0,Math.min(clean.length(),320)));value.addProperty("updated",System.currentTimeMillis());
        Files.writeString(temporary,value.toString(),StandardCharsets.UTF_8,StandardOpenOption.CREATE_NEW);
        try{Files.move(temporary,destination,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);}finally{Files.deleteIfExists(temporary);}
    }
    private static JsonObject identity(Owner owner,WorldCreationSpec spec){return identity(owner,spec.id(),spec.folder());}
    private static JsonObject identity(Owner owner,String id,String folder){var value=new JsonObject();value.addProperty("protocol",1);value.addProperty("id",id);value.addProperty("sessionId",owner.sessionId());value.addProperty("nonce",owner.nonce());value.addProperty("pid",owner.pid());value.addProperty("folder",folder);return value;}
    private static void plain(Path path,boolean directory)throws IOException {
        Path absolute=path.toAbsolutePath().normalize();for(Path part=absolute;part!=null;part=part.getParent())if(Files.isSymbolicLink(part))throw new IOException("Linked world request paths are unavailable.");
        if(directory&&!Files.isDirectory(absolute,LinkOption.NOFOLLOW_LINKS)||!absolute.toRealPath().equals(absolute))throw new IOException("Linked or unavailable world paths are not supported.");
    }
    private static boolean fresh(JsonObject o,long now)throws IOException {long updated=number(o,"updated"),expires=number(o,"expires");return updated<=now+5000&&now-updated<=15000&&expires>=now&&expires<=now+30000;}
    private static long number(JsonObject o,String key)throws IOException {try{var value=o.get(key);if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException();return value.getAsBigDecimal().longValueExact();}catch(RuntimeException invalid){throw new IOException("Invalid launcher world identity.");}}
    private static boolean bool(JsonObject o,String key)throws IOException {var value=o.get(key);if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isBoolean())throw new IOException("Invalid launcher world state.");return value.getAsBoolean();}
    private static String string(JsonObject o,String key,int limit)throws IOException {var value=o.get(key);if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isString())throw new IOException("Invalid launcher world identity.");String text=value.getAsString();if(text.length()>limit||text.chars().anyMatch(c->c<32||c==127))throw new IOException("Invalid launcher world identity.");return text;}
}
