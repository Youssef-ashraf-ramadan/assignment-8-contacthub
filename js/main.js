/* =========================================================
   ContactHub - Smart Contact Manager
   ========================================================= */

const STORAGE_KEY = "contacts";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB before compression
const AVATAR_SIZE = 256; // px (square, compressed before saving)

const avatarInput = document.getElementById("avatar");
const avatarPreview = document.getElementById("avatarPreview");
const contactName = document.getElementById("contactName");
const contactPhone = document.getElementById("contactPhone");
const contactEmail = document.getElementById("contactEmail");
const contactAddress = document.getElementById("contactAddress");
const contactGroup = document.getElementById("contactGroup");
const contactNote = document.getElementById("contactNotes");
const contactFavorite = document.getElementById("contactFavorite");
const contactEmergency = document.getElementById("contactEmergency");
const contactForm = document.getElementById("contactForm");
const contactsBody = document.getElementById("contacts-body");
const favoriteBody = document.querySelector(".favorite-body");
const searchInput = document.getElementById("searchInput");
const emptyFavorites = document.querySelector(".empty-favorites");
const emergencyBody = document.querySelector(".emergency-body");
const emptyEmergency = document.querySelector(".empty-emergency");
const contactEmailError = document.getElementById("contactEmailError");
const contactPhoneError = document.getElementById("contactPhoneError");
const contactNameError = document.getElementById("contactNameError");
const emptyContact = document.querySelector(".contact-empty");
const modalTitle = document.getElementById("exampleModalLabel");
const saveButton = contactForm.querySelector('button[type="submit"]');
const modalElement = document.getElementById("exampleModal");
const modalInstance = new bootstrap.Modal(modalElement);

const gradients = [
  "bg-gradient-fuchsia",
  "bg-gradient-blue",
  "bg-gradient-emerald",
  "bg-gradient-amber",
  "bg-gradient-rose",
  "bg-gradient-purple",
  "bg-gradient-cyan",
  "bg-gradient-orange",
  "bg-gradient-pink",
];

const Toast = Swal.mixin({
  toast: true,
  position: "top-end",
  showConfirmButton: false,
  timer: 1600,
  timerProgressBar: true,
});

let contacts = loadContacts();
let editingId = null; // null => adding a new contact
let currentAvatar = null; // data URL / legacy file name / null
let formSubmitted = false; // controls when inline errors are shown

/* ---------------------------------------------------------
   Storage & helpers
   --------------------------------------------------------- */

function generateId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadContacts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    let migrated = false;
    const list = parsed
      .filter((item) => item && typeof item === "object")
      .map((item) => {
        if (!item.id) migrated = true;
        return {
          id: item.id || generateId(),
          avatar: item.avatar || null,
          name: String(item.name || ""),
          phone: String(item.phone || ""),
          email: String(item.email || ""),
          address: String(item.address || ""),
          group: item.group === "other" ? "others" : String(item.group || ""),
          note: String(item.note || ""),
          favorite: Boolean(item.favorite),
          emergency: Boolean(item.emergency),
          gradient: gradients.includes(item.gradient)
            ? item.gradient
            : getRandomGradient(),
        };
      });

    if (migrated) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      } catch (err) {
        /* ignore migration write errors */
      }
    }
    return list;
  } catch (err) {
    console.error("Failed to read contacts from localStorage:", err);
    return [];
  }
}

function saveToLocalStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
    return true;
  } catch (err) {
    console.error("Failed to save contacts:", err);
    Swal.fire({
      icon: "error",
      title: "Storage Error",
      text: "Could not save contacts. The selected photo may be too large.",
    });
    return false;
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function getRandomGradient() {
  return gradients[Math.floor(Math.random() * gradients.length)];
}

function getInitials(name) {
  const clean = String(name || "").trim();
  if (!clean) return "?";
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function getAvatarSrc(avatar) {
  if (!avatar) return "";
  if (
    avatar.startsWith("data:") ||
    avatar.startsWith("blob:") ||
    avatar.startsWith("http") ||
    avatar.startsWith("images/")
  ) {
    return avatar;
  }
  return "images/" + avatar;
}

function avatarTemplate(contact) {
  if (contact.avatar) {
    return `<img src="${escapeHtml(
      getAvatarSrc(contact.avatar)
    )}" alt="user-img" class="img-fluid contact-avatar-img" />`;
  }
  return `<div class="icon-56 rounded-2 ${escapeHtml(
    contact.gradient
  )} d-flex align-items-center justify-content-center">
            <span class="text-white fw-bold text-uppercase">${escapeHtml(
              getInitials(contact.name)
            )}</span>
          </div>`;
}

function groupBadgeTemplate(group) {
  switch (group) {
    case "family":
      return `<div class="badge d-flex align-items-center justify-content-center bg-blue-100">
                <span class="text-blue-700 fw-normal">Family</span>
              </div>`;
    case "school":
      return `<div class="badge d-flex align-items-center justify-content-center bg-amber-100">
                <span class="text-amber-700 fw-normal">School</span>
              </div>`;
    case "friends":
      return `<div class="badge d-flex align-items-center justify-content-center bg-green-100">
                <span class="text-green-700 fw-normal">Friends</span>
              </div>`;
    case "work":
      return `<div class="badge d-flex align-items-center justify-content-center bg-purple-100">
                <span class="text-purple-700 fw-normal">Work</span>
              </div>`;
    case "others":
      return `<div class="badge d-flex align-items-center justify-content-center bg-gray-100">
                <span class="text-gray-700 fw-normal">Others</span>
              </div>`;
    default:
      return "";
  }
}

function normalizePhone(phone) {
  return String(phone || "").replace(/[\s\-()]/g, "");
}

function canonicalPhone(phone) {
  let p = normalizePhone(phone);
  if (p.startsWith("+20")) {
    p = "0" + p.slice(3);
  } else if (p.startsWith("0020")) {
    p = "0" + p.slice(4);
  } else if (p.startsWith("20") && p.length === 12) {
    p = "0" + p.slice(2);
  }
  return p;
}

/* ---------------------------------------------------------
   Rendering
   --------------------------------------------------------- */

function renderAll() {
  renderContacts();
  renderFavorites();
  renderEmergency();
  updateStats();
}

function getFilteredContacts() {
  const query = searchInput.value.trim().toLowerCase();
  if (!query) return contacts;

  const queryPhone = canonicalPhone(query);

  return contacts.filter((contact) => {
    const nameMatch = contact.name.toLowerCase().includes(query);
    const emailMatch = contact.email.toLowerCase().includes(query);
    const phoneMatch =
      contact.phone.toLowerCase().includes(query) ||
      (queryPhone.length > 0 &&
        canonicalPhone(contact.phone).includes(queryPhone)) ||
      contact.phone.toLowerCase().includes(queryPhone);
    return nameMatch || phoneMatch || emailMatch;
  });
}

function renderContacts() {
  const list = getFilteredContacts();
  const emptyTitle = emptyContact.querySelector("p.fs-16");
  const emptySubtitle = emptyContact.querySelectorAll("p")[1];

  contactsBody.innerHTML = "";

  if (list.length === 0) {
    contactsBody.classList.add("d-none");
    contactsBody.classList.remove("d-flex");
    emptyContact.classList.remove("d-none");
    emptyContact.classList.add("d-flex");

    if (contacts.length > 0 && searchInput.value.trim() !== "") {
      emptyTitle.textContent = "No contacts match your search";
      if (emptySubtitle) {
        emptySubtitle.textContent = "Try a different name, phone, or email";
      }
    } else {
      emptyTitle.textContent = "No contacts found";
      if (emptySubtitle) {
        emptySubtitle.textContent = 'Click "Add Contact" to get started';
      }
    }
    return;
  }

  emptyContact.classList.add("d-none");
  emptyContact.classList.remove("d-flex");
  contactsBody.classList.remove("d-none");
  contactsBody.classList.add("d-flex");

  let html = "";

  list.forEach((contact) => {
    const id = escapeHtml(contact.id);
    const telHref = "tel:" + normalizePhone(contact.phone);
    const mailHref = "mailto:" + contact.email;

    html += `
      <div class="col-md-6">
        <div class="contact-card mb-2">
          <div class="contact-body">
            <div class="d-flex flex-row gap-3">
              <div class="contact-avatar position-relative">
                ${avatarTemplate(contact)}
                ${
                  contact.favorite
                    ? `<div class="star position-absolute bg-amber-400 d-flex align-items-center justify-content-center">
                         <i class="fa-solid fa-star text-white"></i>
                       </div>`
                    : ""
                }
                ${
                  contact.emergency
                    ? `<div class="fav position-absolute bg-rose-500 d-flex align-items-center justify-content-center">
                         <i class="fa-solid fa-heart-pulse text-white"></i>
                       </div>`
                    : ""
                }
              </div>
              <div class="contact-content d-flex flex-column justify-content-center">
                <h3 class="fw-bold text-truncate d-block mb-0" title="${escapeHtml(
                  contact.name
                )}">
                  ${escapeHtml(contact.name)}
                </h3>
                <div class="d-flex flex-row mt-1 gap-2">
                  <div class="icon-24 rounded-1 bg-blue-100 d-flex align-items-center justify-content-center">
                    <i class="fa-solid fa-phone text-blue-600"></i>
                  </div>
                  <span class="fw-medium text-gray-500 mb-0">${escapeHtml(
                    contact.phone
                  )}</span>
                </div>
              </div>
            </div>
            <div class="contact-details">
              <div class="d-flex flex-row align-items-center mb-2 gap-2">
                <div class="icon-28 rounded-1 bg-violet-100 d-flex align-items-center justify-content-center">
                  <i class="fa-solid fa-envelope text-violet-600"></i>
                </div>
                <span class="text-gray-600 fs-14 mb-0 text-break">${escapeHtml(
                  contact.email
                )}</span>
              </div>
              <div class="d-flex flex-row align-items-center mb-2 gap-2">
                <div class="icon-28 rounded-1 bg-emerald-100 d-flex align-items-center justify-content-center">
                  <i class="fa-solid fa-location-dot text-emerald-600"></i>
                </div>
                <span class="text-gray-600 fs-14 mb-0">${
                  contact.address
                    ? escapeHtml(contact.address)
                    : '<span class="text-gray-400">No address</span>'
                }</span>
              </div>
              <div class="badges d-flex flex-row gap-2 flex-wrap">
                ${groupBadgeTemplate(contact.group)}
                ${
                  contact.emergency
                    ? `<div class="badge d-flex align-items-center justify-content-center bg-rose-50">
                         <span class="text-rose-600 fw-normal"><i class="fa-solid fa-heart-pulse"></i> Emergency</span>
                       </div>`
                    : ""
                }
              </div>
            </div>
          </div>
          <div class="contact-footer">
            <div class="d-flex flex-row align-items-center justify-content-between">
              <div class="d-flex flex-row gap-2">
                <a href="${escapeHtml(
                  telHref
                )}" title="Call ${escapeHtml(
      contact.name
    )}" aria-label="Call ${escapeHtml(
      contact.name
    )}" class="call bg-emerald-50 icon-36 rounded-2 d-flex align-items-center justify-content-center text-decoration-none">
                  <i class="fa-solid fa-phone fs-14 text-emerald-600"></i>
                </a>
                <a href="${escapeHtml(
                  mailHref
                )}" title="Email ${escapeHtml(
      contact.name
    )}" aria-label="Email ${escapeHtml(
      contact.name
    )}" class="icon-36 mail bg-violet-50 rounded-2 d-flex align-items-center justify-content-center text-decoration-none">
                  <i class="fa-solid fa-envelope fs-14 text-violet-600"></i>
                </a>
              </div>
              <div class="buttons d-flex flex-row gap-3">
                <button type="button" data-action="favorite" data-id="${id}" title="${
      contact.favorite ? "Remove from favorites" : "Add to favorites"
    }" aria-label="${
      contact.favorite ? "Remove from favorites" : "Add to favorites"
    }" aria-pressed="${contact.favorite}">
                  ${
                    contact.favorite
                      ? `<div class="favorite-true bg-amber-50 icon-36 rounded-2 d-flex align-items-center justify-content-center">
                           <i class="fa-solid fa-star text-amber-400"></i>
                         </div>`
                      : `<div class="favorite icon-36 bg-gray-50 rounded-2 d-flex align-items-center justify-content-center">
                           <i class="fa-regular fa-star text-gray-400"></i>
                         </div>`
                  }
                </button>
                <button type="button" data-action="emergency" data-id="${id}" title="${
      contact.emergency ? "Remove from emergency" : "Mark as emergency"
    }" aria-label="${
      contact.emergency ? "Remove from emergency" : "Mark as emergency"
    }" aria-pressed="${contact.emergency}">
                  ${
                    contact.emergency
                      ? `<div class="emergency-true icon-36 bg-rose-50 rounded-2 d-flex align-items-center justify-content-center">
                           <i class="fa-solid fa-heart-pulse text-rose-500"></i>
                         </div>`
                      : `<div class="emergency bg-gray-50 icon-36 rounded-2 d-flex align-items-center justify-content-center">
                           <i class="fa-regular fa-heart text-gray-400"></i>
                         </div>`
                  }
                </button>
                <button type="button" data-action="edit" data-id="${id}" class="edit icon-36 rounded-2 d-flex align-items-center justify-content-center" title="Edit" aria-label="Edit ${escapeHtml(
                  contact.name
                )}">
                  <i class="fa-solid fa-pen text-gray-500"></i>
                </button>
                <button type="button" data-action="delete" data-id="${id}" class="delete icon-36 rounded-2 d-flex align-items-center justify-content-center" title="Delete" aria-label="Delete ${escapeHtml(
                  contact.name
                )}">
                  <i class="fa-solid fa-trash text-gray-500"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  contactsBody.innerHTML = html;
}

function renderFavorites() {
  const favorites = contacts.filter((contact) => contact.favorite);
  favoriteBody.innerHTML = "";

  if (favorites.length === 0) {
    emptyFavorites.classList.remove("d-none");
    favoriteBody.classList.add("d-none");
    return;
  }

  emptyFavorites.classList.add("d-none");
  favoriteBody.classList.remove("d-none");

  favoriteBody.innerHTML = favorites
    .map(
      (contact) => `
      <div class="d-flex flex-column">
        <div class="fav-inner d-flex flex-row justify-content-between align-items-center text-black text-decoration-none">
          <div class="d-flex flex-row gap-2 align-items-center overflow-hidden">
            <div class="contact-avatar">${avatarTemplate(contact)}</div>
            <div class="d-flex flex-column justify-content-center overflow-hidden">
              <h4 class="fw-medium text-black fs-14 mb-0 text-truncate d-block" title="${escapeHtml(
                contact.name
              )}">${escapeHtml(contact.name)}</h4>
              <span class="text-gray-500 fs-12">${escapeHtml(
                contact.phone
              )}</span>
            </div>
          </div>
          <a href="${escapeHtml(
            "tel:" + normalizePhone(contact.phone)
          )}" title="Call ${escapeHtml(
        contact.name
      )}" aria-label="Call ${escapeHtml(
        contact.name
      )}" class="icon-32 flex-shrink-0 d-flex align-items-center justify-content-center bg-emerald-100 rounded-2 text-decoration-none">
            <i class="fa-solid fa-phone text-emerald-600"></i>
          </a>
        </div>
      </div>`
    )
    .join("");
}

function renderEmergency() {
  const emergencies = contacts.filter((contact) => contact.emergency);
  emergencyBody.innerHTML = "";

  if (emergencies.length === 0) {
    emptyEmergency.classList.remove("d-none");
    emergencyBody.classList.add("d-none");
    return;
  }

  emptyEmergency.classList.add("d-none");
  emergencyBody.classList.remove("d-none");

  emergencyBody.innerHTML = emergencies
    .map(
      (contact) => `
      <div class="d-flex flex-column">
        <div class="emergency-inner d-flex flex-row justify-content-between align-items-center text-black">
          <div class="d-flex flex-row gap-2 align-items-center overflow-hidden">
            <div class="contact-avatar">${avatarTemplate(contact)}</div>
            <div class="d-flex flex-column justify-content-center overflow-hidden">
              <h4 class="fw-medium text-black fs-14 mb-0 text-truncate d-block" title="${escapeHtml(
                contact.name
              )}">${escapeHtml(contact.name)}</h4>
              <span class="text-gray-500 fs-12">${escapeHtml(
                contact.phone
              )}</span>
            </div>
          </div>
          <a href="${escapeHtml(
            "tel:" + normalizePhone(contact.phone)
          )}" title="Call ${escapeHtml(
        contact.name
      )}" aria-label="Call ${escapeHtml(
        contact.name
      )}" class="icon-32 flex-shrink-0 d-flex align-items-center justify-content-center bg-rose-100 rounded-2 text-decoration-none">
            <i class="fa-solid fa-phone text-rose-600"></i>
          </a>
        </div>
      </div>`
    )
    .join("");
}

function updateStats() {
  document.getElementById("totalContacts").textContent = contacts.length;
  document.getElementById("contacts").textContent = contacts.length;
  document.getElementById("totalFavorites").textContent = contacts.filter(
    (contact) => contact.favorite
  ).length;
  document.getElementById("totalEmergency").textContent = contacts.filter(
    (contact) => contact.emergency
  ).length;
}

/* ---------------------------------------------------------
   Search
   --------------------------------------------------------- */

function search() {
  renderContacts();
}

/* ---------------------------------------------------------
   Favorite / Emergency toggles
   --------------------------------------------------------- */

function findContact(id) {
  return contacts.find((contact) => contact.id === id);
}

function toggleFavorite(id) {
  const contact = findContact(id);
  if (!contact) return;

  contact.favorite = !contact.favorite;
  saveToLocalStorage();
  renderAll();

  Toast.fire({
    icon: "success",
    title: contact.favorite
      ? `${contact.name} added to favorites`
      : `${contact.name} removed from favorites`,
  });
}

function toggleEmergency(id) {
  const contact = findContact(id);
  if (!contact) return;

  contact.emergency = !contact.emergency;
  saveToLocalStorage();
  renderAll();

  Toast.fire({
    icon: "success",
    title: contact.emergency
      ? `${contact.name} marked as emergency`
      : `${contact.name} removed from emergency`,
  });
}

/* ---------------------------------------------------------
   Delete
   --------------------------------------------------------- */

function deleteContact(id) {
  const contact = findContact(id);
  if (!contact) return;

  Swal.fire({
    title: "Delete Contact?",
    html: `Are you sure you want to delete <b>${escapeHtml(
      contact.name
    )}</b>?<br/>This action cannot be undone.`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#d33",
    cancelButtonColor: "#6B7280",
    confirmButtonText: "Yes, delete it!",
    cancelButtonText: "Cancel",
  }).then((result) => {
    if (!result.isConfirmed) return;

    const previousContacts = contacts.slice();
    contacts = contacts.filter((item) => item.id !== id);

    if (!saveToLocalStorage()) {
      contacts = previousContacts;
      return;
    }

    if (editingId === id) editingId = null;

    renderAll();

    Swal.fire({
      title: "Deleted!",
      text: `${contact.name} has been deleted.`,
      icon: "success",
      timer: 1500,
      showConfirmButton: false,
    });
  });
}

/* ---------------------------------------------------------
   Modal (Add / Edit)
   --------------------------------------------------------- */

function clearValidationState() {
  formSubmitted = false;
  setErrorState(contactName, contactNameError, true);
  setErrorState(contactPhone, contactPhoneError, true);
  setErrorState(contactEmail, contactEmailError, true);
}

function resetAvatarPreview() {
  avatarPreview.innerHTML = `<i class="fa-solid fa-user"></i>`;
  avatarPreview.className =
    "avatarPreview d-flex align-items-center justify-content-center";
}

function renderAvatarPreviewFor(contact) {
  if (!contact || !contact.avatar) {
    resetAvatarPreview();
    return;
  }
  avatarPreview.innerHTML = `<img src="${escapeHtml(
    getAvatarSrc(contact.avatar)
  )}" alt="Avatar preview" class="img-fluid rounded-circle" style="width:100%;height:100%;object-fit:cover;" />`;
}

function resetFormState() {
  contactForm.reset();
  editingId = null;
  currentAvatar = null;
  avatarInput.value = "";
  clearValidationState();
  resetAvatarPreview();
}

function openAddModal() {
  resetFormState();
  modalTitle.textContent = "Add New Contact";
  saveButton.innerHTML =
    '<i class="fa-solid fa-check"></i> Save Contact';
  modalInstance.show();
}

function editContact(id) {
  const contact = findContact(id);
  if (!contact) return;

  resetFormState();
  editingId = contact.id;
  currentAvatar = contact.avatar || null;

  modalTitle.textContent = "Edit Contact";
  saveButton.innerHTML =
    '<i class="fa-solid fa-check"></i> Update Contact';

  contactName.value = contact.name;
  contactPhone.value = contact.phone;
  contactEmail.value = contact.email;
  contactAddress.value = contact.address || "";
  contactGroup.value = contact.group || "";
  contactNote.value = contact.note || "";
  contactFavorite.checked = Boolean(contact.favorite);
  contactEmergency.checked = Boolean(contact.emergency);

  renderAvatarPreviewFor(contact);
  modalInstance.show();
}

/* ---------------------------------------------------------
   Avatar upload (validate + resize + compress)
   --------------------------------------------------------- */

function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the image file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = AVATAR_SIZE;
        canvas.height = AVATAR_SIZE;
        const ctx = canvas.getContext("2d");

        // Center-crop to a square
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

avatarInput.addEventListener("change", async function () {
  const file = avatarInput.files && avatarInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    avatarInput.value = "";
    Swal.fire({
      icon: "error",
      title: "Invalid File",
      text: "Please choose a valid image file (JPG, PNG, GIF, WEBP...).",
    });
    return;
  }

  if (file.size > MAX_IMAGE_SIZE) {
    avatarInput.value = "";
    Swal.fire({
      icon: "error",
      title: "Image Too Large",
      text: "Please choose an image smaller than 5MB.",
    });
    return;
  }

  try {
    const dataUrl = await resizeImageFile(file);
    currentAvatar = dataUrl;
    avatarPreview.innerHTML = `<img src="${dataUrl}" alt="Avatar preview" class="img-fluid rounded-circle" style="width:100%;height:100%;object-fit:cover;" />`;
  } catch (err) {
    avatarInput.value = "";
    Swal.fire({
      icon: "error",
      title: "Invalid Image",
      text: "This image could not be loaded. Please try another one.",
    });
  }
});

/* ---------------------------------------------------------
   Validation
   --------------------------------------------------------- */

function setErrorState(input, errorEl, isValid, message) {
  if (isValid) {
    errorEl.classList.add("d-none");
    errorEl.classList.remove("d-block");
    input.classList.remove("is-invalid");
    input.removeAttribute("aria-invalid");
  } else {
    if (message) errorEl.textContent = message;
    errorEl.classList.remove("d-none");
    errorEl.classList.add("d-block");
    input.classList.add("is-invalid");
    input.setAttribute("aria-invalid", "true");
  }
}

function validateName() {
  const value = contactName.value.trim();
  const valid = /^[\p{L}\s]{2,50}$/u.test(value);
  const show = formSubmitted || value.length > 0;

  let message = "";
  if (!valid) {
    message = value
      ? "Name should contain only letters and spaces (2-50 characters)"
      : "Full name is required";
  }

  setErrorState(contactName, contactNameError, valid || !show, message);
  if (!show && !valid) {
    contactNameError.classList.add("d-none");
    contactNameError.classList.remove("d-block");
  }
  return valid;
}

function validatePhone() {
  const raw = contactPhone.value.trim();
  const valid = /^01[0125]\d{8}$/.test(canonicalPhone(raw));
  const show = formSubmitted || raw.length > 0;

  let message = "";
  if (!valid) {
    message = raw
      ? "Please enter a valid Egyptian phone number (e.g., 01012345678)"
      : "Phone number is required";
  }

  setErrorState(contactPhone, contactPhoneError, valid || !show, message);
  if (!show && !valid) {
    contactPhoneError.classList.add("d-none");
    contactPhoneError.classList.remove("d-block");
  }
  return valid;
}

function validateEmail() {
  const value = contactEmail.value.trim();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  const show = formSubmitted || value.length > 0;

  let message = "";
  if (!valid) {
    message = value
      ? "Please enter a valid email address (e.g., name@example.com)"
      : "Email address is required";
  }

  setErrorState(contactEmail, contactEmailError, valid || !show, message);
  if (!show && !valid) {
    contactEmailError.classList.add("d-none");
    contactEmailError.classList.remove("d-block");
  }
  return valid;
}

function findDuplicateByPhone() {
  const phone = canonicalPhone(contactPhone.value);
  return contacts.find(
    (contact) =>
      contact.id !== editingId && canonicalPhone(contact.phone) === phone
  );
}

function showValidationAlert(type, duplicateContact) {
  switch (type) {
    case "name":
      Swal.fire({
        icon: "error",
        title: "Invalid Name",
        text: "Name is required and should contain only letters and spaces (2-50 characters).",
      });
      break;
    case "phone":
      Swal.fire({
        icon: "error",
        title: "Invalid Phone",
        text: "Please enter a valid Egyptian phone number (e.g., 01012345678 or +201012345678).",
      });
      break;
    case "email":
      Swal.fire({
        icon: "error",
        title: "Invalid Email",
        text: "Please enter a valid email address (e.g., name@example.com).",
      });
      break;
    case "duplicate":
      Swal.fire({
        icon: "error",
        title: "Duplicate Phone Number",
        text: `A contact with this phone number already exists: ${duplicateContact.name}`,
      });
      break;
  }
}

/* ---------------------------------------------------------
   Form submit (Add / Update)
   --------------------------------------------------------- */

contactForm.addEventListener("submit", function (e) {
  e.preventDefault();
  formSubmitted = true;

  const nameOk = validateName();
  const phoneOk = validatePhone();
  const emailOk = validateEmail();
  const duplicate = phoneOk ? findDuplicateByPhone() : null;

  if (!nameOk) {
    showValidationAlert("name");
    contactName.focus();
    return;
  }
  if (!phoneOk) {
    showValidationAlert("phone");
    contactPhone.focus();
    return;
  }
  if (!emailOk) {
    showValidationAlert("email");
    contactEmail.focus();
    return;
  }
  if (duplicate) {
    showValidationAlert("duplicate", duplicate);
    contactPhone.focus();
    return;
  }

  const isEdit = editingId !== null;
  const existing = isEdit ? findContact(editingId) : null;

  const previousContacts = contacts.slice();
  const previousContact = existing ? { ...existing } : null;

  if (isEdit) {
    Object.assign(existing, {
      avatar: currentAvatar,
      name: contactName.value.trim(),
      phone: normalizePhone(contactPhone.value),
      email: contactEmail.value.trim(),
      address: contactAddress.value.trim(),
      group: contactGroup.value,
      note: contactNote.value.trim(),
      favorite: contactFavorite.checked,
      emergency: contactEmergency.checked,
    });
  } else {
    contacts.push({
      id: generateId(),
      avatar: currentAvatar,
      name: contactName.value.trim(),
      phone: normalizePhone(contactPhone.value),
      email: contactEmail.value.trim(),
      address: contactAddress.value.trim(),
      group: contactGroup.value,
      note: contactNote.value.trim(),
      favorite: contactFavorite.checked,
      emergency: contactEmergency.checked,
      gradient: getRandomGradient(),
    });
  }

  if (!saveToLocalStorage()) {
    // Roll back in-memory state if storage failed (e.g. quota exceeded)
    contacts = previousContacts;
    if (isEdit && previousContact) {
      contacts = contacts.map((c) =>
        c.id === previousContact.id ? previousContact : c
      );
    }
    return;
  }

  renderAll();

  Swal.fire({
    title: isEdit ? "Updated!" : "Added!",
    text: isEdit
      ? "Contact has been updated successfully."
      : "Contact has been added successfully.",
    icon: "success",
    timer: 1500,
    showConfirmButton: false,
  });

  modalInstance.hide();
});

// Reset the form whenever the modal is closed (X, Cancel, backdrop, Esc, or after save)
modalElement.addEventListener("hidden.bs.modal", function () {
  resetFormState();
  modalTitle.textContent = "Add New Contact";
  saveButton.innerHTML =
    '<i class="fa-solid fa-check"></i> Save Contact';
});

/* ---------------------------------------------------------
   Event delegation for contact card action buttons
   --------------------------------------------------------- */

contactsBody.addEventListener("click", function (e) {
  const button = e.target.closest("button[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  const id = button.dataset.id;

  switch (action) {
    case "favorite":
      toggleFavorite(id);
      break;
    case "emergency":
      toggleEmergency(id);
      break;
    case "edit":
      editContact(id);
      break;
    case "delete":
      deleteContact(id);
      break;
  }
});

/* ---------------------------------------------------------
   Init
   --------------------------------------------------------- */

renderAll();
