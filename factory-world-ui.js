(() => {
  const factory = document.getElementById("factory");
  const world = factory?.querySelector(".world");
  const nav = document.querySelector("nav");
  if (!factory || !world || !nav) return;

  const ticker = document.createElement("div");
  ticker.className = "factory-world-ticker";
  ticker.innerHTML = '<i></i><strong>DEEPCORE</strong><span>OWNER AUTHORITY ACTIVE</span><span>·</span><span>ULTRON: CONNECTED</span><span>·</span><span id="obsidianMemoryStatus">MEMORY LINK: CHECKING…</span>';
  const shell = factory.querySelector(".shell");
  shell?.before(ticker);

  const dock = document.createElement("div");
  dock.className = "factory-dock";
  dock.setAttribute("aria-label", "Factory shortcuts");
  const shortcuts = [
    ["factory","◈","WORLD"],
    ["manager","✳","ULTRON"],
    ["missionControl","⌖","STATUS"],
    ["progress","▥","PROGRESS"],
    ["projects","▣","PROJECTS"],
    ["videoStudio","▶","STUDIO"],
    ["agentStudio","♙","AGENTS"],
    ["approvals","◇","APPROVALS"],
    ["settings","⚙","SETTINGS"]
  ];
  shortcuts.forEach(([page,icon,label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = page;
    button.title = label[0] + label.slice(1).toLowerCase();
    button.setAttribute("aria-label", button.title);
    const symbol = document.createElement("b");
    symbol.textContent = icon;
    const caption = document.createElement("span");
    caption.textContent = label;
    button.append(symbol,caption);
    button.addEventListener("click", () => {
      if (page === "manager") openManagerChat();
      else if (typeof window.navigateToPage === "function") window.navigateToPage(page,{focus:false});
    });
    dock.append(button);
  });
  document.body.append(dock);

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
    updateDock();
  };
  dialog.querySelector(".factory-room-close").addEventListener("click",close);
  dialog.addEventListener("click",event=>{if(event.target===dialog)close();});
  dialog.addEventListener("cancel",()=>{managerChatOpen=false;if(managerLayout&&managerPlaceholder?.parentNode)managerPlaceholder.before(managerLayout);updateDock();});

  const managerLayout = document.querySelector("#manager .manager-layout");
  const managerPlaceholder = document.createElement("div");
  managerPlaceholder.hidden = true;
  if (managerLayout) managerLayout.before(managerPlaceholder);

  function openManagerChat() {
    managerChatOpen = true;
    title.textContent = "Ultron · AI Manager";
    code.textContent = "COMMAND LEVEL · CONNECTED AGENT";
    body.innerHTML = "";
    const intro = document.createElement("p");
    intro.className = "factory-room-copy";
    intro.textContent = "Talk directly with your AI Manager. Ultron is currently the only connected agent; other departments will become chat-ready when their agents are actually connected.";
    body.append(intro);
    if (managerLayout) body.append(managerLayout);
    if (!dialog.open) dialog.showModal();
    updateDock();
    const input = document.getElementById("chatInput");
    if (input) setTimeout(()=>input.focus(),80);
  }

  function openRoom(room) {
    const isManager = room.classList.contains("command") || /Manager Headquarters/i.test(room.dataset.title || "");
    title.textContent = room.dataset.title || "Factory Department";
    code.textContent = room.querySelector(".code")?.textContent || "FACTORY DIRECTORY";
    body.innerHTML = "";
    const description = document.createElement("p");
    description.className = "factory-room-copy";
    description.textContent = room.dataset.desc || "";
    body.append(description);
    if (isManager) {
      const note = document.createElement("div");
      note.className = "factory-room-unavailable";
      note.innerHTML = "<strong>CONNECTED AGENT · ULTRON</strong><p>Your AI Manager is available here. Open the conversation below to discuss ideas, plans, and factory work.</p>";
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
      talk.textContent = "TALK TO ULTRON";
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

  const factoryTab = nav.querySelector('[data-page="factory"]');
  const updateDock = () => dock.querySelectorAll("button").forEach(button => {
    const active = button.dataset.page === (managerChatOpen ? "manager" : (location.hash.slice(1) || "factory"));
    button.classList.toggle("active",active);
  });
  window.addEventListener("hashchange",updateDock);
  updateDock();
})();