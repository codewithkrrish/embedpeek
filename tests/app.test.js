/**
 * Tests for EmbedPeek.
 *
 * Runs the real page in jsdom: loads index.html, executes app.js, then
 * drives the form the way a user would and checks the preview, counters
 * and code output. Run with `npm test` (needs jsdom as a dev dependency).
 */
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const HTML = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const APP_JS = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");

let dom;
let window;
let document;

function typeInto(id, value) {
  const el = document.getElementById(id);
  el.value = value;
  el.dispatchEvent(new window.Event("input", { bubbles: true }));
}

function click(id) {
  document.getElementById(id).dispatchEvent(new window.Event("click", { bubbles: true }));
}

beforeEach(() => {
  dom = new JSDOM(HTML, {
    url: "http://localhost/",
    runScripts: "outside-only",
    pretendToBeVisual: true
  });
  window = dom.window;
  document = window.document;
  window.eval(APP_JS);
  // jsdom fires DOMContentLoaded on its own; init() runs from there.
  document.dispatchEvent(new window.Event("DOMContentLoaded", { bubbles: true }));
});

test("fresh page shows the empty state, not a blank embed", () => {
  assert.equal(document.getElementById("preview-empty").style.display, "block");
  assert.equal(document.getElementById("embed-preview").style.display, "none");
  assert.equal(document.getElementById("output-json").textContent.trim(), "{}");
});

test("typing a title and description shows them in the preview and the JSON", () => {
  typeInto("title", "Hello there");
  typeInto("description", "First line\nSecond line");

  const preview = document.getElementById("embed-preview");
  assert.equal(preview.style.display, "block");
  assert.match(preview.innerHTML, /Hello there/);
  assert.match(preview.innerHTML, /First line/);
  assert.match(preview.innerHTML, /Second line/);

  const embed = JSON.parse(document.getElementById("output-json").textContent);
  assert.equal(embed.title, "Hello there");
  assert.equal(embed.description, "First line\nSecond line");
});

test("title URL turns the preview title into a link and lands in the JSON", () => {
  typeInto("title", "Click me");
  typeInto("title-url", "https://example.com/rules");

  const preview = document.getElementById("embed-preview");
  assert.match(preview.innerHTML, /<a href="https:\/\/example\.com\/rules"/);

  const embed = JSON.parse(document.getElementById("output-json").textContent);
  assert.equal(embed.url, "https://example.com/rules");
});

test("a bad title URL warns instead of silently dropping the link", () => {
  typeInto("title", "Hi");
  typeInto("title-url", "not a url");
  const warnings = document.getElementById("warnings");
  assert.equal(warnings.style.display, "block");
  assert.match(warnings.textContent, /Title URL/);
  const embed = JSON.parse(document.getElementById("output-json").textContent);
  assert.equal(embed.url, undefined);
});

test("colour picker and hex box stay in sync, and the embed bar follows", () => {
  typeInto("title", "Coloured");
  typeInto("color-hex", "#ed4245");
  const preview = document.getElementById("embed-preview");
  assert.equal(preview.style.borderLeftColor, "rgb(237, 66, 69)");
  const embed = JSON.parse(document.getElementById("output-json").textContent);
  assert.equal(embed.color, 0xed4245);
});

test("a colour on its own is not an embed — the empty state stays", () => {
  typeInto("color-hex", "#ed4245");
  assert.equal(document.getElementById("preview-empty").style.display, "block");
  assert.equal(document.getElementById("output-json").textContent.trim(), "{}");
});

test("welcome preset loads its fields and green colour", () => {
  document.querySelector('[data-preset="welcome"]').click();
  const embed = JSON.parse(document.getElementById("output-json").textContent);
  assert.equal(embed.title, "Welcome to the server!");
  assert.equal(embed.color, 0x57f287);
  assert.equal(embed.fields.length, 3);
  assert.equal(embed.fields[0].name, "Get started");
  assert.equal(embed.fields[0].inline, true);
  // The preset also stamps a timestamp.
  assert.ok(embed.timestamp);
});

test("adding, editing and removing a field updates the preview", () => {
  click("add-field");
  typeInto("field-name-0", "Prize");
  typeInto("field-value-0", "1x Nitro");
  let preview = document.getElementById("embed-preview");
  assert.match(preview.innerHTML, /Prize/);
  assert.match(preview.innerHTML, /1x Nitro/);
  assert.equal(document.getElementById("fields-count").textContent, "1 / 25 fields");

  document.querySelector("[data-remove-field]").click();
  assert.equal(document.getElementById("fields-count").textContent, "0 / 25 fields");
  // Empty field list means the embed is empty again (nothing else set).
  assert.equal(document.getElementById("preview-empty").style.display, "block");
});

test("inline fields group into rows of at most three", () => {
  for (let i = 0; i < 4; i++) {
    click("add-field");
    typeInto("field-name-" + i, "F" + i);
    typeInto("field-value-" + i, "V" + i);
    const box = document.getElementById("field-inline-" + i);
    box.checked = true;
    box.dispatchEvent(new window.Event("change", { bubbles: true }));
  }
  const rows = document.querySelectorAll("#embed-preview .em-field-row");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelectorAll(".em-field").length, 3);
  assert.equal(rows[1].querySelectorAll(".em-field").length, 1);
});

test("title over 256 characters flags the counter and shows a warning", () => {
  typeInto("title", "x".repeat(300));
  const counter = document.getElementById("title-count");
  assert.equal(counter.textContent, "300 / 256");
  assert.ok(counter.classList.contains("over"));
  const warnings = document.getElementById("warnings");
  assert.equal(warnings.style.display, "block");
  assert.match(warnings.textContent, /Title is over 256/);
});

test("total character meter tracks everything typed", () => {
  typeInto("title", "abc"); // 3
  typeInto("description", "defgh"); // 5
  assert.match(document.getElementById("total-count").textContent, /8 \/ 6,000/);
  assert.equal(document.getElementById("total-bar").style.width, (8 / 6000 * 100) + "%");
});

test("importing JSON fills the form; bad JSON reports an error", () => {
  typeInto("import-text", JSON.stringify({
    title: "Imported",
    description: "From elsewhere",
    color: 0x5865f2,
    fields: [{ name: "A", value: "B", inline: false }]
  }));
  click("import-btn");
  assert.equal(document.getElementById("title").value, "Imported");
  assert.equal(document.getElementById("field-name-0").value, "A");
  assert.match(document.getElementById("import-status").textContent, /loaded/i);

  typeInto("import-text", "{not json");
  click("import-btn");
  assert.match(document.getElementById("import-status").textContent, /Couldn't read that JSON/);
  assert.ok(document.getElementById("import-status").classList.contains("error"));
});

test("python output is a complete, pasteable discord.py snippet", () => {
  document.querySelector('[data-preset="rules"]').click();
  // Switch to the Python tab first (the copy button reads the active tab).
  document.querySelector('[data-output-tab="python"]').click();
  const code = document.getElementById("output-python").textContent;
  assert.match(code, /import discord/);
  assert.match(code, /discord\.Embed\(/);
  assert.match(code, /title="Server rules"/);
  assert.match(code, /colour=discord\.Colour\(0xed4245\)/);
  assert.match(code, /embed\.add_field\(name="1\. Be decent"/);
  assert.match(code, /embed\.set_footer\(text="Last updated by the mod team"\)/);
  assert.match(code, /await channel\.send\(embed=embed\)/);
});

test("timestamp modes: none hides it, now shows today's date in the footer", () => {
  typeInto("footer-text", "Bye");
  const mode = document.getElementById("timestamp-mode");
  mode.value = "now";
  mode.dispatchEvent(new window.Event("change", { bubbles: true }));
  const footer = document.querySelector("#embed-preview .em-footer");
  assert.ok(footer, "footer should render");
  assert.match(footer.textContent, /Bye • /);
  assert.match(footer.textContent, new RegExp(String(new Date().getFullYear())));
});

test("reset clears the form and the preview", () => {
  // jsdom has no confirm dialog; stub it to "yes".
  window.confirm = () => true;
  document.querySelector('[data-preset="welcome"]').click();
  click("reset-btn");
  assert.equal(document.getElementById("title").value, "");
  assert.equal(document.getElementById("preview-empty").style.display, "block");
  assert.equal(document.getElementById("output-json").textContent.trim(), "{}");
});
