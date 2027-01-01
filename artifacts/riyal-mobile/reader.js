import {readStatementFile,readSampleStatement,subscriptionsFrom} from '@/app/lib/our-engine';
import {monthlyFromStatement} from '@/app/lib/journey';
import {RATE_KEYS} from '@/app/lib/card-advisor.server';
export async function readSpending(file,existing=[]){
 const read=file?await readStatementFile(file):await readSampleStatement();
 const result=monthlyFromStatement(read);
 if(!result)throw new Error('ما لقينا مشتريات مؤرخة في الكشف. جرّب ملفًا ثانيًا أو أدخل صرفك يدويًا.');
 return {spending:RATE_KEYS.map(k=>String(result.monthly[k]||'')),days:result.days,count:result.count,
  recurring:subscriptionsFrom(read.recurring,existing.map(x=>({...x,commit:{
     ...x.commit,name:String(x.commit?.name||x.name||''),amount:Number(x.commit?.amount??x.amount)||0
   }}))).map(({name,amount,cycle,commit,next_renewal})=>({name,amount,cycle,commit,next_renewal})),
  ignored:Number(read.ignored||0)};
}
