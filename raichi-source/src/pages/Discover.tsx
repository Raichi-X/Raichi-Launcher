import { useEffect, useState } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, ExternalLink, Filter, Gauge, Heart, Package, Sparkles, Wrench, X } from 'lucide-react';
import { request, useWorkspace } from '../state/workspace';
import { Empty, PageHeading, SearchField, Spinner, Button } from '../components/ui';
import { ProjectDetails } from './ProjectDetails';
import {CurseForgeDiscover} from './CurseForgeDiscover';
import type { DiscoverSearchIndex, Project, SearchResult } from '../shared/contracts';
import {discoverModLoaders,filtersForProfile,takeDiscoveryFocus} from '../shared/discover-filters';
import '../styles/discover-sources.css';

const categories=[['mod','Mods'],['modpack','Modpacks'],['resourcepack','Resource packs'],['shader','Shaders'],['datapack','Data packs']];
const sortOptions:[DiscoverSearchIndex,string][]=[['relevance','Best match'],['downloads','Most downloaded'],['follows','Most followed'],['newest','Newest'],['updated','Recently updated']];
const modFocus:[string,string,typeof Gauge][]=[['','All mods',Sparkles],['optimization','Performance',Gauge],['utility','Utility',Wrench]];

export function Discover({initialProject,onProjectClose}:{initialProject?:string;onProjectClose?:()=>void}){
  const {workspace,selected:activeProfileId}=useWorkspace();
  const activeProfile=workspace?.profiles.find(profile=>profile.id===activeProfileId);
  const [kind,setKind]=useState('mod');
  const [query,setQuery]=useState('');
  const [offset,setOffset]=useState(0);
  const [version,setVersion]=useState(()=>filtersForProfile(activeProfile).version);
  const [loader,setLoader]=useState(()=>filtersForProfile(activeProfile).loader);
  const [followProfile,setFollowProfile]=useState(true);
  const [source,setSource]=useState<'modrinth'|'curseforge'>('modrinth');
  const [openingSource,setOpeningSource]=useState(false);
  const [focus,setFocus]=useState<''|'optimization'|'utility'>('');
  const [index,setIndex]=useState<DiscoverSearchIndex>('relevance');
  const [result,setResult]=useState<SearchResult>();
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const [selectedProject,setSelectedProject]=useState<Project>();

  useEffect(()=>{if(initialProject)setSelectedProject({project_id:initialProject} as Project);},[initialProject]);
  useEffect(()=>{const requested=takeDiscoveryFocus();if(requested!==undefined)setFocus(requested);},[]);
  // Profile mode follows the actual selected setup. Explicit manual filters,
  // including cleared filters, remain manual until the player opts back in.
  useEffect(()=>{
    if(!followProfile)return;
    const filters=filtersForProfile(activeProfile);setVersion(filters.version);setLoader(filters.loader);
  },[activeProfile?.id,activeProfile?.version,activeProfile?.loader,followProfile]);
  useEffect(()=>{setOffset(0);},[kind,query,version,loader,focus,index,source]);
  useEffect(()=>{
    if(source!=='modrinth'){setLoading(false);return;}
    let canceled=false;
    setLoading(true);setError('');
    const timer=setTimeout(()=>{
      request('discover:search',{
        query,kind,offset,version:version||undefined,
        loader:['mod','modpack'].includes(kind)?loader||undefined:undefined,
        category:kind==='mod'?focus||undefined:undefined,index
      }).then(value=>{if(!canceled){setResult(value);setLoading(false);}})
        .catch(reason=>{if(!canceled){setError(reason instanceof Error?reason.message:'Projects could not be loaded.');setLoading(false);}});
    },220);
    return()=>{canceled=true;clearTimeout(timer);};
  },[kind,query,offset,version,loader,focus,index,retry,source]);

  function clearFilters(){setFollowProfile(false);setVersion('');setLoader('');setFocus('');setOffset(0);}
  function useProfile(){const filters=filtersForProfile(activeProfile);setVersion(filters.version);setLoader(filters.loader);setFollowProfile(true);setOffset(0);}
  async function openCurseForge(){setOpeningSource(true);setError('');try{await request('discover:openSource',{source:'curseforge',kind,query});}catch(cause){setError(cause instanceof Error?cause.message:'CurseForge could not open.');}finally{setOpeningSource(false);}}

  if(selectedProject)return <ProjectDetails projectId={selectedProject.project_id} preferredKind={kind} onBack={()=>{setSelectedProject(undefined);onProjectClose?.();}}/>;
  const selectedKind=categories.find(([id])=>id===kind)?.[1]??'Projects';
  const activeLoader=loader?loader.charAt(0).toUpperCase()+loader.slice(1):'all loaders';
  const currentFocus=modFocus.find(([id])=>id===focus)?.[1];

  return <>
    <PageHeading eyebrow="EXPAND YOUR WORLD" title="Discover" description="Find trusted mods, packs and visual upgrades for the Minecraft setup you play."/>
    <section className="discover-hero">
      <div>
        <span className="discover-hero-kicker"><Sparkles size={14}/> BUILT FOR YOUR SETUP</span>
        <strong>Find the right upgrade, faster.</strong>
        <p>Browse live projects, sort the results your way, and narrow mods by purpose, Minecraft version and loader.</p>
      </div>
      <div className="discover-hero-art" aria-hidden="true"/>
    </section>

    <nav className="discover-source-tabs" aria-label="Content source">
      <button aria-pressed={source==='modrinth'} onClick={()=>{setError('');setSource('modrinth');}}><span className="discover-source-dot"/><span>Modrinth<small>Browse and install here</small></span></button>
      <button aria-pressed={source==='curseforge'} onClick={()=>{setError('');setSource('curseforge');}}><ExternalLink size={20}/><span>CurseForge<small>Connect your own API access</small></span></button>
    </nav>

    <nav className="tabs" aria-label="Discover categories">
      {categories.map(([id,label])=><button key={id} aria-current={kind===id?'page':undefined} onClick={()=>{setKind(id);if(id!=='mod')setFocus('');}}>{label}</button>)}
    </nav>

    <div className="toolbar discover-toolbar">
      <SearchField value={query} onChange={setQuery} placeholder="Search projects, creators or ideas…"/>
      <label className="discover-filter-field"><Filter size={16}/><span className="sr-only">Minecraft version</span><input className="version-filter" aria-label="Minecraft version filter" value={version} onChange={event=>{setFollowProfile(false);setVersion(event.target.value);}} placeholder="All versions"/></label>
      <select aria-label="Loader filter" disabled={!['mod','modpack'].includes(kind)} value={['mod','modpack'].includes(kind)?loader:''} onChange={event=>{setFollowProfile(false);setLoader(event.target.value);}}>
        <option value="">All loaders</option>{discoverModLoaders.map(value=><option key={value} value={value}>{value.charAt(0).toUpperCase()+value.slice(1)}</option>)}</select>
      <label className="discover-sort"><ArrowDown size={15}/><span className="sr-only">Sort projects</span><select aria-label="Sort projects" value={index} onChange={event=>setIndex(event.target.value as DiscoverSearchIndex)}>{sortOptions.map(([value,label])=><option key={value} value={value}>{source==='curseforge'&&value==='follows'?'Most popular':source==='curseforge'&&value==='relevance'?'Featured':label}</option>)}</select></label>
    </div>

    <div className="discover-filter-context" role="status"><span>{followProfile&&activeProfile?`Following ${activeProfile.name}`:'Custom filters'} · {version||'All versions'} · {['mod','modpack'].includes(kind)?activeLoader:'No loader filter'}</span><div>{activeProfile&&!followProfile&&<Button variant="quiet" onClick={useProfile}>Use selected profile</Button>}{(version||loader||focus)&&<Button variant="quiet" onClick={clearFilters}><X size={14}/>Clear filters</Button>}</div></div>

    {kind==='mod'&&<section className="discover-mod-tools" aria-label="Mod categories">
      <div className="discover-mod-tools-heading"><div><strong>Browse by goal</strong><span>Focused lists, filtered for your version and loader.</span></div><small>{version?`Minecraft ${version}`:'All Minecraft versions'} · {activeLoader}</small></div>
      <div className="discover-goal-tabs">
        {modFocus.map(([id,label,Icon])=><button key={id} type="button" aria-pressed={focus===id} onClick={()=>setFocus(id as ''|'optimization'|'utility')}><Icon size={17}/><span>{label}</span>{focus===id&&<Sparkles size={13} className="discover-goal-active"/>}</button>)}
      </div>
      {focus&&<p className="discover-category-note">{focus==='optimization'?'Performance and optimization mods, such as rendering, memory and tick-time improvements.':'Utility mods for quality-of-life features, information and everyday tools.'} Results come from {source==='modrinth'?'Modrinth':'CurseForge'} and use the selected Minecraft version and loader filters.</p>}
    </section>}

    {source==='curseforge'?<CurseForgeDiscover filters={{query,kind,offset:0,version:version||undefined,loader:kind==='mod'?loader||undefined:undefined,category:kind==='mod'?focus||undefined:undefined,index}} onClear={clearFilters} onWebsite={openCurseForge}/>:loading?<Spinner label="Finding projects…"/>:error?<Empty title="Search is temporarily unavailable" description={error} action={<Button onClick={()=>setRetry(value=>value+1)}>Retry</Button>}/>:result?.hits.length?<>
      <div className="discover-results-heading"><p className="section-count">{result.total_hits.toLocaleString()} {selectedKind.toLowerCase()}{result.total_hits===1?'':'s'}{currentFocus?` · ${currentFocus}`:''}</p><span>Sorted by {sortOptions.find(([value])=>value===index)?.[1].toLowerCase()}</span></div>
      <div className="project-grid">{result.hits.map(project=><button className="project-card" key={project.project_id} onClick={()=>setSelectedProject(project)}>
        <div className="project-icon">{project.icon_url?<img loading="lazy" decoding="async" src={project.icon_url} alt=""/>:<Package size={30}/>}</div>
        <div className="project-card-heading"><h3>{project.title}</h3><span className="muted small">by {project.author}</span></div>
        <p>{project.description}</p>
        <footer><span><ArrowDownToLine size={14}/>{new Intl.NumberFormat(undefined,{notation:'compact'}).format(project.downloads)}</span><span><Heart size={14}/>{new Intl.NumberFormat(undefined,{notation:'compact'}).format(project.follows)}</span><span className="category-tag">{project.categories[0]??project.project_type}</span></footer>
      </button>)}</div>
      <div className="pagination"><Button disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-24))}><ArrowLeft size={16}/>Previous</Button><span>{Math.floor(offset/24)+1} / {Math.max(1,Math.ceil(result.total_hits/24))}</span><Button disabled={offset+24>=result.total_hits} onClick={()=>setOffset(offset+24)}>Next<ArrowRight size={16}/></Button></div>
    </>:<Empty title="No projects match these filters" description={`${version?`Minecraft ${version}`:'All versions'} · ${activeLoader}${focus?` · ${currentFocus}`:''}. New snapshots or unusual loader combinations may not have published projects yet.`} action={<div className="discover-empty-actions">{(version||loader||focus)&&<Button onClick={clearFilters}>Browse all versions</Button>}{query&&<Button onClick={()=>setQuery('')}>Clear search</Button>}<Button onClick={()=>{clearFilters();setQuery('');setIndex('downloads');}}>Explore popular projects</Button></div>}/>}
  </>;
}
