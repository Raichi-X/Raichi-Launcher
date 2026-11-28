import{useEffect}from'react';import{useWorkspace,workspaceSnapshot}from'./workspace';import{localePreference,translated}from'../shared/locale';
/** Render-only access for literal UI strings. App and route pages subscribe to the same workspace. */
export const translateUi=(text:string)=>translated(text,localePreference(workspaceSnapshot()?.preferences.uiLocale));
export function useLocaleText(){const{workspace}=useWorkspace(),locale=localePreference(workspace?.preferences.uiLocale);return(text:string)=>translated(text,locale);}
export function useLauncherLocale(){const{workspace}=useWorkspace(),locale=localePreference(workspace?.preferences.uiLocale);useEffect(()=>{document.documentElement.lang=locale;document.documentElement.dir=locale==='ar'?'rtl':'ltr';return()=>{document.documentElement.lang='en';document.documentElement.dir='ltr';};},[locale]);}
