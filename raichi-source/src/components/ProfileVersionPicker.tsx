import {useState} from 'react';
import {Blocks,Check,RefreshCw,Star} from 'lucide-react';
import {Button,Empty,SearchField,Spinner} from './ui';
import type {MinecraftVersion,VersionCatalog} from '../shared/contracts';

const categories=[
  ['all','All versions'],
  ['release','Releases'],
  ['snapshot','Snapshots'],
  ['legacy','Legacy releases'],
  ['old_beta','Old beta'],
  ['old_alpha','Old alpha']
];
const pageSize=60;

function matches(version:MinecraftVersion,category:string,query:string){
  const legacy=/^1\.(\d+)(?:\.|$)/.exec(version.id);
  const legacyRelease=version.type==='release'&&legacy!==null&&Number(legacy[1])<14;
  return (category==='all'||version.type===category||category==='legacy'&&legacyRelease)&&
    version.id.toLowerCase().includes(query.trim().toLowerCase());
}

interface Props {
  catalog?:VersionCatalog;
  loading:boolean;
  error:string;
  category:string;
  query:string;
  selected:string;
  onCategory:(value:string)=>void;
  onQuery:(value:string)=>void;
  onSelect:(value:string)=>void;
  onRefresh:()=>void;
}

export function ProfileVersionPicker({catalog,loading,error,category,query,selected,onCategory,onQuery,onSelect,onRefresh}:Props){
  const [limit,setLimit]=useState(pageSize);
  const versions=catalog?.versions.filter(version=>matches(version,category,query))??[];
  const firstPage=versions.slice(0,limit);
  const selectedRow=versions.find(version=>version.id===selected);
  const visible=selectedRow&&!firstPage.includes(selectedRow)?[selectedRow,...firstPage]:firstPage;
  return <>
    <div className="wizard-section-heading">
      <div><h3>Pick your Minecraft version</h3><p className="muted">Browse the official catalog, including older releases and development builds.</p></div>
      <Button variant="quiet" onClick={onRefresh} disabled={loading}><RefreshCw size={16} className={loading?'spin':''}/>Refresh catalog</Button>
    </div>
    <SearchField value={query} onChange={value=>{onQuery(value);setLimit(pageSize);}} placeholder="Search versions…"/>
    <div className="segmented wizard-filters" aria-label="Version category">
      {categories.map(([id,label])=><button key={id} aria-pressed={category===id} onClick={()=>{onCategory(id);setLimit(pageSize);}}>{label}</button>)}
    </div>
    <div className="wizard-version-summary muted" aria-live="polite">
      <span>{versions.length} matching {versions.length===1?'version':'versions'}{catalog?.cached?' · Saved catalog':''}</span>
      {selected&&<span>Selected: <strong>{selected}</strong></span>}
    </div>
    {loading?<Spinner label="Opening Minecraft’s catalog…"/>:error?<Empty title="The catalog could not open" description={error} action={<Button onClick={onRefresh}>Retry</Button>}/>:visible.length?<>
      <div className="version-picker">
        {visible.map(version=><button key={version.id} aria-pressed={selected===version.id} onClick={()=>onSelect(version.id)}>
          <Blocks size={23}/><strong>{version.id}</strong><small>{new Date(version.released).toLocaleDateString()}</small>
          {version.id===catalog?.latest.release&&<span><Star size={10}/>Latest release</span>}
          {version.id===catalog?.latest.snapshot&&version.id!==catalog?.latest.release&&<span>Latest snapshot</span>}
          {selected===version.id&&<Check className="version-check" size={14}/>}
        </button>)}
      </div>
      {limit<versions.length&&<Button onClick={()=>setLimit(value=>value+pageSize)}>Show more versions ({versions.length-limit} remaining)</Button>}
    </>:<Empty title="No matching versions" description="Try a different search or category."/>}
  </>;
}
