import {execFile} from 'node:child_process';
import path from 'node:path';
import {promisify} from 'node:util';

const run=promisify(execFile);
const decimalHandle=/^[1-9]\d{0,19}$/;
const windowsPowerShell=path.join(process.env.SystemRoot??'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe');
const validPid=(pid:number)=>Number.isSafeInteger(pid)&&pid>0&&pid<=0xffffffff;

type Rectangle={x:number;y:number;width:number;height:number};
type Monitor={id:number;workArea:Rectangle};

export function projectorBounds(displays:readonly Monitor[],gameMonitorId:number):Rectangle|undefined{
  const target=displays.find(display=>display.id!==gameMonitorId)??displays[0];
  if(!target)return;
  const {x,y,width,height}=target.workArea;
  const windowWidth=Math.min(900,width);
  const windowHeight=Math.min(590,height);
  return {x:x+Math.floor((width-windowWidth)/2),y:y+Math.floor((height-windowHeight)/2),width:windowWidth,height:windowHeight};
}

export function chooseMinecraftCapture<T extends {id:string;name:string}>(sources:readonly T[],windowIds:readonly string[]):T|undefined{
  const expected=new Set(windowIds.filter(id=>decimalHandle.test(id)));
  const matches=sources.filter(source=>{
    const handle=/^window:([1-9]\d{0,19}):0$/.exec(source.id)?.[1];
    return Boolean(handle&&expected.has(handle));
  });
  return matches.length===1?matches[0]:undefined;
}

/** Read the main window handle of the game process launched by Raichi. */
export async function minecraftWindowIds(pid:number):Promise<string[]>{
  if(process.platform!=='win32'||!validPid(pid))return [];
  const script=`$p=Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if($p -and $p.ProcessName -in 'java','javaw' -and $p.MainWindowTitle -like 'Minecraft*'){ $handle=$p.MainWindowHandle.ToInt64(); if($handle -gt 0){ [Console]::WriteLine($handle.ToString([Globalization.CultureInfo]::InvariantCulture)) } }`;
  const {stdout}=await run(windowsPowerShell,['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:12000,maxBuffer:4096});
  const windowId=stdout.trim();
  return decimalHandle.test(windowId)?[windowId]:[];
}

/** Get the game window in physical pixels. A failed probe only affects placement. */
export async function minecraftWindowBounds(pid:number):Promise<Rectangle|undefined>{
  if(process.platform!=='win32'||!validPid(pid))return;
  const script=`
    $p=Get-Process -Id ${pid} -ErrorAction SilentlyContinue
    if(!$p -or $p.ProcessName -notin 'java','javaw' -or $p.MainWindowTitle -notlike 'Minecraft*' -or $p.MainWindowHandle -eq 0){exit 0}
    Add-Type -ErrorAction Stop -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class RaichiProjectorWindow {
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")]
    public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr window, out Rect bounds);
}
'@
    [void][RaichiProjectorWindow]::SetThreadDpiAwarenessContext([IntPtr](-4))
    $bounds=New-Object RaichiProjectorWindow+Rect
    if([RaichiProjectorWindow]::GetWindowRect($p.MainWindowHandle,[ref]$bounds)){
      [Console]::WriteLine(('{0},{1},{2},{3}' -f $bounds.Left,$bounds.Top,($bounds.Right-$bounds.Left),($bounds.Bottom-$bounds.Top)))
    }`;
  const {stdout}=await run(windowsPowerShell,['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:10000,maxBuffer:4096});
  if(!/^-?\d+,-?\d+,\d+,\d+$/.test(stdout.trim()))return;
  const [x,y,width,height]=stdout.trim().split(',').map(Number);
  if([x,y,width,height].every(Number.isSafeInteger)&&width>0&&height>0)return {x,y,width,height};
}
