(function () {
  const DATA_URL = "./steam_games_2026.csv";
  const CONTAINER_ID = "#chart2";

  const container = d3.select(CONTAINER_ID);
  if (container.empty()) return;

  container.html("");
  const wrapper = container
    .append("div")
    .style("font-family", "system-ui, -apple-system, sans-serif")
    .style("max-width", "860px")
    .style("margin", "1rem auto")
    .style("position", "relative");

  const header = wrapper
    .append("div")
    .style("display", "flex")
    .style("justify-content", "space-between")
    .style("align-items", "center")
    .style("flex-wrap", "wrap")
    .style("gap", "10px")
    .style("margin-bottom", "12px");

  const titleEl = d3.select("#chart2-title");
  const btnGroup = header
    .append("div")
    .style("display", "flex")
    .style("gap", "8px");

  const metrics = {
    highRate: {
      label: "≥ 90% Hit Rate (%)",
      title: "Share of Highly Rated Games (≥ 90% Score) by Price Tier",
      yLabel: "Games Scoring ≥ 90% (%)",
      yMax: 60,
      baseColor: "#93c5fd",
      highlightColor: "#1d4ed8",
      btnColor: "#1d4ed8",
      peakTiers: ["$10 < P ≤ $20"],
      formatVal: (d) => `${d.highRate.toFixed(1)}%`
    },
    median: {
      label: "Median Review Score (%)",
      title: "Median Player Review Score by Price Tier",
      yLabel: "Median Review Score (%)",
      yMax: 100,
      baseColor: "#99f6e4",
      highlightColor: "#0f766e",
      btnColor: "#0f766e",
      peakTiers: ["$0 < P ≤ $10", "$10 < P ≤ $20"],
      formatVal: (d) => `${d.median.toFixed(0)}%`
    }
  };

  let currentMetric = "highRate";

  const margin = { top: 28, right: 24, bottom: 58, left: 60 };
  const width = 820 - margin.left - margin.right;
  const height = 400 - margin.top - margin.bottom;

  const svg = wrapper
    .append("svg")
    .attr("viewBox", `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
    .style("width", "100%")
    .style("height", "auto")
    .style("overflow", "visible");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const tooltip = wrapper
    .append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(15, 23, 42, 0.94)")
    .style("color", "#f8fafc")
    .style("padding", "10px 14px")
    .style("border-radius", "8px")
    .style("font-size", "13px")
    .style("line-height", "1.5")
    .style("box-shadow", "0 6px 18px rgba(0,0,0,0.2)")
    .style("z-index", "10");

  const tiersOrder = [
    "Free",
    "$0 < P ≤ $10",
    "$10 < P ≤ $20",
    "$20 < P ≤ $40",
    "P > $40"
  ];

  function getTier(p) {
    if (p === 0) return "Free";
    if (p <= 10) return "$0 < P ≤ $10";
    if (p <= 20) return "$10 < P ≤ $20";
    if (p <= 40) return "$20 < P ≤ $40";
    return "P > $40";
  }

  d3.csv(DATA_URL, (d) => ({
    name: d.Name,
    price: +d.Price_USD,
    score: +d.Review_Score_Pct,
    reviews: +d.Total_Reviews
  })).then((raw) => {
    const clean = raw.filter((d) => d.reviews > 0);

    const summary = tiersOrder.map((tier) => {
      const subset = clean.filter((d) => getTier(d.price) === tier);
      const scores = subset.map((d) => d.score).sort(d3.ascending);
      const highCount = subset.filter((d) => d.score >= 90).length;
      const topGame = subset
        .slice()
        .sort((a, b) => d3.descending(a.score, b.score) || d3.descending(a.reviews, b.reviews))[0];

      return {
        tier,
        count: subset.length,
        highCount,
        highRate: (highCount / subset.length) * 100,
        median: d3.median(scores),
        mean: d3.mean(scores),
        topGame: topGame ? `${topGame.name} (${topGame.score}%)` : "N/A"
      };
    });

    const x = d3.scaleBand().domain(tiersOrder).range([0, width]).padding(0.34);
    const y = d3.scaleLinear().range([height, 0]);

  
    const gridG = g.append("g").attr("class", "grid");

    const xAxisG = g
      .append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x));

    xAxisG
      .selectAll("text")
      .style("font-size", "12px")
      .style("fill", "#334155");

    g.selectAll(".n-label")
      .data(summary)
      .enter()
      .append("text")
      .attr("class", "n-label")
      .attr("x", (d) => x(d.tier) + x.bandwidth() / 2)
      .attr("y", height + 36)
      .attr("text-anchor", "middle")
      .style("font-size", "11px")
      .style("fill", "#64748b")
      .text((d) => `n = ${d.count}`);

    const yAxisG = g.append("g");

    const yLabelEl = g
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", -height / 2)
      .attr("y", -44)
      .attr("text-anchor", "middle")
      .style("font-size", "12px")
      .style("fill", "#475569");

    const buttons = btnGroup
      .selectAll("button")
      .data(Object.keys(metrics))
      .enter()
      .append("button")
      .text((k) => metrics[k].label)
      .style("padding", "6px 12px")
      .style("border-radius", "6px")
      .style("border", "1px solid #cbd5e1")
      .style("cursor", "pointer")
      .style("font-size", "12.5px")
      .style("font-weight", "600")
      .on("click", (_, k) => {
        currentMetric = k;
        update();
      });

    const bars = g
      .selectAll(".bar")
      .data(summary)
      .enter()
      .append("rect")
      .attr("class", "bar")
      .attr("x", (d) => x(d.tier))
      .attr("width", x.bandwidth())
      .attr("rx", 5)
      .attr("y", height)
      .attr("height", 0)
      .style("cursor", "pointer");

    const valLabels = g
      .selectAll(".val-label")
      .data(summary)
      .enter()
      .append("text")
      .attr("class", "val-label")
      .attr("x", (d) => x(d.tier) + x.bandwidth() / 2)
      .attr("text-anchor", "middle")
      .style("font-size", "12.5px")
      .style("font-weight", "700")
      .style("fill", "#1e293b");

    bars
      .on("mouseover", function (event, d) {
        bars.transition().duration(150).style("opacity", (b) => (b.tier === d.tier ? 1 : 0.35));
        tooltip
          .style("opacity", 1)
          .html(`
            <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${d.tier}</div>
            <div>Games: <b>${d.count}</b></div>
            <div>Median Score: <b>${d.median.toFixed(1)}%</b> (Mean: ${d.mean.toFixed(1)}%)</div>
            <div>≥ 90% Rated: <b>${d.highRate.toFixed(1)}%</b> (${d.highCount}/${d.count})</div>
            <div style="margin-top:4px;color:#93c5fd;">Top Rated: ${d.topGame}</div>
          `);
      })
      .on("mousemove", function (event) {
        const [mx, my] = d3.pointer(event, wrapper.node());
        tooltip.style("left", `${Math.min(mx + 14, 580)}px`).style("top", `${Math.max(my - 20, 10)}px`);
      })
      .on("mouseout", function () {
        bars.transition().duration(150).style("opacity", 1);
        tooltip.style("opacity", 0);
      });

    function update() {
      const cfg = metrics[currentMetric];
      titleEl.text(cfg.title);
      yLabelEl.text(cfg.yLabel);

      buttons
        .style("background", (k) => (k === currentMetric ? cfg.btnColor : "#ffffff"))
        .style("color", (k) => (k === currentMetric ? "#ffffff" : "#334155"))
        .style("border-color", (k) => (k === currentMetric ? cfg.btnColor : "#cbd5e1"));

      y.domain([0, cfg.yMax]);

      yAxisG.transition().duration(500).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d}%`));

      // Skip the 0% tick so the dashed grid does not overlap the solid x-axis line
      const gridTicks = y.ticks(5).filter((t) => t > 0);
      gridG
        .transition()
        .duration(500)
        .call(d3.axisLeft(y).tickValues(gridTicks).tickSize(-width).tickFormat(""))
        .selectAll("line")
        .style("stroke", "#e2e8f0")
        .style("stroke-dasharray", "3,3");
      gridG.select(".domain").remove();

      bars
        .transition()
        .duration(550)
        .attr("y", (d) => y(d[currentMetric]))
        .attr("height", (d) => height - y(d[currentMetric]))
        .attr("fill", (d) => (cfg.peakTiers.includes(d.tier) ? cfg.highlightColor : cfg.baseColor));

      valLabels
        .transition()
        .duration(550)
        .attr("y", (d) => y(d[currentMetric]) - 8)
        .text((d) => cfg.formatVal(d));
    }

    update();
  });
})();
