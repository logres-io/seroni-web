(() => {
  const mount = document.getElementById("seroni-benchmarks-mount");
  if (!mount) return;

  const fmt = (n) => Number(n).toLocaleString("en-US");
  const esc = (s) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function colorClass(id) {
    if (id === "seroni-java") return "tb-java";
    if (id === "seroni-java-native") return "tb-java-native";
    if (id === "seroni-go") return "tb-go";
    if (id === "seroni-rust") return "tb-rust";
    if (id === "seroni-ts-bun") return "tb-ts-bun";
    return "tb-ts-node";
  }

  let data = null;
  let activeArch = "arm64";
  let activeTier = "4";
  let routeId = "post";
  let scalingRouteId = "post";

  function render() {
    if (!data) return;
    const archList = data.archs || [];
    const archMeta = archList.find((a) => a.id === activeArch) || archList[0] || { id: "amd64", label: "x86_64 (Xeon)", short: "x86_64", chip: "Intel Xeon Sapphire Rapids" };
    const byTierMap = (data.byArch && data.byArch[activeArch]) || data.byTier || {};
    const tierMeta = data.tiers.find((t) => t.id === activeTier) || data.tiers[0];
    const activeRoute = data.routes.find((r) => r.id === routeId) || data.routes[0];
    const scalingRoute = data.routes.find((r) => r.id === scalingRouteId) || data.routes[0];
    const tierRows = byTierMap[activeTier] || [];

    const throughputRows = tierRows
      .map((app) => ({ app, m: app.metrics[activeRoute.id], val: app.metrics[activeRoute.id].rps }))
      .sort((a, b) => b.val - a.val);
    const maxRps = Math.max(...throughputRows.map((x) => x.val), 1);

    const memoryRows = tierRows.slice().sort((a, b) => a.peakMb - b.peakMb);
    const maxMb = Math.max(...memoryRows.map((r) => r.peakMb), 1);

    const startupRows = tierRows.slice().sort((a, b) => a.startupMs - b.startupMs);
    const maxMs = Math.max(...startupRows.map((r) => r.startupMs), 1);

    const by4 = byTierMap["4"] || [];
    const by2 = byTierMap["2"] || [];
    const by1 = byTierMap["1"] || [];
    const scalingRows = by4
      .map((a4) => {
        const a2 = by2.find((x) => x.id === a4.id);
        const a1 = by1.find((x) => x.id === a4.id);
        const v1 = a1.metrics[scalingRoute.id].rps;
        const v2 = a2.metrics[scalingRoute.id].rps;
        const v4 = a4.metrics[scalingRoute.id].rps;
        return { app: a4, v1, v2, v4, ratio: (v4 / Math.max(v1, 1)).toFixed(2) };
      })
      .sort((a, b) => b.v4 - a.v4);
    const maxScale = Math.max(...scalingRows.flatMap((r) => [r.v1, r.v2, r.v4]), 1);

    const archBtns =
      archList.length > 1
        ? `<div class="tb-seg" role="group" aria-label="CPU Architecture">${archList
            .map(
              (a) =>
                `<button type="button" class="tb-btn${a.id === activeArch ? " active" : ""}" data-arch="${a.id}">${esc(a.label)}</button>`,
            )
            .join("")}</div>`
        : "";

    const tierBtns = data.tiers
      .map(
        (t) =>
          `<button type="button" class="tb-btn${t.id === activeTier ? " active" : ""}" data-tier="${t.id}">${esc(t.label)}</button>`,
      )
      .join("");

    const routePills = data.routes
      .map(
        (rt) =>
          `<button type="button" role="tab" aria-selected="${rt.id === routeId}" class="tb-pill${rt.id === routeId ? " active" : ""}" data-route="${rt.id}">${esc(rt.short)}</button>`,
      )
      .join("");

    const tpBars = throughputRows
      .map(({ app, m, val }) => {
        const pct = Math.max(4, (val / maxRps) * 100).toFixed(1);
        return `<div class="tb-row" title="${esc(app.name)} (${esc(tierMeta.label)}): ${fmt(val)} req/s · p50 ${esc(m.p50)} · p99 ${esc(m.p99)} · ${m.memMb} MB">
          <div class="tb-label">
            <span class="tb-name">${esc(app.short)}</span>
            <span class="tb-sub">${esc(m.p50)} p50 · ${esc(m.p99)} p99 · ${m.memMb} MB · ${m.cores}c</span>
          </div>
          <div class="tb-track"><div class="tb-bar ${colorClass(app.id)}" style="width:${pct}%"></div></div>
          <div class="tb-val"><strong>${fmt(val)}</strong><span>req/s</span></div>
        </div>`;
      })
      .join("");

    const memBars = memoryRows
      .map((r) => {
        const idlePct = Math.max(2, (r.idleMb / maxMb) * 100).toFixed(1);
        const peakPct = Math.max(4, (r.peakMb / maxMb) * 100).toFixed(1);
        return `<div class="tb-row tb-row-compact">
          <div class="tb-label">
            <span class="tb-name">${esc(r.short)}</span>
            <span class="tb-sub">${esc(r.badge)}</span>
          </div>
          <div class="tb-dual">
            <div class="tb-track tb-thin" title="Idle: ${r.idleMb} MB"><div class="tb-bar tb-idle ${colorClass(r.id)}" style="width:${idlePct}%"></div></div>
            <div class="tb-track" title="Peak: ${r.peakMb} MB"><div class="tb-bar ${colorClass(r.id)}" style="width:${peakPct}%"></div></div>
          </div>
          <div class="tb-val"><strong>${r.idleMb} / ${r.peakMb}</strong><span>MB idle/peak</span></div>
        </div>`;
      })
      .join("");

    const startBars = startupRows
      .map((r) => {
        const pct = Math.max(4, (r.startupMs / maxMs) * 100).toFixed(1);
        return `<div class="tb-row tb-row-compact">
          <div class="tb-label">
            <span class="tb-name">${esc(r.short)}</span>
            <span class="tb-sub">${esc(r.badge)}</span>
          </div>
          <div class="tb-track"><div class="tb-bar ${colorClass(r.id)}" style="width:${pct}%"></div></div>
          <div class="tb-val"><strong>${r.startupMs}</strong><span>ms to 200</span></div>
        </div>`;
      })
      .join("");

    const scaleBtns = [
      ["post", "1-Row PG"],
      ["posts", "15-Row PG"],
      ["comment", "Write Tx"],
      ["json", "Plain JSON"],
    ]
      .map(
        ([id, label]) =>
          `<button type="button" class="tb-btn${id === scalingRouteId ? " active" : ""}" data-scale-route="${id}">${label}</button>`,
      )
      .join("");

    const scaleBars = scalingRows
      .map((r) => {
        const p1 = Math.max(3, (r.v1 / maxScale) * 100).toFixed(1);
        const p2 = Math.max(3, (r.v2 / maxScale) * 100).toFixed(1);
        const p4 = Math.max(3, (r.v4 / maxScale) * 100).toFixed(1);
        return `<div class="tb-row">
          <div class="tb-label">
            <span class="tb-name">${esc(r.app.short)}</span>
            <span class="tb-sub">1c ${fmt(r.v1)} · 2c ${fmt(r.v2)} · 4c ${fmt(r.v4)}</span>
          </div>
          <div class="tb-triple">
            <div class="tb-track tb-thin" title="1 CPU: ${fmt(r.v1)} req/s"><div class="tb-bar tb-t1 ${colorClass(r.app.id)}" style="width:${p1}%"></div></div>
            <div class="tb-track tb-thin" title="2 CPUs: ${fmt(r.v2)} req/s"><div class="tb-bar tb-t2 ${colorClass(r.app.id)}" style="width:${p2}%"></div></div>
            <div class="tb-track tb-thin" title="4 CPUs: ${fmt(r.v4)} req/s"><div class="tb-bar ${colorClass(r.app.id)}" style="width:${p4}%"></div></div>
          </div>
          <div class="tb-val"><strong>${r.ratio}×</strong><span>4c vs 1c</span></div>
        </div>`;
      })
      .join("");

    const tableRows = tierRows
      .map(
        (r) => `<tr>
          <td><strong>${esc(r.name)}</strong></td>
          <td class="num">${r.startupMs} ms</td>
          <td class="num">${r.idleMb} / ${r.peakMb} MB</td>
          <td class="num">${fmt(r.metrics.text.rps)}/s</td>
          <td class="num">${fmt(r.metrics.json.rps)}/s</td>
          <td class="num">${fmt(r.metrics.post.rps)}/s</td>
          <td class="num">${fmt(r.metrics.posts.rps)}/s</td>
          <td class="num">${fmt(r.metrics.comment.rps)}/s</td>
        </tr>`,
      )
      .join("");

    mount.innerHTML = `<div class="tb-root">
      <div class="tb-card">
        <div class="tb-header">
          <div>
            <div class="tb-kicker">Linux Container · ${esc(archMeta.chip)} · Pinned to ${esc(tierMeta.label)} (CPUs ${esc(tierMeta.cpus)}) · PostgreSQL 18.7 (Local NVMe)</div>
            <h3 class="tb-title">${esc(activeRoute.label)}</h3>
            <p class="tb-desc">${esc(activeRoute.desc)}</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">${archBtns}<div class="tb-seg" role="group" aria-label="Pinned Linux CPUs">${tierBtns}</div></div>
        </div>
        <div class="tb-pills" role="tablist">${routePills}</div>
        <div class="tb-bars">${tpBars}</div>
        <div class="tb-footer">
          <div class="tb-legend">
            <span class="tb-leg"><span class="tb-dot tb-java"></span>Seroni Java JVM (Vert.x io_uring)</span>
            <span class="tb-leg"><span class="tb-dot tb-java-native"></span>Seroni Java Native PGO</span>
            <span class="tb-leg"><span class="tb-dot tb-go"></span>Seroni Go (net/http + pgxpool)</span>
            <span class="tb-leg"><span class="tb-dot tb-rust"></span>Seroni Rust (hyper + sqlx)</span>
            <span class="tb-leg"><span class="tb-dot tb-ts-bun"></span>Seroni TS (Bun AOT, multi-core)</span>
            <span class="tb-leg"><span class="tb-dot tb-ts-node"></span>Seroni TS (Node uWS, multi-core)</span>
          </div>
          <span class="tb-foot">Higher is better · 0 errors</span>
        </div>
      </div>

      <div class="tb-grid-2">
        <div class="tb-card">
          <div class="tb-header">
            <div>
              <div class="tb-kicker">Physical Memory · ${esc(tierMeta.label)} · Lower Is Better</div>
              <h3 class="tb-title">Idle vs Peak Footprint</h3>
            </div>
          </div>
          <div class="tb-bars">${memBars}</div>
          <div class="tb-footer"><span class="tb-foot">Top bar: idle · Bottom bar: peak under load (Linux PSS)</span></div>
        </div>

        <div class="tb-card">
          <div class="tb-header">
            <div>
              <div class="tb-kicker">Cold Start-Up · ${esc(tierMeta.label)} · Lower Is Better</div>
              <h3 class="tb-title">Time to First HTTP 200</h3>
            </div>
          </div>
          <div class="tb-bars">${startBars}</div>
          <div class="tb-footer"><span class="tb-foot">Median warm-disk container start to first 200 OK</span></div>
        </div>
      </div>

      <div class="tb-card">
        <div class="tb-header">
          <div>
            <div class="tb-kicker">Multi-Core Scaling · ${esc(archMeta.chip)} · 1 → 2 → 4 CPUs</div>
            <h3 class="tb-title">Core Scaling (${esc(scalingRoute.short)})</h3>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">${archBtns}<div class="tb-seg" role="group" aria-label="Scaling route">${scaleBtns}</div></div>
        </div>
        <div class="tb-bars">${scaleBars}</div>
        <div class="tb-footer"><span class="tb-foot">Bars top to bottom: 1 CPU · 2 CPUs · 4 CPUs · TypeScript scales across cores via <code>HTTP_WORKERS=auto</code> (Linux <code>SO_REUSEPORT</code>)</span></div>
      </div>

      <div class="tb-card">
        <div class="tb-header">
          <div>
            <div class="tb-kicker">Complete Verified Numbers · ${esc(archMeta.chip)} · ${esc(tierMeta.label)} (CPUs ${esc(tierMeta.cpus)})</div>
            <h3 class="tb-title">All Six Seroni Runtimes — ${esc(archMeta.short)} · ${esc(tierMeta.label)}</h3>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">${archBtns}<div class="tb-seg" role="group" aria-label="Pinned Linux CPUs">${tierBtns}</div></div>
        </div>
        <div class="table-wrap">
          <table class="tb-table">
            <thead>
              <tr>
                <th>Implementation</th>
                <th class="num">Startup</th>
                <th class="num">Idle / Peak</th>
                <th class="num">GET /api/text</th>
                <th class="num">GET /api/json</th>
                <th class="num">GET /api/posts/{id}</th>
                <th class="num">GET /api/posts?page</th>
                <th class="num">POST comments</th>
              </tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      </div>

      <div class="tb-caveat">
        <strong>Production middleware active by default:</strong> Every Seroni runtime runs with per-request correlation IDs, W3C <code>traceparent</code>, Prometheus HTTP/DB metrics, health/drain guards, and <code>pool.max = 16</code> against PostgreSQL 18.7 (<code>synchronous_commit=on</code> on Local NVMe SSD). Only access logging is set to <code>WARN</code>. Full methodology in the <a href="https://docs.logres.io/framework/benchmarks/" style="text-decoration:underline;"><strong>benchmarks docs ↗</strong></a>.
      </div>
    </div>`;

    mount.querySelectorAll("[data-arch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeArch = btn.dataset.arch;
        render();
      });
    });
    mount.querySelectorAll("[data-tier]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTier = btn.dataset.tier;
        render();
      });
    });
    mount.querySelectorAll("[data-route]").forEach((btn) => {
      btn.addEventListener("click", () => {
        routeId = btn.dataset.route;
        render();
      });
    });
    mount.querySelectorAll("[data-scale-route]").forEach((btn) => {
      btn.addEventListener("click", () => {
        scalingRouteId = btn.dataset.scaleRoute;
        render();
      });
    });
  }

  fetch("/assets/seroni-benchmarks.json?v=20261215c")
    .then((r) => r.json())
    .then((json) => {
      data = json;
      if (json.defaultArch) activeArch = json.defaultArch;
      render();
    })
    .catch((err) => {
      mount.innerHTML = `<div class="tb-caveat">Unable to load benchmark data (${esc(err.message)}).</div>`;
    });
})();
