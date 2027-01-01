// Extra screens are built directly from the original React source in this
// checkout. Use a separate entry so they load only when the owner opens them.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import {resolve,join} from 'node:path';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url)),source=resolve(here,'../qaren/src');
const previewOnly={
 name:'local-guest-preview',enforce:'pre',
 resolveId(id){
  if(/\/(?:app\/lib\/(?:account|track)|lib\/statement-ai)(?:\.[tj]sx?)?$/.test(id))return '\0guest-only';
  if(id.endsWith('/pdf-parse/dist/worker/pdf.worker.mjs?url'))return join(here,'node_modules/pdf-parse/dist/worker/pdf.worker.mjs')+'?url';
 },
 load(id){
  if(id==='\0guest-only')return `const guest={open:false,signedIn:false,loaded:true,name:'',email:''};
   export const useAccount=()=>guest,SIGN_IN='/account',SIGN_UP='/account',aiOn=async()=>false,secondOpinion=async()=>({}),trackCount=()=>{};`;
 },
 transform(text,id){
  if(id.endsWith('/app/api/base44Client.js'))return text.replaceAll('rp5.','rp5mobile.').replaceAll('rp5m.','rp5mobilem.').replaceAll('rial_selected_month','rial_mobile_month');
  // Apply the mobile allocator and avoid compounding a whole-riyal rounding
  // difference across all twelve months. Only the preview build is changed.
  if(id.endsWith('/app/lib/cards-page-fns.js'))return "import {splitOf} from '@mobile/card-bridge.mjs';\n"+text
   .replace('allocate(mine, monthly, caps)','splitOf(mine, monthly)')
   .replace('allocate(picked, monthly, caps)','splitOf(picked, monthly)')
   .replace('const mineNet = round(use.total - feesMonthly(mineCounted));','const mineNet = use.total - feesMonthly(mineCounted);')
   .replace('const net = round(used.total - feesMonthly(picked));','const net = used.total - feesMonthly(picked);')
   .replace('gain: round(used.total),','gain: used.total,').replace('fee: round(used.total) - net','fee: used.total - net')
   .replace('mineGain: round(use.total)','mineGain: use.total').replace('mineFee: round(use.total) - mineNet','mineFee: use.total - mineNet')
   .replace('counted: mineCounted.length > 0','counted: mineCounted.length > 0 && mine.every(c=>c.fee_known && c.riyal_known)')
   .replace('net: round(use.total - feesMonthly(mine.filter((card) => card.riyal_known)))','net: use.total - feesMonthly(mineCounted)');
  if(id.endsWith('/app/components/Count.jsx'))return text.replace('const end = Math.round(Number(to) || 0);','const end = Number(to) || 0;').replace('const at = countAt(start, end, t);','const at = t>=1 ? end : countAt(start, end, t);').replaceAll('rp5.seen.','rp5mobile.seen.');
  if(id.endsWith('/app/lib/format.js'))return text.replace('decimals = 0, sign','decimals = Number.isInteger(Number(value)) ? 0 : 2, sign');
  if(id.endsWith('/app/pages/cards.jsx'))return text.replace('const year = Math.round((wallet.net - (wallet.counted ? Math.max(0, wallet.mine) : 0)) * 12);','const year = (Math.round(wallet.net*1200) - (wallet.counted ? Math.round(wallet.mine*1200) : 0))/100;');
  if(id.endsWith('/app/lib/journey.js'))return text.replace(/export function count\(name,[\s\S]*$/,'export function count(){}').replace('const PRICE = 15','const PRICE = 19')
   .replace('best?.counted ? Math.max(0, Number(best.mine || 0)) : 0','best?.counted ? Number(best.mine || 0) : 0')
   .replace('Math.round(Math.max(0, suggested - own) * 12)','(!best?.counted && page?.walletSlugs?.length) || suggested<=0 ? 0 : Math.max(0, Math.round(suggested * 1200) - Math.round(own * 1200)) / 100')
   .replace('Math.round(split.sure)','Math.round(split.sure*100)/100').replace('Math.round(split.more)','Math.round(split.more*100)/100').replace('Math.floor((cardsYear + subsYear) / 12)','(cardsYear + subsYear) / 12');
  if(id.endsWith('/app/pages/account.jsx'))return text.replace('window.location.reload();','window.dispatchEvent(new Event("ry-reset"));');
 }
};
export async function toolsBuild(out){
 const sheet=join(here,'classic.generated.css');
 const css=(await readFile(join(source,'index.css'),'utf8')).replace('@import "tailwindcss";','@import "tailwindcss" source(none);\n@source "../qaren/src/app";\n@source "./tools.jsx";').replaceAll('/assets/fonts/ibm-plex-sans-arabic-400.woff2','/regular.woff2').replaceAll('/assets/fonts/ibm-plex-sans-arabic-500.woff2','/regular.woff2').replaceAll('/assets/fonts/ibm-plex-sans-arabic-600.woff2','/bold.woff2').replaceAll('/assets/fonts/ibm-plex-sans-arabic-700.woff2','/bold.woff2');
 await writeFile(sheet,css);
 try{
  await build({configFile:false,root:here,publicDir:false,envFile:false,base:'./',logLevel:'warn',
   plugins:[previewOnly,react(),tailwind()],resolve:{
    alias:{'@':source,'@mobile':here},
    dedupe:['react','react-dom','@radix-ui/react-slot','@radix-ui/react-dialog','@radix-ui/react-popover','@radix-ui/react-dropdown-menu','sonner','zod','clsx','lucide-react','tailwind-merge','class-variance-authority','next-themes','wouter','pdf-parse']},
   build:{outDir:join(out,'toolkit'),emptyOutDir:true,chunkSizeWarningLimit:1600,rollupOptions:{preserveEntrySignatures:'strict',
     input:{tools:join(here,'tools.html'),reader:join(here,'reader.js')},
     output:{entryFileNames:'[name].js',assetFileNames:'assets/[name]-[hash][extname]'}
   }}
  });
 }finally{await rm(sheet,{force:true})}
}

