const state = {
  token: localStorage.getItem("diatinf-token"),
  user: null,
  view: "feed",
  search: "",
  profileUsername: null,
  comments: new Map(),
};

const elements = {
  account: document.querySelector("#account-area"),
  profile: document.querySelector("#sidebar-profile"),
  title: document.querySelector("#page-title"),
  list: document.querySelector("#post-list"),
  status: document.querySelector("#feed-status"),
  empty: document.querySelector("#empty-state"),
  composer: document.querySelector("#composer-card"),
  composerAvatar: document.querySelector("#composer-avatar"),
  authDialog: document.querySelector("#auth-dialog"),
  authForm: document.querySelector("#auth-form"),
  authMessage: document.querySelector("#auth-message"),
  postDialog: document.querySelector("#post-dialog"),
  postForm: document.querySelector("#post-form"),
  postText: document.querySelector("#post-text"),
  postMessage: document.querySelector("#post-message"),
  toast: document.querySelector("#toast"),
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

async function api(url, options = {}) {
  const response = await fetch(`/api${url}`, {
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(state.token ? { authorization: `Bearer ${state.token}` } : {}),
      ...options.headers,
    },
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && state.token) {
      setSignedOut();
      showToast("Sua sessão expirou. Entre novamente.");
    }
    throw new Error(result.error || "Não foi possível concluir a solicitação.");
  }
  return result;
}

function setSignedOut() {
  state.token = null;
  state.user = null;
  localStorage.removeItem("diatinf-token");
  renderAccount();
}

function initials(name = "?") {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toLocaleUpperCase("pt-BR");
}

function avatar(user, extraClass = "") {
  return `<span class="avatar ${extraClass}" aria-hidden="true">${escapeHtml(initials(user?.name))}</span>`;
}

function renderAccount() {
  if (!state.user) {
    elements.account.innerHTML = '<button class="button button-outline" id="login-open" type="button">Entrar <span aria-hidden="true">↗</span></button>';
    elements.profile.innerHTML = '<p class="sidebar-guest">Entre para participar da conversa.</p>';
    elements.composerAvatar.textContent = "?";
    elements.composer.classList.add("composer-disabled");
    elements.composer.querySelectorAll("button").forEach((button) => {
      button.setAttribute("aria-label", "Entre para criar uma publicação");
    });
    return;
  }
  elements.account.innerHTML = `
    <button class="account-chip" id="open-own-profile" type="button">
      ${avatar(state.user, "avatar-small")}
      <span><strong>${escapeHtml(state.user.name)}</strong><small>@${escapeHtml(state.user.username)}</small></span>
    </button>
    <button class="logout-button" id="logout-button" type="button">Sair</button>`;
  elements.profile.innerHTML = `
    ${avatar(state.user, "avatar-large")}
    <strong>${escapeHtml(state.user.name)}</strong>
    <span>@${escapeHtml(state.user.username)}</span>
    <button class="text-button profile-link" data-profile="${escapeHtml(state.user.username)}" type="button">Ver perfil →</button>`;
  elements.composerAvatar.textContent = initials(state.user.name);
  elements.composer.classList.remove("composer-disabled");
}

function relativeTime(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}

function renderComments(post) {
  const comments = state.comments.get(post.id) || [];
  if (!comments.length) return "";
  return `<div class="comments-list">${comments.map((comment) => `
    <div class="comment-row">
      ${avatar(comment.author, "avatar-small")}
      <p><button class="inline-profile" data-profile="${escapeHtml(comment.author.username)}" type="button">${escapeHtml(comment.author.name)}</button><span>@${escapeHtml(comment.author.username)}</span><br />${escapeHtml(comment.text)}</p>
    </div>`).join("")}</div>`;
}

function renderPost(post) {
  const myRating = post.myRating || 0;
  return `
    <article class="post-card" data-post-id="${escapeHtml(post.id)}">
      <div class="post-top">
        ${avatar(post.author, "avatar-post")}
        <div class="post-author">
          <button class="author-name" data-profile="${escapeHtml(post.author.username)}" type="button">${escapeHtml(post.author.name)}</button>
          <span>@${escapeHtml(post.author.username)}</span>
        </div>
        <time datetime="${escapeHtml(post.createdAt)}">${relativeTime(post.createdAt)}</time>
      </div>
      <p class="post-text">${escapeHtml(post.text)}</p>
      <div class="post-actions">
        <button class="action-button comments-toggle" data-post="${escapeHtml(post.id)}" type="button" aria-expanded="${state.comments.has(post.id)}">
          <span aria-hidden="true">▱</span> ${post.commentsCount} ${post.commentsCount === 1 ? "comentário" : "comentários"}
        </button>
        <span class="rating-summary"><span aria-hidden="true">★</span> ${post.ratingAverage || "—"} <small>(${post.ratingsCount})</small></span>
        <div class="rating-picker" role="group" aria-label="Avaliar publicação de 1 a 3 estrelas">
          ${[1, 2, 3].map((value) => `<button class="star-button ${value <= myRating ? "selected" : ""}" type="button" data-post="${escapeHtml(post.id)}" data-rating="${value}" aria-label="Avaliar com ${value} ${value === 1 ? "estrela" : "estrelas"}" ${!state.user ? "disabled" : ""}>★</button>`).join("")}
        </div>
      </div>
      <section class="post-comments" ${state.comments.has(post.id) ? "" : "hidden"}>
        ${renderComments(post)}
        ${state.user
          ? `<form class="comment-form" data-post="${escapeHtml(post.id)}"><label class="sr-only" for="comment-${escapeHtml(post.id)}">Escreva um comentário</label><input id="comment-${escapeHtml(post.id)}" name="text" maxlength="280" placeholder="Escreva um comentário..." required /><button type="submit" aria-label="Enviar comentário">↑</button></form>`
          : '<p class="sign-in-prompt">Entre para comentar nesta publicação.</p>'}
      </section>
    </article>`;
}

async function loadComments(postId) {
  const { comments } = await api(`/posts/${encodeURIComponent(postId)}/comments`);
  state.comments.set(postId, comments);
}

async function loadFeed() {
  elements.status.textContent = "Carregando publicações...";
  elements.empty.hidden = true;
  elements.list.innerHTML = "";
  try {
    let endpoint = "/posts";
    if (state.view === "mine") endpoint += "?mine=true";
    if (state.search) endpoint += `${endpoint.includes("?") ? "&" : "?"}q=${encodeURIComponent(state.search)}`;
    if (state.view === "profile" && state.profileUsername) {
      const profile = await api(`/users/${encodeURIComponent(state.profileUsername)}`);
      elements.title.textContent = `Perfil de ${profile.user.name}`;
      endpoint = `/users/${encodeURIComponent(state.profileUsername)}/posts`;
    } else {
      elements.title.textContent = state.view === "mine" ? "Minhas publicações" : "Feed global";
    }
    const { posts } = await api(endpoint);
    elements.status.textContent = state.search ? `Resultados para “${state.search}”` : `${posts.length} ${posts.length === 1 ? "publicação" : "publicações"} recentes`;
    elements.empty.hidden = posts.length > 0;
    elements.list.innerHTML = posts.map(renderPost).join("");
  } catch (error) {
    elements.status.textContent = error.message;
    if (state.view === "mine" && !state.user) openAuth();
  }
}

function setView(view) {
  state.view = view;
  state.profileUsername = view === "profile" ? state.user?.username || null : null;
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  loadFeed();
}

function openAuth(mode = "login") {
  const isRegister = mode === "register";
  elements.authForm.dataset.mode = mode;
  document.querySelectorAll(".register-only").forEach((element) => { element.hidden = !isRegister; });
  document.querySelector("#auth-name").required = isRegister;
  document.querySelector("#auth-password").autocomplete = isRegister ? "new-password" : "current-password";
  document.querySelector("#auth-title").textContent = isRegister ? "Crie sua conta" : "Entre no Diatinf X";
  document.querySelector("#auth-description").textContent = isRegister
    ? "Seu perfil público vai fazer parte da comunidade Infoweb."
    : "Acesse sua conta para publicar e conversar.";
  document.querySelector(".dialog-submit").textContent = isRegister ? "Criar conta" : "Entrar";
  document.querySelector("#auth-mode-toggle").textContent = isRegister
    ? "Já tem conta? Entrar"
    : "Ainda não tem conta? Criar conta";
  elements.authMessage.textContent = "";
  elements.authDialog.showModal();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => elements.toast.classList.remove("visible"), 2800);
}

async function refreshAfterMutation(message) {
  state.comments.clear();
  await loadFeed();
  showToast(message);
}

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  state.search = document.querySelector("#search-input").value.trim();
  state.view = "feed";
  state.profileUsername = null;
  document.querySelectorAll("[data-view]").forEach((button) => button.classList.toggle("active", button.dataset.view === "feed"));
  loadFeed();
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.matches("#login-open")) openAuth();
  if (button.matches("#logout-button")) {
    setSignedOut();
    state.view = "feed";
    showToast("Você saiu da sua conta.");
    loadFeed();
  }
  if (button.matches("#open-own-profile")) setView("profile");
  if (button.matches("[data-view]")) {
    if ((button.dataset.view === "mine" || button.dataset.view === "profile") && !state.user) {
      openAuth();
      return;
    }
    setView(button.dataset.view);
  }
  if (button.matches(".compose-open, .mobile-compose, .mobile-compose-link, #composer-prompt, #composer-submit")) {
    if (!state.user) {
      openAuth();
      return;
    }
    elements.postMessage.textContent = "";
    elements.postForm.reset();
    document.querySelector("#character-count").textContent = "0/280";
    elements.postDialog.showModal();
    elements.postText.focus();
  }
  if (button.matches("[data-close-dialog]")) button.closest("dialog").close();
  if (button.matches("#auth-mode-toggle")) openAuth(elements.authForm.dataset.mode === "login" ? "register" : "login");
  if (button.matches("[data-profile]")) {
    state.view = "profile";
    state.profileUsername = button.dataset.profile;
    document.querySelectorAll("[data-view]").forEach((item) => item.classList.remove("active"));
    loadFeed();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (button.matches(".comments-toggle")) {
    const postId = button.dataset.post;
    try {
      if (state.comments.has(postId)) state.comments.delete(postId);
      else await loadComments(postId);
      const card = button.closest(".post-card");
      const section = card.querySelector(".post-comments");
      section.hidden = !state.comments.has(postId);
      section.innerHTML = `${renderComments({ id: postId })}${state.user
        ? `<form class="comment-form" data-post="${escapeHtml(postId)}"><label class="sr-only" for="comment-${escapeHtml(postId)}">Escreva um comentário</label><input id="comment-${escapeHtml(postId)}" name="text" maxlength="280" placeholder="Escreva um comentário..." required /><button type="submit" aria-label="Enviar comentário">↑</button></form>`
        : '<p class="sign-in-prompt">Entre para comentar nesta publicação.</p>'}`;
      button.setAttribute("aria-expanded", String(!section.hidden));
    } catch (error) {
      showToast(error.message);
    }
  }
  if (button.matches(".star-button") && state.user) {
    try {
      await api(`/posts/${encodeURIComponent(button.dataset.post)}/rating`, {
        method: "PUT",
        body: JSON.stringify({ value: Number(button.dataset.rating) }),
      });
      await loadFeed();
    } catch (error) {
      showToast(error.message);
    }
  }
});

document.addEventListener("submit", async (event) => {
  if (event.target.matches("#auth-form")) {
    event.preventDefault();
    const form = new FormData(event.target);
    const mode = event.target.dataset.mode;
    elements.authMessage.textContent = "";
    try {
      const result = await api(`/auth/${mode === "register" ? "register" : "login"}`, {
        method: "POST",
        body: JSON.stringify({
          username: form.get("username"),
          password: form.get("password"),
          ...(mode === "register" ? { name: form.get("name") } : {}),
        }),
      });
      state.token = result.token;
      state.user = result.user;
      localStorage.setItem("diatinf-token", state.token);
      elements.authDialog.close();
      renderAccount();
      showToast(mode === "register" ? "Conta criada! Boas-vindas à comunidade." : "Login realizado com sucesso.");
      loadFeed();
    } catch (error) {
      elements.authMessage.textContent = error.message;
    }
  }
  if (event.target.matches("#post-form")) {
    event.preventDefault();
    elements.postMessage.textContent = "";
    try {
      await api("/posts", {
        method: "POST",
        body: JSON.stringify({ text: elements.postText.value }),
      });
      elements.postDialog.close();
      await refreshAfterMutation("Sua publicação foi compartilhada.");
    } catch (error) {
      elements.postMessage.textContent = error.message;
    }
  }
  if (event.target.matches(".comment-form")) {
    event.preventDefault();
    const form = event.target;
    const input = form.elements.text;
    try {
      await api(`/posts/${encodeURIComponent(form.dataset.post)}/comments`, {
        method: "POST",
        body: JSON.stringify({ text: input.value }),
      });
      await refreshAfterMutation("Comentário publicado.");
      const commentsButton = document.querySelector(`[data-post="${CSS.escape(form.dataset.post)}"].comments-toggle`);
      if (commentsButton) commentsButton.click();
    } catch (error) {
      showToast(error.message);
    }
  }
});

document.querySelector("#post-text").addEventListener("input", (event) => {
  document.querySelector("#character-count").textContent = `${event.target.value.length}/280`;
});

async function initialize() {
  renderAccount();
  if (state.token) {
    try {
      const result = await api("/auth/me");
      state.user = result.user;
      renderAccount();
    } catch {
      setSignedOut();
    }
  }
  await loadFeed();
}

initialize();
