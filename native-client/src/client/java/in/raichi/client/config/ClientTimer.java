package in.raichi.client.config;
import java.util.Locale;
import java.util.UUID;
/** Local named stopwatch/countdown; only explicit actions and completion write to disk. */
public final class ClientTimer {
    public String id=UUID.randomUUID().toString();
    public String name="Stopwatch";
    public int keySlot;
    public long durationSeconds;
    public long elapsedMillis;
    public long startedAt;
    public boolean running;
    public void validate(){
        if(id==null||id.isBlank()||id.length()>64)id=UUID.randomUUID().toString();
        if(name==null||name.isBlank())name="Timer";name=name.replaceAll("[\\p{Cntrl}]","").strip();if(name.isBlank())name="Timer";if(name.length()>32)name=name.substring(0,32);
        keySlot=Math.max(0,Math.min(16,keySlot));
        durationSeconds=Math.max(0,Math.min(604800,durationSeconds));elapsedMillis=Math.max(0,Math.min(604800000,elapsedMillis));
        if(startedAt<=0||startedAt>System.currentTimeMillis())startedAt=System.currentTimeMillis();
    }
    public long elapsed(){return Math.max(0,Math.min(604800000,elapsedMillis+(running?Math.max(0,System.currentTimeMillis()-startedAt):0)));}
    public long remaining(){return durationSeconds==0?elapsed():Math.max(0,durationSeconds*1000-elapsed());}
    public void toggle(){if(running){elapsedMillis=elapsed();running=false;}else{if(durationSeconds>0&&elapsedMillis>=durationSeconds*1000)elapsedMillis=0;startedAt=System.currentTimeMillis();running=true;}}
    public void reset(){elapsedMillis=0;startedAt=System.currentTimeMillis();running=false;}
    public String display(){long seconds=remaining()/1000;return String.format(Locale.ROOT,"%d:%02d:%02d",seconds/3600,seconds/60%60,seconds%60);}
}
