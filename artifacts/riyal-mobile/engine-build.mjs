import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';
const here=dirname(fileURLToPath(import.meta.url));
export async function compileCalendar(dir){
 await mkdir(dir,{recursive:true});
 for(const f of ['pay-days','pay-ics','cycle','subs-catalog','new-commitment','brand-mark','plans','phone','pay-here','my-wallet','mada','names','card-names']){
  const raw=await readFile(join(here,'../qaren/src/lib',f+'.ts'),'utf8');
  const text=stripTypeScriptTypes(raw,{mode:'transform'}).replace(/from "(\.\/[^"]+)"/g,'from "$1.js"');
  await writeFile(join(dir,f+'.js'),text);
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url))await compileCalendar(join(here,'engines'));
