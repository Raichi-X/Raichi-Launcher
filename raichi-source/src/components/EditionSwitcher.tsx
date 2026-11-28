import { Blocks, PanelsTopLeft } from 'lucide-react';

export function EditionSwitcher({ value, onChange }: { value: 'home' | 'bedrock'; onChange: (section: 'home' | 'bedrock') => void }) {
  return <div className="edition-switch" role="group" aria-label="Minecraft edition">
    <button type="button" aria-pressed={value === 'home'} onClick={() => onChange('home')}><PanelsTopLeft size={15}/>Java</button>
    <button type="button" aria-pressed={value === 'bedrock'} onClick={() => onChange('bedrock')}><Blocks size={15}/>Bedrock</button>
  </div>;
}
