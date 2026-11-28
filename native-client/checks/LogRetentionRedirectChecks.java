import in.raichi.client.tools.*;
import java.nio.file.*;
import java.nio.file.attribute.FileTime;
import java.time.*;
import java.io.*;
import java.util.zip.GZIPOutputStream;

/** Caller creates real NTFS directory junctions only inside this marked generated fixture. */
public final class LogRetentionRedirectChecks {
    private static int checks;
    private static void check(boolean value,String label){checks++;if(!value)throw new AssertionError(label);}
    private static void rejects(Action action,String label)throws Exception{boolean failed=false;try{action.run();}catch(IOException error){failed=true;}check(failed,label);}
    private interface Action{void run()throws Exception;}
    private static void archive(Path file,long time)throws Exception{try(var output=new GZIPOutputStream(Files.newOutputStream(file,StandardOpenOption.CREATE_NEW))){output.write("Generated disposable log".getBytes());}Files.setLastModifiedTime(file,FileTime.fromMillis(time));}
    public static void main(String[] args)throws Exception{
        Path fixture=Path.of(args[0]).toAbsolutePath().normalize();if(!fixture.getFileName().toString().startsWith("log-care-redirect-")||!Files.exists(fixture.resolve("DISPOSABLE_LOG_CARE_FIXTURE")))throw new IOException("Refusing an unmarked path");long now=Instant.parse("2026-10-26T12:00:00Z").toEpochMilli(),old=now-100L*86400000;var settings=new LogRetentionPolicy.Settings(30,"DAYS",1,true);
        Path outside=fixture.resolve("outside-logs");archive(outside.resolve("2025-01-01-1.log.gz"),old);byte[] bytes=Files.readAllBytes(outside.resolve("2025-01-01-1.log.gz"));
        var redirected=new LogRetentionStore(fixture.resolve("junction-game"));rejects(()->redirected.review(settings,now),"A real NTFS logs junction cannot redirect the scan outside the game");check(Files.list(outside).count()==1&&java.util.Arrays.equals(bytes,Files.readAllBytes(outside.resolve("2025-01-01-1.log.gz"))),"Redirected log files stay untouched");
        Path game=fixture.resolve("recovery-junction-game"),logs=game.resolve("logs");archive(logs.resolve("2025-01-01-1.log.gz"),old);archive(logs.resolve("2026-10-25-1.log.gz"),now);var recoveryRedirect=new LogRetentionStore(game);var review=recoveryRedirect.review(settings,now);check(review.entries().size()==1,"A valid local archive remains reviewable before recovery path validation");rejects(()->recoveryRedirect.archive(review.token(),settings,now+2000),"A real recovery junction cannot receive moved log archives");check(Files.exists(logs.resolve("2025-01-01-1.log.gz"))&&Files.list(fixture.resolve("outside-recovery")).findAny().isEmpty(),"Rejected recovery redirects preserve original archives and outside folder");
        Path replacedGame=fixture.resolve("replaced-folder-game"),replacedLogs=replacedGame.resolve("logs");Files.createDirectories(replacedLogs);archive(replacedLogs.resolve("2025-01-01-1.log.gz"),old);archive(replacedLogs.resolve("2026-10-25-1.log.gz"),now);var replacedStore=new LogRetentionStore(replacedGame);var pending=replacedStore.review(settings,now);Files.move(replacedLogs,replacedGame.resolve("preserved-original-logs"));Files.createDirectory(replacedLogs);archive(replacedLogs.resolve("2025-01-01-1.log.gz"),old);archive(replacedLogs.resolve("2026-10-25-1.log.gz"),now);var moved=replacedStore.archive(pending.token(),settings,now+2000);check(moved.moved()==0&&moved.preserved()==1&&Files.exists(replacedLogs.resolve("2025-01-01-1.log.gz")),"Replacing a reviewed logs directory never transfers authorization to different file identities");
        String report="{\"result\":\"PASS\",\"checks\":"+checks+",\"fixture\":\""+fixture.toString().replace("\\","\\\\")+"\",\"scope\":\"Actual generated NTFS logs/recovery junctions and replaced-folder/file identities; no personal game paths.\"}";Files.writeString(Path.of(args[1]),report);System.out.println(report);
    }
}
