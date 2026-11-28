export const cosmeticDesigns=['NONE','AURORA','EMBER','GLACIER','ECLIPSE'] as const;
export const cosmeticHeads=['NONE','HALO','HORNS','CROWN'] as const;
export interface CosmeticLoadout {design:typeof cosmeticDesigns[number];head:typeof cosmeticHeads[number];enabled:boolean;cape:boolean;replaceCape:boolean;wings:boolean;backpack:boolean;hideWithElytra:boolean;animate:boolean;emotes:boolean;scale:number}
export const defaultCosmetics:CosmeticLoadout={design:'ECLIPSE',head:'NONE',enabled:false,cape:true,replaceCape:false,wings:false,backpack:false,hideWithElytra:true,animate:true,emotes:true,scale:1};
export const collections=[
  {id:'AURORA',name:'Aurora Rift',caption:'Mint light and lilac accents',color:'#8adfc8'},
  {id:'EMBER',name:'Ember Circuit',caption:'Warm coral and a dark finish',color:'#ff927b'},
  {id:'GLACIER',name:'Glacier Shard',caption:'Cool cyan and crystal tones',color:'#8fdff5'},
  {id:'ECLIPSE',name:'Eclipse Orbit',caption:'Graphite with soft purple',color:'#b199ee'},
] as const;
/** The same original 64×32 cape palette as the client resource pack. */
export function cosmeticTexture(design:string){
 const palette:Record<string,[string,string,string]>={AURORA:['#101a30','#59e5cc','#a887ff'],EMBER:['#2b1424','#ff9960','#ff557b'],GLACIER:['#102334','#80d8f6','#d2f0ff'],ECLIPSE:['#181926','#b4bad5','#9380e7']};
 const [base,a,b]=palette[design]??palette.ECLIPSE;const canvas=document.createElement('canvas');canvas.width=64;canvas.height=32;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Texture preview unavailable.');
 for(let y=0;y<32;y++)for(let x=0;x<64;x++){let color=base;for(const left of [1,12])if(x>=left&&x<left+10&&y>=1&&y<17){if(x===left||x===left+9||y===16)color=a;else if((x-left-4)**2+(y-9)**2<10)color=b;else if(y%5===0)color=a;}ctx.fillStyle=color;ctx.fillRect(x,y,1,1);}return canvas.toDataURL('image/png');
}
