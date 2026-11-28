export interface CustomComponent {id:string;name:string;minecraft:string;loader:string;jars:number;bytes:number;mainClass?:string;enabled:boolean}
export interface CustomComponentReview {ticket:string;name:string;minecraft:string;loader:string;mainClass?:string;jars:{path:string;bytes:number;sha256:string}[];gameArguments:string[]}
