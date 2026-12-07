/**
 * EmbedPeek — app.js
 *
 * All the state lives in one plain object. Every keystroke re-renders the
 * preview, the counters and the code output, so what you see is always what
 * Discord would get. No network calls at all — the draft is kept in
 * localStorage on your own machine.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Limits — Discord's real embed limits, as of late 2026.             */
  /* ------------------------------------------------------------------ */
  var LIMITS = {
    title: 256,
    description: 4096,
    authorName: 256,
    footerText: 2048,
    fieldName: 256,
    fieldValue: 1024,
    maxFields: 25,
    total: 6000
  };

  var SWATCHES = [
    { name: "Blurple", hex: "#5865f2" },
    { name: "Green", hex: "#57f287" },
    { name: "Yellow", hex: "#fee75c" },
    { name: "Red", hex: "#ed4245" },
    { name: "Fuchsia", hex: "#eb459e" },
    { name: "Dark", hex: "#2b2d31" },
    { name: "White", hex: "#ffffff" },
    { name: "Orange", hex: "#e67e22" }
  ];

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  var DRAFT_KEY = "embedpeek-draft-v1";

  function blankState() {
    return {
      title: "",
      titleUrl: "",
      description: "",
      color: "#5865f2",
      authorName: "",
      authorIcon: "",
      thumbnailUrl: "",
      imageUrl: "",
      footerText: "",
      footerIcon: "",
      timestampMode: "none", // "none" | "now" | "custom"
      timestampCustom: "",
      fields: [] // { name, value, inline }
    };
  }

  var PRESETS = {
    welcome: {
      title: "Welcome to the server!",
      titleUrl: "",
      description:
        "Hey there, and welcome aboard. Take a minute to look around — " +
        "we're glad you're here.",
      color: "#57f287",
      authorName: "Server Bot",
      authorIcon: "",
      thumbnailUrl: "",
      imageUrl: "",
      footerText: "Thanks for joining us",
      footerIcon: "",
      timestampMode: "now",
      timestampCustom: "",
      fields: [
        { name: "Get started", value: "Head to #introductions and say hi.", inline: true },
        { name: "Read the rules", value: "Everything you need is in #rules.", inline: true },
        { name: "Need help?", value: "Ping a moderator any time.", inline: true }
      ]
    },
    rules: {
      title: "Server rules",
      titleUrl: "",
      description:
        "Please read these before chatting. Breaking them gets you warned, " +
        "muted, or banned depending on how bad it is.",
      color: "#ed4245",
      authorName: "",
      authorIcon: "",
      thumbnailUrl: "",
      imageUrl: "",
      footerText: "Last updated by the mod team",
      footerIcon: "",
      timestampMode: "none",
      timestampCustom: "",
      fields: [
        { name: "1. Be decent", value: "No harassment, slurs, or hate speech. None of it is a joke.", inline: false },
        { name: "2. No spam", value: "Don't flood chat, don't post the same thing in five channels.", inline: false },
        { name: "3. Keep it in the right channel", value: "Memes in #memes, help in #help. It's not hard.", inline: false },
        { name: "4. No NSFW or gore", value: "Instant ban, no warning, no appeal.", inline: false }
      ]
    },
    announcement: {
      title: "New update is live",
      titleUrl: "",
      description:
        "Version 2.4 is out now. Here's what changed and what it means for you.",
      color: "#5865f2",
      authorName: "Announcements",
      authorIcon: "",
      thumbnailUrl: "",
      imageUrl: "",
      footerText: "Full changelog in #updates",
      footerIcon: "",
      timestampMode: "now",
      timestampCustom: "",
      fields: [
        { name: "What's new", value: "Faster search, a reworked settings page, and dark mode fixes.", inline: false },
        { name: "When", value: "Rolling out today — restart the app if you don't see it yet.", inline: false },
        { name: "Found a bug?", value: "Report it in #bug-reports and we'll take a look.", inline: false }
      ]
    },
    giveaway: {
      title: "Giveaway time",
      titleUrl: "",
      description:
        "We're giving away one prize to one lucky member. Entering takes " +
        "about ten seconds.",
      color: "#fee75c",
      authorName: "",
      authorIcon: "",
      thumbnailUrl: "",
      imageUrl: "",
      footerText: "Winner picked at random — good luck!",
      footerIcon: "",
      timestampMode: "now",
      timestampCustom: "",
      fields: [
        { name: "Prize", value: "1x Nitro (1 month)", inline: true },
        { name: "Ends", value: "Friday, 6 PM UTC", inline: true },
        { name: "How to enter", value: "React with the 🎉 below. That's it.", inline: true }
      ]
    }
  };

  var state = loadDraft();

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function looksLikeUrl(str) {
    return /^(https?:\/\/)[^\s]+$/i.test(str.trim());
  }

  function hexToInt(hex) {
    return parseInt(hex.replace("#", ""), 16);
  }

  function isValidHex(hex) {
    return /^#[0-9a-fA-F]{6}$/.test(hex);
  }

  /** Python-safe string literal: double quotes, backslashes escaped. */
  function pyString(str) {
    return '"' + String(str).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"';
  }

  function formatTimestamp(date) {
    // Discord shows e.g. "Today at 4:20 PM" — close enough with a short
    // locale string so the preview reads like a real message.
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  /* ------------------------------------------------------------------ */
  /* Draft persistence                                                   */
  /* ------------------------------------------------------------------ */
  function loadDraft() {
    try {
      var raw = window.localStorage.getItem(DRAFT_KEY);
      if (!raw) return blankState();
      var parsed = JSON.parse(raw);
      var fresh = blankState();
      Object.keys(fresh).forEach(function (key) {
        if (parsed[key] !== undefined) fresh[key] = parsed[key];
      });
      if (!Array.isArray(fresh.fields)) fresh.fields = [];
      return fresh;
    } catch (e) {
      return blankState();
    }
  }

  var saveTimer = null;
  function saveDraftSoon() {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(function () {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
        var note = $("draft-note");
        if (note) note.textContent = "Draft saved on this device";
      } catch (e) {
        /* private mode / storage full — the tool still works, it just
           won't remember the draft. Not worth bothering the user over. */
      }
    }, 300);
  }

  /* ------------------------------------------------------------------ */
  /* Building the embed object                                           */
  /* ------------------------------------------------------------------ */
  function buildEmbed() {
    var embed = {};
    if (state.title.trim()) {
      embed.title = state.title;
      if (state.titleUrl.trim() && looksLikeUrl(state.titleUrl)) {
        embed.url = state.titleUrl.trim();
      }
    }
    if (state.description.trim()) embed.description = state.description;
    // Colour only matters once there's something to colour — a
    // colour-only embed is just an empty box, so leave it out of an
    // otherwise empty embed (keeps the fresh-page preview and JSON clean).
    var hasContent = !!(state.title.trim() || state.description.trim() ||
      state.authorName.trim() || state.authorIcon.trim() ||
      state.thumbnailUrl.trim() || state.imageUrl.trim() ||
      state.footerText.trim() || state.footerIcon.trim() ||
      resolveTimestamp() ||
      state.fields.some(function (f) { return f.name.trim() || f.value.trim(); }));
    if (hasContent && state.color && isValidHex(state.color)) embed.color = hexToInt(state.color);
    if (state.authorName.trim() || state.authorIcon.trim()) {
      embed.author = {};
      if (state.authorName.trim()) embed.author.name = state.authorName;
      if (state.authorIcon.trim()) embed.author.icon_url = state.authorIcon.trim();
    }
    if (state.thumbnailUrl.trim()) embed.thumbnail = { url: state.thumbnailUrl.trim() };
    if (state.imageUrl.trim()) embed.image = { url: state.imageUrl.trim() };
    var ts = resolveTimestamp();
    if (ts) embed.timestamp = ts.toISOString();
    var fields = state.fields.filter(function (f) {
      return f.name.trim() || f.value.trim();
    });
    if (fields.length) {
      embed.fields = fields.map(function (f) {
        return { name: f.name, value: f.value, inline: !!f.inline };
      });
    }
    if (state.footerText.trim() || state.footerIcon.trim()) {
      embed.footer = {};
      if (state.footerText.trim()) embed.footer.text = state.footerText;
      if (state.footerIcon.trim()) embed.footer.icon_url = state.footerIcon.trim();
    }
    return embed;
  }

  function resolveTimestamp() {
    if (state.timestampMode === "now") return new Date();
    if (state.timestampMode === "custom" && state.timestampCustom) {
      var d = new Date(state.timestampCustom);
      if (!isNaN(d.getTime())) return d;
    }
    return null;
  }

  function totalChars() {
    var total = state.title.length + state.description.length +
      state.authorName.length + state.footerText.length;
    state.fields.forEach(function (f) {
      total += f.name.length + f.value.length;
    });
    return total;
  }

  /* ------------------------------------------------------------------ */
  /* Rendering — preview                                                 */
  /* ------------------------------------------------------------------ */
  function renderPreview() {
    var preview = $("embed-preview");
    var emptyNote = $("preview-empty");
    var embed = buildEmbed();
    var isEmpty = Object.keys(embed).length === 0;

    emptyNote.style.display = isEmpty ? "block" : "none";
    preview.style.display = isEmpty ? "none" : "block";
    if (isEmpty) return;

    var color = isValidHex(state.color) ? state.color : "#5865f2";
    preview.style.borderLeftColor = color;

    var html = "";

    // Author row
    if (embed.author) {
      html += '<div class="em-author">';
      if (embed.author.icon_url) {
        html += '<img class="em-author-icon" src="' + escapeHtml(embed.author.icon_url) +
          '" alt="" onerror="this.style.display=\'none\'">';
      }
      if (embed.author.name) {
        html += '<span class="em-author-name">' + escapeHtml(embed.author.name) + "</span>";
      }
      html += "</div>";
    }

    // Title (link-coloured when it has a URL, like Discord does)
    if (embed.title) {
      if (embed.url) {
        html += '<div class="em-title"><a href="' + escapeHtml(embed.url) +
          '" target="_blank" rel="noopener">' + escapeHtml(embed.title) + "</a></div>";
      } else {
        html += '<div class="em-title">' + escapeHtml(embed.title) + "</div>";
      }
    }

    // Description + thumbnail share a row; thumbnail floats right.
    html += '<div class="em-body">';
    html += '<div class="em-main">';
    if (embed.description) {
      html += '<div class="em-description">' + escapeHtml(embed.description) + "</div>";
    }

    // Fields — consecutive inline fields share a row, max three across.
    if (embed.fields) {
      var i = 0;
      while (i < embed.fields.length) {
        var field = embed.fields[i];
        if (field.inline) {
          var row = [field];
          while (row.length < 3 && i + row.length < embed.fields.length &&
                 embed.fields[i + row.length].inline) {
            row.push(embed.fields[i + row.length]);
          }
          html += '<div class="em-field-row">';
          row.forEach(function (f) {
            html += fieldHtml(f, true);
          });
          html += "</div>";
          i += row.length;
        } else {
          html += fieldHtml(field, false);
          i += 1;
        }
      }
    }
    html += "</div>"; // .em-main

    if (embed.thumbnail) {
      html += '<img class="em-thumbnail" src="' + escapeHtml(embed.thumbnail.url) +
        '" alt="Thumbnail" onerror="this.style.display=\'none\'">';
    }
    html += "</div>"; // .em-body

    // Image
    if (embed.image) {
      html += '<img class="em-image" src="' + escapeHtml(embed.image.url) +
        '" alt="Embed image" onerror="this.style.display=\'none\'">';
    }

    // Footer + timestamp
    var ts = resolveTimestamp();
    if (embed.footer || ts) {
      html += '<div class="em-footer">';
      if (embed.footer && embed.footer.icon_url) {
        html += '<img class="em-footer-icon" src="' + escapeHtml(embed.footer.icon_url) +
          '" alt="" onerror="this.style.display=\'none\'">';
      }
      var footerText = embed.footer && embed.footer.text ? escapeHtml(embed.footer.text) : "";
      if (ts) {
        footerText += (footerText ? " • " : "") + escapeHtml(formatTimestamp(ts));
      }
      html += "<span>" + footerText + "</span></div>";
    }

    preview.innerHTML = html;
  }

  function fieldHtml(field, inline) {
    var cls = inline ? "em-field em-field-inline" : "em-field";
    var out = '<div class="' + cls + '">';
    if (field.name) out += '<div class="em-field-name">' + escapeHtml(field.name) + "</div>";
    if (field.value) out += '<div class="em-field-value">' + escapeHtml(field.value) + "</div>";
    return out + "</div>";
  }

  /* ------------------------------------------------------------------ */
  /* Rendering — counters, warnings, output                              */
  /* ------------------------------------------------------------------ */
  function setCounter(inputId, counterId, limit) {
    var input = $(inputId);
    var counter = $(counterId);
    if (!input || !counter) return;
    var len = input.value.length;
    counter.textContent = len + " / " + limit;
    counter.classList.toggle("over", len > limit);
    input.classList.toggle("over-limit", len > limit);
  }

  function renderCounters() {
    setCounter("title", "title-count", LIMITS.title);
    setCounter("description", "description-count", LIMITS.description);
    setCounter("author-name", "author-count", LIMITS.authorName);
    setCounter("footer-text", "footer-count", LIMITS.footerText);
    state.fields.forEach(function (f, idx) {
      setCounter("field-name-" + idx, "field-name-count-" + idx, LIMITS.fieldName);
      setCounter("field-value-" + idx, "field-value-count-" + idx, LIMITS.fieldValue);
    });

    var total = totalChars();
    var totalEl = $("total-count");
    var barEl = $("total-bar");
    totalEl.textContent = total.toLocaleString() + " / " + LIMITS.total.toLocaleString() + " characters";
    var pct = Math.min(100, (total / LIMITS.total) * 100);
    barEl.style.width = pct + "%";
    barEl.classList.toggle("over", total > LIMITS.total);
    totalEl.classList.toggle("over", total > LIMITS.total);
    $("fields-count").textContent = state.fields.length + " / " + LIMITS.maxFields + " fields";
  }

  function renderWarnings() {
    var issues = [];
    if (state.title.length > LIMITS.title) issues.push("Title is over 256 characters.");
    if (state.description.length > LIMITS.description) issues.push("Description is over 4096 characters.");
    if (state.authorName.length > LIMITS.authorName) issues.push("Author name is over 256 characters.");
    if (state.footerText.length > LIMITS.footerText) issues.push("Footer text is over 2048 characters.");
    state.fields.forEach(function (f, idx) {
      if (f.name.length > LIMITS.fieldName) issues.push("Field " + (idx + 1) + " name is over 256 characters.");
      if (f.value.length > LIMITS.fieldValue) issues.push("Field " + (idx + 1) + " value is over 1024 characters.");
    });
    if (totalChars() > LIMITS.total) issues.push("Total is over Discord's 6000 character limit.");
    if (state.titleUrl.trim() && !looksLikeUrl(state.titleUrl)) issues.push("Title URL doesn't look like a link (needs http:// or https://).");
    if (state.color && !isValidHex(state.color)) issues.push("Colour must be a 6-digit hex code, like #5865f2.");
    ["authorIcon", "thumbnailUrl", "imageUrl", "footerIcon"].forEach(function (key) {
      if (state[key].trim() && !looksLikeUrl(state[key])) {
        issues.push("One of the image URLs doesn't look like a link.");
      }
    });

    var box = $("warnings");
    if (issues.length === 0) {
      box.style.display = "none";
      box.innerHTML = "";
      return;
    }
    box.style.display = "block";
    // De-dupe the repeated image-URL warning.
    var unique = [];
    issues.forEach(function (msg) {
      if (unique.indexOf(msg) === -1) unique.push(msg);
    });
    box.innerHTML = "<strong>Heads up — Discord will reject this embed:</strong><ul>" +
      unique.map(function (msg) { return "<li>" + escapeHtml(msg) + "</li>"; }).join("") +
      "</ul>";
  }

  function buildPythonCode() {
    var lines = [
      "import discord",
      "from datetime import datetime",
      "",
      "embed = discord.Embed("
    ];
    var args = [];
    if (state.title.trim()) args.push("    title=" + pyString(state.title));
    if (state.titleUrl.trim() && looksLikeUrl(state.titleUrl)) {
      args.push("    url=" + pyString(state.titleUrl.trim()));
    }
    if (state.description.trim()) args.push("    description=" + pyString(state.description));
    // Same rule as the JSON builder: no colour on an otherwise empty embed.
    if (Object.keys(buildEmbed()).length > 0 && state.color && isValidHex(state.color)) {
      args.push("    colour=discord.Colour(0x" + state.color.replace("#", "") + ")");
    }
    var ts = resolveTimestamp();
    if (ts) args.push("    timestamp=datetime.fromisoformat(" + pyString(ts.toISOString()) + ")");
    if (args.length) lines.push(args.join(",\n") + ",");
    lines.push(")");
    if (state.authorName.trim() || state.authorIcon.trim()) {
      var aArgs = [];
      if (state.authorName.trim()) aArgs.push("name=" + pyString(state.authorName));
      if (state.authorIcon.trim()) aArgs.push("icon_url=" + pyString(state.authorIcon.trim()));
      lines.push("embed.set_author(" + aArgs.join(", ") + ")");
    }
    if (state.thumbnailUrl.trim()) {
      lines.push("embed.set_thumbnail(url=" + pyString(state.thumbnailUrl.trim()) + ")");
    }
    if (state.imageUrl.trim()) {
      lines.push("embed.set_image(url=" + pyString(state.imageUrl.trim()) + ")");
    }
    state.fields.forEach(function (f) {
      if (f.name.trim() || f.value.trim()) {
        lines.push("embed.add_field(name=" + pyString(f.name) +
          ", value=" + pyString(f.value) +
          ", inline=" + (f.inline ? "True" : "False") + ")");
      }
    });
    if (state.footerText.trim() || state.footerIcon.trim()) {
      var fArgs = [];
      if (state.footerText.trim()) fArgs.push("text=" + pyString(state.footerText));
      if (state.footerIcon.trim()) fArgs.push("icon_url=" + pyString(state.footerIcon.trim()));
      lines.push("embed.set_footer(" + fArgs.join(", ") + ")");
    }
    lines.push("");
    lines.push("await channel.send(embed=embed)");
    return lines.join("\n");
  }

  function renderOutput() {
    var embed = buildEmbed();
    var json = JSON.stringify(embed, null, 2);
    $("output-json").textContent = json;
    $("output-python").textContent = buildPythonCode();
  }

  function renderAll() {
    renderPreview();
    renderCounters();
    renderWarnings();
    renderOutput();
    saveDraftSoon();
  }

  /* ------------------------------------------------------------------ */
  /* Rendering — fields editor                                           */
  /* ------------------------------------------------------------------ */
  function renderFieldsEditor() {
    var container = $("fields-list");
    container.innerHTML = "";
    state.fields.forEach(function (field, idx) {
      var row = document.createElement("div");
      row.className = "field-row";
      row.innerHTML =
        '<div class="field-row-head">' +
          '<span class="field-row-label">Field ' + (idx + 1) + "</span>" +
          '<button type="button" class="btn btn-ghost btn-small" data-remove-field="' + idx + '">Remove</button>' +
        "</div>" +
        '<label class="field-label" for="field-name-' + idx + '">Name ' +
          '<span class="count" id="field-name-count-' + idx + '"></span></label>' +
        '<input type="text" id="field-name-' + idx + '" maxlength="512" value="' +
          escapeHtml(field.name) + '" placeholder="e.g. Prize">' +
        '<label class="field-label" for="field-value-' + idx + '">Value ' +
          '<span class="count" id="field-value-count-' + idx + '"></span></label>' +
        '<textarea id="field-value-' + idx + '" rows="2" maxlength="2048" placeholder="e.g. 1x Nitro (1 month)">' +
          escapeHtml(field.value) + "</textarea>" +
        '<label class="checkbox-row"><input type="checkbox" id="field-inline-' + idx + '"' +
          (field.inline ? " checked" : "") + "> Show inline (side by side with other inline fields)</label>";
      container.appendChild(row);

      $("field-name-" + idx).addEventListener("input", function (e) {
        state.fields[idx].name = e.target.value;
        renderAll();
      });
      $("field-value-" + idx).addEventListener("input", function (e) {
        state.fields[idx].value = e.target.value;
        renderAll();
      });
      $("field-inline-" + idx).addEventListener("change", function (e) {
        state.fields[idx].inline = e.target.checked;
        renderAll();
      });
    });

    container.querySelectorAll("[data-remove-field]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.fields.splice(parseInt(btn.getAttribute("data-remove-field"), 10), 1);
        renderFieldsEditor();
        renderAll();
      });
    });

    var addBtn = $("add-field");
    addBtn.disabled = state.fields.length >= LIMITS.maxFields;
    addBtn.textContent = state.fields.length >= LIMITS.maxFields
      ? "Field limit reached (25)"
      : "Add field";
    $("fields-empty").style.display = state.fields.length === 0 ? "block" : "none";
  }

  /* ------------------------------------------------------------------ */
  /* Swatches + colour input                                             */
  /* ------------------------------------------------------------------ */
  function renderSwatches() {
    var container = $("swatches");
    container.innerHTML = "";
    SWATCHES.forEach(function (sw) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch";
      btn.style.backgroundColor = sw.hex;
      btn.title = sw.name + " " + sw.hex;
      btn.setAttribute("aria-label", sw.name + " " + sw.hex);
      btn.addEventListener("click", function () {
        state.color = sw.hex;
        $("color-hex").value = sw.hex;
        $("color-picker").value = sw.hex;
        renderAll();
      });
      container.appendChild(btn);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Import / export                                                     */
  /* ------------------------------------------------------------------ */
  function applyEmbedObject(obj) {
    if (!obj || typeof obj !== "object") throw new Error("That JSON isn't an embed object.");
    var next = blankState();
    if (typeof obj.title === "string") next.title = obj.title.slice(0, 512);
    if (typeof obj.url === "string") next.titleUrl = obj.url;
    if (typeof obj.description === "string") next.description = obj.description;
    if (typeof obj.color === "number") {
      next.color = "#" + obj.color.toString(16).padStart(6, "0");
    }
    if (obj.author && typeof obj.author === "object") {
      if (typeof obj.author.name === "string") next.authorName = obj.author.name;
      if (typeof obj.author.icon_url === "string") next.authorIcon = obj.author.icon_url;
    }
    if (obj.thumbnail && typeof obj.thumbnail.url === "string") next.thumbnailUrl = obj.thumbnail.url;
    if (obj.image && typeof obj.image.url === "string") next.imageUrl = obj.image.url;
    if (obj.timestamp) {
      var d = new Date(obj.timestamp);
      if (!isNaN(d.getTime())) {
        next.timestampMode = "custom";
        // datetime-local wants "YYYY-MM-DDTHH:MM"
        next.timestampCustom = d.toISOString().slice(0, 16);
      }
    }
    if (Array.isArray(obj.fields)) {
      next.fields = obj.fields.slice(0, LIMITS.maxFields).map(function (f) {
        return {
          name: typeof f.name === "string" ? f.name : "",
          value: typeof f.value === "string" ? f.value : "",
          inline: !!f.inline
        };
      });
    }
    if (obj.footer && typeof obj.footer === "object") {
      if (typeof obj.footer.text === "string") next.footerText = obj.footer.text;
      if (typeof obj.footer.icon_url === "string") next.footerIcon = obj.footer.icon_url;
    }
    state = next;
    fillFormFromState();
    renderFieldsEditor();
    renderSwatches();
    renderAll();
  }

  function fillFormFromState() {
    $("title").value = state.title;
    $("title-url").value = state.titleUrl;
    $("description").value = state.description;
    $("color-hex").value = state.color;
    if (isValidHex(state.color)) $("color-picker").value = state.color;
    $("author-name").value = state.authorName;
    $("author-icon").value = state.authorIcon;
    $("thumbnail-url").value = state.thumbnailUrl;
    $("image-url").value = state.imageUrl;
    $("footer-text").value = state.footerText;
    $("footer-icon").value = state.footerIcon;
    $("timestamp-mode").value = state.timestampMode;
    $("timestamp-custom").value = state.timestampCustom;
    $("timestamp-custom-wrap").style.display = state.timestampMode === "custom" ? "block" : "none";
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copyText(text, button, doneLabel) {
    function done() {
      var original = button.textContent;
      button.textContent = doneLabel || "Copied";
      button.classList.add("copied");
      window.setTimeout(function () {
        button.textContent = original;
        button.classList.remove("copied");
      }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* clipboard blocked */ }
    ta.remove();
  }

  function flashStatus(message, isError) {
    var el = $("import-status");
    el.textContent = message;
    el.classList.toggle("error", !!isError);
    el.classList.toggle("ok", !isError);
  }

  /* ------------------------------------------------------------------ */
  /* Wiring                                                              */
  /* ------------------------------------------------------------------ */
  function bindText(id, key) {
    $(id).addEventListener("input", function (e) {
      state[key] = e.target.value;
      renderAll();
    });
  }

  function init() {
    // DOMContentLoaded can fire twice in some environments (and jsdom
    // tests dispatch it manually) — binding everything twice would make
    // every click run its handler twice (two fields per click, the import
    // box clearing itself before its own second handler reads it, ...).
    if (init.done) return;
    init.done = true;

    renderSwatches();
    fillFormFromState();
    renderFieldsEditor();

    bindText("title", "title");
    bindText("title-url", "titleUrl");
    bindText("description", "description");
    bindText("author-name", "authorName");
    bindText("author-icon", "authorIcon");
    bindText("thumbnail-url", "thumbnailUrl");
    bindText("image-url", "imageUrl");
    bindText("footer-text", "footerText");
    bindText("footer-icon", "footerIcon");

    $("color-picker").addEventListener("input", function (e) {
      state.color = e.target.value;
      $("color-hex").value = e.target.value;
      renderAll();
    });
    $("color-hex").addEventListener("input", function (e) {
      state.color = e.target.value.trim();
      if (isValidHex(state.color)) $("color-picker").value = state.color;
      renderAll();
    });

    $("timestamp-mode").addEventListener("change", function (e) {
      state.timestampMode = e.target.value;
      $("timestamp-custom-wrap").style.display = state.timestampMode === "custom" ? "block" : "none";
      renderAll();
    });
    $("timestamp-custom").addEventListener("input", function (e) {
      state.timestampCustom = e.target.value;
      renderAll();
    });

    $("add-field").addEventListener("click", function () {
      if (state.fields.length >= LIMITS.maxFields) return;
      state.fields.push({ name: "", value: "", inline: false });
      renderFieldsEditor();
      renderAll();
      var last = $("field-name-" + (state.fields.length - 1));
      if (last) last.focus();
    });

    // Presets
    document.querySelectorAll("[data-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var preset = PRESETS[btn.getAttribute("data-preset")];
        if (!preset) return;
        // Deep copy so editing the preset never mutates the original.
        state = JSON.parse(JSON.stringify(preset));
        fillFormFromState();
        renderFieldsEditor();
        renderAll();
        var previewCard = document.querySelector(".preview-card");
        if (previewCard && previewCard.scrollIntoView) {
          previewCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    });

    // Reset
    $("reset-btn").addEventListener("click", function () {
      if (!window.confirm("Clear everything and start from a blank embed?")) return;
      try { window.localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
      state = blankState();
      fillFormFromState();
      renderFieldsEditor();
      renderAll();
    });

    // Output tabs
    document.querySelectorAll("[data-output-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll("[data-output-tab]").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        var tab = btn.getAttribute("data-output-tab");
        $("output-json").style.display = tab === "json" ? "block" : "none";
        $("output-python").style.display = tab === "python" ? "block" : "none";
        $("copy-output").setAttribute("data-copy", tab);
      });
    });

    // Copy output (JSON or Python, whichever tab is active)
    $("copy-output").addEventListener("click", function (e) {
      var tab = e.currentTarget.getAttribute("data-copy") || "json";
      var text = tab === "python" ? $("output-python").textContent : $("output-json").textContent;
      copyText(text, e.currentTarget, "Copied");
    });

    // Download JSON
    $("download-json").addEventListener("click", function () {
      downloadFile("embed.json", $("output-json").textContent, "application/json");
    });

    // Import
    $("import-btn").addEventListener("click", function () {
      var raw = $("import-text").value.trim();
      if (!raw) {
        flashStatus("Paste an embed JSON first.", true);
        return;
      }
      try {
        var obj = JSON.parse(raw);
        applyEmbedObject(obj);
        flashStatus("Embed loaded into the editor.");
        $("import-text").value = "";
      } catch (err) {
        flashStatus("Couldn't read that JSON: " + err.message, true);
      }
    });

    $("import-file").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          applyEmbedObject(JSON.parse(String(reader.result)));
          flashStatus("Loaded " + file.name + " into the editor.");
        } catch (err) {
          flashStatus("Couldn't read that file: " + err.message, true);
        }
        e.target.value = "";
      };
      reader.onerror = function () {
        flashStatus("Couldn't read that file.", true);
      };
      reader.readAsText(file);
    });

    renderAll();
  }

  // Expose a tiny surface for the automated tests (and nothing else).
  window.EmbedPeek = {
    get state() { return state; },
    buildEmbed: buildEmbed,
    buildPythonCode: buildPythonCode,
    applyEmbedObject: applyEmbedObject,
    totalChars: totalChars,
    LIMITS: LIMITS
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
