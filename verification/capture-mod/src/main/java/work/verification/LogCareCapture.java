package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.LogCareManager;
import in.raichi.client.ui.StudioHubScreen;
import in.raichi.client.ui.StudioSectionScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import java.nio.file.*;
import java.nio.file.attribute.FileTime;
import java.nio.channels.FileChannel;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.function.BiConsumer;
import java.util.zip.GZIPOutputStream;

/** Actual native input and real generated log archives. Never load in an unmarked game. */
final class LogCareCapture {
    private int stage,ticks,assertions;private boolean captured,enabled,notify;private int age,minimum;private String unit;
    private Path logs,first,second,young,debugFixture,collision,removal;private byte[] firstBytes,secondBytes,youngBytes,debugBytes,latestPrefix,debugPrefix,removalBytes;
    private String firstRecovery,secondRecovery,removalRecovery;
    private void check(BiConsumer<Boolean,String> output,boolean success,String label){output.accept(success,label);assertions++;}
    private static byte[] prefix(Path file)throws Exception{if(!Files.isRegularFile(file))return null;try(var channel=FileChannel.open(file,StandardOpenOption.READ)){var buffer=ByteBuffer.allocate((int)Math.min(65536,channel.size()));while(buffer.hasRemaining()&&channel.read(buffer)>0){}return Arrays.copyOf(buffer.array(),buffer.position());}}
    private static boolean prefixPreserved(Path file,byte[] expected)throws Exception{if(expected==null)return true;byte[] current=prefix(file);return current!=null&&current.length>=expected.length&&Arrays.equals(expected,Arrays.copyOf(current,expected.length));}
    private static byte[] gzip(Path file,long modified)throws Exception{try(var output=new GZIPOutputStream(Files.newOutputStream(file,StandardOpenOption.CREATE_NEW))){output.write(("Disposable Raichi log care fixture "+file.getFileName()).getBytes(java.nio.charset.StandardCharsets.UTF_8));}Files.setLastModifiedTime(file,FileTime.fromMillis(modified));return Files.readAllBytes(file);}
    private static String recoveryName(String original){return LogCareManager.recovery().entries().stream().map(e->e.name()).filter(name->name.endsWith("--"+original)).findFirst().orElseThrow(()->new AssertionError("Fixture archive missing from recovery: "+original));}
    private static void selectButton(Minecraft mc,String original){String label=mc.screen.children().stream().filter(c->c instanceof Button b&&b.active&&b.visible&&b.getMessage().getString().startsWith("Select "+original+" · ")).map(c->((Button)c).getMessage().getString()).findFirst().orElseThrow();NativeUiActions.press(mc,label);}
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> output,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>500)throw new AssertionError("Log care phase timed out: "+stage+" / "+LogCareManager.status());var c=RaichiClient.CONFIG;
        switch(stage){
            case 0->{
                Path game=mc.gameDirectory.toPath().toAbsolutePath().normalize();
                check(output,Files.isRegularFile(game.resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.hasSingleplayerServer()&&mc.player!=null,"Log care verification is restricted to the marked generated game");
                enabled=c.enabled("log_care");notify=c.logCareNotify;age=c.logCareAge;minimum=c.logCareMinimum;unit=c.logCareUnit;captured=true;
                check(output,!enabled,"Automatic log care begins off in the actual native trial configuration");
                c.modules.put("log_care",false);c.logCareAge=30;c.logCareMinimum=1;c.logCareUnit="DAYS";c.logCareNotify=false;c.save();
                logs=game.resolve("logs");Files.createDirectories(logs);long now=System.currentTimeMillis();int index=1+new java.security.SecureRandom().nextInt(999999);
                first=logs.resolve("2000-01-01-"+index+".log.gz");second=logs.resolve("2000-01-02-"+index+".log.gz");young=logs.resolve(java.time.LocalDate.now(java.time.ZoneOffset.UTC)+"-"+index+".log.gz");debugFixture=logs.resolve("debug-2000-01-01-"+index+".log.gz");
                firstBytes=gzip(first,now-400L*86400000);secondBytes=gzip(second,now-399L*86400000);youngBytes=gzip(young,now-1000);debugBytes=gzip(debugFixture,now-400L*86400000);latestPrefix=prefix(logs.resolve("latest.log"));debugPrefix=prefix(logs.resolve("debug.log"));
                mc.setScreen(new StudioHubScreen(null,"Client"));stage=1;ticks=0;
            }
            case 1->{if(ticks<22)return false;NativeUiActions.press(mc,"Resources and advanced options");stage=2;ticks=0;}
            case 2->{if(ticks<22)return false;NativeUiActions.press(mc,"Log care");check(output,mc.screen instanceof StudioSectionScreen,"Actual Client hub Log care card opens its focused native page");stage=3;ticks=0;}
            case 3->{
                if(ticks<22)return false;check(output,NativeUiActions.hasButton(mc,"Settings")&&NativeUiActions.hasButton(mc,"Review")&&NativeUiActions.hasButton(mc,"Recovery"),"Log care exposes three separate Settings, Review and Recovery tabs");
                check(output,NativeUiActions.slider(mc,"Keep archives newer than")!=null&&NativeUiActions.slider(mc,"Always retain newest archives")!=null,"Native log-care settings expose age and minimum-retained controls");
                NativeUiActions.press(mc,"Notify after successful moves or restores");check(output,c.logCareNotify,"Notification preference responds to actual native pointer input");NativeUiActions.press(mc,"Notify after successful moves or restores");check(output,!c.logCareNotify&&!c.enabled("log_care"),"Notification round trip preserves automatic care OFF");
                capture.accept("44-log-care-settings.png",()->{NativeUiActions.press(mc,"Review");stage=4;ticks=0;});
            }
            case 4->{if(ticks<22)return false;NativeUiActions.press(mc,"Review archived logs");stage=5;ticks=0;}
            case 5->{
                if(LogCareManager.busy()||LogCareManager.review()==null)return false;var review=LogCareManager.review();Set<String> expected=Set.of(first.getFileName().toString(),second.getFileName().toString());
                check(output,review.entries().size()==2&&review.entries().stream().allMatch(e->expected.contains(e.name())),"Actual native Review selects exactly the two generated old closed gzip archives");
                check(output,Files.exists(first)&&Files.exists(second)&&Arrays.equals(Files.readAllBytes(first),firstBytes),"Review alone preserves original archived log bytes");
                check(output,!LogCareManager.canArchive(),"The native archive action waits for its two-second review stability guard");stage=6;ticks=0;
            }
            case 6->{if(!LogCareManager.canArchive()||ticks<45)return false;capture.accept("45-log-care-reviewed-archives.png",()->{NativeUiActions.press(mc,"Move reviewed archives to recovery");stage=7;ticks=0;});}
            case 7->{
                if(LogCareManager.busy()||LogCareManager.recovery()==null||ticks<22)return false;
                check(output,!Files.exists(first)&&!Files.exists(second)&&Files.exists(young),"Native move callback relocates only reviewed old archives and keeps the recent file");
                firstRecovery=recoveryName(first.getFileName().toString());secondRecovery=recoveryName(second.getFileName().toString());
                check(output,Arrays.equals(Files.readAllBytes(logs.resolve("raichi-recovery").resolve(firstRecovery)),firstBytes)&&Arrays.equals(Files.readAllBytes(logs.resolve("raichi-recovery").resolve(secondRecovery)),secondBytes),"Actual recovery storage retains both original compressed byte streams");
                check(output,Arrays.equals(Files.readAllBytes(debugFixture),debugBytes)&&prefixPreserved(logs.resolve("latest.log"),latestPrefix)&&prefixPreserved(logs.resolve("debug.log"),debugPrefix),"Live latest/debug prefixes and excluded debug archives are preserved; normal logger appends remain allowed");
                check(output,!c.enabled("log_care"),"The complete manual archive workflow never enables automatic care");NativeUiActions.press(mc,"Recovery");stage=8;ticks=0;
            }
            case 8->{if(ticks<22)return false;NativeUiActions.press(mc,"Review recovery files");stage=9;ticks=0;}
            case 9->{if(LogCareManager.busy()||LogCareManager.recovery()==null||ticks<15)return false;check(output,LogCareManager.recovery().entries().stream().anyMatch(e->e.name().equals(firstRecovery)),"Native Recovery refresh discovers the actual moved fixture");selectButton(mc,first.getFileName().toString());stage=13;ticks=0;}
            case 13->{if(ticks<22)return false;capture.accept("46-log-care-recovery.png",()->{NativeUiActions.press(mc,"Restore selected archive");stage=10;ticks=0;});}
            case 10->{
                if(LogCareManager.busy()||!Files.exists(first)||ticks<20)return false;check(output,Arrays.equals(Files.readAllBytes(first),firstBytes)&&!Files.exists(logs.resolve("raichi-recovery").resolve(firstRecovery)),"Explicit native Restore returns an archive under its original name with identical bytes");
                Files.write(second,secondBytes,StandardOpenOption.CREATE_NEW);selectButton(mc,second.getFileName().toString());stage=14;ticks=0;
            }
            case 14->{if(ticks<22)return false;NativeUiActions.press(mc,"Restore selected archive");stage=11;ticks=0;}
            case 11->{
                if(LogCareManager.busy()||ticks<20)return false;check(output,Arrays.equals(Files.readAllBytes(second),secondBytes)&&Files.exists(logs.resolve("raichi-recovery").resolve(secondRecovery)),"A native restore conflict preserves both the existing filename and recoverable archive");
                collision=logs.resolve("verification-preserved-collision-"+UUID.randomUUID()+".fixture");Files.move(second,collision);NativeUiActions.press(mc,"Restore selected archive");stage=12;ticks=0;
            }
            case 12->{
                if(LogCareManager.busy()||!Files.exists(second)||ticks<20)return false;check(output,Arrays.equals(Files.readAllBytes(second),secondBytes)&&Arrays.equals(Files.readAllBytes(young),youngBytes)&&Arrays.equals(Files.readAllBytes(debugFixture),debugBytes),"Retry after a restore conflict succeeds without changing recent or protected fixture bytes");
                long now=System.currentTimeMillis();Files.setLastModifiedTime(first,FileTime.fromMillis(now));Files.setLastModifiedTime(second,FileTime.fromMillis(now));String suffix=first.getFileName().toString().substring("2000-01-01-".length());removal=logs.resolve("2000-01-03-"+suffix);removalBytes=gzip(removal,now-400L*86400000);NativeUiActions.press(mc,"Review");stage=15;ticks=0;
            }
            case 15->{if(ticks<22)return false;NativeUiActions.press(mc,"Review archived logs");stage=16;ticks=0;}
            case 16->{if(LogCareManager.busy()||LogCareManager.review()==null||!LogCareManager.canArchive()||ticks<50)return false;check(output,LogCareManager.review().entries().size()==1&&LogCareManager.review().entries().getFirst().name().equals(removal.getFileName().toString()),"A fresh removal fixture is archived separately from already-restored logs");NativeUiActions.press(mc,"Move reviewed archives to recovery");stage=17;ticks=0;}
            case 17->{if(LogCareManager.busy()||LogCareManager.recovery()==null||ticks<22)return false;removalRecovery=recoveryName(removal.getFileName().toString());check(output,LogCareManager.recovery().removable().contains(removalRecovery),"A newly archived recovery file has durable verified ownership before permanent removal");NativeUiActions.press(mc,"Recovery");stage=18;ticks=0;}
            case 18->{if(ticks<22)return false;NativeUiActions.press(mc,"Review recovery files");stage=19;ticks=0;}
            case 19->{if(LogCareManager.busy()||LogCareManager.recovery()==null||ticks<22)return false;selectButton(mc,removal.getFileName().toString());stage=20;ticks=0;}
            case 20->{if(ticks<22)return false;check(output,NativeUiActions.hasButton(mc,"Restore selected archive")&&NativeUiActions.hasButton(mc,"Remove selected archive…"),"A selected verified archive has separate Restore and Remove actions");capture.accept("47-log-care-selected-removal.png",()->{NativeUiActions.press(mc,"Remove selected archive…");stage=21;ticks=0;});}
            case 21->{if(!(mc.screen instanceof net.minecraft.client.gui.screens.ConfirmScreen)||ticks<30)return false;String text=mc.screen.getNarrationMessage().getString();check(output,text.contains(removal.getFileName().toString())&&text.contains(removalBytes.length+" bytes")&&text.contains("cannot be undone"),"Native removal confirmation identifies the exact filename, bytes and irreversible consequence");capture.accept("48-log-care-removal-confirmation.png",()->{NativeUiActions.press(mc,"Cancel");stage=22;ticks=0;});}
            case 22->{if(LogCareManager.busy()||ticks<22)return false;check(output,Files.exists(logs.resolve("raichi-recovery").resolve(removalRecovery))&&LogCareManager.status().contains("canceled"),"Canceling the actual native confirmation preserves its allocated recovery file");NativeUiActions.press(mc,"Remove selected archive…");stage=23;ticks=0;}
            case 23->{if(!(mc.screen instanceof net.minecraft.client.gui.screens.ConfirmScreen)||ticks<30)return false;NativeUiActions.press(mc,"Remove permanently");stage=24;ticks=0;}
            case 24->{
                if(LogCareManager.busy()||ticks<22)return false;check(output,!Files.exists(logs.resolve("raichi-recovery").resolve(removalRecovery))&&LogCareManager.status().contains("Permanently removed"),"Only an explicit native Remove permanently callback deletes the selected owned recovery file");
                check(output,Arrays.equals(Files.readAllBytes(first),firstBytes)&&Arrays.equals(Files.readAllBytes(second),secondBytes)&&Arrays.equals(Files.readAllBytes(young),youngBytes)&&Arrays.equals(Files.readAllBytes(debugFixture),debugBytes)&&prefixPreserved(logs.resolve("latest.log"),latestPrefix),"Permanent recovery removal preserves restored originals, recent logs, debug archives and live log prefixes");
                restore(mc);check(output,c.enabled("log_care")==enabled&&c.logCareAge==age&&c.logCareMinimum==minimum&&Objects.equals(c.logCareUnit,unit)&&c.logCareNotify==notify,"Log-care verification restores every original config field and saves it");
                Files.writeString(mc.gameDirectory.toPath().resolve("log-care-verification.json"),"{\"result\":\"PASS\",\"assertions\":"+assertions+",\"archived\":3,\"restored\":2,\"removed\":1,\"automaticEnabled\":false,\"scope\":\"Actual Client hub entry, three native tabs, pointer review/archive/selected restore/conflict retry, verified selected removal, exact filename/byte confirmation, cancel and explicit handle-only permanent removal. Generated fixtures only; original/recent/debug/live logs preserved. Automatic care stays archive-only and off throughout.\"}");mc.setScreen(null);return true;
            }
            default->throw new AssertionError("Unknown log care phase "+stage);
        }return false;
    }
    void restore(Minecraft mc){if(!captured)return;captured=false;var c=RaichiClient.CONFIG;c.modules.put("log_care",enabled);c.logCareAge=age;c.logCareMinimum=minimum;c.logCareUnit=unit;c.logCareNotify=notify;c.save();}
}
