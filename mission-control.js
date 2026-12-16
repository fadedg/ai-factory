(() => {
  const root = document.getElementById("missionControl");
  if (!root) return;

  const style = document.createElement("style");
  style.textContent = `
    #missionControl .mission-top{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;margin-bottom:18px}
    #missionControl .mission-top p{max-width:650px}
    #missionControl .mission-actions{display:flex;gap:8px;flex-wrap:wrap}
    #missionControl .mission-button{border:1px solid #3d7188;border-radius:9px;background:linear-gradient(145deg,#17475c,#112d42);color:#e6fbff;font:inherit;font-size:10px;font-weight:750;padding:10px 13px;cursor:pointer}
    #missionControl .mission-button.secondary{background:#122337;border-color:#3a5069;color:#bdd0e2}
    #missionControl .mission-button:disabled{opacity:.55;cursor:wait}
    #missionControl .mission-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:14px 0}
    #missionControl .mission-stat{border:1px solid #29465e;border-radius:13px;padding:15px;background:linear-gradient(145deg,#132a40,#0c1a2b);min-width:0}
    #missionControl .mission-stat small{display:block;color:#91a9c1;font-size:8px;letter-spacing:.13em;margin-bottom:9px}
    #missionControl .mission-stat strong{display:block;color:#f0f7ff;font-size:25px;letter-spacing:-.04em}
    #missionControl .mission-stat span{display:block;color:#8ca6bf;font-size:9px;margin-top:5px;line-height:1.45}
    #missionControl .mission-columns{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(260px,.85fr);gap:12px}
    #missionControl .mission-card{border:1px solid #2b4860;border-radius:13px;background:linear-gradient(150deg,#10243a,#0b1727);padding:15px;margin:12px 0;min-width:0}
    #missionControl .mission-card h2{font-size:13px;margin:0 0 6px;color:#e6f2ff}
    #missionControl .mission-muted{font-size:10px;color:#8fa8c1;line-height:1.6}
    #missionControl .mission-status{display:inline-flex;align-items:center;gap:6px;border:1px solid #345c72;border-radius:99px;padding:5px 8px;color:#a7dce7;font-size:8px;letter-spacing:.08em}
    #missionControl .mission-status i{width:6px;height:6px;border-radius:50%;background:#79d8bd;box-shadow:0 0 9px #79d8bd}
    #missionControl .mission-status.warn i{background:#efc477;box-shadow:0 0 9px #efc477}
    #missionControl .mission-status.off i{background:#8a9aab;box-shadow:none}
    #missionControl .mission-feed{display:grid;gap:0}
    #missionControl .mission-feed-item{display:flex;gap:10px;padding:11px 0;border-bottom:1px solid #20364e}
    #missionControl .mission-feed-item:last-child{border-bottom:0}
    #missionControl .mission-feed-dot{flex:0 0 7px;width:7px;height:7px;margin-top:5px;border-radius:50%;background:#65d9e7;box-shadow:0 0 10px #65d9e755}
    #missionControl .mission-feed-item strong{display:block;color:#dceafa;font-size:10px;line-height:1.45}
    #missionControl .mission-feed-item small{display:block;color:#829bb5;font-size:8px;margin-top:4px}
    #missionControl .mission-empty{padding:16px 0;color:#8ea5bd;font-size:10px}
    #missionControl .mission-login{max-width:470px;margin:20px auto}
    #missionControl .mission-login input{width:100%;box-sizing:border-box;border:1px solid #355a73;border-radius:8px;background:#081624;color:#eef8ff;padding:12px;font:inherit;font-size:12px}
    #missionControl .mission-job{padding:11px 0;border-bottom:1px solid #20364e}
    #missionControl .mission-job:last-child{border-bottom:0}
    #missionControl .mission-job-head{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}
    #missionControl .mission-job strong{font-size:10px;color:#e3efff}
    #missionControl .mission-job p{font-size:9px;color:#8fa8c1;line-height:1.5;margin:6px 0 0;overflow-wrap:anywhere}
    #missionControl .mission-tag{font-size:8px;color:#9be7e7;border:1px solid #315e70;border-radius:99px;padding:4px 7px}
    #missionControl .mission-connection{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid #20364e}
    #missionControl .mission-connection:last-child{border-bottom:0}
    #missionControl .mission-connection strong{font-size:10px;color:#dceafa}
    #missionControl .mission-connection span{font-size:8px;color:#8fa8c1;text-align:right}
    @media(max-width:850px){#missionControl .mission-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#missionControl .mission-columns{grid-template-columns:1fr}}
    @media(max-width:420px){#missionControl .mission-stat{padding:12px}#missionControl .mission-stat strong{font-size:22px}}
  `;
  document.head.append(style);

  const authPanel = root.querySelector("#missionLoginPanel");
  const dashboard = root.querySelector("#missionDashboard");
  const loginForm = root.querySelector("#missionLoginForm");
  const loginStatus = root.querySelector("#missionLoginStatus");
  const refreshButton = root.querySelector("#missionRefresh");
  const lastUpdated = root.querySelector("#missionLastUpdated");
  let signedIn = false;

  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const setText = (selector, value) => {
    const node = root.querySelector(selector);
    if (node) node.textContent = String(value);
  };
  const formatDate = value => {
    if (!value) return "Time not recorded";
    const date = new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z");
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  };
  const countBy = (items, statuses) => items.filter(item => statuses.includes(String(item.status || "").toLowerCase())).length;

  function setSignedIn(value) {
    signedIn = value;
    authPanel.hidden = value;
    dashboard.hidden = !value;
    refreshButton.disabled = !value;
  }

  function renderFeed(items) {
    const list = root.querySelector("#missionActivity");
    list.replaceChildren();
    if (!items.length) {
      list.append(el("div", "mission-empty", "No recorded factory activity yet."));
      return;
    }
    items.slice(0, 8).forEach(item => {
      const row = el("div", "mission-feed-item");
      row.append(el("i", "mission-feed-dot"));
      const copy = el("div");
      copy.append(el("strong", "", item.message || item.activity_type || "Factory activity"));
      copy.append(el("small", "", formatDate(item.created_at)));
      row.append(copy);
      list.append(row);
    });
  }

  function renderJobs(jobs) {
    const list = root.querySelector("#missionJobs");
    list.replaceChildren();
    if (!jobs.length) {
      list.append(el("div", "mission-empty", "No video jobs have been recorded yet."));
      return;
    }
    jobs.slice(0, 5).forEach(job => {
      const card = el("article", "mission-job");
      const head = el("div", "mission-job-head");
      head.append(el("strong", "", "Wan 2.1 · " + String(job.id || "").slice(0, 8)));
      head.append(el("span", "mission-tag", String(job.status || "unknown").replaceAll("_", " ").toUpperCase()));
      card.append(head);
      card.append(el("p", "", job.prompt || "No prompt recorded."));
      card.append(el("p", "", "Updated: " + formatDate(job.updated_at || job.created_at)));
      list.append(card);
    });
  }

  function renderConnections({apiOk, databaseOk, jobsOk, creativeOk, kaggleRunning}) {
    const list = root.querySelector("#missionConnections");
    list.replaceChildren();
    const rows = [
      ["Cloudflare Worker API", apiOk ? "Responding" : "Unavailable", apiOk],
      ["Factory database", databaseOk ? "Connected" : "Unavailable", databaseOk],
      ["Video job queue", jobsOk ? "Owner session verified" : "Unavailable", jobsOk],
      ["Creative workspace", creativeOk ? "Responding" : "Unavailable", creativeOk],
      ["Kaggle runner", kaggleRunning ? "A job is running" : "Manual session · no live heartbeat", kaggleRunning]
    ];
    rows.forEach(([name, status, ok]) => {
      const row = el("div", "mission-connection");
      row.append(el("strong", "", name));
      row.append(el("span", "", status));
      list.append(row);
    });
  }

  async function loadDashboard() {
    if (!signedIn) return;
    refreshButton.disabled = true;
    setText("#missionLoadStatus", "Refreshing live factory data…");
    const requests = await Promise.allSettled([
      fetch("/api/health", { credentials: "same-origin", cache: "no-store" }),
      fetch("/api/factory/data", { credentials: "same-origin", cache: "no-store" }),
      fetch("/api/jobs", { credentials: "same-origin", cache: "no-store" }),
      fetch("/api/creative/ideas", { credentials: "same-origin", cache: "no-store" }),
      fetch("/api/owner/diagnostics/latest", { credentials: "same-origin", cache: "no-store" })
    ]);
    async function read(index) {
      const result = requests[index];
      if (result.status !== "fulfilled") throw result.reason;
      const response = result.value;
      if (response.status === 401) throw new Error("Your owner session expired. Please sign in again.");
      if (!response.ok) throw new Error("Service returned " + response.status);
      return response.json();
    }
    let health = null, factory = null, jobs = null, creative = null, diagnostics = null;
    const failures = [];
    for (const [index, name, assign] of [
      [0,"Worker API",value=>health=value],
      [1,"Factory database",value=>factory=value],
      [2,"Video queue",value=>jobs=value],
      [3,"Creative workspace",value=>creative=value],
      [4,"Diagnostics",value=>diagnostics=value]
    ]) {
      try { assign(await read(index)); } catch (error) { failures.push(name + ": " + error.message); }
    }
    if (failures.some(message => message.includes("session expired"))) {
      setSignedIn(false);
      loginStatus.textContent = "Your session expired. Sign in again to continue.";
      refreshButton.disabled = false;
      return;
    }

    const projectCount = factory?.projects?.length ?? "—";
    const taskCount = factory?.tasks?.length ?? "—";
    const ideasCount = creative?.ideas?.length ?? factory?.ideas?.length ?? "—";
    const jobItems = jobs?.jobs || [];
    const pendingJobs = countBy(jobItems, ["pending_approval"]);
    const runningJobs = countBy(jobItems, ["running"]);
    const pendingPackages = (creative?.developments || []).filter(item => item.status === "awaiting_review").length;
    const pendingLocal = (factory?.approvals || []).filter(item => item.status === "pending").length;
    const pending = pendingJobs + pendingPackages + pendingLocal;
    const activity = (factory?.activity || []).slice();
    jobItems.slice(0, 12).forEach(job => activity.push({
      message: "Video job " + String(job.status || "updated").replaceAll("_", " ") + " · " + String(job.prompt || "").slice(0, 90),
      created_at: job.updated_at || job.created_at
    }));
    activity.sort((a,b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

    setText("#missionProjects", projectCount);
    setText("#missionProjectsDetail", factory ? "Saved in factory database" : "Database data unavailable");
    setText("#missionTasks", taskCount);
    setText("#missionIdeas", ideasCount);
    setText("#missionApprovals", pending);
    setText("#missionApprovalsDetail", pendingJobs + " video · " + pendingPackages + " Shorts packages · " + pendingLocal + " workspace");
    setText("#missionRunning", runningJobs);
    setText("#missionRunningDetail", runningJobs ? "Kaggle has claimed a job" : "No active generation job reported");
    renderJobs(jobItems);
    renderFeed(activity);
    renderConnections({
      apiOk: !!health?.ok,
      databaseOk: !!factory?.ok,
      jobsOk: !!jobs?.ok,
      creativeOk: !!creative?.ok,
      kaggleRunning: runningJobs > 0
    });
    setText("#missionDiagnostics", diagnostics?.diagnostics?.length ?? "—");
    setText("#missionLoadStatus", failures.length ? "Some data sources could not be loaded: " + failures.join(" · ") : "All available data sources refreshed.");
    const now = new Date().toLocaleTimeString();
    lastUpdated.textContent = "Updated " + now;
    refreshButton.disabled = false;
  }

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = root.querySelector("#missionLoginButton");
    button.disabled = true;
    loginStatus.textContent = "Verifying owner access…";
    try {
      const password = root.querySelector("#missionPassword").value;
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sign-in failed.");
      root.querySelector("#missionPassword").value = "";
      loginStatus.textContent = "Owner access confirmed.";
      setSignedIn(true);
      await loadDashboard();
    } catch (error) {
      loginStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  refreshButton.addEventListener("click", loadDashboard);
  async function checkSession() {
    try {
      const response = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      setSignedIn(!!data.authenticated);
      if (data.authenticated) await loadDashboard();
    } catch {
      setSignedIn(false);
    }
  }
  checkSession();
})();