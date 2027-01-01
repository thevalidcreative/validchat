// Shows the one promise that matters in a chat: nothing is lost, doubled or out of order.
const $ = (id) => document.getElementById(id);
let online = true;
let saved = [
  { from: "visitor", text: "Hi! If I order the large fern today, will it be here by Friday?" },
  { from: "team", text: "Hi! Yes. Order before 2pm and it leaves today." },
];
let waiting = []; // written by the visitor with no connection
let seen = saved.length; // how many saved messages the visitor's browser has

function row(message, mine, state) {
  const li = document.createElement("li");
  li.textContent = message.text;
  li.className = `${mine ? "mine" : ""} ${state === "Waiting to send" ? "held" : ""}`;
  if (state) li.append(Object.assign(document.createElement("small"), { textContent: state }));
  return li;
}

function draw() {
  const shown = saved.slice(0, seen);
  const lastOwn = shown.findLastIndex((m) => m.from === "visitor");
  $("visitor-log").replaceChildren(
    ...shown.map((m, i) => row(m, m.from === "visitor", i === lastOwn && !waiting.length ? "Delivered" : "")),
    ...waiting.map((m) => row(m, true, "Waiting to send")),
  );
  const lastReply = saved.findLastIndex((m) => m.from === "team");
  $("team-log").replaceChildren(...saved.map((m, i) => row(m, m.from === "team", i === lastReply ? (i < seen ? "Delivered" : "Sent") : "")));
  for (const id of ["visitor-log", "team-log"]) $(id).scrollTop = $(id).scrollHeight;
  $("link-state").textContent = online ? "Online" : "No connection";
  $("wire").textContent = online ? "Cut the visitor’s connection" : "Reconnect";
  $("wire").setAttribute("aria-pressed", String(!online));
}

document.addEventListener("submit", (event) => {
  const from = event.target.dataset.from;
  if (!from) return;
  event.preventDefault();
  const input = event.target.querySelector("input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  if (from === "visitor" && !online) waiting.push({ from, text });
  else saved.push({ from, text });
  if (online) seen = saved.length;
  draw();
});

$("wire").addEventListener("click", () => {
  online = !online;
  if (online) {
    const late = waiting.length + saved.length - seen;
    saved = [...saved, ...waiting];
    waiting = [];
    seen = saved.length;
    $("wire-note").textContent = late ? `Caught up. ${late} ${late === 1 ? "message" : "messages"} arrived, once each and in order.` : "Back online. Nothing was missed.";
  } else $("wire-note").textContent = "Now write from either side, then reconnect.";
  draw();
});
draw();
