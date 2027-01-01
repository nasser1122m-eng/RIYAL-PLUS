import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Router,useLocation} from 'wouter';
import {memoryLocation} from 'wouter/memory-location';
import {CreditCard,Repeat,UserRound,House,Check,X} from 'lucide-react';
import {Route as Cards} from '@/app/pages/cards';
import {Route as Subscriptions} from '@/app/pages/subscriptions';
import {Route as Home} from '@/app/pages/home';
import {Route as Account,DetailsRoute as Details} from '@/app/pages/account';
import {Privacy,Terms} from '@/app/pages/legal';
import {Toaster} from '@/app/components/ui/sonner';
import {seed,readBack} from './classic-sync.js';
import './classic.generated.css';
import './tools.css';

const root=createRoot(document.getElementById('root'));
const send=(type,data)=>parent.postMessage({type,data},location.origin);
const nav=[['/home','الرئيسية',House],['/cards','البطاقات',CreditCard],['/subscriptions','الاشتراكات',Repeat],['/account','حسابي',UserRound]];
const pages={'/cards':Cards.component,'/subscriptions':Subscriptions.component,'/home':Home.component,'/account':Account.component,'/account/details':Details.component,'/privacy':Privacy,'/terms':Terms};
const dismiss=()=>send('ry-close');
function Fallback(){return <main className="mx-auto max-w-lg p-6 text-ink"><h1 className="text-2xl font-bold">تعذّر فتح الأدوات</h1><p className="my-4">أرقامك في التطبيق ما تغيّرت.</p><button onClick={dismiss} className="rounded-full bg-ink px-6 py-3 text-white">رجوع للتطبيق</button></main>}
class Boundary extends React.Component{
 state={error:false};
 static getDerivedStateFromError(){return {error:true}}
 render(){return this.state.error?<Fallback/>:this.props.children}
}
function Tools({data}){
 const [url,go]=useLocation(),[saving,setSaving]=useState(false),[error,setError]=useState(false);
 const path=url.split(/[?#]/)[0].replace(/^\/app\//,'/');
 const Current=pages[path]||Home.component;
 useEffect(()=>{window.scrollTo(0,0);const anchor=url.split('#')[1];if(anchor){const t=setTimeout(()=>document.getElementById(anchor)?.scrollIntoView({block:'center'}),520);return()=>clearTimeout(t)}},[url]);
 const save=async()=>{
  if(data.guest){dismiss();return}
  setSaving(true);setError(false);
  try{send('ry-save',await readBack(data.s,data.subs))}
  catch{setSaving(false);setError(true)}
 };
 return <div className="rywrap">
 <header className="ryhead"><button onClick={dismiss} aria-label="رجوع بدون حفظ"><X size={20}/></button>
 <b>أدوات ريال+ الأصلية</b><button className="ryfinish" disabled={saving} onClick={save}><Check size={16}/>{data.guest?'رجوع':saving?'نحفظ…':'حفظ وعودة'}</button></header>
 {error&&<p role="alert">تعذّر حفظ التعديلات. حاول مرة ثانية.</p>}
 <main className="rymain">
 {data.guest?<p className="ryhint">أنت تستكشف مثالًا. خصّص تجربتك في التطبيق لحفظ التغييرات.</p>:null}
 <Current key={path}/>
 <footer className="ryfooter"><button onClick={()=>go('/privacy')}>الخصوصية</button><button onClick={()=>go('/terms')}>الشروط</button></footer>
 </main>
 <nav className="rynav">{nav.map(([to,label,Icon])=><button key={to} aria-current={path.startsWith(to)?'page':undefined} onClick={()=>go(to)}><Icon size={20}/>{label}</button>)}</nav>
 <Toaster position="top-center" dir="rtl"/></div>;
}
let opened=false;
window.addEventListener('message',async e=>{
 if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='ry-seed'||opened)return;
 opened=true;
 try{
  const data=e.data.data;
  await seed(data.s,data.subs);
  const locationState=memoryLocation({path:data.path||'/cards'});
  root.render(<Boundary><Router hook={locationState.hook}><Tools data={data}/></Router></Boundary>);
 }catch(e){console.error('Unable to open tools',e?.message);root.render(<Fallback/>)}
});
window.addEventListener('ry-reset',()=>send('ry-reset'));
if(parent!==window)send('ry-ready');else location.replace('../');
