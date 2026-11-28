import { promises as fs } from 'node:fs';
import { transform } from 'esbuild';
for(const file of ['src/styles/app.css','src/styles/tokens.css']){
  const source=await fs.readFile(file,'utf8');
  await fs.writeFile(file,(await transform(source,{loader:'css',minify:false})).code);
}
const file='src/App.tsx';
await fs.writeFile(file,(await fs.readFile(file,'utf8')).replace('<span>{n.label}</span>',"<span>{n.id==='mission'?'Mission':n.label}</span>"));
