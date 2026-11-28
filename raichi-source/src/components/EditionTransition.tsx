export function EditionTransition({target,onEnd}:{target:'home'|'bedrock';onEnd:()=>void}){
  return <div className="edition-accent" data-edition-target={target} aria-hidden="true"><span onAnimationEnd={onEnd}/></div>;
}
