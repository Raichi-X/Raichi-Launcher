export interface LaunchEnvironment {name:string;value:string}
export interface LaunchHook {enabled:boolean;executable:string;args:string[];timeoutSeconds:number;continueOnFailure:boolean}
export interface RuntimePresetSettings {memoryMb:number;minMemoryMb:number;width:number;height:number;fullscreen:boolean;javaPath:string;jvmArguments:string[];garbageCollector?:import('./java-controls').GarbageCollector}
export interface RuntimePreset {id:string;name:string;settings:RuntimePresetSettings}
export interface RuntimePresetLibrary {revision:number;defaultId:string;presets:RuntimePreset[]}
