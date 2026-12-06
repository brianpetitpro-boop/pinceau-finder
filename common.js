// Fonctions communes aux deux pages. Supabase JS v2 est chargé par le HTML.
const supabaseClient = window.supabase.createClient(
  window.PINCEAU_SUPABASE_URL,
  window.PINCEAU_SUPABASE_ANON_KEY
);
const TABLE = "pinceaux";
const $ = (id) => document.getElementById(id);
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[c]));
}
function showMessage(id, message, error=false) {
  const el = $(id);
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("error", !!error);
}
async function currentUser() {
  const { data, error } = await supabaseClient.auth.getUser();
  if (error) throw error;
  return data.user;
}
async function signIn(email, password) {
  return supabaseClient.auth.signInWithPassword({ email, password });
}
async function signOut() {
  await supabaseClient.auth.signOut();
  location.reload();
}
async function loadUserPinceaux() {
  const { data, error } = await supabaseClient
    .from(TABLE).select("*")
    .order("ligne", { ascending: true })
    .order("colonne", { ascending: true });
  if (error) throw error;
  return data || [];
}
function loginMarkup() {
  return `<section class="card auth-card">
    <h2>Connexion</h2>
    <p class="small">Connecte-toi pour accéder à la base de pinceaux de ton magasin.</p>
    <label for="authEmail">Adresse e-mail</label><input id="authEmail" type="email" autocomplete="username" placeholder="nom@exemple.fr">
    <label for="authPassword">Mot de passe</label><input id="authPassword" type="password" autocomplete="current-password" placeholder="Mot de passe">
    <div class="actions"><button class="primary" id="loginBtn">Se connecter</button></div>
    <p class="small" id="authMessage" role="status"></p>
  </section>`;
}
async function setupAuth(onConnected) {
  const user = await currentUser().catch(() => null);
  if (user) {
    const who = $("userEmail");
    if (who) who.textContent = user.email || "Connecté";
    const app = $("appContent");
    if (app) app.classList.remove("hidden");
    await onConnected(user);
    return;
  }
  const login = $("loginArea");
  if (login) {
    login.innerHTML = loginMarkup();
    $("loginBtn").onclick = async () => {
      showMessage("authMessage", "Connexion en cours…");
      const { error } = await signIn($("authEmail").value.trim(), $("authPassword").value);
      if (error) showMessage("authMessage", error.message, true);
      else location.reload();
    };
  }
  const app = $("appContent");
  if (app) app.classList.add("hidden");
}
