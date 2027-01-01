// Only the optional local statement reader uses Vite. The mobile UI has one
// app shell, one profile and no embedded pages or external account clients.
import {build} from 'vite';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url)),source=resolve(here,'../qaren/src');
export async function readerBuild(out){
 await build({configFile:false,root:here,publicDir:false,envFile:false,base:'./',logLevel:'warn',
  plugins:[{
   name:'local-statement',enforce:'pre',
   resolveId(id){
    if(/\/(?:app\/lib\/track|lib\/statement-ai)(?:\.[tj]sx?)?$/.test(id))return '\0local-only';
    if(id.endsWith('/pdf-parse/dist/worker/pdf.worker.mjs?url'))return join(here,'node_modules/pdf-parse/dist/worker/pdf.worker.mjs')+'?url';
   },
   load(id){
    if(id==='\0local-only')return 'export const aiOn=async()=>false,secondOpinion=async()=>({}),trackCount=()=>{};';
   }
  }],resolve:{alias:{'@':source},dedupe:['pdf-parse']},
  build:{outDir:join(out,'toolkit'),emptyOutDir:true,chunkSizeWarningLimit:1600,rollupOptions:{preserveEntrySignatures:'strict',
   input:{reader:join(here,'reader.js')},output:{entryFileNames:'[name].js',assetFileNames:'assets/[name]-[hash][extname]'}
  }}
 });
}
