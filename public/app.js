const form = document.getElementById("form");
const nameInput = document.getElementById("name");
const messageInput = document.getElementById("message");
const errEl = document.getElementById("err");
const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

function render(m) {
  const li = document.createElement("li");
  li.innerHTML =
    `<div class="row"><span class="name">${escapeHtml(m.name)}</span>` +
    `<time>${escapeHtml(m.created_at)}</time></div>` +
    `<div class="content">${escapeHtml(m.message)}</div>`;
  listEl.prepend(li);
  emptyEl.style.display = "none";
}

async function load() {
  try {
    const res = await fetch("/api/messages");
    const data = await res.json();
    [...data.messages].reverse().forEach(render);
  } catch (e) {
    errEl.textContent = "加载失败，稍后再试";
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errEl.textContent = "";
  const name = nameInput.value.trim();
  const message = messageInput.value.trim();
  if (!name || !message) {
    errEl.textContent = "名字和内容都要填";
    return;
  }
  try {
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, message }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      errEl.textContent = data.error || "提交失败";
      return;
    }
    const data = await res.json();
    render(data.message);
    form.reset();
  } catch (e) {
    errEl.textContent = "网络错误，稍后再试";
  }
});

load();
