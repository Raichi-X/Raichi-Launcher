package in.raichi.client.launcher;

import com.google.gson.JsonObject;
import java.util.Set;
import java.util.UUID;

/** A bounded new-world choice, never a caller-selected filesystem path. */
public record WorldCreationSpec(String id,String folder,String name,String seed,String mode,String difficulty,String terrain,
    boolean hardcore,boolean commands,boolean structures,boolean bonusChest) {
    private static final Set<String> FIELDS=Set.of("id","folder","name","seed","mode","difficulty","terrain","hardcore","commands","structures","bonusChest");
    public record Identity(String id,String folder) { }
    public static WorldCreationSpec parse(JsonObject value){
        if(value==null||!value.keySet().equals(FIELDS))throw new IllegalArgumentException("Choose supported new-world settings.");
        var identity=identity(value);String id=identity.id(),folder=identity.folder(),name=text(value,"name",80),seed=text(value,"seed",64);
        if(name.codePoints().allMatch(WorldCreationSpec::space))throw new IllegalArgumentException("Choose a world name.");
        String mode=text(value,"mode",12),difficulty=text(value,"difficulty",12),terrain=text(value,"terrain",12);
        if(!Set.of("survival","creative").contains(mode)||!Set.of("peaceful","easy","normal","hard").contains(difficulty)||!Set.of("normal","flat").contains(terrain))throw new IllegalArgumentException("Choose valid world options.");
        boolean hardcore=bool(value,"hardcore"),commands=bool(value,"commands"),structures=bool(value,"structures"),bonusChest=bool(value,"bonusChest");
        if(hardcore&&(!mode.equals("survival")||!difficulty.equals("hard")||commands||bonusChest))throw new IllegalArgumentException("Hardcore requires Survival, Hard difficulty, no commands and no bonus chest.");
        return new WorldCreationSpec(id,folder,name,seed,mode,difficulty,terrain,hardcore,commands,structures,bonusChest);
    }
    public static Identity identity(JsonObject value){
        String id=text(value,"id",36),folder=text(value,"folder",128);UUID identity;
        try{identity=UUID.fromString(id);}catch(IllegalArgumentException invalid){throw new IllegalArgumentException("Invalid new-world request.");}
        if(!identity.toString().equals(id)||identity.version()!=4||identity.variant()!=2)throw new IllegalArgumentException("Invalid new-world request.");
        if(folder.length()<17||!folder.startsWith("Raichi-")||!folder.endsWith("-"+id.substring(0,8))||folder.matches(".*[\\\\/:*?\"<>|].*"))throw new IllegalArgumentException("The new world folder is invalid.");
        return new Identity(id,folder);
    }
    private static boolean space(int code){return Character.isWhitespace(code)||Character.isSpaceChar(code)||code==0xfeff;}
    private static String text(JsonObject object,String field,int maximum){
        var value=object.get(field);if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isString())throw new IllegalArgumentException("Invalid new-world "+field+".");
        String text=value.getAsString();if(text.length()>maximum||text.chars().anyMatch(c->c<32||c==127))throw new IllegalArgumentException("Invalid new-world "+field+".");
        for(int i=0;i<text.length();i++){char c=text.charAt(i);if(Character.isHighSurrogate(c)){if(i+1==text.length()||!Character.isLowSurrogate(text.charAt(++i)))throw new IllegalArgumentException("Invalid new-world text.");}else if(Character.isLowSurrogate(c))throw new IllegalArgumentException("Invalid new-world text.");}
        return text;
    }
    private static boolean bool(JsonObject object,String field){var value=object.get(field);if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("Invalid new-world "+field+".");return value.getAsBoolean();}
}
