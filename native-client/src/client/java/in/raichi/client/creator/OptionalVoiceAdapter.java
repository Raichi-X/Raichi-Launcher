package in.raichi.client.creator;

import net.fabricmc.loader.api.LanguageAdapter;
import net.fabricmc.loader.api.LanguageAdapterException;
import net.fabricmc.loader.api.ModContainer;
import java.lang.reflect.Proxy;
import java.util.function.Consumer;

/** Optional plugin links to the public voice API only when that provider requests it. */
public final class OptionalVoiceAdapter implements LanguageAdapter {
    @Override public <T>T create(ModContainer mod,String value,Class<T> type)throws LanguageAdapterException {
        if(!type.isInterface()||!type.getName().equals("de.maxhenkel.voicechat.api.VoicechatPlugin"))
            throw new LanguageAdapterException("Raichi voice entrypoint requires VoicechatPlugin");
        return type.cast(Proxy.newProxyInstance(type.getClassLoader(),new Class<?>[]{type},(proxy,method,args)->{
            switch(method.getName()){
                case "getPluginId":return "raichi-client";
                case "toString":return "Raichi read-only voice status";
                case "hashCode":return System.identityHashCode(proxy);
                case "equals":return args!=null&&args.length==1&&proxy==args[0];
                case "registerEvents":
                    try{
                        var loader=type.getClassLoader();
                        var registration=Class.forName("de.maxhenkel.voicechat.api.events.EventRegistration",false,loader);
                        var event=Class.forName("de.maxhenkel.voicechat.api.events.ClientVoicechatInitializationEvent",false,loader);
                        var clientEvent=Class.forName("de.maxhenkel.voicechat.api.events.ClientEvent",false,loader);
                        var getter=clientEvent.getMethod("getVoicechat");
                        Consumer<Object> listener=e->{try{VoiceBridge.attach(getter.invoke(e));}catch(ReflectiveOperationException|LinkageError ex){VoiceBridge.unavailable(ex);}};
                        registration.getMethod("registerEvent",Class.class,Consumer.class).invoke(args[0],event,listener);
                    }catch(ReflectiveOperationException|LinkageError e){VoiceBridge.unavailable(e);}
                    return null;
                default:return null;
            }
        }));
    }
}
