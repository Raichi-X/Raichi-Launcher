export type LoginStartupMode='off'|'open'|'minimized';
export interface LauncherLifecyclePreferences {showTrayIcon:boolean;closeToTray:boolean;minimizeToTray:boolean;loginStartup:LoginStartupMode}
export const defaultLauncherLifecycle:LauncherLifecyclePreferences={showTrayIcon:false,closeToTray:false,minimizeToTray:false,loginStartup:'off'};
export function launcherLifecyclePreferences(value:unknown):LauncherLifecyclePreferences{const row=value&&typeof value==='object'?value as Record<string,unknown>:{};const showTrayIcon=row.showTrayIcon===true;return{showTrayIcon,closeToTray:showTrayIcon&&row.closeToTray===true,minimizeToTray:showTrayIcon&&row.minimizeToTray===true,loginStartup:typeof row.loginStartup==='string'&&['off','open','minimized'].includes(row.loginStartup)?row.loginStartup as LoginStartupMode:'off'};}
export interface LoginStartupStatus {available:boolean;mode:LoginStartupMode;registered:boolean;enabled:boolean;registeredMode?:Exclude<LoginStartupMode,'off'>;message:string}
export interface LauncherLifecycleStatus {trayAvailable:boolean;trayActive:boolean;trayMessage:string;login:LoginStartupStatus}
