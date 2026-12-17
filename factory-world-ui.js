(() => {
  const factory = document.getElementById("factory");
  const world = factory?.querySelector(".facility-world, .world");
  const nav = document.querySelector("nav");
  if (!factory || !world || !nav) return;

  const ticker = document.createElement("div");
  ticker.className = "factory-world-ticker";
  ticker.innerHTML = '<i></i><strong>AI FACTORY</strong><span>OWNER APPROVAL REQUIRED</span><span>·</span><span>AI MANAGER: CONNECTED</span><span>·</span><span id="obsidianMemoryStatus">MEMORY: CHECKING…</span>';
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
    title.textContent = "AI Manager";
    code.textContent = "AI FACTORY · CONNECTED";
    body.innerHTML = "";
    const intro = document.createElement("p");
    intro.className = "factory-room-copy";
    intro.textContent = "Talk directly with your AI Manager. The AI Manager avatar for your only connected agent; other departments will become chat-ready when their agents are actually connected.";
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




})();

/* ── Friendly dashboard layer: fewer destinations, clearer first action. ── */
(() => {
  const nav = document.querySelector("body > nav");
  const factory = document.getElementById("factory");
  if (!nav || !factory || document.getElementById("factoryMoreNav")) return;

  // Keep the four everyday destinations visible; put specialist pages under More.
  const morePages = ["progress", "projects", "agentStudio", "approvals", "settings"];
  const more = document.createElement("details");
  more.id = "factoryMoreNav";
  more.className = "factory-more-nav";
  const summary = document.createElement("summary");
  summary.textContent = "More";
  more.append(summary);
  const menu = document.createElement("div");
  menu.className = "factory-more-menu";
  more.append(menu);
  morePages.forEach(id => {
    const button = nav.querySelector('button[data-page="' + id + '"]');
    if (button) menu.append(button);
  });
  nav.append(more);
  nav.querySelectorAll("button[data-page]").forEach(button => {
    button.addEventListener("click", () => { more.open = false; });
  });

  // A compact overview at the top of the factory home screen.
  const home = document.createElement("section");
  home.className = "factory-dashboard";
  home.setAttribute("aria-label", "Factory dashboard");
  home.innerHTML = `
    <div class="factory-dashboard-heading">
      <div><span class="factory-dashboard-eyebrow">YOUR WORKSPACE AT A GLANCE</span>
      <h2>Welcome to your AI Factory</h2>
      <p>Start with your AI Manager. Ask for help, make a plan, or build your next video.</p></div>
      <span class="factory-dashboard-live" id="factoryAiStatus"><i></i> CHECKING AI SERVICE</span>
    </div>
    <div class="factory-dashboard-stats" aria-live="polite">
      <article><small>PROJECTS</small><strong id="factoryDashProjects">0</strong><span>Saved on this device</span></article>
      <article><small>OPEN TASKS</small><strong id="factoryDashTasks">0</strong><span id="factoryDashTaskDetail">Across your projects</span></article>
      <article><small>AWAITING REVIEW</small><strong id="factoryDashApprovals">0</strong><span>Local proposals</span></article>
    </div>
    <div class="factory-dashboard-assistant">
      <div class="factory-dashboard-avatar" aria-hidden="true">✳</div>
      <div class="factory-dashboard-copy"><strong>Need a hand? Talk to Ultron.</strong>
        <p>Your AI Manager can answer questions, turn goals into project plans, and help develop original video ideas. Try asking: “Help me plan my next What If video.”</p>
      </div>
      <button type="button" id="factoryDashboardChat">Chat with AI Manager <span aria-hidden="true">↗</span></button>
    </div>
    <div class="factory-dashboard-section"><span>YOUR FACTORY FLOOR</span><p>Explore the departments below. Only connected capabilities are shown as active.</p></div>
  `;
  const intro = factory.querySelector(".factory-intro");
  if (intro) intro.before(home); else factory.prepend(home);

  function read(key) {
    try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
    catch (_) { return []; }
  }
  function refreshStats() {
    const projects = read("ai-factory-projects-v1");
    const approvals = read("ai-factory-approvals-v1");
    const tasks = projects.flatMap(project => Array.isArray(project.tasks) ? project.tasks : []);
    const openTasks = tasks.filter(task => !task.done).length;
    const values = {
      factoryDashProjects: projects.length,
      factoryDashTasks: openTasks,
      factoryDashApprovals: approvals.filter(item => item.status === "pending").length,
      factoryDashTaskDetail: tasks.length + " total tasks across your projects"
    };
    Object.entries(values).forEach(([id, value]) => {
      const node = document.getElementById(id);
      if (node) node.textContent = String(value);
    });
  }
  refreshStats();
  window.addEventListener("storage", refreshStats);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshStats(); });

  document.getElementById("factoryDashboardChat")?.addEventListener("click", () => {
    if (typeof window.openFactoryManagerChat === "function") window.openFactoryManagerChat();
    else if (typeof window.navigateToPage === "function") window.navigateToPage("manager");
  });

  const status = document.getElementById("factoryAiStatus");
  fetch("/api/health", { credentials: "same-origin", cache: "no-store" })
    .then(async response => {
      const data = await response.json().catch(() => ({}));
      if (!status) return;
      status.classList.toggle("is-offline", !response.ok || data.ok === false);
      status.innerHTML = response.ok && data.ok !== false
        ? "<i></i> AI SERVICE RESPONDING"
        : "<i></i> AI SERVICE NEEDS CHECK";
    })
    .catch(() => {
      if (status) {
        status.classList.add("is-offline");
        status.innerHTML = "<i></i> AI SERVICE UNAVAILABLE";
      }
    });
})();
