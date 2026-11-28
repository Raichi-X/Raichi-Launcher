export type GarbageCollector='automatic'|'serial'|'parallel'|'g1'|'cms'|'zgc'|'shenandoah';
export const garbageCollectors:{id:GarbageCollector;name:string;description:string}[]=[
 {id:'automatic',name:'Automatic',description:'Keep the selected Java runtime’s defaults.'},
 {id:'serial',name:'Serial',description:'A single collection thread; an advanced choice for small heaps.'},
 {id:'parallel',name:'Parallel',description:'Multiple collection threads, focused on throughput.'},
 {id:'g1',name:'G1',description:'Balances throughput and collection pauses.'},
 {id:'cms',name:'CMS · legacy Java',description:'Legacy concurrent collector; unavailable in Java14 and later.'},
 {id:'zgc',name:'ZGC',description:'Modern concurrent collector; checked against this exact runtime.'},
 {id:'shenandoah',name:'Shenandoah',description:'Optional concurrent collector supplied by some Java distributions.'},
];
export interface GarbageCollectorSupport {java?:{path:string;major:number;version:string};requiredJava:number;message:string;collectors:{id:GarbageCollector;available:boolean;reason:string}[]}
export interface ProcessWrapper {enabled:boolean;executable:string;args:string[];timeoutSeconds:number}
