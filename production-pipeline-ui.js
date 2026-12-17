/* AI Factory production pipeline: converts a reviewed creative package into
   separate approval-gated scene jobs. It never approves, starts, or publishes jobs. */
(() => {
  "use strict";
  const attached = new WeakSet();

  function scenePrompt(scene, episodeTitle, index) {
    const heading = "Original What If? short: " + episodeTitle + ". Scene " + (scene.scene_number || index + 1) + ". ";
    const visual = String(scene.visual_prompt || "").trim();
    const motion = String(scene.motion_notes || "").trim();
    const sound = String(scene.sound_design || "").trim();
    const continuity = "Maintain visual continuity with the same original characters and visual style. No copyrighted characters, logos, or watermarks. ";
    return (heading + continuity + visual + (motion ? " Camera and motion: " + motion : "") + (sound ? " Sound direction: " + sound : "")).slice(0, 1200);
  }

  function attach(developmentId, pack, title, card) {
    if (!card || attached.has(card) || !Array.isArray(pack.scenes) || !pack.scenes.length) return;
    attached.add(card);

    const section = document.createElement("section");
    section.className = "production-pipeline";
    const heading = document.createElement("h3");
    heading.textContent = "04 · Send scenes to the video generator";
    const explanation = document.createElement("p");
    explanation.textContent = "Turn this script's scene prompts into separate Wan 2.1 generation proposals. Every scene is queued for your individual approval; nothing starts automatically.";
    const limitation = document.createElement("p");
    limitation.className = "production-limitation";
    limitation.textContent = "Current Kaggle runner limitation: clips are generated separately at 832×480 landscape, 8 FPS, and 9 or 17 frames. Automatic scene assembly, narration, music, captions, and vertical 9:16 export are not connected yet.";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "workspace-button production-start";
    button.textContent = "Prepare " + pack.scenes.length + " scene jobs for approval";
    const status = document.createElement("p");
    status.className = "production-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    button.addEventListener("click", async () => {
      if (button.disabled) return;
      button.disabled = true;
      let created = 0;
      status.textContent = "Preparing scene proposals…";
      try {
        for (let i = 0; i < pack.scenes.length; i += 1) {
          const scene = pack.scenes[i];
          const response = await fetch("/api/jobs/request", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              job_type: "wan_video",
              prompt: scenePrompt(scene, title, i),
              parameters: { width: 832, height: 480, frames: 17, steps: 20, fps: 8 }
            })
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Scene " + (i + 1) + " could not be queued.");
          created += 1;
          status.textContent = "Prepared " + created + " of " + pack.scenes.length + " scene proposals. They are awaiting your approval.";
        }
        status.textContent = "All " + created + " scene proposals are awaiting your approval. Open Video Jobs to review them. The Kaggle runner must be active to generate approved clips.";
        button.textContent = "Scene proposals prepared";
      } catch (error) {
        status.textContent = created + " of " + pack.scenes.length + " proposals were prepared. " + error.message + " Open Video Jobs to review the existing proposals before retrying.";
        button.disabled = false;
      }
    });

    section.append(heading, explanation, limitation, button, status);
    card.append(section);
  }

  window.AIFactoryProduction = { attach };
})();
