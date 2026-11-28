// Lossless, bounded Java NBT reader. Untouched payloads retain their original bytes.
// New strings use Java's modified UTF-8, including NUL and surrogate code units.
export interface Tag { type:number; name?:string; header?:Buffer; raw?:Buffer; children?:Tag[]; items?:Tag[]; itemType?:number }
const MAX_NODES=60_000,MAX_LIST=10_000,MAX_BYTES=4_000_000;
function modifiedUtf8(data:Buffer){let result='';for(let i=0;i<data.length;){const a=data[i++];let value:number;if(a<128)value=a;else if((a&224)===192){if(i>=data.length||(data[i]&192)!==128)throw new Error('Invalid NBT string.');value=((a&31)<<6)|(data[i++]&63);}else if((a&240)===224){if(i+1>=data.length||(data[i]&192)!==128||(data[i+1]&192)!==128)throw new Error('Invalid NBT string.');value=((a&15)<<12)|((data[i++]&63)<<6)|(data[i++]&63);}else throw new Error('Invalid Java NBT string encoding.');result+=String.fromCharCode(value);}return result;}
function stringBytes(text:string){const bytes:number[]=[];for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);if(c!==0&&c<128)bytes.push(c);else if(c<2048)bytes.push(192|(c>>6),128|(c&63));else bytes.push(224|(c>>12),128|((c>>6)&63),128|(c&63));}if(bytes.length>65535)throw new Error('NBT string is too long.');const length=Buffer.alloc(2);length.writeUInt16BE(bytes.length);return Buffer.concat([length,Buffer.from(bytes)]);}
class Reader {
  offset=0;nodes=0;
  constructor(readonly data:Buffer){if(data.length>MAX_BYTES)throw new Error('The server list is too large for this editor. Its file has been preserved.');}
  take(length:number){if(!Number.isSafeInteger(length)||length<0||this.offset+length>this.data.length)throw new Error('Truncated or invalid NBT data.');const result=this.data.subarray(this.offset,this.offset+length);this.offset+=length;return result;}
  byte(){return this.take(1)[0];}
  int(){return this.take(4).readInt32BE();}
  string(){const size=this.take(2).readUInt16BE();return modifiedUtf8(this.take(size));}
  payload(type:number,depth:number):Tag {
    if(++this.nodes>MAX_NODES||depth>32)throw new Error('NBT nesting or node limit exceeded.');
    const start=this.offset;const tag:Tag={type};
    if(type===1)this.take(1);else if(type===2)this.take(2);else if(type===3||type===5)this.take(4);else if(type===4||type===6)this.take(8);
    else if(type===7||type===11||type===12){const count=this.int(),width=type===7?1:type===11?4:8;if(count<0||count>MAX_BYTES/width)throw new Error('Invalid NBT array.');this.take(count*width);}
    else if(type===8)this.string();
    else if(type===9){tag.itemType=this.byte();const count=this.int();if(count<0||count>MAX_LIST||tag.itemType>12||(tag.itemType===0&&count>0))throw new Error('Invalid NBT list.');tag.items=[];for(let i=0;i<count;i++)tag.items.push(this.payload(tag.itemType,depth+1));}
    else if(type===10){tag.children=[];while(this.data[this.offset]!==0){if(this.offset>=this.data.length)throw new Error('Unterminated NBT compound.');tag.children.push(this.named(depth+1));}this.byte();}
    else throw new Error('Unsupported NBT tag type.');
    tag.raw=this.data.subarray(start,this.offset);return tag;
  }
  named(depth:number){const start=this.offset,type=this.byte();if(type===0)throw new Error('Unexpected NBT end tag.');const name=this.string(),header=this.data.subarray(start,this.offset),tag=this.payload(type,depth);return {...tag,name,header};}
}
export function decodeNbt(data:Buffer){const reader=new Reader(data),root=reader.named(0);if(root.type!==10||reader.offset!==data.length)throw new Error('Invalid server-list NBT root or trailing data.');return root;}
function payload(tag:Tag):Buffer {if(tag.raw)return tag.raw;if(tag.type===10)return Buffer.concat([...(tag.children??[]).map(named),Buffer.from([0])]);if(tag.type===9){const length=Buffer.alloc(5);length[0]=tag.itemType??10;length.writeInt32BE(tag.items?.length??0,1);return Buffer.concat([length,...(tag.items??[]).map(payload)]);}throw new Error('New NBT payload is missing.');}
function named(tag:Tag){return Buffer.concat([tag.header??Buffer.concat([Buffer.from([tag.type]),stringBytes(tag.name??'')]),payload(tag)]);}
export function encodeNbt(root:Tag){return named(root);}
export function textTag(name:string,value:string):Tag{return {type:8,name,raw:stringBytes(value)};}
export function stringValue(tag:Tag){if(tag.type!==8||!tag.raw||tag.raw.length<2)throw new Error('Expected a Java NBT string.');const length=tag.raw.readUInt16BE();if(length+2!==tag.raw.length)throw new Error('Invalid Java NBT string length.');return modifiedUtf8(tag.raw.subarray(2));}
export function textValue(compound:Tag,name:string){const child=compound.children?.slice().reverse().find(t=>t.name===name);if(child?.type!==8||!child.raw)return '';const length=child.raw.readUInt16BE();return modifiedUtf8(child.raw.subarray(2,2+length));}
export function serverList(root:Tag){const candidates=root.children?.filter(t=>t.name==='servers')??[];if(candidates.length>1)throw new Error('Ambiguous duplicate server lists. The file has been preserved.');if(!candidates.length){const list:Tag={type:9,name:'servers',itemType:10,items:[]};root.children!.push(list);root.raw=undefined;return list;}const list=candidates[0];if(list.type!==9||(list.itemType!==10&&(list.items?.length??0)>0))throw new Error('The server list has an unsupported structure.');return list;}
export function replaceText(compound:Tag,name:string,value:string){compound.children=(compound.children??[]).filter(t=>t.name!==name);compound.children.push(textTag(name,value));compound.raw=undefined;}
