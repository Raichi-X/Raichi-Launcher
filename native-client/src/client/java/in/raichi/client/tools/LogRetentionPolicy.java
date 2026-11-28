package in.raichi.client.tools;

import java.time.*;
import java.util.*;
import java.util.regex.Pattern;

/** Selection only: no game state, filesystem writes or vendor implementation. */
public final class LogRetentionPolicy {
    public static final int SCAN_LIMIT=4096,BATCH_LIMIT=128,RECOVERY_LIMIT=1024;
    public static final long MAX_FILE_BYTES=128L*1024*1024,MAX_BATCH_BYTES=512L*1024*1024,REVIEW_LIFETIME=600_000,SETTLE_MILLIS=2000;
    private static final Pattern ARCHIVE=Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}-[1-9][0-9]{0,5}\\.log\\.gz");
    public record Settings(int ageAmount,String ageUnit,int minimum,boolean notifyChanges){
        public Settings{ageAmount=Math.clamp(ageAmount,1,365);ageUnit="WEEKS".equals(ageUnit)?"WEEKS":"DAYS";minimum=Math.clamp(minimum,1,1000);}
        public int days(){return ageAmount*(ageUnit.equals("WEEKS")?7:1);}
        public static Settings defaults(){return new Settings(30,"DAYS",10,true);}
    }
    public record Archive(String name,long bytes,long modified){ }
    private LogRetentionPolicy(){ }
    public static boolean archiveName(String name){if(name==null||!ARCHIVE.matcher(name).matches())return false;try{LocalDate.parse(name.substring(0,10));return true;}catch(DateTimeException error){return false;}}
    public static List<Archive> eligible(List<Archive> archives,Settings settings,long now){
        long cutoff=now-Duration.ofDays(settings.days()).toMillis();LocalDate cutoffDate=Instant.ofEpochMilli(cutoff).atZone(ZoneOffset.UTC).toLocalDate();
        var sorted=archives.stream().filter(a->archiveName(a.name)&&a.bytes>=18&&a.bytes<=MAX_FILE_BYTES&&a.modified>=0&&a.modified<=now).sorted(Comparator.comparingLong(Archive::modified).reversed().thenComparing(Archive::name,Comparator.reverseOrder())).toList();
        var result=new ArrayList<Archive>();long bytes=0;
        for(int i=settings.minimum;i<sorted.size();i++){var a=sorted.get(i);if(a.modified>=cutoff||!LocalDate.parse(a.name.substring(0,10)).isBefore(cutoffDate))continue;if(result.size()>=BATCH_LIMIT||bytes+a.bytes>MAX_BATCH_BYTES)break;result.add(a);bytes+=a.bytes;}
        return List.copyOf(result);
    }
}

