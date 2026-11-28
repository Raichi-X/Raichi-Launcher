// Original Raichi broker. Compiled in the explicitly selected, optional Windows
// PowerShell helper; no global policy change, external module or admin rights.
export const windowsWrapperBroker=String.raw`$ErrorActionPreference='Stop'
$source=@'
using System;
using System.Text;
using System.Linq;
using System.IO;
using System.Threading;
using System.Collections.Generic;
using System.ComponentModel;
using System.Management;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
public static class RaichiGameWrapperBroker {
 [StructLayout(LayoutKind.Sequential)] struct SA { public int Length; public IntPtr Descriptor; public int Inherit; }
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct SI { public int cb; public string reserved,desktop,title; public int x,y,w,h,cx,cy,fill,flags; public short show,reserved2; public IntPtr reservedPtr,input,output,error; }
 [StructLayout(LayoutKind.Sequential)] struct SX { public SI start; public IntPtr attributes; }
 [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr process,thread; public uint pid,tid; }
 [StructLayout(LayoutKind.Sequential)] struct BasicLimits { public long processTime,jobTime; public uint flags; public UIntPtr min,max; public uint active; public UIntPtr affinity; public uint priority,scheduling; }
 [StructLayout(LayoutKind.Sequential)] struct IO { public ulong readOps,writeOps,otherOps,readBytes,writeBytes,otherBytes; }
 [StructLayout(LayoutKind.Sequential)] struct Limits { public BasicLimits basic; public IO io; public UIntPtr processMemory,jobMemory,peakProcess,peakJob; }
 [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr attributes,string name);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,int kind,ref Limits value,int length);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job,int kind,IntPtr value,int length,IntPtr returned);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateJobObject(IntPtr job,uint code);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcess(string file,StringBuilder command,IntPtr processAttributes,IntPtr threadAttributes,bool inherit,uint flags,IntPtr environment,string directory,ref SX startup,out PI info);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
 [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
 [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int kind);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool DuplicateHandle(IntPtr source,IntPtr handle,IntPtr target,out IntPtr copy,uint access,bool inherit,uint options);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateFile(string file,uint access,uint share,ref SA attributes,uint disposition,uint flags,IntPtr template);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,int flags,ref IntPtr size);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr kind,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
 [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
 [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool QueryFullProcessImageName(IntPtr process,int flags,StringBuilder file,ref int size);
 [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
 [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr handle,out uint code);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
 [DllImport("shell32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CommandLineToArgvW(string command,out int count);
 [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr pointer);
 static readonly object gate=new object(); static IntPtr job; static int canceled; static string token;
 static void Emit(string json){Console.Out.WriteLine("\nRAICHI_WRAPPER_EVENT "+token+" "+json);Console.Out.Flush();}
 static void Cancel(){Interlocked.Exchange(ref canceled,1);lock(gate){if(job!=IntPtr.Zero)TerminateJobObject(job,0xC000013A);}}
 static string Quote(string value){if(value.Length>0&&!value.Any(c=>Char.IsWhiteSpace(c)||c=='"'))return value;var b=new StringBuilder("\"");int slashes=0;foreach(char c in value){if(c=='\\'){slashes++;continue;}if(c=='"'){b.Append('\\',slashes*2+1);b.Append('"');}else{b.Append('\\',slashes);b.Append(c);}slashes=0;}b.Append('\\',slashes*2);return b.Append('"').ToString();}
 static uint[] Processes(){IntPtr memory=Marshal.AllocHGlobal(8+IntPtr.Size*64);try{if(!QueryInformationJobObject(job,3,memory,8+IntPtr.Size*64,IntPtr.Zero))throw new Win32Exception();int count=Marshal.ReadInt32(memory,4);if(count<0||count>32)throw new Exception("process_limit");var result=new uint[count];for(int n=0;n<count;n++)result[n]=checked((uint)Marshal.ReadIntPtr(memory,8+n*IntPtr.Size).ToInt64());return result;}finally{Marshal.FreeHGlobal(memory);}}
 static bool ExactArguments(uint pid,string java,string[] args){
  var options=new EnumerationOptions { ReturnImmediately=false,Timeout=TimeSpan.FromSeconds(2) };
  using(var search=new ManagementObjectSearcher("root\\CIMV2","SELECT CommandLine FROM Win32_Process WHERE ProcessId="+pid,options))using(var rows=search.Get())foreach(ManagementObject row in rows)using(row){
   string command=row["CommandLine"] as string;if(String.IsNullOrEmpty(command))return false;int count;IntPtr parsed=CommandLineToArgvW(command,out count);if(parsed==IntPtr.Zero)return false;
   try{if(count!=args.Length+1)return false;if(!String.Equals(Path.GetFullPath(Marshal.PtrToStringUni(Marshal.ReadIntPtr(parsed))),Path.GetFullPath(java),StringComparison.OrdinalIgnoreCase))return false;for(int n=0;n<args.Length;n++)if(Marshal.PtrToStringUni(Marshal.ReadIntPtr(parsed,(n+1)*IntPtr.Size))!=args[n])return false;return true;}finally{LocalFree(parsed);}
  }return false;
 }
 public static int Run(string executable,string[] prefix,string java,string[] args,string directory,Dictionary<string,string> environment,string controlToken,int timeout,string argumentFile,string argumentSha256,long argumentBytes){
  token=controlToken;IntPtr attributes=IntPtr.Zero,handles=IntPtr.Zero,env=IntPtr.Zero,game=IntPtr.Zero,input=IntPtr.Zero,output=IntPtr.Zero,error=IntPtr.Zero;PI wrapper=new PI();bool resumed=false;int result=2;FileStream arguments=null;
  try{
   if(!String.IsNullOrEmpty(argumentFile))try{arguments=new FileStream(argumentFile,FileMode.Open,FileAccess.Read,FileShare.Read);if(arguments.Length!=argumentBytes||argumentBytes<1||argumentBytes>4000000)throw new Exception();using(var sha=SHA256.Create()){string actual=BitConverter.ToString(sha.ComputeHash(arguments)).Replace("-","");if(!String.Equals(actual,argumentSha256,StringComparison.OrdinalIgnoreCase))throw new Exception();}}catch{throw new Exception("argument_file_changed");}
   job=CreateJobObject(IntPtr.Zero,null);if(job==IntPtr.Zero)throw new Win32Exception();var limits=new Limits();limits.basic.flags=0x2000|8;limits.basic.active=32;if(!SetInformationJobObject(job,9,ref limits,Marshal.SizeOf(typeof(Limits))))throw new Win32Exception();
   var sa=new SA {Length=Marshal.SizeOf(typeof(SA)),Inherit=1};input=CreateFile("NUL",0x80000000,3,ref sa,3,0,IntPtr.Zero);if(input==new IntPtr(-1))throw new Win32Exception();
   if(!DuplicateHandle(GetCurrentProcess(),GetStdHandle(-11),GetCurrentProcess(),out output,0,true,2)||!DuplicateHandle(GetCurrentProcess(),GetStdHandle(-12),GetCurrentProcess(),out error,0,true,2))throw new Win32Exception();
   IntPtr attributeSize=IntPtr.Zero;InitializeProcThreadAttributeList(IntPtr.Zero,1,0,ref attributeSize);attributes=Marshal.AllocHGlobal(attributeSize);if(!InitializeProcThreadAttributeList(attributes,1,0,ref attributeSize))throw new Win32Exception();
   handles=Marshal.AllocHGlobal(IntPtr.Size*3);Marshal.WriteIntPtr(handles,0,input);Marshal.WriteIntPtr(handles,IntPtr.Size,output);Marshal.WriteIntPtr(handles,IntPtr.Size*2,error);if(!UpdateProcThreadAttribute(attributes,0,new IntPtr(0x20002),handles,new IntPtr(IntPtr.Size*3),IntPtr.Zero,IntPtr.Zero))throw new Win32Exception();
   var startup=new SX();startup.start.cb=Marshal.SizeOf(typeof(SX));startup.start.flags=0x100;startup.start.input=input;startup.start.output=output;startup.start.error=error;startup.attributes=attributes;
   var all=new List<string>();all.Add(executable);all.AddRange(prefix);all.Add(java);all.AddRange(args);string command=String.Join(" ",all.Select(Quote));if(command.Length>30000)throw new Exception("command_limit");
   string block=String.Join("\0",environment.OrderBy(pair=>pair.Key,StringComparer.OrdinalIgnoreCase).Select(pair=>pair.Key+"="+pair.Value))+"\0\0";env=Marshal.StringToHGlobalUni(block);
   if(!CreateProcess(executable,new StringBuilder(command),IntPtr.Zero,IntPtr.Zero,true,4|0x400|0x80000,env,directory,ref startup,out wrapper))throw new Win32Exception();
   if(!AssignProcessToJobObject(job,wrapper.process))throw new Win32Exception();if(ResumeThread(wrapper.thread)==0xFFFFFFFF)throw new Win32Exception();resumed=true;
   var listener=new Thread(()=>{string line;while((line=Console.In.ReadLine())!=null){if(line=="cancel:"+token){Cancel();return;}}});listener.IsBackground=true;listener.Start();
   var started=DateTime.UtcNow;uint gamePid=0;var seen=new HashSet<uint>();
   while(game==IntPtr.Zero&&Interlocked.CompareExchange(ref canceled,0,0)==0){
    uint[] candidates=Processes();foreach(uint pid in candidates){seen.Add(pid);IntPtr handle=OpenProcess(0x00100000|0x1000,false,pid);if(handle==IntPtr.Zero)continue;bool keep=false;try{var name=new StringBuilder(32768);int size=name.Capacity;if(!QueryFullProcessImageName(handle,0,name,ref size)||!String.Equals(Path.GetFullPath(name.ToString()),Path.GetFullPath(java),StringComparison.OrdinalIgnoreCase)||!ExactArguments(pid,java,args))continue;if(game!=IntPtr.Zero)throw new Exception("multiple_java");game=handle;gamePid=pid;keep=true;}finally{if(!keep)CloseHandle(handle);}}
    if(game!=IntPtr.Zero)break;if(candidates.Length==0)throw new Exception("java_not_started");if((DateTime.UtcNow-started).TotalSeconds>timeout)throw new Exception("startup_timeout");Thread.Sleep(100);
   }
   if(game!=IntPtr.Zero){if(WaitForSingleObject(game,0)!=0x102)throw new Exception("java_exited_before_tracking");Emit("{\"event\":\"ready\",\"pid\":"+gamePid+"}");var lastCheck=DateTime.UtcNow;while(WaitForSingleObject(game,100)==0x102){if((DateTime.UtcNow-lastCheck).TotalMilliseconds<500)continue;lastCheck=DateTime.UtcNow;foreach(uint pid in Processes()){if(pid==gamePid||!seen.Add(pid))continue;IntPtr handle=OpenProcess(0x1000,false,pid);if(handle==IntPtr.Zero)continue;try{var name=new StringBuilder(32768);int size=name.Capacity;if(QueryFullProcessImageName(handle,0,name,ref size)&&String.Equals(Path.GetFullPath(name.ToString()),Path.GetFullPath(java),StringComparison.OrdinalIgnoreCase)&&ExactArguments(pid,java,args))throw new Exception("multiple_java");}finally{CloseHandle(handle);}}}uint code;if(!GetExitCodeProcess(game,out code))throw new Win32Exception();result=unchecked((int)code);}
   else result=unchecked((int)0xC000013A);
  }catch(Exception exception){string code=exception is Win32Exception?"windows_job_unavailable":exception.Message;if(code!="java_not_started"&&code!="startup_timeout"&&code!="multiple_java"&&code!="process_limit"&&code!="command_limit"&&code!="windows_job_unavailable"&&code!="java_exited_before_tracking"&&code!="argument_file_changed")code="wrapper_failed";Emit("{\"event\":\"error\",\"code\":\""+code+"\"}");}
  finally{
   if(wrapper.process!=IntPtr.Zero&&!resumed)TerminateProcess(wrapper.process,2);
   if(job!=IntPtr.Zero){lock(gate){TerminateJobObject(job,0xC000013A);}while(true){try{if(Processes().Length==0)break;}catch{break;}Thread.Sleep(50);}lock(gate){CloseHandle(job);job=IntPtr.Zero;}}
   if(game!=IntPtr.Zero)CloseHandle(game);if(wrapper.thread!=IntPtr.Zero)CloseHandle(wrapper.thread);if(wrapper.process!=IntPtr.Zero)CloseHandle(wrapper.process);foreach(IntPtr handle in new[]{input,output,error})if(handle!=IntPtr.Zero&&handle!=new IntPtr(-1))CloseHandle(handle);
   if(arguments!=null)arguments.Dispose();if(attributes!=IntPtr.Zero){DeleteProcThreadAttributeList(attributes);Marshal.FreeHGlobal(attributes);}if(handles!=IntPtr.Zero)Marshal.FreeHGlobal(handles);if(env!=IntPtr.Zero)Marshal.FreeHGlobal(env);
  }return result;
 }
}
'@
try {
 Add-Type -TypeDefinition $source -ReferencedAssemblies 'System.Management','System.Core'
 $request=[Console]::In.ReadLine()|ConvertFrom-Json
 $environment=New-Object 'System.Collections.Generic.Dictionary[string,string]' ([StringComparer]::OrdinalIgnoreCase)
 foreach($property in $request.environment.PSObject.Properties){$environment.Add($property.Name,[string]$property.Value)}
 $code=[RaichiGameWrapperBroker]::Run([string]$request.executable,[string[]]$request.prefix,[string]$request.java,[string[]]$request.args,[string]$request.directory,$environment,[string]$request.token,[int]$request.timeout,[string]$request.argumentFile,[string]$request.argumentSha256,[long]$request.argumentBytes)
 exit $code
} catch { [Console]::Error.WriteLine('The local Windows process broker could not initialize.');exit 2 }
`;
