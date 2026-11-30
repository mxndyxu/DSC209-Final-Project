(function () {
  const DATA_URL = "./steam_games_2026.csv";
  const CONTAINER_ID = "#chart3";
  const EXCLUDED_GENRES = ["Early Access", "Unknown"];
  const MIN_GENRE_COUNT = 5;
  const MIN_FREE_GENRE_COUNT = 4;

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

  const titleEl = d3.select("#chart3-title");
  const btnGroup = header.append("div").style("display", "flex").style("gap", "8px");

  const modes = {
    allGenres: {
      label: "All Games: Price vs. Score",
      title: "Average Price vs. Review Score by Primary Genre"
    },
    freeOnly: {
      label: "Free-to-Play by Genre",
      title: "Free-to-Play Review Scores: Action Dominates & Drags Down the Average"
    }
  };

  let currentMode = "allGenres";

  const totalWidth = 820;
  const totalHeight = 420;
  const marginTop = 32;
  const marginRight = 40;
  const marginBottom = 56;
  const height = totalHeight - marginTop - marginBottom;

  const svg = wrapper
    .append("svg")
    .attr("viewBox", `0 0 ${totalWidth} ${totalHeight}`)
    .style("width", "100%")
    .style("height", "auto")
    .style("overflow", "visible");

  const g = svg.append("g");

  const footnote = wrapper
    .append("div")
    .style("font-size", "11.5px")
    .style("color", "#64748b")
    .style("margin-top", "6px");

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

  d3.csv(DATA_URL, (d) => ({
    name: d.Name,
    genre: d.Primary_Genre,
    price: +d.Price_USD,
    score: +d.Review_Score_Pct,
    reviews: +d.Total_Reviews
  })).then((raw) => {
    const clean = raw.filter((d) => d.reviews > 0 && !EXCLUDED_GENRES.includes(d.genre));
    const overallAvgScore = d3.mean(clean, (d) => d.score);

    const genreStats = d3
      .rollups(
        clean,
        (v) => ({
          count: v.length,
          avgPrice: d3.mean(v, (d) => d.price),
          avgScore: d3.mean(v, (d) => d.score),
          freeCount: v.filter((d) => d.price === 0).length
        }),
        (d) => d.genre
      )
      .map(([genre, stats]) => ({ genre, ...stats }))
      .filter((d) => d.count >= MIN_GENRE_COUNT);


    const freeGames = clean.filter((d) => d.price === 0);
    const freeOverallAvg = d3.mean(freeGames, (d) => d.score);
    const freeRawCounts = d3.rollup(freeGames, (v) => v.length, (d) => d.genre);

    const freeGrouped = d3
      .rollups(
        freeGames,
        (v) => {
          const breakdown = d3
            .rollups(v, (sub) => sub.length, (d) => d.genre)
            .sort((a, b) => d3.descending(a[1], b[1]))
            .map(([gName, cnt]) => `${gName} (${cnt})`)
            .join(", ");
          return {
            count: v.length,
            share: (v.length / freeGames.length) * 100,
            avgScore: d3.mean(v, (d) => d.score),
            breakdown
          };
        },
        (d) => (freeRawCounts.get(d.genre) >= MIN_FREE_GENRE_COUNT ? d.genre : "Other Genres")
      )
      .map(([genre, stats]) => ({ genre, ...stats }))
      .sort((a, b) => d3.descending(a.count, b.count) || d3.descending(a.avgScore, b.avgScore));

    const colorScale = d3
      .scaleOrdinal(d3.schemeTableau10)
      .domain(genreStats.map((d) => d.genre));

    const buttons = btnGroup
      .selectAll("button")
      .data(Object.keys(modes))
      .enter()
      .append("button")
      .text((k) => modes[k].label)
      .style("padding", "6px 12px")
      .style("border-radius", "6px")
      .style("border", "1px solid #cbd5e1")
      .style("cursor", "pointer")
      .style("font-size", "12.5px")
      .style("font-weight", "600")
      .on("click", (_, k) => {
        currentMode = k;
        render();
      });

    function render() {
      g.selectAll("*").remove();
      titleEl.text(modes[currentMode].title);

      buttons
        .style("background", (k) => (k === currentMode ? "#1e3a8a" : "#ffffff"))
        .style("color", (k) => (k === currentMode ? "#ffffff" : "#334155"))
        .style("border-color", (k) => (k === currentMode ? "#1e3a8a" : "#cbd5e1"));

      if (currentMode === "allGenres") {
        footnote.text(
          "Filtered to reviewed games (n = 898). Excludes non-genre tag 'Early Access' (n = 2) and genres with n < 5. Y-axis starts at 68% to highlight genre spread."
        );
        renderBubblePlot();
      } else {
        footnote.text(
          "Filtered to reviewed Free-to-Play games (n = 52). Genres with n < 4 (Simulation, Strategy, Casual, Indie) are grouped into 'Other Genres' to avoid small-sample noise."
        );
        renderFreeBars();
      }
    }

    function renderBubblePlot() {
      const marginLeft = 60;
      const width = totalWidth - marginLeft - marginRight;
      g.attr("transform", `translate(${marginLeft},${marginTop})`);

      const x = d3.scaleLinear().domain([5, 44]).range([0, width]);
      const y = d3.scaleLinear().domain([68, 92]).range([height, 0]);
      const r = d3.scaleSqrt().domain([0, d3.max(genreStats, (d) => d.count)]).range([7, 26]);

      const gridTicks = y.ticks(6).filter((t) => t > 68);
      g.append("g")
        .call(d3.axisLeft(y).tickValues(gridTicks).tickSize(-width).tickFormat(""))
        .selectAll("line")
        .style("stroke", "#e2e8f0")
        .style("stroke-dasharray", "3,3");
      g.select(".domain").remove();

      g.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(x).tickFormat((d) => `$${d}`));
      g.append("g").call(d3.axisLeft(y).tickFormat((d) => `${d}%`));

      g.append("line")
        .attr("x1", 0)
        .attr("x2", width)
        .attr("y1", y(overallAvgScore))
        .attr("y2", y(overallAvgScore))
        .style("stroke", "#94a3b8")
        .style("stroke-dasharray", "5,4");

      g.append("text")
        .attr("x", width - 4)
        .attr("y", y(overallAvgScore) - 6)
        .attr("text-anchor", "end")
        .style("font-size", "11px")
        .style("fill", "#64748b")
        .text(`Overall Avg: ${overallAvgScore.toFixed(1)}%`);

      g.append("text")
        .attr("x", width / 2)
        .attr("y", height + 40)
        .attr("text-anchor", "middle")
        .style("font-size", "12px")
        .style("fill", "#475569")
        .text("Average Price (USD) — Bubble Size = Number of Games");

      g.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -height / 2)
        .attr("y", -44)
        .attr("text-anchor", "middle")
        .style("font-size", "12px")
        .style("fill", "#475569")
        .text("Average Review Score (%)");

      const circles = g
        .selectAll("circle")
        .data(genreStats)
        .enter()
        .append("circle")
        .attr("cx", (d) => x(d.avgPrice))
        .attr("cy", (d) => y(d.avgScore))
        .attr("r", 0)
        .attr("fill", (d) => colorScale(d.genre))
        .attr("fill-opacity", 0.84)
        .attr("stroke", "#ffffff")
        .attr("stroke-width", 1.5)
        .style("cursor", "pointer");

      circles.transition().duration(500).attr("r", (d) => r(d.count));

      g.selectAll(".genre-lbl")
        .data(genreStats)
        .enter()
        .append("text")
        .attr("x", (d) =>
          d.genre === "Casual"
            ? x(d.avgPrice) - r(d.count) - 6
            : x(d.avgPrice) + r(d.count) + 6
        )
        .attr("y", (d) => y(d.avgScore) + 4)
        .attr("text-anchor", (d) => (d.genre === "Casual" ? "end" : "start"))
        .style("font-size", "11.5px")
        .style("font-weight", "600")
        .style("fill", "#1e293b")
        .text((d) => d.genre);

      circles
        .on("mouseover", function (event, d) {
          circles.transition().duration(150).attr("fill-opacity", (c) => (c.genre === d.genre ? 1 : 0.25));
          const diff = d.avgScore - overallAvgScore;
          tooltip
            .style("opacity", 1)
            .html(`
              <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${d.genre}</div>
              <div>Games: <b>${d.count}</b> (${d.freeCount} free)</div>
              <div>Avg Price: <b>$${d.avgPrice.toFixed(2)}</b></div>
              <div>Avg Score: <b>${d.avgScore.toFixed(1)}%</b> (${diff >= 0 ? "+" : ""}${diff.toFixed(1)}% vs. avg)</div>
            `);
        })
        .on("mousemove", function (event) {
          const [mx, my] = d3.pointer(event, wrapper.node());
          tooltip.style("left", `${Math.min(mx + 14, 580)}px`).style("top", `${Math.max(my - 20, 10)}px`);
        })
        .on("mouseout", function () {
          circles.transition().duration(150).attr("fill-opacity", 0.84);
          tooltip.style("opacity", 0);
        });
    }

    function renderFreeBars() {
      const marginLeft = 152;
      const width = totalWidth - marginLeft - marginRight;
      g.attr("transform", `translate(${marginLeft},${marginTop})`);

      const x = d3.scaleLinear().domain([0, 105]).range([0, width]);
      const y = d3.scaleBand().domain(freeGrouped.map((d) => d.genre)).range([0, height]).padding(0.32);

      g.append("g")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x).tickValues([0, 20, 40, 60, 80, 100]).tickFormat((d) => `${d}%`));
      g.append("g").call(d3.axisLeft(y)).selectAll("text").style("font-size", "12.5px").style("font-weight", "600");

      g.append("text")
        .attr("x", width / 2)
        .attr("y", height + 40)
        .attr("text-anchor", "middle")
        .style("font-size", "12px")
        .style("fill", "#475569")
        .text("Average Review Score (%) — Ordered by Free-to-Play Game Count");

    
      const bars = g
        .selectAll(".f-bar")
        .data(freeGrouped)
        .enter()
        .append("rect")
        .attr("x", 0)
        .attr("y", (d) => y(d.genre))
        .attr("height", y.bandwidth())
        .attr("width", 0)
        .attr("rx", 5)
        .attr("fill", (d) => (d.avgScore >= freeOverallAvg ? "#3b82f6" : "#ef4444"))
        .style("cursor", "pointer");

      bars.transition().duration(500).attr("width", (d) => x(d.avgScore));


      g.append("line")
        .attr("x1", x(freeOverallAvg))
        .attr("x2", x(freeOverallAvg))
        .attr("y1", -4)
        .attr("y2", height)
        .style("stroke", "#dc2626")
        .style("stroke-width", 2)
        .style("stroke-dasharray", "5,4")
        .style("pointer-events", "none");

      g.append("text")
        .attr("x", x(freeOverallAvg))
        .attr("y", -10)
        .attr("text-anchor", "middle")
        .style("font-size", "12px")
        .style("font-weight", "700")
        .style("fill", "#dc2626")
        .text(`Free Avg: ${freeOverallAvg.toFixed(1)}% (n = ${freeGames.length})`);


      g.selectAll(".f-lbl")
        .data(freeGrouped)
        .enter()
        .append("text")
        .attr("x", (d) => x(d.avgScore) + 8)
        .attr("y", (d) => y(d.genre) + y.bandwidth() / 2 + 4)
        .style("font-size", "12px")
        .style("font-weight", (d) => (d.genre === "Action" ? "700" : "600"))
        .style("fill", (d) => (d.genre === "Action" ? "#b91c1c" : "#334155"))
        .style("paint-order", "stroke")
        .style("stroke", "#ffffff")
        .style("stroke-width", "4px")
        .style("stroke-linejoin", "round")
        .text((d) =>
          d.genre === "Action"
            ? `${d.avgScore.toFixed(1)}% (n=${d.count}, ${d.share.toFixed(0)}% of F2P)`
            : `${d.avgScore.toFixed(1)}% (n=${d.count})`
        );

      bars
        .on("mouseover", function (event, d) {
          bars.transition().duration(150).style("opacity", (b) => (b.genre === d.genre ? 1 : 0.35));
          const diff = d.avgScore - freeOverallAvg;
          const extraLine =
            d.genre === "Other Genres"
              ? `<div style="margin-top:4px;color:#cbd5e1;">Includes: ${d.breakdown}</div>`
              : "";
          tooltip
            .style("opacity", 1)
            .html(`
              <div style="font-weight:700;font-size:14px;margin-bottom:4px;">Free ${d.genre}</div>
              <div>Free Games: <b>${d.count}</b> (${d.share.toFixed(1)}% of F2P)</div>
              <div>Avg Review Score: <b>${d.avgScore.toFixed(1)}%</b></div>
              <div>vs. Free Average: <b>${diff >= 0 ? "+" : ""}${diff.toFixed(1)}%</b></div>
              ${extraLine}
            `);
        })
        .on("mousemove", function (event) {
          const [mx, my] = d3.pointer(event, wrapper.node());
          tooltip.style("left", `${Math.min(mx + 14, 560)}px`).style("top", `${Math.max(my - 20, 10)}px`);
        })
        .on("mouseout", function () {
          bars.transition().duration(150).style("opacity", 1);
          tooltip.style("opacity", 0);
        });
    }

    render();
  });
})();
ß
