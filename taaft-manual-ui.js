(() => {
  "use strict";
  const GENERATOR_URL = "https://theresanaiforthat.com/@taaft/video-generator/?ref=header";
  const DB_NAME = "ai-factory-taaft-clips";
  const STORE_NAME = "clips";
  const MAX_FILE_BYTES = 100 * 1024 * 1024;
  const DEFAULT_PROMPT = "Cinematic, photorealistic science-fiction scene for an original What If? story. An ordinary young man stands on a crowded modern city street at night. His eyes begin glowing with a subtle electric-blue pattern as he realizes he can see five seconds into the future. A brief translucent preview of an approaching event appears in his field of vision; the city continues moving naturally around him. Dramatic but grounded movie lighting, realistic human anatomy and movement, natural crowd behavior, controlled camera push-in, detailed urban environment, restrained blue visual effects, coherent action, high production value. Keep the same young man, face, hairstyle and clothing throughout this clip. Original character and original ability; no existing franchise references, logos, subtitles or watermarks.";
  const videoStudio = document.getElementById("videoStudio");
  if (!videoStudio || document.getElementById("taaftManualHandoff")) return;

  const panel = document.createElement("section");
  panel.id = "taaftManualHandoff";
  panel.className = "taaft-panel";
  panel.setAttribute("aria-labelledby", "taaftTitle");
  panel.innerHTML = `
    <div class="taaft-status">MANUAL PROVIDER · NO AUTOMATION</div>
    <h2 id="taaftTitle" style="margin-top:10px">TAAFT Video Generator · Production handoff</h2>
    <p class="taaft-lead">Prepare a scene prompt here, open the official generator, create the clip yourself, then import the downloaded video into this device's private browser library.</p>
    <div class="taaft-grid">
      <div class="taaft-card">
        <h3>01 · Prepare a scene</h3>
        <label class="taaft-label" for="taaftSceneTitle">Scene name</label>
        <input class="taaft-input" id="taaftSceneTitle" maxlength="100" value="Future Sight · City Awakening">
        <label class="taaft-label" for="taaftPrompt">Video prompt</label>
        <textarea class="taaft-prompt" id="taaftPrompt" maxlength="5000"></textarea>
        <div class="taaft-actions">
          <button class="taaft-button primary" id="taaftCopyPrompt" type="button">Copy prompt</button>
          <a class="taaft-button" id="taaftOpenGenerator" href="${GENERATOR_URL}" target="_blank" rel="noopener noreferrer">Open TAAFT generator ↗</a>
          <button class="taaft-button" id="taaftResetPrompt" type="button">Reset example</button>
        </div>
        <p class="taaft-note">The factory does not sign in, submit prompts, click Generate, or automate TAAFT. You control every generation in TAAFT.</p>
        <div class="taaft-alert" id="taaftPromptStatus" role="status" aria-live="polite"></div>
      </div>
      <div class="taaft-card">
        <h3>02 · Import your finished clip</h3>
        <label class="taaft-label" for="taaftClipFile">Choose a video downloaded from TAAFT</label>
        <input class="taaft-input" id="taaftClipFile" type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov">
        <div class="taaft-actions"><button class="taaft-button primary" id="taaftImportClip" type="button">Import to this device</button></div>
        <p class="taaft-note">MP4, WebM or MOV · maximum 100 MB per clip. Clips are stored only in this browser on this device using IndexedDB. They are not uploaded to a server, synced, or backed up. Browser storage can be cleared by device settings.</p>
        <div class="taaft-alert" id="taaftImportStatus" role="status" aria-live="polite"></div>
      </div>
    </div>
    <div class="taaft-card" style="margin-top:14px">
      <h3>03 · Local clip library</h3>
      <p class="taaft-note" style="margin-top:0">Review imported footage here. Cloud storage and sharing with other devices are not connected yet.</p>
      <div class="taaft-library" id="taaftClipLibrary" aria-live="polite"><div class="taaft-empty">Checking this device's clip library…</div></div>
    </div>`;
  const ideaPanel = videoStudio.querySelector("#creativeIdeaForm")?.closest(".panel");
  if (ideaPanel) videoStudio.insertBefore(panel, ideaPanel);
  else videoStudio.append(panel);

  const prompt = panel.querySelector("#taaftPrompt");
  const title = panel.querySelector("#taaftSceneTitle");
  const fileInput = panel.querySelector("#taaftClipFile");
  const promptStatus = panel.querySelector("#taaftPromptStatus");
  const importStatus = panel.querySelector("#taaftImportStatus");
  const library = panel.querySelector("#taaftClipLibrary");
  prompt.value = DEFAULT_PROMPT;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("This browser does not support local clip storage."));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local clip storage."));
    });
  }

  async function withStore(mode, callback) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      let result;
      try { result = callback(store); } catch (error) { db.close(); reject(error); return; }
      tx.oncomplete = () => { db.close(); resolve(result?.result); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error("Local clip storage failed.")); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error("Local clip storage was interrupted.")); };
    });
  }

  async function getClips() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve((request.result || []).sort((a,b) => b.createdAt - a.createdAt));
      request.onerror = () => reject(request.error || new Error("Could not read local clips."));
      tx.oncomplete = () => db.close();
      tx.onerror = () => { db.close(); reject(tx.error || new Error("Could not read local clips.")); };
    });
  }

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  async function renderLibrary() {
    library.replaceChildren();
    try {
      const clips = await getClips();
      if (!clips.length) {
        const empty = document.createElement("div");
        empty.className = "taaft-empty";
        empty.textContent = "No clips imported yet. After generating a video in TAAFT, download it to your iPhone or computer and import it above.";
        library.append(empty);
        return;
      }
      clips.forEach(clip => {
        const card = document.createElement("article");
        card.className = "taaft-clip";
        const head = document.createElement("div");
        head.className = "taaft-clip-head";
        const details = document.createElement("div");
        const name = document.createElement("div");
        name.className = "taaft-clip-name";
        name.textContent = clip.title;
        const meta = document.createElement("div");
        meta.className = "taaft-clip-meta";
        meta.textContent = formatBytes(clip.size) + " · " + new Date(clip.createdAt).toLocaleString();
        details.append(name, meta);
        const remove = document.createElement("button");
        remove.className = "taaft-button";
        remove.type = "button";
        remove.textContent = "Delete";
        remove.addEventListener("click", async () => {
          if (!window.confirm("Delete this clip from this device's local AI Factory library?")) return;
          try {
            await withStore("readwrite", store => store.delete(clip.id));
            await renderLibrary();
            importStatus.textContent = "Clip deleted from this device.";
          } catch (error) { importStatus.textContent = error.message; }
        });
        head.append(details, remove);
        const video = document.createElement("video");
        video.controls = true;
        video.preload = "metadata";
        video.playsInline = true;
        video.src = URL.createObjectURL(clip.blob);
        video.addEventListener("emptied", () => URL.revokeObjectURL(video.src), { once: true });
        card.append(head, video);
        library.append(card);
      });
    } catch (error) {
      library.innerHTML = "";
      const note = document.createElement("div");
      note.className = "taaft-empty";
      note.textContent = "Local clip storage is unavailable in this browser: " + error.message;
      library.append(note);
    }
  }

  panel.querySelector("#taaftCopyPrompt").addEventListener("click", async () => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(prompt.value);
      else {
        prompt.focus(); prompt.select();
        if (!document.execCommand("copy")) throw new Error("Copy is not available. Select the prompt and copy it manually.");
      }
      promptStatus.textContent = "Prompt copied. Paste it into TAAFT when you're ready.";
    } catch (error) { promptStatus.textContent = error.message || "Could not copy the prompt. Select it and copy manually."; }
  });
  panel.querySelector("#taaftResetPrompt").addEventListener("click", () => {
    prompt.value = DEFAULT_PROMPT;
    title.value = "Future Sight · City Awakening";
    promptStatus.textContent = "Example prompt restored.";
  });
  panel.querySelector("#taaftImportClip").addEventListener("click", async () => {
    const file = fileInput.files?.[0];
    if (!file) { importStatus.textContent = "Choose a video file first."; return; }
    if (!(file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name))) {
      importStatus.textContent = "Choose an MP4, WebM or MOV video."; return;
    }
    if (file.size > MAX_FILE_BYTES) {
      importStatus.textContent = "This file is larger than 100 MB. Choose a smaller clip for this local-only version."; return;
    }
    if (!file.size) { importStatus.textContent = "That file appears to be empty."; return; }
    importStatus.textContent = "Importing clip into this device…";
    try {
      await withStore("readwrite", store => store.add({
        id: crypto.randomUUID(),
        title: (title.value.trim() || file.name).slice(0, 120),
        fileName: file.name.slice(0, 180),
        type: file.type || "video/mp4",
        size: file.size,
        createdAt: Date.now(),
        blob: file
      }));
      fileInput.value = "";
      importStatus.textContent = "Clip imported into this device's local library.";
      await renderLibrary();
    } catch (error) {
      importStatus.textContent = "Import failed. Your browser may be out of storage: " + (error.message || "unknown error");
    }
  });

  panel.querySelector("#taaftOpenGenerator").addEventListener("click", () => {
    promptStatus.textContent = "TAAFT opened in a new tab. You remain in control of generation and account use.";
  });
  renderLibrary();
})();