package in.raichi.client.tools;

import com.sun.jna.Platform;
import com.sun.jna.Memory;
import com.sun.jna.platform.win32.*;
import com.sun.jna.platform.win32.WinDef.DWORD;
import com.sun.jna.platform.win32.WinNT.HANDLE;
import com.sun.jna.ptr.IntByReference;
import java.io.IOException;
import java.nio.file.*;
import java.util.HexFormat;

/** Existing Minecraft JNA APIs; unsupported filesystems remain read-only. */
final class LogArchiveIdentity {
    record Identity(String id,int links,long bytes,long writeTicks,long allocatedBytes){ }
    interface BeforeDelete {void validate()throws IOException;}
    private LogArchiveIdentity(){ }
    static boolean supported(){try{return Platform.isWindows()&&Kernel32.INSTANCE!=null;}catch(LinkageError|RuntimeException error){return false;}}
    static Identity read(Path file)throws IOException{return read(file,false);}
    static Identity read(Path file,boolean directory)throws IOException{
        if(!supported())throw new IOException("Log care is read-only on this filesystem: Windows file identity support is unavailable.");
        var kernel=Kernel32.INSTANCE;
        // OPEN_REPARSE_POINT reads the link itself; all sharing flags let a reviewed closed archive be renamed.
        var handle=kernel.CreateFile(file.toString(),0,WinNT.FILE_SHARE_READ|WinNT.FILE_SHARE_WRITE|WinNT.FILE_SHARE_DELETE,null,WinNT.OPEN_EXISTING,WinNT.FILE_FLAG_OPEN_REPARSE_POINT|WinNT.FILE_FLAG_BACKUP_SEMANTICS,null);
        if(handle==null||WinBase.INVALID_HANDLE_VALUE.equals(handle))throw new IOException("This archive is unavailable or in use.");
        try{return read(handle,directory);}finally{kernel.CloseHandle(handle);}
    }
    private static Identity read(HANDLE handle,boolean directory)throws IOException{
        var kernel=Kernel32.INSTANCE;
            // FILE_STANDARD_INFO ends in two one-byte BOOLEANs (not four-byte Win32 BOOLs).
            try(var standard=new Memory(24);var basic=new Memory(40)){
                var tag=new WinBase.FILE_ATTRIBUTE_TAG_INFO();var identity=new WinBase.FILE_ID_INFO();
                if(!kernel.GetFileInformationByHandleEx(handle,WinBase.FileStandardInfo,standard,new DWORD(24))||!kernel.GetFileInformationByHandleEx(handle,WinBase.FileBasicInfo,basic,new DWORD(40))||!kernel.GetFileInformationByHandleEx(handle,WinBase.FileAttributeTagInfo,tag.getPointer(),new DWORD(tag.size()))||!kernel.GetFileInformationByHandleEx(handle,WinBase.FileIdInfo,identity.getPointer(),new DWORD(identity.size())))throw new IOException("This filesystem cannot verify unique log identities; archives are preserved.");
                tag.read();identity.read();
                if((standard.getByte(21)!=0)!=directory||standard.getByte(20)!=0||(tag.FileAttributes&WinNT.FILE_ATTRIBUTE_REPARSE_POINT)!=0)throw new IOException("Linked or changing log entries are preserved.");
                byte[] id=new byte[16];for(int i=0;i<16;i++)id[i]=identity.FileId.Identifier[i].byteValue();
                return new Identity(Long.toUnsignedString(identity.VolumeSerialNumber,16)+":"+HexFormat.of().formatHex(id),standard.getInt(16),standard.getLong(8),basic.getLong(16),standard.getLong(0));
            }
    }
    /** Delete only the verified, exclusively held object; never re-resolve a pathname to delete it. */
    static long deleteExact(Path file,Identity expected,byte[] prefix,BeforeDelete validate)throws IOException{
        if(!supported())throw new IOException("Permanent removal is unavailable on this filesystem.");var kernel=Kernel32.INSTANCE;
        var handle=kernel.CreateFile(file.toString(),WinNT.GENERIC_READ|WinNT.DELETE,0,null,WinNT.OPEN_EXISTING,WinNT.FILE_FLAG_OPEN_REPARSE_POINT,null);
        if(handle==null||WinBase.INVALID_HANDLE_VALUE.equals(handle))throw new IOException("This archive is open or changing. Close other log tools and review it again.");
        try{
            Identity held=read(handle,false);if(!same(expected,held)||held.links()!=1)throw new IOException("This recovery archive changed. Review it again before removing it.");
            if(prefix.length<1||prefix.length>1024)throw new IOException("The owned recovery receipt is invalid.");byte[] actual=new byte[prefix.length];var count=new IntByReference();
            if(!kernel.ReadFile(handle,actual,actual.length,count,null)||count.getValue()!=actual.length||!java.util.Arrays.equals(prefix,actual))throw new IOException("This archive's reviewed content changed. It was kept.");
            validate.validate();if(!same(held,read(handle,false)))throw new IOException("This archive changed during confirmation. It was kept.");
            // FILE_DISPOSITION_INFO is a single BOOLEAN byte, not a four-byte BOOL.
            try(var disposition=new Memory(1)){disposition.setByte(0,(byte)1);if(!kernel.SetFileInformationByHandle(handle,WinBase.FileDispositionInfo,disposition,new DWORD(1)))throw new IOException("Windows could not remove this archive safely. Its recovery copy was kept.");}
            return held.allocatedBytes();
        }finally{kernel.CloseHandle(handle);}
    }
    static boolean same(Identity a,Identity b){return a.id.equals(b.id)&&a.links==b.links&&a.bytes==b.bytes&&a.writeTicks==b.writeTicks;}
    static void moveNew(Path from,Path to)throws IOException{
        // MoveFile never replaces a destination and never falls back to cross-volume copy/delete.
        if(!supported()||!Kernel32.INSTANCE.MoveFile(from.toString(),to.toString()))throw new IOException("The archive could not move safely. Existing files were preserved; close other log tools and review again.");
    }
}
