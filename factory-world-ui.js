(() => {
  const factory = document.getElementById("factory");
  const world = factory?.querySelector(".world");
  const nav = document.querySelector("nav");
  if (!factory || !world || !nav) return;

  const ticker = document.createElement("div");
  ticker.className = "factory-world-ticker";
  ticker.innerHTML = '<i></i><strong>BUNKER HQ</strong><span>OWNER APPROVAL REQUIRED</span><span>·</span><span>MINION MANAGER: CONNECTED</span><span>·</span><span id="obsidianMemoryStatus">MEMORY: CHECKING…</span>';
  const shell = factory.querySelector(".shell");
  shell?.before(ticker);

  const dialog = document.createElement("dialog");
  dialog.className = "factory-room-dialog";
  dialog.innerHTML = '<div class="factory-room-head"><div><small id="factoryRoomCode">FACTORY DIRECTORY</small><h2 id="factoryRoomTitle">Department</h2></div><button class="factory-room-close" type="button" aria-label="Close room">×</button></div><div class="factory-room-body" id="factoryRoomBody"></div>';
  document.body.append(dialog);
  const body = dialog.querySelector("#factoryRoomBody");
  const title = dialog.querySelector("#factoryRoomTitle");
  const code = dialog.querySelector("#factoryRoomCode");
  let managerChatOpen = false;
  const close = () => {
    if (dialog.open) dialog.close();
    managerChatOpen = false;
    if (managerLayout && managerPlaceholder?.parentNode) managerPlaceholder.before(managerLayout);
  };
  dialog.querySelector(".factory-room-close").addEventListener("click",close);
  dialog.addEventListener("click",event=>{if(event.target===dialog)close();});
  dialog.addEventListener("cancel",()=>{managerChatOpen=false;if(managerLayout&&managerPlaceholder?.parentNode)managerPlaceholder.before(managerLayout);});

  const managerLayout = document.querySelector("#manager .manager-layout");
  const managerPlaceholder = document.createElement("div");
  managerPlaceholder.hidden = true;
  if (managerLayout) managerLayout.before(managerPlaceholder);

  function openManagerChat() {
    managerChatOpen = true;
    title.textContent = "Minion · AI Manager";
    code.textContent = "BUNKER HQ · CONNECTED";
    body.innerHTML = "";
    const intro = document.createElement("p");
    intro.className = "factory-room-copy";
    intro.textContent = "Talk directly with your AI Manager. The Minion is the avatar for your only connected agent; other departments will become chat-ready when their agents are actually connected.";
    body.append(intro);
    if (managerLayout) body.append(managerLayout);
    if (!dialog.open) dialog.showModal();
    
    const input = document.getElementById("chatInput");
    if (input) setTimeout(()=>input.focus(),80);
  }

  function openRoom(room) {
    const isManager = room.classList.contains("command") || /Manager Headquarters/i.test(room.dataset.title || "");
    title.textContent = room.dataset.title || "Factory Department";
    code.textContent = room.querySelector(".room-code")?.textContent || "FACTORY DIRECTORY";
    body.innerHTML = "";
    const description = document.createElement("p");
    description.className = "factory-room-copy";
    description.textContent = room.dataset.desc || "";
    body.append(description);
    if (isManager) {
      const note = document.createElement("div");
      note.className = "factory-room-unavailable";
      note.innerHTML = "<strong>CONNECTED AGENT · AI MANAGER</strong><p>Your AI Manager is available here. Open the conversation below to discuss ideas, plans, and factory work.</p>";
      body.append(note);
      if (managerLayout) body.append(managerLayout);
    } else {
      const note = document.createElement("div");
      note.className = "factory-room-unavailable";
      note.innerHTML = "<strong>DEPARTMENT NOT CONNECTED YET</strong><p>This room is part of the planned factory layout. There is no active agent assigned here yet, so we won't pretend a worker or chat is available.</p>";
      body.append(note);
      const talk = document.createElement("button");
      talk.type = "button";
      talk.className = "factory-room-action";
      talk.textContent = "TALK TO YOUR MANAGER";
      talk.addEventListener("click",openManagerChat);
      body.append(talk);
    }
    if (!dialog.open) dialog.showModal();
  }

  // Phaser room taps call this bridge so they reuse the existing room/chat panel.
  window.openFactoryManagerChat = openManagerChat;
  window.openFactoryRoom = (index) => {
    const room = factory.querySelectorAll(".room")[Number(index)];
    if (room) openRoom(room);
  };

  factory.querySelectorAll(".room").forEach(room => {
    room.addEventListener("click",()=>openRoom(room));
  });
  document.getElementById("factoryBot001")?.addEventListener("click",openManagerChat);

  nav.querySelectorAll("button[data-page]").forEach(button => {
    button.addEventListener("click",()=>{
      if (button.dataset.page === "manager") openManagerChat();
    });
  });

  fetch("/api/memory/obsidian",{credentials:"same-origin",cache:"no-store"})
    .then(async response => {
      const data = await response.json().catch(()=>({}));
      const status = document.getElementById("obsidianMemoryStatus");
      if (!status) return;
      if (response.ok && data.ok) status.textContent = "OBSIDIAN MEMORY: LINKED · " + (data.files?.length || 0) + " NOTES";
      else if (response.status === 401) status.textContent = "OBSIDIAN MEMORY: OWNER SIGN-IN REQUIRED";
      else status.textContent = "OBSIDIAN MEMORY: CONNECTION NEEDS CHECK";
    })
    .catch(()=>{
      const status = document.getElementById("obsidianMemoryStatus");
      if (status) status.textContent = "OBSIDIAN MEMORY: OFFLINE";
    });


  // Let the connected AI Manager visibly wander between rooms while idle.
  // This is a visual idle route only; it never claims that a task is running.
  const floor = factory.querySelector(".bunker-grid");
  const managerSprite = document.getElementById("factoryBot001");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let walkTimer = 0;
  let walkIndex = 0;
  let walkPoints = [];

  function measureWalkRoute() {
    if (!floor || !managerSprite) return;
    const floorRect = floor.getBoundingClientRect();
    const spriteWidth = managerSprite.offsetWidth || 48;
    const spriteHeight = managerSprite.offsetHeight || 62;
    walkPoints = [...floor.querySelectorAll(".room")].map((room, index) => {
      const rect = room.getBoundingClientRect();
      const inset = Math.min(12, Math.max(5, rect.width * 0.07));
      return {
        x: rect.left - floorRect.left + rect.width - spriteWidth - inset,
        y: rect.top - floorRect.top + rect.height - spriteHeight - inset,
        label: room.dataset.title || ("Room " + (index + 1))
      };
    });
    if (walkPoints.length) walkIndex %= walkPoints.length;
  }

  function moveManagerToNextRoom() {
    if (!managerSprite || !floor || reducedMotion.matches || document.hidden) return;
    if (!factory.classList.contains("active")) {
      walkTimer = window.setTimeout(moveManagerToNextRoom, 1800);
      return;
    }
    measureWalkRoute();
    if (!walkPoints.length) return;
    const point = walkPoints[walkIndex];
    managerSprite.style.setProperty("--walk-x", point.x + "px");
    managerSprite.style.setProperty("--walk-y", point.y + "px");
    managerSprite.dataset.currentRoom = point.label;
    walkIndex = (walkIndex + 1) % walkPoints.length;
    walkTimer = window.setTimeout(moveManagerToNextRoom, 5600);
  }

  if (floor && managerSprite) {
    floor.append(managerSprite);
    managerSprite.classList.add("factory-walking");
    managerSprite.setAttribute("aria-label", "Open AI Manager chat. The Manager is wandering around the bunker.");
    measureWalkRoute();
    walkTimer = window.setTimeout(moveManagerToNextRoom, 500);
    window.addEventListener("resize", () => {
      measureWalkRoute();
      if (walkPoints.length && managerSprite.style.getPropertyValue("--walk-x")) {
        const point = walkPoints[(walkIndex + walkPoints.length - 1) % walkPoints.length];
        managerSprite.style.setProperty("--walk-x", point.x + "px");
        managerSprite.style.setProperty("--walk-y", point.y + "px");
      }
    }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      window.clearTimeout(walkTimer);
      if (!document.hidden) walkTimer = window.setTimeout(moveManagerToNextRoom, 350);
    });
    reducedMotion.addEventListener?.("change", () => {
      window.clearTimeout(walkTimer);
      if (!reducedMotion.matches) walkTimer = window.setTimeout(moveManagerToNextRoom, 350);
      else {
        managerSprite.style.setProperty("--walk-x", "0px");
        managerSprite.style.setProperty("--walk-y", "0px");
      }
    });
  }


})();