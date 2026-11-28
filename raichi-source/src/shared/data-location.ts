export interface DataLocationStatus{current:string;bootstrap:string;pending?:{ticket:string;destination:string;files:number;bytes:number};message:string}
export interface DataLocationReview{ticket:string;source:string;destination:string;files:number;bytes:number;excluded:string[]}
