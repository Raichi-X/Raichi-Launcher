import {useState} from 'react';
import {versionArtworkFor} from '../shared/version-art';
import type {MinecraftVersion} from '../shared/contracts';

export function VersionArtworkImage({version,type,className='',alt}:{version:string;type?:MinecraftVersion['type'];className?:string;alt:string}){
  const artwork=versionArtworkFor(version,type),[failed,setFailed]=useState<string[]>([]);
  const source=[artwork.image,'/art/version-art-fallback.svg'].find((value):value is string=>!!value&&!failed.includes(value));
  if(!source)return <span className={`version-art-fallback ${className}`} data-art={artwork.key} aria-label={alt||'Minecraft artwork unavailable'} role="img"/>;
  // Covers are layout-critical and already bundled. Eager loading avoids blank
  // absolute/lazy covers during page transitions and offscreen native captures.
  return <img key={source} className={className} data-art={artwork.key} src={source} alt={alt} loading="eager" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(previous=>[...previous,source])}/>;
}
