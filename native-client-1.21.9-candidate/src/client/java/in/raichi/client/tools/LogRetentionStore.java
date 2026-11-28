package in.raichi.client.tools;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.*;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.*;

/** Only closed dated gzip archives in one game's immediate logs folder. Never edits file bytes. */
public final class LogRetentionStore {
    private static final LinkOption[] NO_LINKS={LinkOption.NOFOLLOW_LINKS};
    public record Entry(String name,long bytes,long modified,String key,String nativeId){ }
    public record Review(String token,List<Entry> entries,int archives,int skipped,long reviewedAt,LogRetentionPolicy.Settings settings,String status){public Review{entries=List.copyOf(entries);}}
    public record Recovery(List<Entry> entries,int skipped,String status,Set<String> removable){public Recovery{entries=List.copyOf(entries);removable=Set.copyOf(removable);}}
    public record Outcome(int moved,int preserved,long bytes,String status){ }
    public record RemovalReview(String ticket,String name,long bytes,long expires){ }
    public record RemovalOutcome(boolean removed,long bytes,long allocatedBytes,String status){ }
    private record Receipt(byte[] text,LogArchiveIdentity.Identity file,LogArchiveIdentity.Identity archive){ }
    private record PendingRemoval(RemovalReview review,Entry entry,Receipt receipt,Folder logs,Folder recovery){ }
    private record Folder(Path path,Object key){ }
    private final Path game;private Folder gameRoot;private Review active;private Recovery recovery;private volatile boolean closed;
    private final Map<String,PendingRemoval> removals=new HashMap<>();
    public LogRetentionStore(Path game){this.game=game.toAbsolutePath().normalize();}
    public static boolean mutationsSupported(){return LogArchiveIdentity.supported();}
    private Folder folder(Path path)throws IOException{
        var a=Files.readAttributes(path,BasicFileAttributes.class,NO_LINKS);
        if(!a.isDirectory()||a.isSymbolicLink()||!path.equals(path.toRealPath()))throw new IOException("Linked or redirected log folders are preserved.");
        return new Folder(path,LogArchiveIdentity.read(path,true).id());
    }
    private void unchanged(Folder folder)throws IOException{var now=folder(folder.path);if(!folder.key.equals(now.key))throw new IOException("The log folder changed. Review it again.");}
    private Folder logs()throws IOException{
        if(closed)throw new IOException("Log care is closing.");
        Path root=game.toRealPath();var rootInfo=folder(root);if(gameRoot==null)gameRoot=rootInfo;
        if(!gameRoot.path.equals(rootInfo.path)||!gameRoot.key.equals(rootInfo.key)||!game.toRealPath().equals(rootInfo.path))throw new IOException("The game folder changed. Restart before reviewing archives.");return folder(root.resolve("logs"));
    }
    private Folder recovery(Folder logs,boolean create)throws IOException{
        unchanged(logs);Path path=logs.path.resolve("raichi-recovery");if(create&&!Files.exists(path,NO_LINKS))Files.createDirectory(path);var result=folder(path);if(!result.path.getParent().equals(logs.path))throw new IOException("Recovery must stay inside this game's logs folder.");return result;
    }
    private Entry inspect(Path file,String name)throws IOException{
        var a=Files.readAttributes(file,BasicFileAttributes.class,NO_LINKS);
        if(!a.isRegularFile()||a.isSymbolicLink()||a.size()<18||a.size()>LogRetentionPolicy.MAX_FILE_BYTES||!file.equals(file.toRealPath()))throw new IOException("Only regular, bounded archived logs are eligible.");
        var nativeId=LogArchiveIdentity.read(file);if(nativeId.links()!=1)throw new IOException("Hard-linked archives are preserved.");
        // Do not decompress/read private log contents. Two header bytes identify a gzip archive.
        try(var channel=FileChannel.open(file,StandardOpenOption.READ,LinkOption.NOFOLLOW_LINKS)){var header=ByteBuffer.allocate(2);if(channel.read(header)!=2||header.get(0)!=(byte)0x1f||header.get(1)!=(byte)0x8b)throw new IOException("This file is not a gzip log archive.");}
        return new Entry(name,a.size(),a.lastModifiedTime().toMillis(),String.valueOf(a.fileKey()),nativeId.id());
    }
    private static boolean same(Entry a,Entry b){return a.name.equals(b.name)&&a.bytes==b.bytes&&a.modified==b.modified&&a.key.equals(b.key)&&a.nativeId.equals(b.nativeId);}
    public synchronized Review review(LogRetentionPolicy.Settings settings,long now)throws IOException{
        active=null;var rows=new ArrayList<Entry>();int skipped=0,count=0;Folder logs;
        if(!mutationsSupported())return active=new Review(UUID.randomUUID().toString(),List.of(),0,0,now,settings,"Read-only: verified Windows archive identity is unavailable.");
        try{logs=logs();}catch(NoSuchFileException absent){return active=new Review(UUID.randomUUID().toString(),List.of(),0,0,now,settings,"No logs folder or archived logs in this game yet.");}
        try(var stream=Files.newDirectoryStream(logs.path)){for(Path file:stream){if(++count>LogRetentionPolicy.SCAN_LIMIT)throw new IOException("More than 4,096 log entries. No changes made; reduce this folder manually before reviewing.");String name=file.getFileName().toString();if(!LogRetentionPolicy.archiveName(name))continue;try{rows.add(inspect(file,name));}catch(IOException|RuntimeException error){skipped++;}}}
        unchanged(logs);var eligible=LogRetentionPolicy.eligible(rows.stream().map(e->new LogRetentionPolicy.Archive(e.name,e.bytes,e.modified)).toList(),settings,now);var byName=new HashMap<String,Entry>();rows.forEach(e->byName.put(e.name,e));var selected=eligible.stream().map(a->byName.get(a.name())).toList();
        String status=selected.isEmpty()?(skipped>0?skipped+" linked, unreadable or unsupported archives preserved. No eligible files.":"No closed archives meet your age and minimum-retained settings."):selected.size()+(selected.size()==1?" old archive ready for recovery storage.":" old archives ready for recovery storage.")+" Latest/debug logs stay in place.";
        return active=new Review(UUID.randomUUID().toString(),selected,rows.size(),skipped,now,settings,status);
    }
    public synchronized Outcome archive(String token,LogRetentionPolicy.Settings current,long now)throws IOException{
        var review=active;if(review==null||!review.token.equals(token)||!review.settings.equals(current)||now<review.reviewedAt+LogRetentionPolicy.SETTLE_MILLIS||now-review.reviewedAt>LogRetentionPolicy.REVIEW_LIFETIME)throw new IOException("Review archives again and wait two seconds before moving them.");
        active=null;if(review.entries.isEmpty())return new Outcome(0,0,0,"No old archives to move.");
        var logs=logs();var recovery=recovery(logs,true);int existing=0;
        int scanned=0;try(var stream=Files.newDirectoryStream(recovery.path)){for(var file:stream){if(++scanned>LogRetentionPolicy.SCAN_LIMIT)throw new IOException("Recovery has too many entries to inspect safely.");if(!receiptName(file.getFileName().toString())&&++existing>LogRetentionPolicy.RECOVERY_LIMIT-review.entries.size())throw new IOException("Recovery storage is full. Restore or manage existing recovery files before moving more archives.");}}
        int moved=0,preserved=0;long bytes=0;
        // Re-select on the current folder so newly removed archives cannot violate minimum retention.
        var fresh=review(current,now);Set<String> eligible=new HashSet<>();fresh.entries.forEach(e->eligible.add(e.name));active=null;
        for(var entry:review.entries){if(closed||!eligible.contains(entry.name)){preserved++;continue;}Path from=logs.path.resolve(entry.name),to=recovery.path.resolve(UUID.randomUUID().toString().replace("-","")+"--"+entry.name);
            try{move(logs,recovery,from,to,entry);moved++;bytes+=entry.bytes;try{writeReceipt(recovery,to);}catch(IOException|RuntimeException ignored){/* A missing/partial ownership receipt disables permanent removal, never restoration. */}}catch(IOException|RuntimeException error){preserved++;}
        }
        this.recovery=null;return new Outcome(moved,preserved,bytes,moved+(moved==1?" archive moved to game-local recovery · ":" archives moved to game-local recovery · ")+preserved+" preserved. No bytes deleted; restore from Recovery.");
    }
    private void move(Folder source,Folder destination,Path from,Path to,Entry expected)throws IOException{
        unchanged(source);unchanged(destination);
        // Whole-file shared lock blocks concurrent writes on Windows while allowing the no-replace rename.
        try(var channel=FileChannel.open(from,StandardOpenOption.READ,LinkOption.NOFOLLOW_LINKS);var lock=channel.tryLock(0,Long.MAX_VALUE,true)){
            if(lock==null)throw new IOException("This archived log is still in use.");
            var current=inspect(from,expected.name);if(!same(expected,current))throw new IOException("This archive changed. Review it again.");
            unchanged(source);unchanged(destination);if(Files.exists(to,NO_LINKS))throw new IOException("An archive with that name already exists. Your recovery copy and current file were kept.");
            LogArchiveIdentity.moveNew(from,to);
        }
    }
    public synchronized Recovery recovery()throws IOException{
        removals.clear();var rows=new ArrayList<Entry>();var removable=new HashSet<String>();int skipped=0,count=0,archives=0;Folder logs=logs(),recovery;
        try{recovery=recovery(logs,false);}catch(NoSuchFileException absent){return this.recovery=new Recovery(List.of(),0,"No recovered archives yet. Archival is reversible; removal always needs a separate confirmation.",Set.of());}
        try(var stream=Files.newDirectoryStream(recovery.path)){for(var file:stream){if(++count>LogRetentionPolicy.SCAN_LIMIT)throw new IOException("Recovery has more than 4,096 entries; manage unknown files manually.");String name=file.getFileName().toString();if(receiptName(name))continue;if(++archives>LogRetentionPolicy.RECOVERY_LIMIT)throw new IOException("Recovery contains more than 1,024 archives; restore or manage files manually.");if(!recoveryName(name)){skipped++;continue;}try{var entry=inspect(file,name);rows.add(entry);try{readReceipt(recovery,file,entry);removable.add(name);}catch(IOException|RuntimeException ignored){/* Legacy or unowned entries are restore-only. */}}catch(IOException|RuntimeException error){skipped++;}}}
        unchanged(logs);unchanged(recovery);rows.sort(Comparator.comparing(Entry::name));return this.recovery=new Recovery(rows,skipped,rows.size()+(rows.size()==1?" archive available. Select it to restore or review permanent removal.":" archives available. Select one to restore or review permanent removal."),removable);
    }
    public static boolean recoveryName(String name){return name!=null&&name.matches("[a-f0-9]{32}--.+")&&LogRetentionPolicy.archiveName(name.substring(34));}
    public synchronized Outcome restore(String name)throws IOException{
        if(recovery==null||!recoveryName(name))throw new IOException("Review Recovery before restoring an archive.");var expected=recovery.entries.stream().filter(e->e.name.equals(name)).findFirst().orElseThrow(()->new IOException("Review Recovery again; this entry is no longer available."));
        var logs=logs();var folder=recovery(logs,false);String original=name.substring(34);Path from=folder.path.resolve(name),to=logs.path.resolve(original);Receipt receipt=null;try{receipt=readReceipt(folder,from,expected);}catch(IOException|RuntimeException ignored){}move(folder,logs,from,to,expected);if(receipt!=null)cleanReceipt(folder,name,receipt);active=null;recovery=null;removals.clear();return new Outcome(1,0,expected.bytes,"Restored "+original+". Existing archives were preserved.");
    }
    private static boolean receiptName(String name){return name.matches("\\.raichi-log-[a-f0-9]{32}\\.receipt");}
    private static Path receiptPath(Folder folder,String archive){return folder.path.resolve(".raichi-log-"+archive.substring(0,32)+".receipt");}
    private void writeReceipt(Folder folder,Path archive)throws IOException{
        unchanged(folder);var identity=LogArchiveIdentity.read(archive);if(identity.links()!=1)throw new IOException("Linked archives are restore-only.");String name=archive.getFileName().toString();
        byte[] text=("RAICHI_LOG_CARE_V1\n"+name+"\n"+identity.id()+"\n"+identity.bytes()+"\n"+identity.writeTicks()+"\n").getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        try(var out=FileChannel.open(receiptPath(folder,name),StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS)){var buffer=ByteBuffer.wrap(text);while(buffer.hasRemaining())out.write(buffer);out.force(true);}unchanged(folder);
    }
    private Receipt readReceipt(Folder folder,Path archive,Entry entry)throws IOException{
        unchanged(folder);Path file=receiptPath(folder,entry.name);var before=LogArchiveIdentity.read(file);if(before.links()!=1||before.bytes()<1||before.bytes()>512)throw new IOException("This archive has no verified ownership receipt. It can still be restored.");
        byte[] text=new byte[(int)before.bytes()+1];int count=0;try(var input=FileChannel.open(file,StandardOpenOption.READ,LinkOption.NOFOLLOW_LINKS)){var buffer=ByteBuffer.wrap(text);while(buffer.hasRemaining()){int read=input.read(buffer);if(read<=0)break;count+=read;}}
        if(count!=before.bytes()||!LogArchiveIdentity.same(before,LogArchiveIdentity.read(file)))throw new IOException("The recovery receipt changed. Refresh Recovery.");
        var identity=LogArchiveIdentity.read(archive);String expected="RAICHI_LOG_CARE_V1\n"+entry.name+"\n"+identity.id()+"\n"+identity.bytes()+"\n"+identity.writeTicks()+"\n";byte[] exact=expected.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        if(!entry.nativeId.equals(identity.id())||entry.bytes!=identity.bytes()||identity.links()!=1||!Arrays.equals(exact,Arrays.copyOf(text,count)))throw new IOException("This recovery archive changed or is unowned. It can only be restored after review.");
        return new Receipt(exact,before,identity);
    }
    private void cleanReceipt(Folder folder,String name,Receipt receipt){try{LogArchiveIdentity.deleteExact(receiptPath(folder,name),receipt.file,receipt.text,()->unchanged(folder));}catch(IOException|RuntimeException ignored){/* Only exact owned metadata is eligible; unknown or replaced receipts stay in place. */}}
    public synchronized RemovalReview reviewRemoval(String name,long now)throws IOException{
        if(closed||recovery==null||!recoveryName(name)||!recovery.removable.contains(name))throw new IOException("Review a verified Raichi-owned recovery archive before removing it.");
        removals.entrySet().removeIf(e->e.getValue().review.expires<now);if(removals.size()>=8)throw new IOException("Close another removal confirmation first.");
        var entry=recovery.entries.stream().filter(e->e.name.equals(name)).findFirst().orElseThrow(()->new IOException("Refresh Recovery before removing this archive."));var logs=logs();var folder=recovery(logs,false);Path file=folder.path.resolve(name);
        if(!same(entry,inspect(file,name)))throw new IOException("This recovery archive changed. Review it again.");var receipt=readReceipt(folder,file,entry);var reviewed=new RemovalReview(UUID.randomUUID().toString(),name.substring(34),entry.bytes,now+120_000);
        removals.put(reviewed.ticket,new PendingRemoval(reviewed,entry,receipt,logs,folder));return reviewed;
    }
    public synchronized RemovalOutcome removeRecovery(String ticket,boolean confirmed,long now)throws IOException{
        var pending=removals.remove(ticket);if(pending==null)throw new IOException("This removal confirmation expired. Review the selected archive again.");
        if(!confirmed)return new RemovalOutcome(false,0,0,"Removal canceled. Your recovery archive was kept.");
        if(closed||now>pending.review.expires||now<pending.review.expires-120_000)throw new IOException("This removal confirmation expired. Review the selected archive again.");
        unchanged(pending.logs);unchanged(pending.recovery);Path file=pending.recovery.path.resolve(pending.entry.name);
        long allocated=LogArchiveIdentity.deleteExact(file,pending.receipt.archive,new byte[]{(byte)0x1f,(byte)0x8b},()->{if(closed)throw new IOException("Log care is closing.");unchanged(pending.logs);unchanged(pending.recovery);var current=readReceipt(pending.recovery,file,pending.entry);if(!LogArchiveIdentity.same(current.file,pending.receipt.file))throw new IOException("The recovery receipt changed. Nothing was removed.");});
        cleanReceipt(pending.recovery,pending.entry.name,pending.receipt);active=null;recovery=null;removals.clear();
        return removalCompletion(file,pending.receipt.archive,pending.review,allocated);
    }
    /** Read-only completion classification. Never retry a delete against a possibly recreated pathname. */
    static RemovalOutcome removalCompletion(Path file,LogArchiveIdentity.Identity expected,RemovalReview reviewed,long allocated){
        String pending="Windows accepted the removal request. Refresh Recovery to check completion. Any new file at that name is kept.";
        try{
            Files.readAttributes(file,BasicFileAttributes.class,NO_LINKS);
            var current=LogArchiveIdentity.read(file);if(!current.id().equals(expected.id()))return new RemovalOutcome(true,reviewed.bytes,allocated,"The reviewed archive was removed · "+reviewed.bytes+" bytes. A new file at its old name was kept.");
            return new RemovalOutcome(false,0,0,pending);
        }catch(NoSuchFileException removed){return new RemovalOutcome(true,reviewed.bytes,allocated,"Permanently removed "+reviewed.name+" · "+reviewed.bytes+" bytes. This archive can no longer be restored.");}
        catch(IOException|RuntimeException notYetVerifiable){return new RemovalOutcome(false,0,0,pending);}
    }
    public void close(){closed=true;}
}

