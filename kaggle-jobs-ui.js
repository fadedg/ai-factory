(() => {
  const style = document.createElement("style");
  style.textContent = `
    #videoJobs .jobs-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
    #videoJobs .jobs-card{border:1px solid #31556a;border-radius:12px;background:linear-gradient(145deg,#11283a,#0b1a27);padding:15px;margin:12px 0}
    #videoJobs input,#videoJobs textarea{width:100%;border:1px solid #31566b;border-radius:8px;background:#091a28;color:#eaf7fc;padding:11px;font:inherit;font-size:12px}
    #videoJobs button{border:1px solid #4b9eae;border-radius:8px;background:linear-gradient(145deg,#1d6475,#17475c);color:#eaffff;font:inherit;font-size:11px;font-weight:750;padding:9px 13px;cursor:pointer}
    #videoJobs button.secondary{background:#132b3c;border-color:#476175;color:#b9d1dc}
    #videoJobs button.danger{background:#492936;border-color:#9b5268}
    #videoJobs button:disabled{opacity:.55;cursor:wait}
    #videoJobs .job-meta{font-size:10px;color:#91adbd;line-height:1.6;overflow-wrap:anywhere}
    #videoJobs .job-status{display:inline-block;border:1px solid #39778a;border-radius:99px;padding:4px 8px;font-size:9px;color:#8deaf0;letter-spacing:.08em}
    #videoJobs .job-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    #videoJobs .job-prompt{font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;color:#e2f1f7}
    #videoJobs .job-empty{font-size:11px;color:#91adbd;padding:12px 0}
    @media(max-width:650px){#videoJobs .jobs-grid{grid-template-columns:1fr}}
  `;
  document.head.append(style);

  const nav = document.querySelector("nav");
  if (!nav || document.getElementById("videoJobs")) return;
  const tab = document.createElement("button");
  tab.type = "button";
  tab.dataset.page = "videoJobs";
  tab.textContent = "VIDEO JOBS";
  nav.append(tab);

  const page = document.createElement("section");
  page.className = "page";
  page.id = "videoJobs";
  page.innerHTML = `
    <h1>Video Production Control</h1>
    <p class="sub">The existing Video Jobs area is where finished MP4s are reviewed. Wan 2.1 jobs and TAAFT clip-edit jobs require your approval before Kaggle can render them.</p>
    <div class="jobs-card" id="ownerAuthCard">
      <h2 style="font-size:15px;margin:0 0 7px">Owner sign-in</h2>
      <p class="job-meta">Sign in to review private jobs and approve or reject generation requests. Your password is sent only to this site's Worker and is not saved in browser storage.</p>
      <form id="ownerLoginForm" style="display:grid;gap:9px;margin-top:10px">
        <input id="ownerPassword" type="password" autocomplete="current-password" maxlength="256" placeholder="Owner password" required>
        <div class="job-actions"><button type="submit" id="ownerLoginButton">Sign in</button><span id="ownerLoginStatus" class="job-meta" aria-live="polite"></span></div>
      </form>
    </div>
    <div id="ownerJobsArea" hidden>
      <div class="jobs-grid">
        <div class="jobs-card">
          <h2 style="font-size:14px;margin:0 0 7px">Request a video</h2>
          <p class="job-meta">Create a pending proposal. This does not start generation until you approve it below.</p>
          <form id="videoJobForm" style="display:grid;gap:9px;margin-top:10px">
            <textarea id="videoJobPrompt" maxlength="1200" rows="4" required placeholder="Describe the video you want Wan 2.1 to generate..."></textarea>
            <button type="submit" id="videoJobSubmit">Create approval request</button>
          </form>
          <p id="videoJobRequestStatus" class="job-meta" aria-live="polite"></p>
        </div>
        <div class="jobs-card">
          <h2 style="font-size:14px;margin:0 0 7px">Kaggle connection</h2>
          <p class="job-meta">Run the Shorts worker cell in your existing Kaggle notebook. It checks only approved Shorts jobs, generates scenes, narration and captions, then edits the vertical MP4. Kaggle is not always-on; keep the notebook session active while it works.</p>
          <div class="job-actions"><button type="button" id="refreshJobsButton">Refresh jobs</button><button type="button" class="secondary" id="ownerLogoutButton">Sign out</button></div>
          <p id="jobRefreshStatus" class="job-meta" aria-live="polite"></p>
        </div>
      </div>
      <div class="jobs-card">
        <h2 style="font-size:14px;margin:0 0 7px">Job queue & approval</h2>
        <div id="factoryJobsList" aria-live="polite"><p class="job-empty">Loading jobs...</p></div>
      </div>
      <div class="jobs-card"><h2 style="font-size:14px;margin:0 0 7px">Bot 001 quality reports</h2><div id="factoryDiagnosticsList" aria-live="polite"><p class="job-empty">Loading diagnostics...</p></div></div>
    </div>
    <div class="jobs-card">
      <h2 style="font-size:14px;margin:0 0 7px">Current safety boundary</h2>
      <p class="job-meta">Wan 2.1 generation uses fixed allow-listed settings. TAAFT clip generation remains manual in the provider website; the Kaggle TAAFT worker only assembles clips you imported and approved. Both render queues require owner approval. The runners never execute arbitrary code or shell commands supplied by an AI agent.</p>
    </div>
  `;
  document.querySelector("main").append(page);

  function activatePage() {
    document.querySelectorAll(".page").forEach(item => item.classList.toggle("active", item.id === "videoJobs"));
    document.querySelectorAll("nav button").forEach(item => item.classList.toggle("active", item === tab));
  }
  tab.addEventListener("click", activatePage);
  Array.from(nav.querySelectorAll("button")).filter(otherTab => otherTab !== tab).forEach(otherTab => otherTab.addEventListener("click", () => tab.classList.remove("active")));

  const authCard = page.querySelector("#ownerAuthCard");
  const jobsArea = page.querySelector("#ownerJobsArea");
  const loginForm = page.querySelector("#ownerLoginForm");
  const loginStatus = page.querySelector("#ownerLoginStatus");
  const jobsList = page.querySelector("#factoryJobsList");
  const refreshStatus = page.querySelector("#jobRefreshStatus");

  function makeButton(label, action, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    if (className) button.className = className;
    button.addEventListener("click", action);
    return button;
  }

  async function checkSession() {
    try {
      const response = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      setSignedIn(!!data.authenticated);
      if (data.authenticated) { await loadJobs(); await loadDiagnostics(); window.dispatchEvent(new Event('owner-authenticated')); }
    } catch (error) {
      loginStatus.textContent = "Could not check sign-in status.";
    }
  }

  function setSignedIn(signedIn) {
    authCard.hidden = signedIn;
    jobsArea.hidden = !signedIn;
  }

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = page.querySelector("#ownerLoginButton");
    button.disabled = true;
    loginStatus.textContent = "Signing in...";
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: page.querySelector("#ownerPassword").value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sign-in failed.");
      page.querySelector("#ownerPassword").value = "";
      loginStatus.textContent = "Signed in.";
      setSignedIn(true);
      await loadJobs();
      await loadDiagnostics();
      window.dispatchEvent(new Event('owner-authenticated'));
    } catch (error) {
      loginStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  page.querySelector("#ownerLogoutButton").addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    setSignedIn(false);
    loginStatus.textContent = "Signed out.";
  });

  page.querySelector("#refreshJobsButton").addEventListener("click", async () => { await loadJobs(); await loadDiagnostics(); });

  page.querySelector("#videoJobForm").addEventListener("submit", async event => {
    event.preventDefault();
    const prompt = page.querySelector("#videoJobPrompt").value.trim();
    const status = page.querySelector("#videoJobRequestStatus");
    if (!prompt) return;
    const button = page.querySelector("#videoJobSubmit");
    button.disabled = true;
    status.textContent = "Creating approval request...";
    try {
      const response = await fetch("/api/jobs/request", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_type: "wan_video", prompt, parameters: { width: 832, height: 480, frames: 9, steps: 20, fps: 8 } })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create the request.");
      page.querySelector("#videoJobPrompt").value = "";
      status.textContent = "Request created. Review it in the queue below.";
      await loadJobs();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  async function decideJob(id, decision) {
    const action = decision === "approve" ? "approve this video and allow Kaggle to generate it" : "reject this video request";
    if (!confirm("Are you sure you want to " + action + "?")) return;
    try {
      const response = await fetch("/api/jobs/" + encodeURIComponent(id) + "/" + decision, {
        method: "POST", credentials: "same-origin"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update this job.");
      await loadJobs();
    } catch (error) {
      refreshStatus.textContent = error.message;
    }
  }

  async function loadDiagnostics() {
    const root = page.querySelector("#factoryDiagnosticsList");
    if (!root) return;
    root.innerHTML = '<p class="job-empty">Loading Bot 001 reports...</p>';
    try {
      const response = await fetch("/api/owner/diagnostics/latest", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load diagnostics.");
      root.innerHTML = "";
      if (!data.diagnostics || !data.diagnostics.length) {
        root.innerHTML = '<p class="job-empty">No quality reports yet. Generate an approved video from Kaggle to let Bot 001 inspect its frames.</p>';
        return;
      }
      data.diagnostics.forEach(item => {
        const card = document.createElement("article");
        card.className = "jobs-card";
        const diagnosis = item.diagnosis || {};
        const title = document.createElement("strong");
        title.textContent = diagnosis.summary || "Video quality report";
        const meta = document.createElement("p");
        meta.className = "job-meta";
        meta.textContent = "Risk: " + (diagnosis.risk || "unknown").toUpperCase() + " · " + (item.created_at || "");
        const cause = document.createElement("p");
        cause.className = "job-meta";
        cause.textContent = "Likely cause: " + (diagnosis.likely_cause || "Not determined.");
        const fix = document.createElement("p");
        fix.className = "job-meta";
        fix.textContent = "Recommended fix: " + (diagnosis.recommended_fix || "No fix proposed.");
        const evidence = document.createElement("ul");
        evidence.className = "job-meta";
        (diagnosis.evidence || []).slice(0, 5).forEach(point => {
          const li = document.createElement("li");
          li.textContent = point;
          evidence.append(li);
        });
        card.append(title, meta, cause, fix, evidence);
        const frameImages = Array.isArray(item.images) ? item.images : [];
        if (frameImages.length) {
          const frameWrap = document.createElement("div");
          frameWrap.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:10px";
          frameImages.slice(0, 3).forEach(frame => {
            if (!frame || typeof frame.data !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(frame.data)) return;
            const image = document.createElement("img");
            image.src = frame.data;
            image.alt = String(frame.name || "Generated video preview frame").slice(0, 120);
            image.loading = "lazy";
            image.style.cssText = "width:100%;border-radius:7px;background:#07131d;object-fit:contain";
            frameWrap.append(image);
          });
          if (frameWrap.childElementCount) card.append(frameWrap);
        }
        if (diagnosis.proposed_code_change) {
          const code = document.createElement("pre");
          code.className = "job-meta";
          code.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;background:#081723;padding:9px;border-radius:7px";
          code.textContent = "Proposed code change only — not executed:\\n" + diagnosis.proposed_code_change;
          card.append(code);
        }
        root.append(card);
      });
    } catch (error) {
      root.innerHTML = "";
      const message = document.createElement("p");
      message.className = "job-empty";
      message.textContent = error.message;
      root.append(message);
    }
  }

  async function loadJobs() {
    jobsList.innerHTML = '<p class="job-empty">Loading jobs...</p>';
    try {
      const response = await fetch("/api/jobs", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) {
        setSignedIn(false);
        throw new Error("Please sign in again to review jobs.");
      }
      if (!response.ok) throw new Error(data.error || "Could not load jobs.");
      jobsList.innerHTML = "";
      if (!data.jobs || !data.jobs.length) {
        jobsList.innerHTML = '<p class="job-empty">No video jobs yet. Ask Bot 001 for a video or create a request above.</p>';
      }
      (data.jobs || []).forEach(job => {
        const card = document.createElement("article");
        card.className = "jobs-card";
        const heading = document.createElement("div");
        heading.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap";
        const title = document.createElement("strong");
        title.textContent = (job.job_type === "taaft_short_production" ? "TAAFT edited Short · " : job.job_type === "short_production" ? "Wan 2.1 YouTube Short · " : "Wan 2.1 clip · ") + job.id.slice(0, 8);
        const badge = document.createElement("span");
        badge.className = "job-status";
        badge.textContent = String(job.status).replaceAll("_", " ").toUpperCase();
        heading.append(title, badge);
        const prompt = document.createElement("p");
        prompt.className = "job-prompt";
        prompt.textContent = job.prompt;
        const meta = document.createElement("p");
        meta.className = "job-meta";
        const p = job.parameters || {};
        meta.textContent = job.job_type === "taaft_short_production"
          ? "TAAFT manual clips · " + ((p.scenes || []).length) + " scenes · " + (p.target_duration_seconds || 45) + "s target · Kaggle FFmpeg renderer · Requested " + (job.created_at || "")
          : job.job_type === "short_production"
            ? "Vertical " + (p.output_width || 720) + "×" + (p.output_height || 1280) + " · " + ((p.scenes || []).length) + " scenes · " + (p.target_duration_seconds || 45) + "s target · Requested " + (job.created_at || "")
            : (p.width || 832) + "×" + (p.height || 480) + " · " + (p.frames || 9) + " frames · " + (p.fps || 8) + " FPS · " + (p.steps || 20) + " steps · Requested " + (job.created_at || "");
        card.append(heading, prompt, meta);
        if (job.result_summary) {
          const summary = document.createElement("p");
          summary.className = "job-meta";
          summary.textContent = job.result_summary;
          card.append(summary);
        }
        if (job.video_key && job.status === "completed") {
          const player = document.createElement("video");
          player.controls = true;
          player.playsInline = true;
          player.preload = "metadata";
          player.style.cssText = "display:block;width:100%;max-height:320px;border-radius:9px;background:#050b11;margin-top:10px";
          player.src = "/api/jobs/" + encodeURIComponent(job.id) + "/video";
          card.append(player);
        } else if (job.output_path) {
          const output = document.createElement("p");
          output.className = "job-meta";
          output.textContent = "MP4 is ready in Kaggle: " + job.output_path + (job.video_size ? " · " + job.video_size + " bytes" : "") + " · Open the Kaggle notebook Files panel to download it.";
          card.append(output);
        }
        if (job.error) {
          const error = document.createElement("p");
          error.className = "job-meta";
          error.textContent = "Runner error: " + job.error;
          card.append(error);
        }
        if (job.status === "pending_approval") {
          const actions = document.createElement("div");
          actions.className = "job-actions";
          actions.append(
            makeButton("Approve & Generate", () => decideJob(job.id, "approve")),
            makeButton("Reject", () => decideJob(job.id, "reject"), "danger")
          );
          card.append(actions);
        }
        jobsList.append(card);
      });
      refreshStatus.textContent = "Queue updated.";
    } catch (error) {
      jobsList.innerHTML = "";
      const message = document.createElement("p");
      message.className = "job-empty";
      message.textContent = error.message;
      jobsList.append(message);
    }
  }

  checkSession();
})();