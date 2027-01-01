import {readerBuild} from './toolkit-build.mjs';
import {compileCalendar} from './engine-build.mjs';
// From this folder use Node >= 24. The browser copy is compiled from the
// checked-out Qaren sources. The optional statement reader runs on the device.
import { readFile, writeFile, mkdir, copyFile, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
const here=fileURLToPath(new URL('.',import.meta.url)),out=resolve(process.argv[2]||join(here,'dist'));
const source=join(here,'../qaren/src'),pub=join(here,'../qaren/public');
await mkdir(join(out,'engines'),{recursive:true});
for(const p of ['index.html','styles.css','coin.svg'])await copyFile(join(here,p),join(out,p));
for(const [file,weight] of [['regular',400],['bold',700]])await copyFile(join(pub,'assets/fonts/ibm-plex-sans-arabic-'+weight+'.woff2'),join(out,file+'.woff2'));
await copyFile(join(pub,'favicon.svg'),join(out,'mark.svg'));
await cp(join(pub,'assets/cards/light'),join(out,'assets/cards/light'),{recursive:true});
const catalogue=await readFile(join(source,'app/data/cards.json'),'utf8');
await writeFile(join(out,'engines/cards.js'),'export default '+catalogue.trim()+';\n');
for(const file of ['app/lib/card-advisor.server.js','app/lib/card-products.server.js','app/lib/card-terms.js','app/lib/cards-engine.js','lib/card-names.ts','lib/subs-catalog.ts']){
 let code=await readFile(join(source,file),'utf8');
 if(file.endsWith('.ts'))code=stripTypeScriptTypes(code,{mode:'transform'});
 await writeFile(join(out,'engines',file.split('/').at(-1).replace('.ts','.js')),code);
}
await compileCalendar(join(out,'engines'));
await cp(join(pub,'brands'),join(out,'brands'),{recursive:true});
const sheets=await Promise.all(['styles.css','calendar.css','commitments.css','advisor.css','account.css','unified.css','simple.css','providers.css','clarity.css'].map(n=>readFile(join(here,n),'utf8')));
await writeFile(join(out,'styles.css'),sheets.join('\n'));
for(const name of ['calendar','commitments','experience','advisor','account','wallet-state','mobile-forms','plan-bridge','card-bridge','model','providers','app']){
 const code=(await readFile(join(here,name+'.mjs'),'utf8'))
   .replaceAll('../qaren/src/app/lib/','./engines/')
   .replaceAll('../qaren/src/lib/','./engines/')
   .replaceAll('../qaren/src/app/data/','./engines/')
   .replace(/\.ts(['"])/g,'.js$1')
   .replace(/\.json(['"])\s*with\s*\{[^}]+\}/g,'.js$1')
   .replace(/\.mjs(['"])/g,'.js$1');
 await writeFile(join(out,name+'.js'),code.replace(/(from\s+['"]\.\/[^'"]+\.js)(['"])/g,'$1?v=8$2'));
}
if(!process.argv.includes('--ui-only'))await readerBuild(out);
console.log('Riyal+ mobile built in '+out);
