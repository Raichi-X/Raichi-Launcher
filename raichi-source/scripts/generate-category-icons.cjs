const path=require('node:path');
const fs=require('node:fs');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {PanelsTopLeft,Gamepad2,Sparkles,SlidersHorizontal}=require('lucide-react');
const sharp=require(process.env.RAICHI_SHARP_MODULE||'sharp');
const output=path.resolve(__dirname,'../../native-client/src/client/resources/assets/raichi/textures/ui/icons');
(async()=>{
  for(const [name,Icon] of [['category-hud',PanelsTopLeft],['category-gameplay',Gamepad2],['category-visuals',Sparkles],['category-client',SlidersHorizontal]]){
    const svg=renderToStaticMarkup(React.createElement(Icon,{size:96,strokeWidth:1.8,color:'#ffffff',absoluteStrokeWidth:false}));
    fs.writeFileSync(path.join(output,name+'.svg'),svg+'\n');
    await sharp(Buffer.from(svg)).png().toFile(path.join(output,name+'.png'));
    fs.writeFileSync(path.join(output,name+'.png.mcmeta'),JSON.stringify({texture:{blur:true,clamp:true}})+'\n');
  }
  console.log('Rendered four licensed Lucide category icons.');
})().catch(error=>{console.error(error);process.exitCode=1;});
