const API = "https://kk-gestion-pro-api.bombakikala.workers.dev";
const $ = id => document.getElementById(id);
let mode = "login";
let token = "";
let shops = [];

function setMode(next) {
  mode = next;
  $("tab-login").classList.toggle("active", mode === "login");
  $("tab-register").classList.toggle("active", mode === "register");
  $("auth-title").textContent = mode === "login" ? "Bienvenue !" : "Créer votre espace";
  $("auth-subtitle").textContent = mode === "login"
    ? "Connectez-vous à votre espace commerçant."
    : "Créez votre compte commerçant. Une boutique sera créée automatiquement.";
  $("submit").textContent = mode === "login" ? "Se connecter" : "Créer mon compte";
  $("password").value = "";
  $("message").textContent = "";
  $("message").className = "message";
}

$("tab-login").addEventListener("click", () => setMode("login"));
$("tab-register").addEventListener("click", () => setMode("register"));

async function request(path, options = {}) {
  const headers = {"Content-Type":"application/json", ...(options.headers || {})};
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(API + path, {...options, headers});
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) throw new Error(data.error || "Erreur de communication avec le serveur.");
  return data;
}

$("auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const digits = $("phone").value.replace(/\D/g, "");
  const password = $("password").value;
  const msg = $("message");
  if (!/^\d{9}$/.test(digits)) {
    msg.textContent = "Entrez les 9 chiffres après +224.";
    msg.className = "message error";
    return;
  }
  if (password.length < 10) {
    msg.textContent = "Le mot de passe doit contenir au moins 10 caractères.";
    msg.className = "message error";
    return;
  }
  $("submit").disabled = true;
  msg.textContent = "Connexion au serveur…";
  msg.className = "message";
  try {
    const path = mode === "login" ? "/api/login" : "/api/register";
    const data = await request(path, {
      method:"POST",
      body:JSON.stringify({phone:"+224" + digits, password, shopName:"KK DIGITAL STORE"})
    });
    token = data.token;
    if (!token) throw new Error("Le serveur n’a pas renvoyé de session.");
    shops = data.shops || [];
    $("auth-screen").classList.add("hidden");
    $("home-screen").classList.remove("hidden");
    await loadShops();
  } catch (error) {
    msg.textContent = error.message + (error instanceof TypeError ? " Vérifiez la connexion et le réglage CORS du Worker API." : "");
    msg.className = "message error";
  } finally {
    $("submit").disabled = false;
  }
});

async function loadShops() {
  try {
    const data = await request("/api/shops");
    shops = data.shops || shops;
    renderShops();
  } catch (error) {
    $("home-message").textContent = error.message;
    $("home-message").className = "message error";
  }
}

function renderShops() {
  const host = $("shops");
  host.replaceChildren();
  if (!shops.length) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "Aucune boutique pour le moment.";
    host.append(p);
    return;
  }
  for (const shop of shops) {
    const card = document.createElement("article");
    card.className = "shop-card";
    const icon = document.createElement("div");
    icon.className = "shop-icon";
    icon.textContent = "🏪";
    const body = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = shop.name || "Ma boutique";
    const detail = document.createElement("p");
    detail.textContent = "Boutique enregistrée";
    body.append(title, detail);
    card.append(icon, body);
    host.append(card);
  }
}

$("shop-form").addEventListener("submit", async event => {
  event.preventDefault();
  const name = $("shop-name").value.trim();
  if (!name) return;
  const button = event.submitter;
  button.disabled = true;
  try {
    const data = await request("/api/shops", {method:"POST", body:JSON.stringify({name})});
    shops.push(data.shop);
    $("shop-name").value = "";
    renderShops();
    $("home-message").textContent = "Boutique ajoutée.";
    $("home-message").className = "message success";
  } catch (error) {
    $("home-message").textContent = error.message;
    $("home-message").className = "message error";
  } finally {
    button.disabled = false;
  }
});

$("logout").addEventListener("click", async () => {
  try { await request("/api/logout", {method:"POST", body:"{}"}); } catch {}
  token = "";
  shops = [];
  $("home-screen").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  $("password").value = "";
  setMode("login");
});
