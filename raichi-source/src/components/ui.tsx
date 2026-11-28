import{translateUi as tr}from'../state/locale';
import { createContext, useContext, useEffect, useRef, type ComponentProps, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { Search, X, LoaderCircle } from 'lucide-react';
export function Button({children,variant='secondary',className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{variant?:'primary'|'secondary'|'quiet'|'danger'}) {return <button {...props} className={`button ${variant} ${className}`}>{children}</button>;}
export function SearchField({value,onChange,placeholder='Search…',label='Search'}:{value:string;onChange:(v:string)=>void;placeholder?:string;label?:string}) {return <label className="search-field"><Search size={18}/><input aria-label={label} value={value} placeholder={placeholder} onChange={e=>onChange(e.target.value)}/>{value&&<button aria-label={tr("Clear search")} onClick={()=>onChange('')}><X size={15}/></button>}</label>;}
export function Toggle({value,onChange,label,description,disabled=false}:{value:boolean;onChange:(v:boolean)=>void;label:string;description?:string;disabled?:boolean}) {return <div className="setting-row"><div><strong>{label}</strong>{description&&<p>{description}</p>}</div><button type="button" className="toggle" role="switch" aria-checked={value} aria-label={label} disabled={disabled} onClick={()=>onChange(!value)}><span/></button></div>;}
export function Empty({icon,title,description,action}:{icon?:ReactNode;title:string;description:string;action?:ReactNode}) {return <div className="empty">{icon}<h3>{title}</h3><p>{description}</p>{action}</div>;}
export function Pending({title,description}:{title:string;description:string}) {return <div className="pending"><span className="status pending-status">In progress</span><h3>{title}</h3><p>{description}</p></div>;}
export function PageHeading({eyebrow,title,description,actions}:{eyebrow?:string;title:string;description?:string;actions?:ReactNode}) {return <header className="page-heading"><div>{eyebrow&&<span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{description&&<p>{description}</p>}</div><div className="heading-actions">{actions}</div></header>;}
export function Spinner({label='Loading'}:{label?:string}) {return <div className="loading"><LoaderCircle className="spin" size={24}/>{label}</div>;}
const DialogCloseContext=createContext<()=>void>(()=>{});

export function DialogDismiss(props:Omit<ComponentProps<typeof Button>,'onClick'>) {
  const dismiss=useContext(DialogCloseContext);
  return <Button type="button" {...props} onClick={dismiss}/>;
}

export function Dialog({title,children,onClose,footer,busy=false,className=''}:{title:string;children:ReactNode;onClose:()=>void;footer?:ReactNode;busy?:boolean;className?:string}) {
  const ref=useRef<HTMLDialogElement>(null);
  const closeRef=useRef(onClose);
  closeRef.current=onClose;
  useEffect(()=>{
    const element=ref.current;
    element?.showModal();
    return()=>element?.close();
  },[]);
  function dismiss(){
    const element=ref.current;
    if(busy||!element?.open||element.hasAttribute('data-dismissing'))return;
    // Keep the modal and its focus trap until its exit transition finishes.
    // The owner can still veto dismissal if an operation is in progress.
    void getComputedStyle(element).opacity;
    element.setAttribute('data-dismissing','');
    const transition=element.getAnimations().find(animation=>
      animation instanceof CSSTransition&&animation.transitionProperty==='opacity');
    const finish=()=>{
      if(ref.current!==element||!element.open)return;
      element.removeAttribute('data-dismissing');
      closeRef.current();
    };
    if(transition)void transition.finished.then(finish,finish);
    else finish();
  }
  return <DialogCloseContext.Provider value={dismiss}>
    <dialog ref={ref} className={'dialog'+(className?' '+className:'')} aria-label={title} aria-busy={busy}
      onClickCapture={event=>{if(ref.current?.hasAttribute('data-dismissing')){event.preventDefault();event.stopPropagation();}}}
      onCancel={event=>{event.preventDefault();dismiss();}} onClick={event=>{if(event.target===ref.current)dismiss();}}>
      <header><h2>{title}</h2><DialogDismiss variant="quiet" disabled={busy} aria-label={tr("Close dialog")}><X size={20}/></DialogDismiss></header>
      <div className="dialog-content">{children}</div>
      {footer&&<footer>{footer}</footer>}
    </dialog>
  </DialogCloseContext.Provider>;
}
