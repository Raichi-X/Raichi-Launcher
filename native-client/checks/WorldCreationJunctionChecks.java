import in.raichi.client.launcher.WorldCreationSpec;
import in.raichi.client.launcher.WorldCreationFiles;
import com.google.gson.*;
import java.nio.file.*;
public final class WorldCreationJunctionChecks {
    public static void main(String[] args)throws Exception{
        Path home=Path.of(args[0]).toAbsolutePath().normalize();if(!Files.isRegularFile(home.resolve("RAICHI_DISPOSABLE_VERIFICATION"))||!home.getParent().getFileName().toString().equals("native-creation-v78"))throw new IllegalStateException("Owned fixture required");
        Path game=home.resolve("identity/game"),context;try(var files=Files.walk(home.resolve("identity/profile-handoff"))){context=files.filter(p->p.getFileName().toString().equals("context.json")).findFirst().orElseThrow();}
        var json=JsonParser.parseString(Files.readString(context)).getAsJsonObject();json.addProperty("pid",ProcessHandle.current().pid());json.addProperty("updated",System.currentTimeMillis());json.addProperty("expires",System.currentTimeMillis()+15000);Files.writeString(context,json.toString());
        var owner=WorldCreationFiles.owner(context,json,ProcessHandle.current().pid(),System.currentTimeMillis());var spec=WorldCreationSpec.parse(json.getAsJsonObject("worldCreation"));boolean rejected=false;
        try{WorldCreationFiles.reserve(owner,spec,game,game.resolve("saves"));}catch(java.io.IOException expected){rejected=true;}
        try(var files=Files.list(home.resolve("junction-target"))){if(!rejected||files.findAny().isPresent())throw new AssertionError("Linked saves must be refused without outside mutation");}
        System.out.println("{\"status\":\"PASS\",\"checks\":2,\"scope\":\"Actual Windows directory junction is rejected by the native world reservation guard; its unrelated target stays empty.\"}");
    }
}
