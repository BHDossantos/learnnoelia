"use client";
import {useRef,useState,useEffect} from 'react';
import {readingSteps,type ReadingStep} from '@/lib/reading-steps';

type Attempt = {revealed:boolean; draft:string; reflection:string; selected:number|null};
const EMPTY_ATTEMPT:Attempt={revealed:false,draft:'',reflection:'',selected:null};
function Activity({step,large,attempt,onChange}:{step:ReadingStep;large:boolean;attempt:Attempt;onChange:(patch:Partial<Attempt>)=>void}){
 const {revealed,draft,reflection,selected}=attempt;
 const setDraft=(draft:string)=>onChange({draft});
 const setReflection=(reflection:string)=>onChange({reflection});
 const setSelected=(selected:number)=>onChange({selected});
 const setRevealed=(revealed:boolean)=>onChange({revealed,...(!revealed?{reflection:''}:{})});
 const multiple=!!step.options;
 return <div className="space-y-5">
  <div className={`whitespace-pre-wrap break-words leading-8 text-ink-800 dark:text-slate-100 ${large?'text-xl':'text-lg'}`}>{step.text}</div>
  {step.answer && <>
   {multiple ? <fieldset className="space-y-3"><legend className="mb-3 text-sm font-semibold">Choose one answer</legend>{step.options!.map((option,i)=><label key={i} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 leading-7 ${selected===i?'border-brand-600 bg-brand-50 text-slate-900':'border-black/15'}`}><input className="mt-2" type="radio" name={`practice-${step.text}`} checked={selected===i} disabled={revealed} onChange={()=>setSelected(i)}/><span>{option}</span></label>)}</fieldset> : <><label className="block text-sm font-semibold">Your thinking<textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={3} placeholder="Try an answer in your own words…" className="mt-2 w-full resize-y rounded-2xl border border-black/15 bg-transparent p-4 text-base font-normal focus:border-brand-500 focus:outline-none dark:border-white/20"/></label>
   <p className="text-xs text-ink-500">Optional scratch work for this step. It stays while this lesson is open, but is not saved to your account or graded.</p></>}
   <button type="button" disabled={multiple&&selected===null} aria-expanded={revealed} onClick={()=>setRevealed(!revealed)} className="btn-primary">{revealed?(multiple?'Try again':'Hide explanation'):(multiple?'Check answer':'Reveal explanation')}</button>
   {revealed && <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100">
    <p className="mb-2 text-xs font-bold uppercase tracking-widest">{multiple?(selected===step.correct?'Correct — check the reasoning':'Not quite — review the explanation'):'Compare your reasoning'}</p>{multiple&&<p className="mb-2 font-semibold">Correct answer: {step.options![step.correct!]}</p>}<p className="whitespace-pre-wrap leading-7">{step.answer}</p>
    <fieldset className="mt-5"><legend className="mb-2 text-sm font-semibold">How did it go?</legend><div className="flex flex-wrap gap-2">{['I understand','I want to revisit'].map(value=><button type="button" key={value} aria-pressed={reflection===value} onClick={()=>setReflection(value)} className={`rounded-full border px-3 py-2 text-sm ${reflection===value?'bg-emerald-800 text-white':'border-emerald-300'}`}>{value}</button>)}</div></fieldset>
    {reflection && <p role="status" className="mt-3 text-sm">{reflection==='I understand'?'Ready for the next step.':'You can return to this step using the lesson map.'} This is a self-check, not a grade.</p>}
   </div>}
  </>}
 </div>;
}
export function ReadingJourney({body,title,large,courseId,lessonId}:{body:any;title:string;large:boolean;courseId:string;lessonId:string}){
 const allSteps=readingSteps(body);
 const [attempts,setAttempts]=useState<Record<number,Attempt>>({});
 useEffect(()=>{setAttempts({});setIndex(0);},[body,title]);
 function changeAttempt(step:ReadingStep,patch:Partial<Attempt>){const key=allSteps.indexOf(step);setAttempts(previous=>({...previous,[key]:{...(previous[key]??EMPTY_ATTEMPT),...patch}}));}
 const choiceSteps=allSteps.map((step,i)=>({step,i})).filter(({step})=>step.options&&step.correct!==undefined);
 const checked=choiceSteps.filter(({i})=>attempts[i]?.revealed);
 const correct=checked.filter(({step,i})=>attempts[i].selected===step.correct);
 const revisit=checked.filter(({step,i})=>attempts[i].selected!==step.correct);
 const [practiceOnly,setPracticeOnly]=useState(false);
 const steps=practiceOnly?allSteps.filter(step=>step.answer):allSteps;
 const [index,setIndex]=useState(0);
 const [full,setFull]=useState(false);
 const [downloadError,setDownloadError]=useState('');
 const [downloading,setDownloading]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null);
 const current=steps[index]??steps[0];
 function go(next:number){setIndex(next);requestAnimationFrame(()=>{heading.current?.focus();heading.current?.scrollIntoView({block:'start',behavior:'auto'});});}
 if(!current)return <p className="card">This lesson has no reading content yet.</p>;
 async function download(withAnswers:boolean){
  if(downloading)return;
  setDownloading(true);setDownloadError('');
  try{
   const query=new URLSearchParams({courseId,lessonId,format:withAnswers?'explanations':'practice'});
   const response=await fetch('/api/lessons/offline?'+query,{cache:'no-store'});
   if(!response.ok){
    setDownloadError(response.status===403?'Offline study sheets require an active Bronze or higher plan.':response.status===401?'Sign in again to download this sheet.':'Could not download the sheet. Please try again.');
    return;
   }
   const url=URL.createObjectURL(await response.blob());
   const a=document.createElement('a');a.href=url;
   a.download=(title.replace(/[^a-z0-9]+/gi,'-').slice(0,70)||'lesson')+(withAnswers?'-explanations':'-practice')+'.md';
   a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch{setDownloadError('Could not download the sheet. Please try again.');}
  finally{setDownloading(false);}
 }
 const labels={read:'Explore',example:'Worked example',practice:'Your turn'};
 return <div className="space-y-5" data-testid="reading-journey">
  <nav aria-label="This lesson" className="flex gap-2 border-b border-black/10 pb-3">{['Learn','Practice','Review'].map(mode=><button type="button" key={mode} disabled={mode==='Practice'&&!allSteps.some(s=>s.answer)} aria-pressed={mode==='Review'?full:mode==='Practice'?practiceOnly&&!full:!full&&!practiceOnly} onClick={()=>{setPracticeOnly(mode==='Practice');setFull(mode==='Review');setIndex(0);}} className={`rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-40 ${(mode==='Review'?full:mode==='Practice'?practiceOnly&&!full:!full&&!practiceOnly)?'bg-brand-600 text-white':'bg-black/5 dark:bg-white/10'}`}>{mode}</button>)}</nav>
  <div className="rounded-3xl border border-brand-500/15 bg-gradient-to-br from-brand-50 via-white to-violet-50 p-5 dark:from-brand-500/15 dark:via-slate-900 dark:to-violet-500/10 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-blue-300">Learn · Think · Apply</span><button type="button" onClick={()=>setFull(!full)} aria-pressed={full} className="text-sm font-semibold text-brand-700 underline underline-offset-4 dark:text-blue-300">{full?'Guided steps':'Full lesson'}</button></div>
   <p className="mt-3 text-sm leading-6 text-ink-600 dark:text-slate-300">Take one idea at a time. Try the questions before revealing the explanation.</p>
   <div className="mt-4 flex items-center justify-between text-xs text-ink-500"><span>{full?'Reading view':`Step ${index+1} of ${steps.length}`}</span><span>At your pace</span></div>
   <progress value={index+1} max={steps.length} aria-label="Position in lesson" className="mt-2 h-1.5 w-full accent-blue-600"/>
  </div>
  {choiceSteps.length>0&&<section aria-label="Practice progress" className="rounded-2xl border border-brand-200 bg-brand-50 p-4 text-slate-900">
   <h3 className="font-semibold">Your practice progress</h3>
   <p className="mt-1 text-sm">{checked.length} of {choiceSteps.length} checked · {correct.length} correct · {revisit.length} to revisit</p>
   <p className="mt-1 text-xs">Practice only, not an official grade. Responses stay while this lesson is open and reset when you leave or reload.</p>
   {revisit.length>0&&<button type="button" className="btn-ghost mt-3" onClick={()=>{setPracticeOnly(false);setFull(false);go(revisit[0].i);}}>Revisit a missed question</button>}
  </section>}
  <details className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-white/5"><summary className="cursor-pointer text-sm font-semibold">Study materials · take this lesson with you</summary><p className="mt-3 text-sm text-ink-500">Download the course text and questions for offline study with Bronze or higher. Your scratch work is not included.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={downloading} onClick={()=>download(false)} className="btn-ghost">Download practice sheet</button><button type="button" disabled={downloading} onClick={()=>download(true)} className="btn-ghost">Download explanations</button></div>{downloadError&&<p role="alert" className="mt-2 text-sm text-ink-700 dark:text-slate-200">{downloadError}</p>}</details>
  <details className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-white/5"><summary className="cursor-pointer text-sm font-semibold">Lesson map · jump to any step</summary><ol className="mt-3 grid gap-2 sm:grid-cols-2">{steps.map((step,i)=><li key={i}><button type="button" onClick={()=>{setFull(false);go(i);}} aria-current={!full&&index===i?'step':undefined} className={`w-full rounded-xl px-3 py-2 text-left text-sm ${index===i?'bg-brand-50 font-semibold text-brand-700':'hover:bg-black/5'}`}>{i+1}. {step.title}</button></li>)}</ol></details>
  {full ? <div className="space-y-5">{steps.map((step,i)=><section key={i} className="rounded-3xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-white/5 sm:p-8"><p className="mb-2 text-xs font-semibold uppercase tracking-widest text-brand-600">{labels[step.kind]} · {i+1}</p><h2 className="mb-5 text-xl font-bold">{step.title}</h2><Activity key={`full-${i}`} step={step} large={large} attempt={attempts[allSteps.indexOf(step)]??EMPTY_ATTEMPT} onChange={patch=>changeAttempt(step,patch)}/></section>)}</div> : <section className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
   <div className={`border-b border-black/5 px-5 py-4 sm:px-8 ${current.kind==='practice'?'bg-violet-50 dark:bg-violet-500/10':current.kind==='example'?'bg-amber-50 dark:bg-amber-500/10':'bg-blue-50 dark:bg-blue-500/10'}`}><p className="text-xs font-bold uppercase tracking-widest text-ink-600 dark:text-slate-300">{labels[current.kind]} · {current.section}</p></div>
   <div className="p-5 sm:p-8"><h2 ref={heading} tabIndex={-1} className="mb-6 scroll-mt-6 text-2xl font-bold leading-tight outline-none">{current.title}</h2><Activity step={current} large={large} attempt={attempts[allSteps.indexOf(current)]??EMPTY_ATTEMPT} onChange={patch=>changeAttempt(current,patch)}/></div>
   <div className="flex items-center justify-between gap-3 border-t border-black/5 p-5 sm:px-8"><button type="button" className="btn-ghost" disabled={index===0} onClick={()=>go(index-1)}>Back</button><span className="text-xs text-ink-500">{index+1} / {steps.length}</span>{index<steps.length-1?<button type="button" className="btn-primary" onClick={()=>go(index+1)}>Next step →</button>:<span className="text-sm font-semibold text-brand-700 dark:text-blue-300">Ready to finish ↓</span>}</div>
  </section>}
 </div>;
}
