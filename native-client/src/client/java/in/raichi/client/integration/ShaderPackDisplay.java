package in.raichi.client.integration;

import java.lang.reflect.Method;
import java.util.List;
import net.fabricmc.loader.api.FabricLoader;

/** Optional, cached Iris integration. Missing APIs never prevent the client from opening. */
public final class ShaderPackDisplay {
    private static long nextRead;
    private static boolean resolved;
    private static Object api;
    private static Method enabled,name;
    private static List<String> lines=List.of();
    private ShaderPackDisplay() { }
    public static List<String> lines(){
        long now=System.nanoTime();if(now<nextRead)return lines;nextRead=now+1_000_000_000L;
        if(!FabricLoader.getInstance().isModLoaded("iris")){lines=List.of("Shader pack Iris not installed");return lines;}
        try{
            if(!resolved){resolved=true;var type=Class.forName("net.irisshaders.iris.api.v0.IrisApi");api=type.getMethod("getInstance").invoke(null);enabled=type.getMethod("isShaderPackInUse");
                // Name is an optional Iris 1.10.x accessor; the stable API provides enabled state.
                try{name=Class.forName("net.irisshaders.iris.Iris").getMethod("getCurrentPackName");}catch(ReflectiveOperationException ignored){}
            }
            if(enabled==null||api==null){lines=List.of("Shader pack API unavailable");return lines;}
            if(!Boolean.TRUE.equals(enabled.invoke(api))){lines=List.of("Shader pack Off");return lines;}
            String pack=name==null?"Enabled":String.valueOf(name.invoke(null));
            pack=pack.codePoints().filter(cp->!Character.isISOControl(cp)).limit(80).collect(StringBuilder::new,StringBuilder::appendCodePoint,StringBuilder::append).toString();
            lines=List.of("Shader pack "+(pack.isBlank()?"Enabled":pack));
        }catch(ReflectiveOperationException|LinkageError|RuntimeException error){lines=List.of("Shader pack API unavailable");}
        return lines;
    }
}
