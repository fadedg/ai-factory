/* TAAFT scene handoff: prepares AI-authored scene prompts for the selected
   generator. Generation remains user-operated until an official integration exists. */
(() => {
  "use strict";
  const TAAFT_URL = "https://theresanaiforthat.com/@taaft/video-generator/?ref=header";

  function scenePrompt(scene, episodeTitle, index) {
    const heading = "Original What If? video: " + episodeTitle + ". Scene " + (scene.scene_number || index + 1) + ". ";
    const visual = String(scene.visual_prompt || "").trim();
    const motion = String(scene.motion_notes || "").trim();
    const sound = String(scene.sound_design || "").trim();
    const continuity = "Original characters and original visual design. Maintain character appearance and cinematic style. No copyrighted characters, logos, or watermarks. ";
    return (heading + continuity + visual + (motion ? " Camera and motion: " + motion : "") + (sound ? " Sound direction: " + sound : "")).slice(0, 5000);
  }

  function attach(developmentId, pack, title, card) {
    if (!card || card.querySelector(".production-pipeline") || !Array.isArray(pack.scenes) || !pack.scenes.length) return;
    const section = document.createElement("section");
    section.className = "production-pipeline";
    const heading = document.createElement("h3");
    heading.textContent = "04 · Prepare scenes for TAAFT";
    const explanation = document.createElement("p");
    explanation.textContent = "Your AI agent has planned these scenes. Copy each scene prompt into the TAAFT Video Generator, create the clips there, then import the downloaded videos into the TAAFT clip library above.";
    const limitation = document.createElement("p");
    limitation.className = "production-limitation";
    limitation.textContent = "TAAFT generation is currently a manual handoff. The factory does not submit prompts or operate your TAAFT account automatically. No Wan 2.1 jobs are created by this workflow.";
    const open = document.createElement("a");
    open.className = "workspace-button production-start";
    open.href = TAAFT_URL;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.textContent = "Open TAAFT Video Generator";
    const list = document.createElement("div");
    list.className = "production-scenes";
    const status = document.createElement("p");
    status.className = "production-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    pack.scenes.forEach((scene, index) => {
      const item = document.createElement("article");
      item.className = "production-scene";
      const name = document.createElement("h4");
      name.textContent = "Scene " + (scene.scene_number || index + 1) + (scene.title ? " · " + scene.title : "");
      const prompt = document.createElement("textarea");
      prompt.className = "production-scene-prompt";
      prompt.readOnly = false;
      prompt.rows = 5;
      prompt.maxLength = 5000;
      prompt.value = scenePrompt(scene, title, index);
      prompt.setAttribute("aria-label", "TAAFT prompt for scene " + (index + 1));
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "workspace-button";
      copy.textContent = "Copy scene prompt";
      copy.addEventListener("click", async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(prompt.value);
          else {
            prompt.focus();
            prompt.select();
            if (!document.execCommand("copy")) throw new Error("Select the prompt and copy it manually.");
          }
          status.textContent = "Scene " + (index + 1) + " prompt copied. Paste it into TAAFT.";
          copy.textContent = "Copied";
        } catch (error) {
          status.textContent = error.message || "Could not copy prompt. Select and copy it manually.";
        }
      });
      item.append(name, prompt, copy);
      list.append(item);
    });

    section.append(heading, explanation, limitation, open, list, status);
    card.append(section);
  }

  window.AIFactoryProduction = { attach };
})();
