document.addEventListener("DOMContentLoaded", () => {
  const manageButton = document.getElementById("manage-announcements");
  const dialog = document.getElementById("announcements-dialog");
  const list = document.getElementById("announcement-list");
  const count = document.getElementById("announcement-count");
  const form = document.getElementById("announcement-form");
  const title = document.getElementById("announcement-title");
  const message = document.getElementById("announcement-message");
  const start = document.getElementById("announcement-start");
  const expiration = document.getElementById("announcement-expiration");
  const save = document.getElementById("save-announcement");
  const editorTitle = document.getElementById("announcement-editor-title");
  const feedback = document.getElementById("announcement-feedback");
  const banner = document.getElementById("announcement-banner");
  const activeList = document.getElementById("active-announcements");
  let announcements = [];
  let editingId = null;
  let signedIn = false;
  let busy = false;
  let loadVersion = 0;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function notify(text, type = "error") {
    feedback.textContent = text;
    feedback.className = `message ${type}`;
  }

  async function request(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
      if (response.status === 401) {
        document.dispatchEvent(new Event("session-expired"));
      }
      if (response.headers.get("content-type")?.includes("application/json")) {
        const data = await response.json();
        const detail = Array.isArray(data.detail)
          ? data.detail.map((error) => error.msg).join(" ")
          : data.detail;
        throw new Error(detail || "Unable to complete this request.");
      }
      throw new Error("The server is unavailable. Please try again.");
    }
    return response.status === 204 ? null : response.json();
  }

  function status(announcement) {
    const today = new Date().toISOString().slice(0, 10);
    if (announcement.expiration_date < today) return "Expired";
    if (announcement.start_date && announcement.start_date > today) return "Scheduled";
    return "Active";
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, {
      month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
    }).format(new Date(`${value}T00:00:00Z`));
  }

  function resetEditor() {
    editingId = null;
    form.reset();
    expiration.min = "";
    expiration.setCustomValidity("");
    editorTitle.textContent = "New announcement";
    save.textContent = "Publish announcement";
    document.getElementById("cancel-announcement-edit").classList.add("hidden");
    renderList();
  }

  function setBusy(value) {
    busy = value;
    dialog.setAttribute("aria-busy", String(value));
    form.querySelectorAll("input, textarea, button").forEach((control) => {
      control.disabled = value;
    });
    document.getElementById("new-announcement").disabled = value;
    renderList();
  }

  function editAnnouncement(announcement) {
    editingId = announcement.id;
    title.value = announcement.title;
    message.value = announcement.message;
    start.value = announcement.start_date || "";
    expiration.value = announcement.expiration_date;
    expiration.min = start.value;
    expiration.setCustomValidity("");
    editorTitle.textContent = "Edit announcement";
    save.textContent = "Save changes";
    document.getElementById("cancel-announcement-edit").classList.remove("hidden");
    feedback.classList.add("hidden");
    renderList();
    title.focus();
  }

  function renderList() {
    list.replaceChildren();
    count.textContent = `(${announcements.length})`;
    if (!announcements.length) {
      const empty = element("div", "announcement-empty");
      empty.append(
        element("h4", "", "A fresh start"),
        element("p", "", "No announcements yet. Create your first school update."),
      );
      list.append(empty);
    }
    announcements.forEach((announcement) => {
      const item = element("article", "announcement-item");
      if (announcement.id === editingId) item.classList.add("is-editing");
      const state = status(announcement);
      const heading = element("div", "announcement-item-heading");
      heading.append(
        element("h4", "", announcement.title),
        element("span", `announcement-status ${state.toLowerCase()}`, state),
      );
      const dates = announcement.start_date
        ? `${formatDate(announcement.start_date)} - ${formatDate(announcement.expiration_date)}`
        : `Immediately - ${formatDate(announcement.expiration_date)}`;
      const actions = element("div", "announcement-item-actions");
      const edit = element("button", "announcement-secondary", "Edit");
      edit.type = "button";
      edit.disabled = busy;
      edit.setAttribute("aria-label", `Edit ${announcement.title}`);
      edit.addEventListener("click", () => editAnnouncement(announcement));
      const remove = element("button", "announcement-danger", "Delete");
      remove.type = "button";
      remove.disabled = busy;
      remove.setAttribute("aria-label", `Delete ${announcement.title}`);
      remove.addEventListener("click", () => {
        const confirmation = element("div", "announcement-delete-confirmation");
        confirmation.append(element("p", "", "Delete this announcement? This cannot be undone."));
        const cancel = element("button", "announcement-secondary", "Keep it");
        cancel.type = "button";
        cancel.addEventListener("click", renderList);
        const confirm = element("button", "announcement-danger", "Yes, delete");
        confirm.type = "button";
        confirm.addEventListener("click", () => deleteAnnouncement(announcement.id));
        confirmation.append(cancel, confirm);
        actions.replaceWith(confirmation);
        cancel.focus();
      });
      actions.append(edit, remove);
      item.append(
        heading,
        element("p", "announcement-message", announcement.message),
        element("p", "announcement-help", dates),
        actions,
      );
      list.append(item);
    });
  }

  async function refreshBanner() {
    try {
      const active = await request("/announcements");
      activeList.replaceChildren();
      active.forEach((announcement) => {
        const item = element("article", "announcement-public-item");
        item.append(
          element("h4", "", announcement.title),
          element("p", "announcement-message", announcement.message),
        );
        activeList.append(item);
      });
      banner.classList.toggle("hidden", !active.length);
    } catch (error) {
      console.error("Error loading announcements:", error);
      activeList.replaceChildren(element("p", "", "Announcements could not be loaded."));
      const retry = element("button", "announcement-secondary", "Try again");
      retry.addEventListener("click", refreshBanner);
      activeList.append(retry);
      banner.classList.remove("hidden");
    }
  }

  async function loadAnnouncements() {
    const version = ++loadVersion;
    setBusy(true);
    list.replaceChildren(element("p", "announcement-empty", "Loading announcements..."));
    try {
      const data = await request("/announcements/manage");
      if (version !== loadVersion || !signedIn) return;
      announcements = data;
      renderList();
    } catch (error) {
      if (version !== loadVersion || !signedIn) return;
      setBusy(false);
      list.replaceChildren(element("p", "announcement-empty", "Unable to load announcements."));
      const retry = element("button", "announcement-secondary", "Try again");
      retry.addEventListener("click", loadAnnouncements);
      list.append(retry);
      notify(error.message);
    } finally {
      if (version === loadVersion && busy) setBusy(false);
    }
  }

  async function deleteAnnouncement(id) {
    if (busy || !signedIn) return;
    setBusy(true);
    try {
      await request(`/announcements/${encodeURIComponent(id)}`, { method: "DELETE" });
      announcements = announcements.filter((announcement) => announcement.id !== id);
      if (editingId === id) resetEditor();
      notify("Announcement deleted.", "success");
      await refreshBanner();
    } catch (error) {
      console.error("Error deleting announcement:", error);
      notify(error.message);
    } finally {
      setBusy(false);
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !signedIn) return;
    title.value = title.value.trim();
    message.value = message.value.trim();
    if (!form.reportValidity()) return;
    const id = editingId;
    setBusy(true);
    try {
      const saved = await request(id ? `/announcements/${encodeURIComponent(id)}` : "/announcements", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.value, message: message.value,
          start_date: start.value || null, expiration_date: expiration.value,
        }),
      });
      announcements = id
        ? announcements.map((announcement) => announcement.id === id ? saved : announcement)
        : [saved, ...announcements];
      resetEditor();
      notify(id ? "Changes saved." : "Announcement created.", "success");
      await refreshBanner();
    } catch (error) {
      console.error("Error saving announcement:", error);
      notify(error.message);
    } finally {
      setBusy(false);
    }
  });

  start.addEventListener("input", () => {
    expiration.min = start.value;
  });
  manageButton.addEventListener("click", () => {
    if (!signedIn || busy) return;
    feedback.classList.add("hidden");
    resetEditor();
    dialog.showModal();
    loadAnnouncements();
  });
  document.getElementById("close-announcements").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    }
  });
  dialog.addEventListener("close", () => {
    manageButton.focus();
  });
  document.getElementById("new-announcement").addEventListener("click", () => {
    resetEditor();
    feedback.classList.add("hidden");
    title.focus();
  });
  document.getElementById("cancel-announcement-edit").addEventListener("click", resetEditor);
  document.addEventListener("authentication-changed", (event) => {
    signedIn = event.detail.signedIn;
    manageButton.classList.toggle("hidden", !signedIn);
    if (!signedIn) {
      dialog.close();
      announcements = [];
      resetEditor();
    }
  });
  refreshBanner();
  setInterval(refreshBanner, 60000);
});
