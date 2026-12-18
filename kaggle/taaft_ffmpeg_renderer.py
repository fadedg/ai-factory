#!/usr/bin/env python3
"""Render an owner-approved AI Factory edit bundle with video, narration, source audio and captions."""
from __future__ import annotations
import argparse, asyncio, json, math, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path, PurePosixPath

MAX_ARCHIVE_BYTES=300*1024*1024
MAX_CLIP_BYTES=100*1024*1024
MAX_ENTRIES=40
MAX_SCENES=12
VIDEO_EXTENSIONS={".mp4",".mov",".webm",".m4v"}
AUDIO_EXTENSIONS={".mp3",".m4a",".wav",".aac",".ogg",".flac"}

def safe_member_name(name):
    if not isinstance(name,str) or not name or "\\" in name: raise ValueError("ZIP contains an invalid file path.")
    path=PurePosixPath(name)
    if path.is_absolute() or any(p in ("",".","..") for p in path.parts): raise ValueError("ZIP contains an unsafe file path.")
    if path.parts[0] not in {"clips","audio","edit-package.json","README.txt"}: raise ValueError("ZIP contains an unexpected file.")
    return str(path)

def extract_bundle(archive,destination):
    if not archive.is_file(): raise FileNotFoundError(f"ZIP file not found: {archive}")
    if archive.stat().st_size>MAX_ARCHIVE_BYTES: raise ValueError("ZIP exceeds the 300 MB safety limit.")
    destination.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(archive) as z:
        infos=z.infolist()
        if len(infos)>MAX_ENTRIES: raise ValueError("ZIP contains too many files.")
        names=set(); total=0
        for info in infos:
            name=safe_member_name(info.filename)
            if info.is_dir(): continue
            if name in names: raise ValueError("ZIP contains duplicate file names.")
            names.add(name); total+=info.file_size
            if info.file_size>MAX_CLIP_BYTES or total>MAX_ARCHIVE_BYTES: raise ValueError("ZIP expands beyond allowed size limits.")
            mode=(info.external_attr>>16)&0o170000
            if mode not in (0,0o100000): raise ValueError("ZIP contains a non-regular file.")
        if "edit-package.json" not in names: raise ValueError("ZIP is missing edit-package.json.")
        for info in infos:
            if info.is_dir(): continue
            target=destination.joinpath(*PurePosixPath(info.filename).parts)
            target.parent.mkdir(parents=True,exist_ok=True)
            with z.open(info) as src,target.open("wb") as dst: shutil.copyfileobj(src,dst,1024*1024)
    return destination/"edit-package.json"

def load_and_validate_plan(plan_path,root):
    package=json.loads(plan_path.read_text(encoding="utf-8"))
    if package.get("schema")!="ai-factory-edit-package" or package.get("schema_version")!=1: raise ValueError("Unsupported edit-package format.")
    status=package.get("status")
    allowed_statuses={"owner_approved_edit_proposal_not_rendered","automated_edit_plan_pending_owner_final_video_review"}
    if status not in allowed_statuses: raise ValueError("Package is not ready for rendering.")
    fmt=(package.get("episode") or {}).get("format")
    if fmt not in ("9:16","16:9"): raise ValueError("Episode format must be 9:16 or 16:9.")
    if status=="automated_edit_plan_pending_owner_final_video_review" and fmt!="9:16": raise ValueError("Automated YouTube Shorts packages must use vertical 9:16 format.")
    episode=package.get("episode") or {}
    target=episode.get("target_duration_seconds")
    if status=="automated_edit_plan_pending_owner_final_video_review" and (isinstance(target,bool) or not isinstance(target,(int,float)) or target<15 or target>180): raise ValueError("Automated YouTube Shorts packages must target 15 to 180 seconds.")
    scenes=package.get("scenes")
    if not isinstance(scenes,list) or not 1<=len(scenes)<=MAX_SCENES: raise ValueError("Edit plan must contain 1 to 12 scenes.")
    checked=[]; seen=set()
    for i,s in enumerate(scenes,1):
        if not isinstance(s,dict): raise ValueError(f"Scene {i} is invalid.")
        cid=s.get("clip_id"); start=s.get("trim_start_seconds"); end=s.get("trim_end_seconds")
        if not isinstance(cid,str) or not cid or cid in seen: raise ValueError("Scene clip IDs must be unique.")
        seen.add(cid)
        if isinstance(start,bool) or isinstance(end,bool) or not isinstance(start,(int,float)) or not isinstance(end,(int,float)) or not math.isfinite(start) or not math.isfinite(end) or start<0 or end<=start or end-start>180: raise ValueError(f"Scene {i} has invalid trim points.")
        path=safe_member_name(s.get("bundle_path",""))
        if not path.startswith("clips/"): raise ValueError(f"Scene {i} must reference a bundled clip.")
        src=root.joinpath(*PurePosixPath(path).parts)
        if not src.is_file() or src.suffix.lower() not in VIDEO_EXTENSIONS: raise ValueError(f"Scene {i} source clip is missing or unsupported.")
        sfx_path=s.get("sound_effect_bundle_path")
        sfx=None
        if sfx_path:
            sfx_path=safe_member_name(sfx_path)
            if not sfx_path.startswith("audio/"): raise ValueError(f"Scene {i} sound effect must be stored under audio/.")
            sfx=root.joinpath(*PurePosixPath(sfx_path).parts)
            if not sfx.is_file() or sfx.suffix.lower() not in AUDIO_EXTENSIONS: raise ValueError(f"Scene {i} sound effect is missing or unsupported.")
        checked.append({**s,"_source":src,"_duration":float(end-start),"_sfx":sfx})
    planned_total=sum(item["_duration"] for item in checked)
    if status=="automated_edit_plan_pending_owner_final_video_review" and planned_total>180: raise ValueError("Automated YouTube Shorts edit exceeds 180 seconds.")
    rendering=package.get("rendering") or {}
    music_path=rendering.get("background_music_bundle_path")
    music=None
    if music_path:
        music_path=safe_member_name(music_path)
        if not music_path.startswith("audio/"): raise ValueError("Background music must be inside audio/.")
        music=root.joinpath(*PurePosixPath(music_path).parts)
        if not music.is_file() or music.suffix.lower() not in AUDIO_EXTENSIONS: raise ValueError("Background music file is missing or unsupported.")
    return package,checked,music

def run(cmd):
    p=subprocess.run(cmd,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    if p.returncode: raise RuntimeError("Media processing failed:\n"+p.stdout[-5000:])
    return p.stdout

def probe(path,ffprobe):
    data=json.loads(run([ffprobe,"-v","error","-show_entries","stream=codec_type,width,height,duration:format=duration","-of","json",str(path)]))
    streams=data.get("streams",[])
    return {"has_audio":any(x.get("codec_type")=="audio" for x in streams),"has_video":any(x.get("codec_type")=="video" for x in streams),"duration":float((data.get("format") or {}).get("duration") or 0),"width":next((x.get("width") for x in streams if x.get("codec_type")=="video"),None),"height":next((x.get("height") for x in streams if x.get("codec_type")=="video"),None)}

async def synthesize(text,destination,voice):
    import edge_tts
    await edge_tts.Communicate(text,voice).save(str(destination))

def srt_time(seconds):
    ms=max(0,int(round(seconds*1000))); h,ms=divmod(ms,3600000); m,ms=divmod(ms,60000); s,ms=divmod(ms,1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"

def make_captions(scenes,path):
    rows=[]; cursor=0; idx=1
    for scene in scenes:
        text=" ".join(x.strip() for x in (scene.get("narration",""),scene.get("on_screen_text","")) if isinstance(x,str) and x.strip())
        if text:
            # Readable, scene-synchronized captions. Narration and title text are included.
            words=text.split(); chunks=[" ".join(words[i:i+12]) for i in range(0,len(words),12)]
            for j,chunk in enumerate(chunks):
                start=cursor+scene["_duration"]*j/len(chunks); end=cursor+scene["_duration"]*(j+1)/len(chunks)
                rows.append(f"{idx}\n{srt_time(start)} --> {srt_time(end)}\n{chunk}\n"); idx+=1
        cursor+=scene["_duration"]
    path.write_text("\n".join(rows),encoding="utf-8")
    return len(rows)

def render(package,scenes,music,output,work,ffmpeg,ffprobe,voice,make_voice,burn_captions):
    fmt=package["episode"]["format"]; w,h=(1080,1920) if fmt=="9:16" else (1920,1080)
    video_parts=[]; audio_parts=[]; warnings=[]
    for i,scene in enumerate(scenes):
        v=work/f"video-{i:02}.mp4"; a=work/f"source-audio-{i:02}.wav"
        src=scene["_source"]; start=scene["trim_start_seconds"]; dur=scene["_duration"]
        vf=f"scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p"
        if i>0 and scene.get("transition")=="fade": vf+=",fade=t=in:st=0:d=0.35"
        if i<len(scenes)-1 and scenes[i+1].get("transition")=="fade": vf+=f",fade=t=out:st={max(0,dur-0.35):.3f}:d=0.35"
        run([ffmpeg,"-hide_banner","-y","-ss",str(start),"-i",str(src),"-t",str(dur),"-vf",vf,"-an","-c:v","libx264","-preset","veryfast","-crf","22",str(v)])
        if probe(src,ffprobe)["has_audio"]:
            run([ffmpeg,"-hide_banner","-y","-ss",str(start),"-i",str(src),"-t",str(dur),"-vn","-ac","2","-ar","48000","-c:a","pcm_s16le",str(a)])
        else:
            run([ffmpeg,"-hide_banner","-y","-f","lavfi","-i","anullsrc=channel_layout=stereo:sample_rate=48000","-t",str(dur),"-c:a","pcm_s16le",str(a)])
        narration=scene.get("narration","").strip()
        if make_voice and narration:
            voice_file=work/f"voice-{i:02}.mp3"
            asyncio.run(synthesize(narration,voice_file,voice))
            mixed=work/f"audio-{i:02}.wav"
            voice_duration=probe(voice_file,ffprobe)["duration"]
            speed=min(2.0,max(1.0,voice_duration/max(dur,0.1)))
            voice_filter=f"atempo={speed:.4f},volume=1.0" if speed>1.02 else "volume=1.0"
            if voice_duration>dur*2.0: warnings.append(f"Scene {i+1}: narration is longer than the scene and may be cut off after 2x speed-up.")
            run([ffmpeg,"-hide_banner","-y","-i",str(a),"-i",str(voice_file),"-filter_complex",f"[0:a]volume=0.35[orig];[1:a]{voice_filter}[voice];[orig][voice]amix=inputs=2:duration=first:dropout_transition=1[a]","-map","[a]","-ar","48000","-ac","2",str(mixed)])
            a=mixed
        if scene.get("_sfx"):
            sfx_mixed=work/f"audio-sfx-{i:02}.wav"
            run([ffmpeg,"-hide_banner","-y","-i",str(a),"-i",str(scene["_sfx"]),"-filter_complex",f"[0:a]volume=1.0[base];[1:a]atrim=0:{dur:.3f},apad,atrim=0:{dur:.3f},volume=0.65[sfx];[base][sfx]amix=inputs=2:duration=first:dropout_transition=1[a]","-map","[a]","-ar","48000","-ac","2",str(sfx_mixed)])
            a=sfx_mixed
        video_parts.append(v); audio_parts.append(a)
        if scene.get("transition") in {"dissolve","match_cut"}: warnings.append(f"Scene {i+1}: {scene['transition']} is currently rendered as a hard cut.")
    vlist=work/"video-list.txt"; vlist.write_text("".join(f"file '{p.as_posix()}'\n" for p in video_parts),encoding="utf-8")
    alist=work/"audio-list.txt"; alist.write_text("".join(f"file '{p.as_posix()}'\n" for p in audio_parts),encoding="utf-8")
    vconcat=work/"joined-video.mp4"; aconcat=work/"joined-audio.wav"
    run([ffmpeg,"-hide_banner","-y","-f","concat","-safe","0","-i",str(vlist),"-c","copy",str(vconcat)])
    run([ffmpeg,"-hide_banner","-y","-f","concat","-safe","0","-i",str(alist),"-c","copy",str(aconcat)])
    captions=work/"captions.srt"; caption_count=make_captions(scenes,captions)
    audio_final=work/"final-audio.wav"
    if music:
        # Keep narration and original clip audio intelligible over optional owner-supplied licensed music.
        run([ffmpeg,"-hide_banner","-y","-i",str(aconcat),"-stream_loop","-1","-i",str(music),"-filter_complex","[0:a]volume=1.0[main];[1:a]volume=0.12[music];[main][music]amix=inputs=2:duration=first:dropout_transition=2[a]","-map","[a]","-ar","48000","-ac","2",str(audio_final)])
    else: shutil.copy2(aconcat,audio_final)
    final_video=work/"captioned-video.mp4"
    if burn_captions and caption_count:
        # SRT path is generated locally; subtitles filter uses a normalized path.
        cap=str(captions).replace("\\","/").replace(":","\\:")
        run([ffmpeg,"-hide_banner","-y","-i",str(vconcat),"-vf",f"subtitles='{cap}':force_style='FontSize=18,Outline=2,Shadow=1,Alignment=2,MarginV=60'","-an","-c:v","libx264","-preset","veryfast","-crf","22",str(final_video)])
    else: shutil.copy2(vconcat,final_video)
    run([ffmpeg,"-hide_banner","-y","-i",str(final_video),"-i",str(audio_final),"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","192k","-shortest","-movflags","+faststart",str(output)])
    details=probe(output,ffprobe)
    if not details["has_video"] or not details["has_audio"] or details["duration"]<=0: raise RuntimeError("Final quality check failed: output is missing video/audio or has no duration.")
    if package.get("status")=="automated_edit_plan_pending_owner_final_video_review":
        if details["duration"]>180.5: raise RuntimeError("Final quality check failed: YouTube Short exceeds 180 seconds.")
        if details["width"]!=1080 or details["height"]!=1920: raise RuntimeError("Final quality check failed: YouTube Short must render at 1080x1920 vertical resolution.")
    expected=sum(s["_duration"] for s in scenes)
    if abs(details["duration"]-expected)>max(1.5,expected*0.03): warnings.append(f"Final duration ({details['duration']:.2f}s) differs from planned duration ({expected:.2f}s).")
    qc={"ffprobe_media_stream_check":"passed","duration_check":"passed_with_warning_if_listed"}
    try:
        video_log=run([ffmpeg,"-hide_banner","-i",str(output),"-vf","blackdetect=d=1:pix_th=0.10,freezedetect=n=-50dB:d=2","-an","-f","null","-"])
        audio_log=run([ffmpeg,"-hide_banner","-i",str(output),"-af","silencedetect=n=-50dB:d=2","-vn","-f","null","-"])
        black=re.findall(r"black_start:([0-9.]+) black_end:([0-9.]+) black_duration:([0-9.]+)",video_log)
        frozen=re.findall(r"freeze_start:\s*([0-9.]+)\s+freeze_duration:\s*([0-9.]+)",video_log)
        silence=re.findall(r"silence_start:\s*([0-9.]+)",audio_log)
        qc.update({"black_segments_over_1s":[{"start":float(x[0]),"duration":float(x[2])} for x in black],"frozen_segments_over_2s":[{"start":float(x[0]),"duration":float(x[1])} for x in frozen],"audio_silence_events":[float(x) for x in silence]})
        if black: warnings.append("Automated QC detected one or more black frames lasting at least one second; review the MP4.")
        if frozen: warnings.append("Automated QC detected one or more frozen-picture segments lasting at least two seconds; review the MP4.")
        if silence: warnings.append("Automated QC detected one or more audio-silence periods lasting at least two seconds; review the MP4.")
    except Exception as exc:
        qc["signal_scan"]="unavailable: "+str(exc)[:180]
        warnings.append("FFmpeg signal-level quality scan could not complete; review the MP4 manually.")
    return {"status":"rendered_with_audio","output_file":str(output),"output_bytes":output.stat().st_size,"scene_count":len(scenes),"format":fmt,"resolution":f"{w}x{h}","fps":30,"duration_seconds":round(details["duration"],2),"audio":"source_audio_preserved_and_scene_narration_mixed" if make_voice else "source_audio_preserved_no_generated_narration","background_music":"owner_supplied_track_mixed" if music else "not_supplied","scenes_with_owner_supplied_sound_effects":sum(1 for s in scenes if s.get("_sfx")),"narration_voice":voice if make_voice else None,"captions":{"sidecar_srt":str(captions),"caption_count":caption_count,"burned_in":bool(burn_captions and caption_count)},"quality_control":qc,"warnings":warnings,"limitations":["Dissolve and match-cut transitions are rendered as hard cuts.","Sound-design suggestions are not synthesized into sound effects; source audio is retained.","Automated semantic visual review is not performed. Review the finished MP4 manually."]}

def main():
    p=argparse.ArgumentParser(description="Render an owner-approved AI Factory TAAFT ZIP.")
    p.add_argument("zip_file"); p.add_argument("--output-dir",default="/kaggle/working/ai_factory_render")
    p.add_argument("--voice",default="en-US-AriaNeural"); p.add_argument("--no-narration",action="store_true")
    p.add_argument("--no-burn-captions",action="store_true")
    args=p.parse_args(); work=Path(args.output_dir).resolve(); work.mkdir(parents=True,exist_ok=True)
    try:
        archive=Path(args.zip_file).expanduser().resolve(); plan_path=extract_bundle(archive,work/"bundle")
        package,scenes,music=load_and_validate_plan(plan_path,work/"bundle")
        ffmpeg=shutil.which("ffmpeg"); ffprobe=shutil.which("ffprobe")
        if not ffmpeg or not ffprobe: raise RuntimeError("FFmpeg and FFprobe are required. In Kaggle run: !apt-get -qq update && apt-get -qq install -y ffmpeg")
        make_voice=not args.no_narration and any(s.get("narration","").strip() for s in scenes)
        if make_voice:
            try: import edge_tts  # noqa: F401
            except ImportError: raise RuntimeError("Free online narration needs edge-tts. Run: !pip -q install edge-tts. For offline rendering use --no-narration.")
        title=str((package.get("episode") or {}).get("title","ai-factory-episode"))
        safe="".join(c.lower() if c.isalnum() else "-" for c in title).strip("-")[:60] or "ai-factory-episode"
        output=work/f"{safe}.mp4"
        report=render(package,scenes,music,output,work,ffmpeg,ffprobe,args.voice,make_voice,not args.no_burn_captions)
        report_path=work/"render-report.json"; report_path.write_text(json.dumps(report,indent=2),encoding="utf-8")
        print("\nRENDER COMPLETE\n"+json.dumps(report,indent=2)); print(f"\nMP4: {output}\nSRT: {work/'captions.srt'}\nReport: {report_path}")
        return 0
    except Exception as exc:
        print(f"\nRENDER FAILED: {exc}",file=sys.stderr); return 1

if __name__=="__main__": raise SystemExit(main())
