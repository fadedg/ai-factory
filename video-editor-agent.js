/* Agent 02: AI-assisted editing proposal and owner-controlled local timeline.
   The model receives clip metadata and owner-written descriptions, never video bytes. */
(() => {
"use strict";
const DB="ai-factory-taaft-clips", STORE="clips", studio=document.getElementById("videoStudio");
if(!studio||document.getElementById("videoEditorAgent"))return;
const panel=document.createElement("section");panel.id="videoEditorAgent";panel.className="editor-agent-panel";
panel.innerHTML=`<div class="editor-agent-status">AGENT 02 · AI VIDEO EDITOR</div><h2>Video Editor Agent</h2>
<p class="editor-agent-lead">The agent can now create an AI-assisted editing proposal using your story goal, clip durations, and your descriptions of each shot. You can edit the proposed order before approving it.</p>
<div class="editor-agent-notice"><strong>Honest footage limitation:</strong> This version does not watch the actual video. Describe what each clip visibly shows. The AI must base its decisions on those descriptions and metadata only. No video files are uploaded or rendered.</div>
<div class="editor-brief-grid">
<label class="editor-field editor-field-wide">Episode story and goal<textarea id="editorEpisodeBrief" rows="3" maxlength="700" placeholder="Example: An ordinary person discovers they can see five seconds into the future. Build suspense, show the first consequences, and end on a strong twist."></textarea></label>
<label class="editor-field">Video format<select id="editorFormat"><option value="vertical">Vertical · 9:16</option><option value="landscape">Landscape · 16:9</option></select></label>
<label class="editor-field">Target length<select id="editorTarget"><option value="30">30 seconds</option><option value="45">45 seconds</option><option value="60" selected>60 seconds</option><option value="90">90 seconds</option><option value="180">3 minutes</option><option value="300">5 minutes</option><option value="600">10 minutes</option></select></label>
</div>
<div class="editor-agent-toolbar"><div><strong id="editorClipCount">Checking clips…</strong><span id="editorPlanState">No AI plan yet</span></div><button class="editor-agent-button primary" id="editorBuildPlan" type="button" disabled>Generate AI editing plan</button></div>
<div id="editorClipList" class="editor-clip-list" aria-live="polite"><div class="editor-agent-empty">Checking local clip library…</div></div>
<section class="editor-timeline"><div class="editor-timeline-head"><h3 id="editorPlanTitle">AI editing proposal</h3><span id="editorTimelineCount">Not created</span></div>
<p id="editorCreativeDirection" class="editor-creative-direction"></p>
<div id="editorTimelineList" class="editor-timeline-list"><div class="editor-agent-empty">Describe your clips, then generate an AI editing plan.</div></div>
<div id="editorPlanExtras" class="editor-plan-extras"></div>
<div class="editor-approval-row"><p id="editorApprovalNote">Review the proposed edit. Approval records your decision only; it does not render a video.</p><button class="editor-agent-button primary" id="editorApprovePlan" type="button" disabled>Approve editing plan</button></div>
<div class="editor-export-row"><button class="editor-agent-button" id="editorExportPackage" type="button" disabled>Export edit instructions (.json)</button><button class="editor-agent-button" id="editorExportBundle" type="button" disabled>Export clips + edit plan (.zip)</button><span>The ZIP includes your approved edit plan and the selected original clips. It is assembled locally in your browser; nothing is uploaded.</span></div>
<p id="editorAgentMessage" class="editor-agent-message" role="status" aria-live="polite"></p></section>`;
const handoff=document.getElementById("taaftManualHandoff");if(handoff)handoff.after(panel);else studio.append(panel);
const $=s=>panel.querySelector(s),clipEl=$("#editorClipList"),timelineEl=$("#editorTimelineList"),count=$("#editorClipCount"),state=$("#editorPlanState"),timelineCount=$("#editorTimelineCount"),build=$("#editorBuildPlan"),approve=$("#editorApprovePlan"),note=$("#editorApprovalNote"),message=$("#editorAgentMessage");
let clips=[],timeline=[],durations=new Map(),descriptions=new Map(),plan=null,approved=false,planDirty=false,objectUrls=[];
function openDb(){return new Promise((resolve,reject)=>{if(!("indexedDB"in window))return reject(Error("IndexedDB is unavailable."));const r=indexedDB.open(DB,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error("Could not open the local clip library."));});}
async function readClips(){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readonly"),r=tx.objectStore(STORE).getAll();r.onsuccess=()=>resolve((r.result||[]).sort((a,b)=>a.createdAt-b.createdAt));r.onerror=()=>reject(r.error||Error("Could not read clips."));tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error||Error("Clip library read failed."));};});}
function formatBytes(n){return n<1048576?Math.max(1,Math.round(n/1024))+" KB":(n/1048576).toFixed(1)+" MB";}
function seconds(n){return Number.isFinite(n)?Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0"):"Loading duration…";}
function resetApproval(){approved=false;exportButton.disabled=true;bundleButton.disabled=true;approve.disabled=!timeline.length||planDirty;approve.textContent="Approve editing plan";if(planDirty){state.textContent="Clip notes changed · regenerate plan";note.textContent="The footage descriptions or episode brief changed. Generate a fresh AI plan before approval.";}else{state.textContent=timeline.length?"AI proposal · awaiting your review":"No AI plan yet";note.textContent="Approval records your decision only. No upload or rendering will start.";}}
function markDirty(){if(!plan)return;planDirty=true;resetApproval();message.textContent="Your story brief or clip descriptions changed. Generate a fresh AI editing plan to use the updated information.";}
function renderClips(){objectUrls.forEach(URL.revokeObjectURL);objectUrls=[];clipEl.replaceChildren();count.textContent=clips.length+(clips.length===1?" clip available":" clips available");build.disabled=!clips.length;if(!clips.length){const e=document.createElement("div");e.className="editor-agent-empty";e.textContent="No imported clips yet. Generate videos in TAAFT, download them, and import them in the panel above.";clipEl.append(e);return;}
clips.forEach(c=>{const card=document.createElement("article");card.className="editor-clip-card";const name=document.createElement("strong");name.textContent=c.title||c.fileName||"Untitled clip";const meta=document.createElement("span");meta.textContent=formatBytes(c.size||0)+" · "+new Date(c.createdAt).toLocaleString();const video=document.createElement("video");video.controls=true;video.preload="metadata";video.playsInline=true;const src=URL.createObjectURL(c.blob);objectUrls.push(src);video.src=src;const duration=document.createElement("span");duration.className="editor-clip-duration";duration.textContent=seconds(durations.get(c.id));video.addEventListener("loadedmetadata",()=>{durations.set(c.id,video.duration);duration.textContent="Duration · "+seconds(video.duration);},{once:true});video.addEventListener("error",()=>{duration.textContent="Preview unavailable";},{once:true});
const label=document.createElement("label");label.className="editor-field editor-clip-description";label.textContent="What can we see happening in this clip?";const input=document.createElement("textarea");input.rows=3;input.maxLength=500;input.placeholder="Describe only what is visibly happening: who or what is on screen, action, setting, camera movement, and any important visual detail.";input.value=descriptions.get(c.id)||"";input.addEventListener("input",()=>{descriptions.set(c.id,input.value);markDirty();});label.append(input);card.append(name,meta,duration,video,label);clipEl.append(card);});}
function addList(parent,title,items){if(!Array.isArray(items)||!items.length)return;const block=document.createElement("div");block.className="editor-extra-block";const h=document.createElement("strong");h.textContent=title;const ul=document.createElement("ul");items.forEach(t=>{const li=document.createElement("li");li.textContent=t;ul.append(li);});block.append(h,ul);parent.append(block);}
function renderTimeline(){timelineEl.replaceChildren();timelineCount.textContent=timeline.length?timeline.length+" scenes · "+timeline.filter(x=>x.include).length+" included":"Not created";if(!timeline.length){const e=document.createElement("div");e.className="editor-agent-empty";e.textContent="Describe your clips, then generate an AI editing plan.";timelineEl.append(e);approve.disabled=true;return;}
timeline.forEach((item,i)=>{const row=document.createElement("article");row.className="editor-timeline-item"+(item.include?"":" excluded");const top=document.createElement("div");top.className="editor-scene-top";const heading=document.createElement("strong");heading.textContent="Scene "+(i+1)+" · "+item.scene_role+" — "+item.source_title;const toggle=document.createElement("label");toggle.className="editor-include-toggle";const check=document.createElement("input");check.type="checkbox";check.checked=item.include;check.addEventListener("change",()=>{item.include=check.checked;resetApproval();renderTimeline();});toggle.append(check,document.createTextNode(" Include"));top.append(heading,toggle);
const meta=document.createElement("p");meta.className="editor-scene-meta";meta.textContent="Trim "+seconds(item.trim_start_seconds)+"–"+seconds(item.trim_end_seconds)+" · "+item.transition.replace("_"," ");const details=document.createElement("div");details.className="editor-scene-details";[[ "Narration",item.narration],["Sound design",item.sound_design],["On-screen text",item.on_screen_text],["Why this edit",item.editorial_reason]].forEach(([label,value])=>{if(!value)return;const p=document.createElement("p");const b=document.createElement("b");b.textContent=label+": ";p.append(b,document.createTextNode(value));details.append(p);});
const controls=document.createElement("div");controls.className="editor-order-controls";[["Move up",-1],["Move down",1]].forEach(([txt,d])=>{const b=document.createElement("button");b.type="button";b.className="editor-agent-button";b.textContent=txt;b.disabled=i+d<0||i+d>=timeline.length;b.addEventListener("click",()=>{const j=i+d;[timeline[i],timeline[j]]=[timeline[j],timeline[i]];resetApproval();renderTimeline();});controls.append(b);});row.append(top,meta,details,controls);timelineEl.append(row);});resetApproval();}
async function generatePlan(){if(!clips.length)return;const brief=$("#editorEpisodeBrief").value.trim();if(!brief){message.textContent="Describe the story and goal first.";$("#editorEpisodeBrief").focus();return;}const missing=clips.filter(c=>!(descriptions.get(c.id)||"").trim());if(missing.length){message.textContent="Please describe what is visible in each clip. That helps the AI avoid inventing footage.";return;}const unavailable=clips.filter(c=>!Number.isFinite(durations.get(c.id))||durations.get(c.id)<=0);if(unavailable.length){message.textContent="Wait for each clip's duration to load, then try again.";return;}
build.disabled=true;build.textContent="Planning your edit…";message.textContent="The Video Editor Agent is building an editing proposal from your story and clip descriptions.";try{const response=await fetch("/api/video-editor/plan",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({brief,format:$("#editorFormat").value,target_seconds:Number($("#editorTarget").value),clips:clips.map(c=>({id:c.id,title:c.title||c.fileName||"Imported clip",duration_seconds:durations.get(c.id),description:descriptions.get(c.id)}))})});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||"The AI editing request failed ("+response.status+").");if(!data.plan||!Array.isArray(data.plan.scenes))throw Error("The AI returned an incomplete editing plan.");plan=data.plan;timeline=plan.scenes.map(scene=>({...scene,include:true}));planDirty=false;approved=false;$("#editorPlanTitle").textContent=plan.episode_title;$("#editorCreativeDirection").textContent=plan.creative_direction;const extras=$("#editorPlanExtras");extras.replaceChildren();addList(extras,"Audience-retention beats",plan.retention_beats);addList(extras,"Quality-control checks",plan.quality_checks);addList(extras,"Monetization safeguards",plan.monetization_safeguards);renderTimeline();message.textContent="AI editing proposal created. Review every scene, narration cue, trim, and safeguard before approving.";state.textContent="AI proposal · awaiting owner review";}catch(error){message.textContent=error.message||"Could not create the editing plan."; }finally{build.disabled=!clips.length;build.textContent="Generate AI editing plan";}}
build.addEventListener("click",generatePlan);
$("#editorEpisodeBrief").addEventListener("input",markDirty);
$("#editorFormat").addEventListener("change",markDirty);
$("#editorTarget").addEventListener("change",markDirty);
approve.addEventListener("click",()=>{if(!plan||planDirty||!timeline.some(x=>x.include)){message.textContent="Generate a current plan and include at least one scene before approval.";return;}approved=true;approve.disabled=true;exportButton.disabled=false;bundleButton.disabled=false;approve.textContent="Editing plan approved";state.textContent="Owner-approved proposal · not rendered";note.textContent="You approved this edit proposal in the browser. No clip was uploaded, changed, or rendered.";message.textContent="Editing proposal approved locally. Rendering is not connected yet.";});
const exportButton=$("#editorExportPackage");
function safeFilePart(value){return String(value||"episode").normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"episode";}
function buildApprovedPayload(bundlePaths=null){
 if(!approved||planDirty||!plan)throw Error("Approve a current editing plan before exporting.");
 const included=timeline.filter(item=>item.include);
 if(!included.length)throw Error("Include at least one scene before exporting.");
 const clipById=new Map(clips.map(clip=>[clip.id,clip]));
 let cursor=0;
 const scenes=included.map((item,index)=>{
  const source=clipById.get(item.clip_id);
  if(!source)throw Error("A source clip is missing from the local library. Refresh the clip list and rebuild the plan.");
  const duration=Math.max(0,item.trim_end_seconds-item.trim_start_seconds);
  const scene={order:index+1,clip_id:item.clip_id,source_file_name:source.fileName||source.title||"Imported clip",source_title:item.source_title,source_duration_seconds:item.source_duration_seconds,trim_start_seconds:item.trim_start_seconds,trim_end_seconds:item.trim_end_seconds,planned_duration_seconds:Number(duration.toFixed(2)),timeline_start_seconds:Number(cursor.toFixed(2)),timeline_end_seconds:Number((cursor+duration).toFixed(2)),transition:item.transition,narration:item.narration,sound_design:item.sound_design,on_screen_text:item.on_screen_text,editorial_reason:item.editorial_reason};
  if(bundlePaths)scene.bundle_path=bundlePaths.get(item.clip_id);
  cursor+=duration;return scene;
 });
 return {schema:"ai-factory-edit-package",schema_version:1,created_at:new Date().toISOString(),status:"owner_approved_edit_proposal_not_rendered",episode:{title:plan.episode_title,creative_direction:plan.creative_direction,format:$("#editorFormat").value==="vertical"?"9:16":"16:9",target_duration_seconds:plan.target_duration_seconds,planned_footage_seconds:Number(cursor.toFixed(2))},rendering:{status:"not_connected",video_files_included:!!bundlePaths,source_files_remain_in_owner_browser:true,visual_footage_analysis:"not_performed",notes:"This package contains approved edit instructions. A future renderer must resolve each bundle_path to its included source clip, apply trims/transitions, create original narration, mix original or properly licensed audio, add captions, and perform quality checks. This export does not upload, render, or publish."},scenes,retention_beats:plan.retention_beats||[],quality_checks:plan.quality_checks||[],monetization_safeguards:plan.monetization_safeguards||[]};
}
function downloadBlob(blob,fileName){
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=fileName;a.style.display="none";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function exportApprovedPackage(){
 const payload=buildApprovedPayload();
 downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),safeFilePart(plan.episode_title)+"-edit-package.json");
 message.textContent="Approved edit instructions exported locally. No video files were uploaded or rendered.";
}
function crc32(bytes){
 let crc=0xffffffff;
 for(let i=0;i<bytes.length;i++){crc^=bytes[i];for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
function zipU16(view,offset,value){view.setUint16(offset,value,true);}
function zipU32(view,offset,value){view.setUint32(offset,value>>>0,true);}
async function createStoredZip(entries){
 const encoder=new TextEncoder(),parts=[],central=[];let offset=0;
 const now=new Date(),time=((now.getHours()<<11)|(now.getMinutes()<<5)|(Math.floor(now.getSeconds()/2)))>>>0,date=(((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate())>>>0;
 for(const entry of entries){
  const name=encoder.encode(entry.name),data=entry.bytes instanceof Uint8Array?entry.bytes:new Uint8Array(entry.bytes);
  if(name.length>65535||data.length>0xffffffff||offset>0xffffffff)throw Error("The selected clips are too large for this ZIP format.");
  const crc=crc32(data),local=new Uint8Array(30+name.length),lv=new DataView(local.buffer);
  zipU32(lv,0,0x04034b50);zipU16(lv,4,20);zipU16(lv,6,0x0800);zipU16(lv,8,0);zipU16(lv,10,time);zipU16(lv,12,date);zipU32(lv,14,crc);zipU32(lv,18,data.length);zipU32(lv,22,data.length);zipU16(lv,26,name.length);zipU16(lv,28,0);local.set(name,30);parts.push(local,data);
  const record=new Uint8Array(46+name.length),cv=new DataView(record.buffer);
  zipU32(cv,0,0x02014b50);zipU16(cv,4,20);zipU16(cv,6,20);zipU16(cv,8,0x0800);zipU16(cv,10,0);zipU16(cv,12,time);zipU16(cv,14,date);zipU32(cv,16,crc);zipU32(cv,20,data.length);zipU32(cv,24,data.length);zipU16(cv,28,name.length);zipU16(cv,30,0);zipU16(cv,32,0);zipU16(cv,34,0);zipU16(cv,36,0);zipU32(cv,38,0);zipU32(cv,42,offset);record.set(name,46);central.push(record);offset+=local.length+data.length;
 }
 const centralSize=central.reduce((sum,item)=>sum+item.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);
 zipU32(ev,0,0x06054b50);zipU16(ev,4,0);zipU16(ev,6,0);zipU16(ev,8,entries.length);zipU16(ev,10,entries.length);zipU32(ev,12,centralSize);zipU32(ev,16,offset);zipU16(ev,20,0);
 return new Blob([...parts,...central,end],{type:"application/zip"});
}
async function exportApprovedBundle(){
 const included=timeline.filter(item=>item.include),clipById=new Map(clips.map(clip=>[clip.id,clip]));
 if(!approved||planDirty||!plan||!included.length)throw Error("Approve a current editing plan with at least one included scene first.");
 const selected=[...new Set(included.map(item=>item.clip_id))].map(id=>clipById.get(id));
 if(selected.some(item=>!item||!(item.blob instanceof Blob)))throw Error("One of the selected source video files is missing. Refresh the local clip library.");
 const totalBytes=selected.reduce((sum,item)=>sum+(item.blob.size||0),0);
 if(totalBytes>60*1024*1024)throw Error("These clips total more than 60 MB. iPhone browsers need extra memory to assemble a ZIP, so export the edit instructions separately or select fewer/smaller clips.");
 bundleButton.disabled=true;bundleButton.textContent="Preparing local ZIP…";message.textContent="Packaging your selected clips and approved edit instructions locally. Keep this page open.";
 try{
  const entries=[],paths=new Map(),usedNames=new Set();
  for(let i=0;i<selected.length;i++){
   const source=selected[i],extension=((source.fileName||"").match(/\.([a-zA-Z0-9]{1,8})$/)||[])[1]||"mp4";
   let base=safeFilePart(source.fileName||source.title||("clip-"+(i+1)));base=base.replace(/\.[^.]+$/,"")||("clip-"+(i+1));
   let name="clips/"+String(i+1).padStart(2,"0")+"-"+base+"."+extension.toLowerCase();
   while(usedNames.has(name))name="clips/"+String(i+1).padStart(2,"0")+"-"+base+"-"+(usedNames.size+1)+"."+extension.toLowerCase();
   usedNames.add(name);paths.set(source.id,name);
   entries.push({name,bytes:new Uint8Array(await source.blob.arrayBuffer())});
  }
  const payload=buildApprovedPayload(paths);
  entries.unshift({name:"edit-package.json",bytes:new TextEncoder().encode(JSON.stringify(payload,null,2))});
  entries.push({name:"README.txt",bytes:new TextEncoder().encode("AI Factory approved edit bundle\n\nThis ZIP contains original imported source clips and edit-package.json.\nIt is not a rendered video. No media was uploaded during export.\nA compatible renderer must use each scene.bundle_path to locate its source clip.\nThe edit plan records owner approval, but does not authorize publishing.\n")});
  const blob=await createStoredZip(entries);
  downloadBlob(blob,safeFilePart(plan.episode_title)+"-clips-and-edit-plan.zip");
  message.textContent="Local ZIP created with "+selected.length+" source clip(s) and the approved edit plan. Nothing was uploaded or rendered.";
 }finally{bundleButton.disabled=!approved||planDirty;bundleButton.textContent="Export clips + edit plan (.zip)";}
}
const bundleButton=$("#editorExportBundle");
exportButton.addEventListener("click",()=>{try{exportApprovedPackage();}catch(error){message.textContent=error.message||"Could not export the edit package.";}});
bundleButton.addEventListener("click",()=>{exportApprovedBundle().catch(error=>{message.textContent=error.message||"Could not create the local ZIP bundle.";bundleButton.disabled=!approved||planDirty;bundleButton.textContent="Export clips + edit plan (.zip)";});});
async function refresh(){try{clips=await readClips();renderClips();}catch(error){clipEl.replaceChildren();const e=document.createElement("div");e.className="editor-agent-empty";e.textContent="Cannot access the TAAFT clip library: "+(error.message||"unknown error");clipEl.append(e);count.textContent="Clip library unavailable";build.disabled=true;}}
refresh();window.addEventListener("focus",refresh);
})();