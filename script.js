let globalData = [];
let timeline;
let items, groups;

async function loadGoogleSheet() {
  const sheetUrl =
    "https://docs.google.com/spreadsheets/d/18c1LZt1EAKtsHui-wEFrSGp-BNYSzwvPS4YI9Mj2kmI/gviz/tq?tqx=out:json";
  const response = await fetch(sheetUrl);
  const text = await response.text();
  const json = JSON.parse(text.substr(47).slice(0, -2));

  const rows = json.table.rows.map((row) =>
    row.c.map((cell) => (cell ? cell.v : ""))
  );
  const headers = rows[0];
  const data = rows.slice(1).map((row) => {
    let obj = {};
    headers.forEach((header, i) => {
      obj[header] = row[i] || "";
    });
    return obj;
  });

  globalData = data;

  buildMosaic(data);
  drawTimeline(data);

  // Check URL hash for specific item to highlight
  const hash = window.location.hash;
  if (hash.startsWith("#plant-")) {
    const commonName = decodeURIComponent(hash.replace("#plant-", ""));
    const index = data.findIndex(
      (item) => item["Common name"] && item["Common name"] === commonName
    );
    if (index !== -1) {
      setTimeout(() => {
        highlightInTimeline(index);
        showOverlay(index);
      }, 1000); // Delay to ensure timeline is fully initialized
    }
  }
}

function buildMosaic(data) {
  const mosaicDiv = document.getElementById("mosaic");
  mosaicDiv.innerHTML = "";
  data.forEach((item, index) => {
    if (
      item["Illustration link"] &&
      item["Illustration link"].startsWith("http")
    ) {
      // A container so a background can show before the image fades in
      const imgContainer = document.createElement("div");
      const img = document.createElement("img");
      const imgLabel = document.createElement("p");
      // add an onload listener to fade images in after they are loaded
      img.onload = () => {
        img.classList.add("fade-in");
      };
      img.src = item["Illustration link"];
      img.alt = item["Common name"] || "Image";
      img.title = item["Common name"] || "Image";

      imgLabel.innerHTML = item["Common name"] || "";

      imgContainer.dataset.index = index;
      imgContainer.addEventListener("click", () => {
        highlightInTimeline(index);
        showOverlay(index);
      });
      
      imgContainer.appendChild(img);
      imgContainer.appendChild(imgLabel);
      mosaicDiv.appendChild(imgContainer);

      // send the full size image to a resize service, add desired resize parameters
      // > dont replace the original image if the resize service fails
      const resizeUrl = `https://images.weserv.nl/?url=${encodeURIComponent(item["Illustration link"])}&w=600`;
      img.src = resizeUrl;
    }
  });
}

function drawTimeline(data) {
  const container = document.getElementById("timeline");
  items = new vis.DataSet();
  groups = new vis.DataSet([
    { id: "selected", content: "" },
    { id: "others", content: "All species" },
  ]);

  data.forEach((item, index) => {
    const start = parseDate(item["Sowing start"], false);
    const end = parseDate(item["Sowing end"], true);

    if (start && end && !isNaN(start) && !isNaN(end)) {
      if (start > end) {
        end.setFullYear(end.getFullYear() + 1);
      }
      let startMonth = start.getMonth();
      let season = "";
      if (startMonth >= 8 && startMonth <= 10) {
        season = "spring";
      } else if (startMonth >= 11 || startMonth <= 1) {
        season = "summer";
      } else if (startMonth >= 2 && startMonth <= 4) {
        season = "autumn";
      } else if (startMonth >= 5 && startMonth <= 7) {
        season = "winter";
      }
      items.add({
        id: index,
        content: item["Common name"] || "Unknown",
        start,
        end,
        group: "others",
        season: season,
        className: "timeline-item " + season,
      });
    }
  });

  timeline = new vis.Timeline(container, items, groups, {
    selectable: true,
    multiselect: false,
    stack: true,
    zoomable: false,
    autoResize: true,
    margin: { item: 5, axis: 5 },
    verticalScroll: true,
    horizontalScroll: true,
    orientation: { axis: "top" },
    zoomKey: "shiftKey",
  });

  const earliest = timeline.getItemRange().min;
  const latest = timeline.getItemRange().max;
  timeline.setOptions({
    min: earliest,
    max: latest,
  });

  timeline.on("select", (props) => {
    if (props.items.length > 0) {
      const index = props.items[0];
      highlightImage(index);
      // highlightTimelineItem(index);
      highlightInTimeline(index);
      showOverlay(index);
    }
  });
}

function highlightInTimeline(index) {
  const data = globalData[index];
  // timeline.setSelection([index], { focus: true });
  timeline.setSelection([index], {});
  highlightImage(index);
  // highlightTimelineItem(index);
  // Update URL hash with selected item's common name
  window.history.replaceState(
    null,
    null,
    `#plant-${data["Common name"] || index}`
  );
}

function highlightImage(index) {
  const images = document.querySelectorAll("#mosaic > *");
  images.forEach((img) => img.classList.remove("active"));
  const target = document.querySelector(`#mosaic > *[data-index="${index}"]`);
  if (target) {
    target.classList.add("active");
    // target.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// > Unused?
function highlightTimelineItem(index) {
  // Move all items back to "others"
  items.forEach((item) => {
    items.update({
      id: item.id,
      group: "others",
      className: "timeline-item",
    });
  });
  // Move selected one to "selected" group at the top
  items.update({
    id: index,
    group: "selected",
    className: "timeline-item active",
  });
}

function resetTimeline() {
  // remove url hash
  history.replaceState(null, null, " ");
  // reset timeline selection
  timeline.setSelection([]);
  // restore timeline initial view
  timeline.fit();
  // reset all items to "others"
  items.forEach((item) => {
    items.update({
      id: item.id,
      group: "others",
      className: "timeline-item " + item.season,
    });
  });
}

function removeImageHighlight() {
  const images = document.querySelectorAll("#mosaic > *");
  images.forEach((img) => img.classList.remove("active"));
}

function showOverlay(index) {
  const data = globalData[index];
  const contentDiv = document.getElementById("overlay-content");
  let html = `<h2>${data["Common name"] || "Details"}</h2><table>`;
  for (let key in data) {
    if (data[key] && key !== "Illustration link" && key !== "Common name") {
      html += `<tr><th>${key}</th><td>${data[key]}</td></tr>`;
    }
  }
  html += "</table>";
  contentDiv.innerHTML = html;

  document.getElementById("overlay").classList.add("active");
}

function parseDate(value, isEnd = false) {
  if (!value) return null;
  if (value instanceof Date && !isNaN(value)) return value;
  const d = new Date(value);
  if (!isNaN(d)) return d;

  const year = new Date().getFullYear();
  const parts = String(value).split(/[\/\-]/);

  if (parts.length === 2) {
    let [day, month] = parts.map(Number);
    return new Date(year, month - 1, day);
  }
  if (parts.length === 3) {
    let [day, month, yr] = parts.map(Number);
    if (yr < 100) yr += 2000;
    return new Date(yr, month - 1, day);
  }

  const lower = String(value).toLowerCase();
  if (["spring", "summer", "autumn", "winter"].includes(lower)) {
    return parseSeasonDate(lower, isEnd);
  }
  return null;
}

function parseSeasonDate(season, isEnd) {
  const year = new Date().getFullYear();
  switch (season) {
    case "spring":
      return isEnd ? new Date(year, 10, 30) : new Date(year, 8, 1);
    case "summer":
      return isEnd ? new Date(year + 1, 1, 28) : new Date(year, 11, 1);
    case "autumn":
      return isEnd ? new Date(year, 4, 31) : new Date(year, 2, 1);
    case "winter":
      return isEnd ? new Date(year, 7, 31) : new Date(year, 5, 1);
    default:
      return null;
  }
}


document.querySelector("#overlay .close-btn").addEventListener("click", () => {
  document.getElementById("overlay").classList.remove("active");
  resetTimeline();
  removeImageHighlight();
});

//  script to toggle info text
document.querySelector(".button-info").addEventListener("click", () => {
  const infoText = document.getElementById("info-text");
  const bg = document.getElementById("background");
  if (infoText.classList.contains("hidden")) {
    bg.classList.remove("hidden");
    infoText.classList.remove("hidden");
  } else {
    bg.classList.add("hidden");
    infoText.classList.add("hidden");
  }
});
// Close info text when clicking outside
document.addEventListener("click", (event) => {
  const infoText = document.getElementById("info-text");
  const bg = document.getElementById("background");
  const infoButton = document.querySelector(".button-info");
  if (
    !infoText.classList.contains("hidden") &&
    !infoText.contains(event.target) &&
    event.target !== infoButton
  ) {
    bg.classList.add("hidden");
    infoText.classList.add("hidden");
  }
});
// Close info text when clicking close button
document
  .querySelector("#info-text .close-btn")
  .addEventListener("click", () => {
    document.getElementById("background").classList.add("hidden");
    document.getElementById("info-text").classList.add("hidden");
  });

// toggle hamburger menu
document.querySelector("#hamburger").addEventListener("click", () => {
  document.getElementById("background").classList.toggle("hidden");
  document.getElementById("nav").classList.toggle("active");
});

loadGoogleSheet();