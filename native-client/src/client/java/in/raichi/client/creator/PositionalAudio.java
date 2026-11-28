package in.raichi.client.creator;

import com.sun.jna.Pointer;
import com.sun.jna.platform.win32.Kernel32;
import com.sun.jna.platform.win32.WinNT;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.world.phys.Vec3;
import java.nio.charset.StandardCharsets;

/** Opt-in Windows Mumble Link v2 writer. Opens an existing local link; never starts or joins a voice service. */
public final class PositionalAudio {
    public static final int SIZE=5460;
    private static final int ACCESS=0xF001F;
    private static final String SESSION="raichi-session-"+java.util.UUID.randomUUID();
    private static WinNT.HANDLE mapping;private static Pointer memory;
    private static long retryAt,writes;private static int tick;private static String name="",status="Off";
    private PositionalAudio(){}
    public static void frame(){var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        if(!RaichiClient.effectiveEnabled("positional_audio")||mc.player==null||mc.level==null||c.streamerMode&&c.hideCoordinatesInStreamer){close();status="Off · no position shared";return;}
        if(!com.sun.jna.Platform.isWindows()){status="Standard local link is available on Windows in this build";return;}
        if(!NativeMusic.positionalProvider().isEmpty()){close();status="Installed Mumble provider owns positional audio";return;}
        if(memory!=null&&!name.equals(c.mumbleLinkName))close();
        try{
            if(memory==null){long now=System.nanoTime();if(now<retryAt)return;retryAt=now+2_000_000_000L;
                mapping=Kernel32.INSTANCE.OpenFileMapping(ACCESS,false,c.mumbleLinkName);if(mapping==null){status="Waiting for the local Mumble Link plugin";return;}
                memory=Kernel32.INSTANCE.MapViewOfFile(mapping,ACCESS,0,0,SIZE);if(memory==null){Kernel32.INSTANCE.CloseHandle(mapping);mapping=null;status="Local Mumble Link mapping unavailable";return;}
                String owner=wideRead(44,256);if(!owner.isBlank()){Kernel32.INSTANCE.UnmapViewOfFile(memory);Kernel32.INSTANCE.CloseHandle(mapping);memory=null;mapping=null;status="Local link is already owned by another game";return;}
                name=c.mumbleLinkName;memory.clear(SIZE);wide(44,256,"Raichi Client");wide(592,256,SESSION);wide(1364,2048,"Raichi Client native local position link. Connection and voice are controlled by Mumble.");
            }
            var camera=mc.gameRenderer.getMainCamera();vector(8,mc.player.position());vector(20,mc.player.getLookAngle());vector(32,mc.player.getUpVector(1));
            vector(556,camera.position());var front=new org.joml.Vector3f(0,0,-1).rotate(camera.rotation());var top=new org.joml.Vector3f(0,1,0).rotate(camera.rotation());vector(568,new Vec3(front.x,front.y,front.z));vector(580,new Vec3(top.x,top.y,top.z));
            wide(592,256,SESSION);
            String server=mc.getCurrentServer()==null?"local:"+SESSION:mc.getCurrentServer().ip;
            byte[] context=java.security.MessageDigest.getInstance("SHA-256").digest(("minecraft:"+server+":"+mc.level.dimension().identifier()).getBytes(StandardCharsets.UTF_8));
            memory.write(1108,context,0,context.length);memory.setInt(1104,context.length);memory.setInt(0,2);memory.setInt(4,++tick);writes++;status="Writing local Mumble Link position · connection belongs to Mumble";
        }catch(Exception|LinkageError error){close();status="Local positional link unavailable · "+error.getClass().getSimpleName();retryAt=System.nanoTime()+5_000_000_000L;}
    }
    private static String wideRead(int offset,int length){var chars=memory.getCharArray(offset,length);int end=0;while(end<chars.length&&chars[end]!=0)end++;return new String(chars,0,end);}
    private static void vector(int offset,Vec3 value){memory.setFloat(offset,(float)value.x);memory.setFloat(offset+4,(float)value.y);memory.setFloat(offset+8,(float)value.z);}
    private static void wide(int offset,int length,String value){memory.setMemory(offset,length*2L,(byte)0);memory.setWideString(offset,value.length()>=length?value.substring(0,length-1):value);}
    public static void close(){if(memory!=null){try{if(wideRead(44,256).equals("Raichi Client")&&wideRead(592,256).equals(SESSION))memory.clear(SIZE);}finally{Kernel32.INSTANCE.UnmapViewOfFile(memory);memory=null;}}
        if(mapping!=null){Kernel32.INSTANCE.CloseHandle(mapping);mapping=null;}name="";
    }
    public static String status(){return status;}
    public static long writes(){return writes;}
    public static boolean mapped(){return memory!=null;}
}
