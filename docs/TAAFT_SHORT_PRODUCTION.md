# TAAFT-to-Short production workflow

This workflow keeps TAAFT generation owner-operated while automating planning, editing, rendering, quality checks, and private site delivery around it.

## Current implementation path

1. Open Task Control and create a Production · Complete YouTube Short package task. The task waits for owner approval.
2. Approve and run it. The result contains the full narration and 6–8 self-contained TAAFT scene prompts.
3. Copy each prompt into the official TAAFT website and generate the clips yourself. The Factory does not sign in to TAAFT, automate browser clicks, or submit prompts because no supported public API or automation permission has been verified.
4. Download each generated clip to your device.
5. Open TAAFT Studio from Task Control. Import the downloaded clips. The clip library is local to that browser/device.
6. Ask the Video Editor Agent to analyze the footage and prepare an edit proposal. Review and approve the timeline.
7. Export clips + edit plan (.zip). This is a local download and does not upload the footage.
8. Upload that ZIP as a private Kaggle Dataset and attach it as an Input to kaggle/taaft_video_production.ipynb.
9. In TAAFT Studio, after approving the editing proposal, choose “Submit approved edit to Video Jobs”. This creates a separate `taaft_short_production` render job; it does not upload the ZIP.
10. Export the clips + edit plan ZIP from TAAFT Studio, upload it as a private Kaggle Dataset, and attach it to the notebook. Open Video Jobs and separately approve the render job. Then run the Kaggle notebook. The worker claims only an approved TAAFT job, renders the attached bundle, performs FFmpeg media checks, and reports the result.
11. If the Cloudflare R2 VIDEO_BUCKET binding is configured, the MP4 is uploaded to private storage and appears in the existing Video Jobs player at /api/jobs/:id/video. No new finished-video dashboard is introduced.
12. If private storage is not configured, the MP4 remains in Kaggle and the existing Video Jobs card reports the Kaggle output path.

## Cloudflare setup still required for site delivery

Create these R2 buckets in Cloudflare before deploying the Worker configuration:
- ai-factory-videos (production)
- ai-factory-videos-preview (preview)

The Wrangler config declares the VIDEO_BUCKET binding. Deploy the Worker after both buckets exist. This repository change does not create Cloudflare resources or deploy the Worker.

## Kaggle setup

- Add Kaggle Secret KAGGLE_BRIDGE_TOKEN with the same long random token configured as the Cloudflare Worker secret.
- Create a private Kaggle Dataset containing exactly one exported *-clips-and-edit-plan.zip.
- Attach the Dataset to kaggle/taaft_video_production.ipynb.
- Run the notebook only after the matching render job is approved in Video Jobs.

## Email fallback

An optional Resend MP4-attachment fallback is implemented in the Kaggle worker, but it is inactive until the owner configures Kaggle Secrets RESEND_API_KEY, VIDEO_DELIVERY_EMAIL, and RESEND_FROM_EMAIL. The sender address must be verified with Resend. Email is attempted only when the private site upload fails, and only for MP4 files up to 25 MB raw. The preferred delivery remains the existing private Video Jobs player. The destination address can be supplied later; no address or API key belongs in source code.

## Safety and current limits

- TAAFT clip generation remains manual.
- Every specialist task and final render job requires explicit owner approval.
- No automatic publishing.
- Local TAAFT clip storage is browser-local until exported.
- The Worker upload route currently accepts MP4 files up to 50 MB.
- A Kaggle session must be started by the owner; Kaggle is not an always-on worker.
- This workflow is implemented on the feature branch. It must be merged and deployed before the live site uses it.