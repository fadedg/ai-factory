/* Agent 02: automated YouTube Shorts editing with owner final-video review. */
(() => {
"use strict";
const DB="ai-factory-taaft-clips", STORE="clips", studio=document.getElementById("videoStudio");
if(!studio||document.getElementById("videoEditorAgent"))return;
const panel=document.createElement("section");panel.id="videoEditorAgent";panel.className="editor-agent-panel";
panel.innerHTML=`<div class="editor-agent-status">AGENT 02 · AI VIDEO EDITOR</div><h2>Video Editor Agent</h2>
<p class="editor-agent-lead">Automatically analyze imported footage, build a vertical YouTube Short, prepare narration and captions, and package the finished edit for Kaggle. You review the rendered video at the end.</p>
<div class="editor-agent-notice"><strong>Privacy and limits:</strong> Clips stay in this device’s library unless you tap <em>Analyze video + sound</em>. That action sends the selected clip to Cloudflare Workers AI for processing. This first version accepts MP4/WebM clips up to 16 MB and 60 seconds. AI observations can be wrong, so review the generated description. No clips are uploaded during ordinary browsing, and analysis does not render or publish.</div>
<div class="editor-brief-grid">
<label class="editor-field editor-field-wide">Episode story and goal<textarea id="editorEpisodeBrief" rows="3" maxlength="700" placeholder="Example: An ordinary person discovers they can see five seconds into the future. Build suspense, show the first consequences, and end on a strong twist."></textarea></label>
<label class="editor-field">Video format<select id="editorFormat"><option value="vertical">Vertical · 9:16</option></select></label>
<label class="editor-field">Target length<select id="editorTarget"><option value="30">30 seconds</option><option value="45">45 seconds</option><option value="60" selected>60 seconds</option><option value="90">90 seconds</option><option value="180">3 minutes</option></select></label>
</div>
<div class="editor-agent-toolbar"><div><strong id="editorClipCount">Checking clips…</strong><span id="editorPlanState">No AI plan yet</span></div><button class="editor-agent-button primary" id="editorAutoEdit" type="button" disabled>Auto-edit my YouTube Short</button><button class="editor-agent-button" id="editorBuildPlan" type="button" disabled>Build plan manually</button></div>
<div id="editorClipList" class="editor-clip-list" aria-live="polite"><div class="editor-agent-empty">Checking local clip library…</div></div>
<section class="editor-timeline"><div class="editor-timeline-head"><h3 id="editorPlanTitle">AI editing proposal</h3><span id="editorTimelineCount">Not created</span></div>
<p id="editorCreativeDirection" class="editor-creative-direction"></p>
<div id="editorTimelineList" class="editor-timeline-list"><div class="editor-agent-empty">Describe your clips, then generate an AI editing plan.</div></div>
<div id="editorPlanExtras" class="editor-plan-extras"></div>
<div class="editor-approval-row"><p id="editorApprovalNote">Review the proposed edit. Approval records your decision only; it does not render a video.</p><button class="editor-agent-button primary" id="editorApprovePlan" type="button" disabled>Approve editing plan</button></div>
<label class="editor-field editor-field-wide">Optional background music (use only audio you created or are licensed to use)<input id="editorBackgroundMusic" type="file" accept="audio/*"></label><div class="editor-export-row"><button class="editor-agent-button" id="editorExportPackage" type="button" disabled>Export edit instructions (.json)</button><button class="editor-agent-button" id="editorExportBundle" type="button" disabled>Export clips + edit plan (.zip)</button><button class="editor-agent-button primary" id="editorSubmitRender" type="button" disabled>Submit approved edit to Video Jobs</button><span>The ZIP is assembled locally and is not uploaded. Submit the render job only after approving this edit; then upload the ZIP as a private Kaggle Dataset. Rendering runs separately in Kaggle; generated narration sends the approved script text to the free online Edge TTS service. Use only music you own or have rights to use.</span><a href="https://github.com/fadedg/ai-factory/blob/feature/taaft-manual-handoff/kaggle/TAAFT_RENDERER.md" target="_blank" rel="noopener">Open Kaggle rendering guide</a></div>
<p id="editorAgentMessage" class="editor-agent-message" role="status" aria-live="polite"></p></section>`;
const handoff=document.getElementById("taaftManualHandoff");if(handoff)handoff.after(panel);else studio.append(panel);
const $=s=>panel.querySelector(s),clipEl=$("#editorClipList"),timelineEl=$("#editorTimelineList"),count=$("#editorClipCount"),state=$("#editorPlanState"),timelineCount=$("#editorTimelineCount"),build=$("#editorBuildPlan"),approve=$("#editorApprovePlan"),note=$("#editorApprovalNote"),message=$("#editorAgentMessage");
let clips=[],timeline=[],durations=new Map(),descriptions=new Map(),analyzed=new Set(),plan=null,approved=false,planDirty=false,objectUrls=[];
function openDb(){return new Promise((resolve,reject)=>{if(!("indexedDB"in window))return reject(Error("IndexedDB is unavailable."));const r=indexedDB.open(DB,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error("Could not open the local clip library."));});}
async function readClips(){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readonly"),r=tx.objectStore(STORE).getAll();r.onsuccess=()=>resolve((r.result||[]).sort((a,b)=>a.createdAt-b.createdAt));r.onerror=()=>reject(r.error||Error("Could not read clips."));tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error||Error("Clip library read failed."));};});}
async function saveClipAnalysis(id,analysis){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite"),store=tx.objectStore(STORE),request=store.get(id);request.onsuccess=()=>{if(!request.result){tx.abort();return;}store.put({...request.result,aiAnalysis:analysis});};request.onerror=()=>{db.close();reject(request.error||Error("Could not save clip analysis."));};tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error||Error("Could not save clip analysis."));};tx.onabort=()=>{db.close();reject(tx.error||Error("Clip analysis save was interrupted."));};});}
function formatBytes(n){return n<1048576?Math.max(1,Math.round(n/1024))+" KB":(n/1048576).toFixed(1)+" MB";}
function seconds(n){return Number.isFinite(n)?Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0"):"Loading duration…";}
function resetApproval(){approved=false;exportButton.disabled=true;bundleButton.disabled=true;submitRenderButton.disabled=true;approve.disabled=!timeline.length||planDirty;approve.textContent="Approve editing plan";if(planDirty){state.textContent="Clip notes changed · regenerate plan";note.textContent="The footage descriptions or episode brief changed. Generate a fresh AI plan before approval.";}else{state.textContent=timeline.length?"AI proposal · awaiting your review":"No AI plan yet";note.textContent="Approval records your decision only. No upload or rendering will start.";}}
function markDirty(){if(!plan)return;planDirty=true;resetApproval();message.textContent="Your story brief or clip descriptions changed. Generate a fresh AI editing plan to use the updated information.";}
function renderClips(){objectUrls.forEach(URL.revokeObjectURL);objectUrls=[];clipEl.replaceChildren();count.textContent=clips.length+(clips.length===1?" clip available":" clips available");build.disabled=!clips.length;$("#editorAutoEdit").disabled=!clips.length;if(!clips.length){const e=document.createElement("div");e.className="editor-agent-empty";e.textContent="No imported clips yet. Generate videos in TAAFT, download them, and import them in the panel above.";clipEl.append(e);return;}
clips.forEach(c=>{const card=document.createElement("article");card.className="editor-clip-card";const name=document.createElement("strong");name.textContent=c.title||c.fileName||"Untitled clip";const meta=document.createElement("span");meta.textContent=formatBytes(c.size||0)+" · "+new Date(c.createdAt).toLocaleString();const video=document.createElement("video");video.controls=true;video.preload="metadata";video.playsInline=true;const src=URL.createObjectURL(c.blob);objectUrls.push(src);video.src=src;const duration=document.createElement("span");duration.className="editor-clip-duration";duration.textContent=seconds(durations.get(c.id));video.addEventListener("loadedmetadata",()=>{durations.set(c.id,video.duration);duration.textContent="Duration · "+seconds(video.duration);},{once:true});video.addEventListener("error",()=>{duration.textContent="Preview unavailable";},{once:true});
const analyzeButton=document.createElement("button");analyzeButton.type="button";analyzeButton.className="editor-agent-button";analyzeButton.textContent=analyzed.has(c.id)?"Analyze again":"Analyze video + sound";analyzeButton.disabled=true;const analysisStatus=document.createElement("p");analysisStatus.className="editor-agent-message";analysisStatus.textContent=analyzed.has(c.id)?"AI analysis available. Review or correct the description below.":"The AI has not analyzed this clip yet.";const label=document.createElement("label");label.className="editor-field editor-clip-description";label.textContent="AI-generated understanding (you can correct it)";const input=document.createElement("textarea");input.rows=4;input.maxLength=1400;input.placeholder="Tap Analyze video + sound. The AI will inspect the actual clip and fill this in.";input.value=descriptions.get(c.id)||"";input.addEventListener("input",()=>{descriptions.set(c.id,input.value);markDirty();});const updateAnalyzeButton=()=>{const d=durations.get(c.id),type=c.type||c.blob?.type||"";const supportedType=["video/mp4","video/webm"].includes(type);const okay=supportedType&&(c.size||c.blob?.size||0)<=16*1024*1024&&Number.isFinite(d)&&d>0&&d<=60;analyzeButton.disabled=!okay;if(!supportedType)analysisStatus.textContent="This first version needs an MP4 or WebM clip.";else if((c.size||c.blob?.size||0)>16*1024*1024)analysisStatus.textContent="This clip is over the 16 MB analysis limit.";else if(Number.isFinite(d)&&d>60)analysisStatus.textContent="This clip is over the 60-second analysis limit.";};video.addEventListener("loadedmetadata",updateAnalyzeButton,{once:true});analyzeButton.addEventListener("click",async()=>{const d=durations.get(c.id);if(!Number.isFinite(d)||d>60||(c.size||c.blob?.size||0)>16*1024*1024)return;analyzeButton.disabled=true;analyzeButton.textContent="Analyzing video + sound…";analysisStatus.textContent="Sending this clip to Cloudflare Workers AI for multimodal analysis. Keep this page open.";try{const uploadType=c.type||c.blob?.type||"video/mp4";const response=await fetch("/api/video-editor/analyze",{method:"POST",credentials:"same-origin",headers:{"Content-Type":uploadType,"X-Clip-Duration":String(d),"X-Clip-Title":encodeURIComponent(c.title||c.fileName||"Imported clip"),"X-Episode-Brief":encodeURIComponent($("#editorEpisodeBrief").value.trim())},body:c.blob});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||"Video analysis failed ("+response.status+").");if(!data.analysis||typeof data.analysis.description!=="string")throw Error("The AI returned an incomplete clip analysis.");await saveClipAnalysis(c.id,data.analysis);descriptions.set(c.id,data.analysis.description);analyzed.add(c.id);input.value=data.analysis.description;analyzeButton.textContent="Analyze again";analysisStatus.textContent="AI analyzed the video and soundtrack. Review the description and correct anything inaccurate.";markDirty();}catch(error){analysisStatus.textContent=error.message||"Could not analyze this clip.";analyzeButton.textContent="Try analysis again";}finally{updateAnalyzeButton();if(analyzed.has(c.id))analyzeButton.textContent="Analyze again";}});label.append(input);card.append(name,meta,duration,video,analyzeButton,analysisStatus,label);clipEl.append(card);updateAnalyzeButton();});}
function addList(parent,title,items){if(!Array.isArray(items)||!items.length)return;const block=document.createElement("div");block.className="editor-extra-block";const h=document.createElement("strong");h.textContent=title;const ul=document.createElement("ul");items.forEach(t=>{const li=document.createElement("li");li.textContent=t;ul.append(li);});block.append(h,ul);parent.append(block);}
function renderTimeline(){
 timelineEl.replaceChildren();
 timelineCount.textContent=timeline.length?timeline.length+" scenes · "+timeline.filter(x=>x.include).length+" included":"Not created";
 if(!timeline.length){const e=document.createElement("div");e.className="editor-agent-empty";e.textContent="Describe your clips, then generate an AI editing plan.";timelineEl.append(e);approve.disabled=true;return;}
 timeline.forEach((item,i)=>{
  const row=document.createElement("article");row.className="editor-timeline-item"+(item.include?"":" excluded");
  const top=document.createElement("div");top.className="editor-scene-top";
  const heading=document.createElement("strong");heading.textContent="Scene "+(i+1)+" · "+item.scene_role+" — "+item.source_title;
  const toggle=document.createElement("label");toggle.className="editor-include-toggle";
  const check=document.createElement("input");check.type="checkbox";check.checked=item.include;
  check.addEventListener("change",()=>{item.include=check.checked;resetApproval();renderTimeline();});
  toggle.append(check,document.createTextNode(" Include"));top.append(heading,toggle);
  const meta=document.createElement("p");meta.className="editor-scene-meta";
  const editors=document.createElement("div");editors.className="editor-scene-editors";
  function addField(labelText,property,tag="textarea",type="text"){
   const label=document.createElement("label");label.className="editor-edit-field";label.textContent=labelText;
   const input=document.createElement(tag);if(tag==="input")input.type=type;
   input.value=item[property]??"";
   if(tag==="textarea"){input.rows=property==="narration"?3:2;input.maxLength=property==="narration"?700:300;}
   if(property==="trim_start_seconds"||property==="trim_end_seconds"){input.type="number";input.min="0";input.max=String(item.source_duration_seconds||180);input.step="0.1";}
   input.addEventListener("input",()=>{
    if(property==="trim_start_seconds"||property==="trim_end_seconds"){
     const limit=Number(item.source_duration_seconds)||180;const value=Math.max(0,Math.min(limit,Number(input.value)||0));
     if(property==="trim_start_seconds"){item.trim_start_seconds=Math.min(value,Math.max(0,item.trim_end_seconds-0.1));input.value=String(item.trim_start_seconds);}
     else{item.trim_end_seconds=Math.max(item.trim_start_seconds+0.1,Math.min(limit,value));input.value=String(item.trim_end_seconds);}
     meta.textContent="Trim "+seconds(item.trim_start_seconds)+"–"+seconds(item.trim_end_seconds)+" · "+item.transition.replace("_"," ");
    }else item[property]=input.value;
    resetApproval();
   });
   label.append(input);editors.append(label);
  }
  addField("Trim start (seconds)","trim_start_seconds","input","number");
  addField("Trim end (seconds)","trim_end_seconds","input","number");
  const transitionLabel=document.createElement("label");transitionLabel.className="editor-edit-field";transitionLabel.textContent="Transition";
  const transition=document.createElement("select");
  [["cut","Hard cut"],["fade","Fade to/from black"],["dissolve","Dissolve (rendered as cut for now)"],["match_cut","Match cut (rendered as cut for now)"]].forEach(([value,title])=>{const option=document.createElement("option");option.value=value;option.textContent=title;transition.append(option);});
  transition.value=item.transition||"cut";transition.addEventListener("change",()=>{item.transition=transition.value;meta.textContent="Trim "+seconds(item.trim_start_seconds)+"–"+seconds(item.trim_end_seconds)+" · "+item.transition.replace("_"," ");resetApproval();});transitionLabel.append(transition);editors.append(transitionLabel);
  addField("Narration script","narration");
  addField("On-screen text / caption","on_screen_text");
  addField("Sound-design direction","sound_design");
  const sfxLabel=document.createElement("label");sfxLabel.className="editor-edit-field";sfxLabel.textContent="Optional sound effect audio (only use audio you own or are licensed to use)";
  const sfxInput=document.createElement("input");sfxInput.type="file";sfxInput.accept="audio/*";
  const sfxStatus=document.createElement("small");sfxStatus.textContent=item.soundEffectFileName?"Attached: "+item.soundEffectFileName:"No sound effect attached";
  sfxInput.addEventListener("change",()=>{const file=sfxInput.files?.[0];if(file){item.soundEffectBlob=file;item.soundEffectFileName=file.name;sfxStatus.textContent="Attached: "+file.name;resetApproval();}});
  sfxLabel.append(sfxInput,sfxStatus);editors.append(sfxLabel);
  const controls=document.createElement("div");controls.className="editor-order-controls";
  [["Move up",-1],["Move down",1]].forEach(([txt,d])=>{const b=document.createElement("button");b.type="button";b.className="editor-agent-button";b.textContent=txt;b.disabled=i+d<0||i+d>=timeline.length;b.addEventListener("click",()=>{const j=i+d;[timeline[i],timeline[j]]=[timeline[j],timeline[i]];resetApproval();renderTimeline();});controls.append(b);});
  row.append(top,meta,editors,controls);timelineEl.append(row);
 });
 resetApproval();
}
async function generatePlan(automatic=false){
 if(!clips.length)return false;
 const brief=$("#editorEpisodeBrief").value.trim();
 if(!brief){message.textContent="Describe the story and goal first.";$("#editorEpisodeBrief").focus();return false;}
 const missing=clips.filter(c=>!analyzed.has(c.id));
 if(missing.length){message.textContent="Analyze every imported clip before creating the edit.";return false;}
 const unavailable=clips.filter(c=>!Number.isFinite(durations.get(c.id))||durations.get(c.id)<=0);
 if(unavailable.length){message.textContent="Wait for each clip's duration to load, then try again.";return false;}
 const target=Math.min(180,Math.max(15,Number($("#editorTarget").value)||60));
 build.disabled=true;$("#editorAutoEdit").disabled=true;build.textContent="Planning your Short…";
 message.textContent="The Video Editor Agent is creating a vertical, original, monetization-conscious YouTube Short.";
 try{
  const response=await fetch("/api/video-editor/plan",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({brief,format:"vertical",target_seconds:target,clips:clips.map(c=>({id:c.id,title:c.title||c.fileName||"Imported clip",duration_seconds:durations.get(c.id),description:descriptions.get(c.id)}))})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||"The AI editing request failed ("+response.status+").");
  if(!data.plan||!Array.isArray(data.plan.scenes))throw Error("The AI returned an incomplete editing plan.");
  plan=data.plan;timeline=plan.scenes.map(scene=>({...scene,include:true}));planDirty=false;approved=!!automatic;
  $("#editorPlanTitle").textContent=plan.episode_title;$("#editorCreativeDirection").textContent=plan.creative_direction;
  const extras=$("#editorPlanExtras");extras.replaceChildren();
  addList(extras,"Audience-retention beats",plan.retention_beats);
  addList(extras,"Quality-control checks",plan.quality_checks);
  addList(extras,"Monetization safeguards",plan.monetization_safeguards);
  renderTimeline();
  if(automatic){
   approved=true;exportButton.disabled=false;bundleButton.disabled=false;submitRenderButton.disabled=false;
   approve.disabled=true;approve.textContent="Automated edit ready";
   state.textContent="Automated Short edit · ready for final video review";
   note.textContent="The agent selected and arranged the footage automatically. No timeline approval is required; review the rendered MP4 before publishing.";
   message.textContent="Automatic edit complete. Your vertical Short package is ready. Download the clips + edit plan ZIP, then run the existing Kaggle renderer.";
  }else{
   message.textContent="AI editing proposal created. Review every scene before approving.";
   state.textContent="AI proposal · awaiting owner review";
  }
  return true;
 }catch(error){message.textContent=error.message||"Could not create the editing plan.";return false;}
 finally{build.disabled=!clips.length;$("#editorAutoEdit").disabled=!clips.length;build.textContent="Build plan manually";}
}
async function autoEditShort(){
 const brief=$("#editorEpisodeBrief").value.trim();
 if(!brief){message.textContent="Add the approved Production Manager story brief first.";$("#editorEpisodeBrief").focus();return;}
 if(!clips.length||clips.length>12){message.textContent="Import between 1 and 12 clips for one Short.";return;}
 const unsupported=clips.find(c=>!["video/mp4","video/webm"].includes(c.type||c.blob?.type||"")||(c.size||c.blob?.size||0)>16*1024*1024||!Number.isFinite(durations.get(c.id))||durations.get(c.id)<=0||durations.get(c.id)>60);
 if(unsupported){message.textContent="Each clip must be MP4/WebM, no larger than 16 MB, and no longer than 60 seconds. Wait for durations to load.";return;}
 const autoButton=$("#editorAutoEdit");autoButton.disabled=true;build.disabled=true;
 try{
  for(let i=0;i<clips.length;i++){
   const c=clips[i];
   if(analyzed.has(c.id))continue;
   message.textContent="Automatically analyzing clip "+(i+1)+" of "+clips.length+": "+(c.title||c.fileName||"Imported clip");
   const response=await fetch("/api/video-editor/analyze",{method:"POST",credentials:"same-origin",headers:{"Content-Type":c.type||c.blob.type,"X-Clip-Duration":String(durations.get(c.id)),"X-Clip-Title":encodeURIComponent(c.title||c.fileName||"Imported clip"),"X-Episode-Brief":encodeURIComponent(brief)},body:c.blob});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||"Clip analysis failed ("+response.status+").");
   if(!data.analysis||typeof data.analysis.description!=="string")throw Error("The AI returned an incomplete clip analysis.");
   await saveClipAnalysis(c.id,data.analysis);descriptions.set(c.id,data.analysis.description);analyzed.add(c.id);
  }
  renderClips();
  const completed=await generatePlan(true);
  if(!completed)throw Error("The automatic edit could not be completed. Review the message above and try again.");
 }catch(error){message.textContent=error.message||"Automatic editing failed. Your imported clips remain saved locally.";}
 finally{autoButton.disabled=!clips.length;build.disabled=!clips.length;}
}
$("#editorAutoEdit").addEventListener("click",autoEditShort);
build.addEventListener("click",()=>generatePlan(false));
$("#editorEpisodeBrief").addEventListener("input",markDirty);
$("#editorFormat").addEventListener("change",markDirty);
$("#editorTarget").addEventListener("change",markDirty);
approve.addEventListener("click",()=>{if(!plan||planDirty||!timeline.some(x=>x.include)){message.textContent="Generate a current plan and include at least one scene before approval.";return;}approved=true;approve.disabled=true;exportButton.disabled=false;bundleButton.disabled=false;submitRenderButton.disabled=false;approve.textContent="Editing plan approved";state.textContent="Owner-approved proposal · not rendered";note.textContent="You approved this edit proposal in the browser. No clip was uploaded, changed, or rendered.";message.textContent="Editing proposal approved locally. You can now submit a separate render request for approval in Video Jobs." ;});
const exportButton=$("#editorExportPackage");
function safeFilePart(value){return String(value||"episode").normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"episode";}
function buildApprovedPayload(bundlePaths=null,musicPath=null,sfxPaths=null){
 if(!approved||planDirty||!plan)throw Error("Approve a current editing plan before exporting.");
 const included=timeline.filter(item=>item.include);
 if(!included.length)throw Error("Include at least one scene before exporting.");
 const clipById=new Map(clips.map(clip=>[clip.id,clip]));
 let cursor=0;
 const scenes=included.map((item,index)=>{
  const source=clipById.get(item.clip_id);
  if(!source)throw Error("A source clip is missing from the local library. Refresh the clip list and rebuild the plan.");
  const duration=Math.max(0,item.trim_end_seconds-item.trim_start_seconds);
  const scene={order:index+1,clip_id:item.clip_id,source_file_name:source.fileName||source.title||"Imported clip",source_title:item.source_title,source_duration_seconds:item.source_duration_seconds,clip_analysis_summary:descriptions.get(item.clip_id)||"",trim_start_seconds:item.trim_start_seconds,trim_end_seconds:item.trim_end_seconds,planned_duration_seconds:Number(duration.toFixed(2)),timeline_start_seconds:Number(cursor.toFixed(2)),timeline_end_seconds:Number((cursor+duration).toFixed(2)),transition:item.transition,narration:item.narration,sound_design:item.sound_design,on_screen_text:item.on_screen_text,editorial_reason:item.editorial_reason};
  if(bundlePaths)scene.bundle_path=bundlePaths.get(item.clip_id);
  if(sfxPaths&&sfxPaths.has(item.clip_id))scene.sound_effect_bundle_path=sfxPaths.get(item.clip_id);
  cursor+=duration;return scene;
 });
 return {schema:"ai-factory-edit-package",schema_version:1,created_at:new Date().toISOString(),status:"automated_edit_plan_pending_owner_final_video_review",episode:{title:plan.episode_title,creative_direction:plan.creative_direction,format:$("#editorFormat").value==="vertical"?"9:16":"16:9",target_duration_seconds:plan.target_duration_seconds,planned_footage_seconds:Number(cursor.toFixed(2))},rendering:{status:"automated_edit_plan_pending_owner_final_video_review",video_files_included:!!bundlePaths,background_music_bundle_path:musicPath||null,background_music_owner_supplied:!!musicPath,source_files_remain_in_owner_browser:true,visual_footage_analysis:"cloudflare_clef_omni_video_and_audio_analysis",approval_mode:"automatic_editing_owner_reviews_final_video",notes:"The Kaggle renderer preserves source audio, can generate narration from the approved scene script, mixes owner-supplied scene sound effects and background music, creates SRT captions and can burn captions into the MP4. Optional background music is owner-supplied; use only audio you created or are licensed to use. Rendering is a separate manual step and approval does not publish."},scenes,retention_beats:plan.retention_beats||[],quality_checks:plan.quality_checks||[],monetization_safeguards:plan.monetization_safeguards||[]};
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
 const musicFile=$("#editorBackgroundMusic").files?.[0]||null;
 const totalBytes=selected.reduce((sum,item)=>sum+(item.blob.size||0)+(item.soundEffectBlob?.size||0),0)+(musicFile?.size||0);
 if(totalBytes>60*1024*1024)throw Error("These clips total more than 60 MB. iPhone browsers need extra memory to assemble a ZIP, so export the edit instructions separately or select fewer/smaller clips.");
 bundleButton.disabled=true;bundleButton.textContent="Preparing local ZIP…";message.textContent="Packaging your selected clips and approved edit instructions locally. Keep this page open.";
 try{
  const entries=[],paths=new Map(),sfxPaths=new Map(),usedNames=new Set();
  for(let i=0;i<selected.length;i++){
   const source=selected[i],extension=((source.fileName||"").match(/\.([a-zA-Z0-9]{1,8})$/)||[])[1]||"mp4";
   let base=safeFilePart(source.fileName||source.title||("clip-"+(i+1)));base=base.replace(/\.[^.]+$/,"")||("clip-"+(i+1));
   let name="clips/"+String(i+1).padStart(2,"0")+"-"+base+"."+extension.toLowerCase();
   while(usedNames.has(name))name="clips/"+String(i+1).padStart(2,"0")+"-"+base+"-"+(usedNames.size+1)+"."+extension.toLowerCase();
   usedNames.add(name);paths.set(source.id,name);
   entries.push({name,bytes:new Uint8Array(await source.blob.arrayBuffer())});
   if(source.soundEffectBlob instanceof Blob){
    const sfxExt=(source.soundEffectFileName||"effect.mp3").split(".").pop().toLowerCase();
    const sfxPath="audio/sfx-"+String(i+1).padStart(2,"0")+"."+sfxExt;
    sfxPaths.set(source.id,sfxPath);entries.push({name:sfxPath,bytes:new Uint8Array(await source.soundEffectBlob.arrayBuffer())});
   }
  }
  let musicPath=null;
  if(musicFile){const ext=(musicFile.name.split(".").pop()||"mp3").toLowerCase();musicPath="audio/background-music."+ext;entries.push({name:musicPath,bytes:new Uint8Array(await musicFile.arrayBuffer())});}
  const payload=buildApprovedPayload(paths,musicPath,sfxPaths);
  entries.unshift({name:"edit-package.json",bytes:new TextEncoder().encode(JSON.stringify(payload,null,2))});
  entries.push({name:"README.txt",bytes:new TextEncoder().encode("AI Factory approved edit bundle\\n\\nThis ZIP contains owner-approved source clips, edit instructions and optional owner-supplied background music and per-scene sound effects.\\nRun the Kaggle FFmpeg renderer to create an MP4 with source audio, narration, sound effects and captions.\\nNo media was uploaded during export. The edit plan records owner approval, but does not authorize publishing.\\n")});
  const blob=await createStoredZip(entries);
  downloadBlob(blob,safeFilePart(plan.episode_title)+"-clips-and-edit-plan.zip");
  message.textContent="Local ZIP created with "+selected.length+" source clip(s) and the approved edit plan. Nothing was uploaded or rendered.";
 }finally{bundleButton.disabled=!approved||planDirty;submitRenderButton.disabled=!approved||planDirty;bundleButton.textContent="Export clips + edit plan (.zip)";}
}
const bundleButton=$("#editorExportBundle");
const submitRenderButton=$("#editorSubmitRender");
submitRenderButton.addEventListener("click",async()=>{
 try{
  if(!approved||planDirty)throw Error("Approve the current edit plan before submitting a render job.");
  const payload=buildApprovedPayload();
  const scenes=payload.scenes.map((scene,index)=>({
   title:"Scene "+(index+1),
   duration_seconds:scene.planned_duration_seconds,
   narration:scene.narration||"",
   visual_prompt:[scene.source_file_name,scene.clip_analysis_summary,scene.editorial_reason].filter(Boolean).join(". ").slice(0,5000)||"Owner-approved imported TAAFT video clip.",
   motion_notes:scene.transition||"",
   sound_design:scene.sound_design||""
  }));
  const pack={episode_title:payload.episode.title,narration_full:scenes.map(scene=>scene.narration).filter(Boolean).join("\\n")||payload.scenes.map(scene=>scene.editorial_reason||"").join("\\n"),target_duration_seconds:payload.episode.target_duration_seconds,scenes,editing_notes:"Owner-approved edit plan. Export the matching clips-and-edit-plan ZIP from this Studio and attach it as a private Kaggle Dataset Input.",thumbnail_prompt:"Create a clean vertical thumbnail for "+payload.episode.title};
  submitRenderButton.disabled=true;submitRenderButton.textContent="Submitting…";
  const response=await fetch("/api/taaft/jobs/request",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({package:pack})});
  const data=await response.json();if(!response.ok)throw Error(data.error||"Could not submit render job.");
  submitRenderButton.textContent="Render job submitted · open Video Jobs";
  message.textContent="Render job "+data.job_id+" is waiting for your separate approval in the existing Video Jobs area. Export the clips + edit plan ZIP and attach it to the Kaggle notebook.";
 }catch(error){message.textContent=error.message||"Could not submit render job.";submitRenderButton.disabled=false;submitRenderButton.textContent="Submit approved edit to Video Jobs";}
});
exportButton.addEventListener("click",()=>{try{exportApprovedPackage();}catch(error){message.textContent=error.message||"Could not export the edit package.";}});
bundleButton.addEventListener("click",()=>{exportApprovedBundle().catch(error=>{message.textContent=error.message||"Could not create the local ZIP bundle.";bundleButton.disabled=!approved||planDirty;bundleButton.textContent="Export clips + edit plan (.zip)";});});
async function refresh(){try{clips=await readClips();for(const clip of clips){if(clip.aiAnalysis&&typeof clip.aiAnalysis.description==="string"){descriptions.set(clip.id,clip.aiAnalysis.description);analyzed.add(clip.id);}}renderClips();}catch(error){clipEl.replaceChildren();const e=document.createElement("div");e.className="editor-agent-empty";e.textContent="Cannot access the TAAFT clip library: "+(error.message||"unknown error");clipEl.append(e);count.textContent="Clip library unavailable";build.disabled=true;}}
refresh();window.addEventListener("focus",refresh);
})();