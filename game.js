// =========================================================
// 1. INITIALISATION, SONS DU STADE & ÉTAT GLOBAL
// =========================================================
let piUser = null;
let historiqueVues = ['duels'];
let vueActuelle = 'duels';
let gameState = 'idle';

let clubEndurance = parseInt(localStorage.getItem('pfc_endurance')) || 60;
let clubRang = localStorage.getItem('pfc_rang') || "Académie";

let tenueA = JSON.parse(localStorage.getItem('pfc_tenueA')) || { principal: '#f59e0b', secondaire: '#1e293b' };
let tenueB = JSON.parse(localStorage.getItem('pfc_tenueB')) || { principal: '#0284c7', secondaire: '#ffffff' };

const DUREE_72H = 72 * 3600 * 1000;
const DUREE_48H = 48 * 3600 * 1000;

let defis = JSON.parse(localStorage.getItem('pfc_defis')) || [
  { id: "init_1", club: "Lions de Dakar", adversaire: "", statut: "ouverte", date: "", heure: "Immédiat", mise: 0, creeLe: Date.now() },
  { id: "init_2", club: "FC Lomé Stars", adversaire: "", statut: "ouverte", date: "", heure: "Immédiat", mise: 0.25, creeLe: Date.now() }
];
let defisExpires = JSON.parse(localStorage.getItem('pfc_expires')) || [];
let matchsProgrammes = JSON.parse(localStorage.getItem('pfc_prog')) || [];
let tournoiSelectionne = "";

const sallesPays = {
  "Togo": { drapeau: "🇹🇬", inscrits: 6, equipes: ["FC Lomé", "Éperviers Pi", "Kara United", "Sokodé FC", "Atakpamé Stars", "Dapaong City"] },
  "Côte d'Ivoire": { drapeau: "🇨🇮", inscrits: 5, equipes: ["Abidjan Stars", "Éléphants Pi", "Bouaké FC", "Yamoussoukro AC", "San-Pédro United"] },
  "Sénégal": { drapeau: "🇸🇳", inscrits: 7, equipes: ["Dakar Lions", "Teranga Pi", "Saint-Louis FC", "Thiès United", "Ziguinchor AC", "Touba Stars", "Kaolack FC"] },
  "Cameroun": { drapeau: "🇨🇲", inscrits: 4, equipes: ["Douala Lions", "Yaoundé FC", "Garoua Stars", "Bafoussam United"] },
  "Bénin": { drapeau: "🇧🇯", inscrits: 6, equipes: ["Cotonou FC", "Guépards Pi", "Porto-Novo AC", "Parakou Stars", "Abomey United", "Ouidah FC"] },
  "France": { drapeau: "🇫🇷", inscrits: 5, equipes: ["Paris Pi FC", "Lyon Stars", "Marseille United", "Lille AC", "Bordeaux FC"] }
};

let etatMondial = JSON.parse(localStorage.getItem('pfc_etat_mondial')) || {};
let supportersMondial = JSON.parse(localStorage.getItem('pfc_supporters')) || {};
let palmaresBadges = JSON.parse(localStorage.getItem('pfc_badges')) || ["🏅 Pionnier Fondateur"];
let palmaresTrophees = JSON.parse(localStorage.getItem('pfc_trophees')) || [];

let matchEnCours = false;
let tempsRestant = 120;
let timerInterval = null;
let animFrameId = null;
let cineTimer = 0;
let pubOffset = 0;
let cameraZoom = 1;
let cameraFocus = { x: 320, y: 180 };
let scoreA = 0;
let scoreB = 0;
let equipeA = [];
let equipeB = [];
let ballon = { x: 320, y: 180, vx: 0, vy: 0, porteur: null };
let joyInput = { dx: 0, dy: 0, actif: false };
let modePleinEcranActif = false;

let cameraShake = 0;
let particules = [];
let filetImpact = { cote: null, y: 180, force: 0 };
let arbitrageState = { actif: false, timer: 0, type: '', message: '', couleur: '#fbbf24' };
let cartonsJoueurs = {};
let passeAppuiDebut = 0;
let fouleNode = null;
let fouleGain = null;

function demarrerAmbianceFoule() {
  try {
    if (fouleNode) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.035;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    fouleNode = { ctx, noise, filter };
    fouleGain = gain;
  } catch (e) {}
}

function modulerFoule(niveau, dureeMs = 1400) {
  if (!fouleGain || !fouleNode) return;
  try {
    const t = fouleNode.ctx.currentTime;
    fouleGain.gain.cancelScheduledValues(t);
    fouleGain.gain.linearRampToValueAtTime(niveau, t + 0.15);
    fouleGain.gain.linearRampToValueAtTime(0.035, t + dureeMs / 1000);
  } catch (e) {}
}

function jouerSonStade(type) {
  demarrerAmbianceFoule();
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'sifflet' || type === 'faute') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2850, ctx.currentTime);
      osc.frequency.setValueAtTime(type === 'faute' ? 2150 : 2450, ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (type === 'faute' ? 0.48 : 0.32));
      osc.start();
      osc.stop(ctx.currentTime + (type === 'faute' ? 0.5 : 0.34));
    } else if (type === 'frappe' || type === 'passe') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(type === 'frappe' ? 165 : 120, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(36, ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(type === 'frappe' ? 0.28 : 0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    } else if (type === 'poteau' || type === 'filet') {
      osc.type = type === 'poteau' ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(type === 'poteau' ? 520 : 95, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(type === 'poteau' ? 190 : 42, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
    } else if (type === 'but') {
      modulerFoule(0.18, 2500);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(620, ctx.currentTime + 0.45);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.58);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    }
  } catch (e) {}
}

function emettreParticules(x, y, couleur, nombre = 12, vitesse = 3.2) {
  for (let i = 0; i < nombre; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.35 + Math.random() * 0.85) * vitesse;
    particules.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vie: 18 + Math.floor(Math.random() * 14),
      maxVie: 32,
      taille: 2 + Math.random() * 2.5,
      couleur
    });
  }
}

function declencherArbitrage(type, message, couleur, callbackFin) {
  arbitrageState = { actif: true, timer: 95, type, message, couleur, callbackFin };
  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = message;
  jouerSonStade('faute');
}

document.addEventListener("DOMContentLoaded", () => {
  if (window.Pi) {
    try { window.Pi.init({ version: "2.0", sandbox: true }); } catch (e) {}
  }

  appliquerCouleursTenuesUI();
  verifierExpirations72h();
  majInterfaceClub();
  majAffichagePalmares();
  afficherDefis();
  afficherExpires();
  afficherProgrammes();
  changerSallePays();
  initJoystick();
  initEquipes11v11();
  dessinerStadeUltraRealiste();

  setTimeout(connecterEcouteursFirebase, 800);
  setInterval(verifierExpirations72h, 30000);
});

function connecterEcouteursFirebase() {
  if (!window.db || !window.firestoreTools) return;
  const { collection, onSnapshot, query, orderBy } = window.firestoreTools;

  try {
    const qDefis = query(collection(window.db, "defis"), orderBy("creeLe", "desc"));
    onSnapshot(qDefis, (snapshot) => {
      const defisFirebase = [];
      snapshot.forEach((docSnap) => defisFirebase.push({ id: docSnap.id, ...docSnap.data() }));
      if (defisFirebase.length > 0) {
        defis = defisFirebase;
        verifierExpirations72h();
        afficherDefis();
      }
    });
  } catch (err) {}

  try {
    const qChat = query(collection(window.db, "chat_duels"), orderBy("timestamp", "asc"));
    onSnapshot(qChat, (snapshot) => {
      const chatBox = document.getElementById('chat-duel-messages');
      if (!chatBox) return;
      chatBox.innerHTML = '<div class="chat-msg"><em>Bienvenue dans le salon mondial des duels libres.</em></div>';
      snapshot.forEach((docSnap) => {
        const msg = docSnap.data();
        const div = document.createElement('div');
        div.className = 'chat-msg';
        div.innerHTML = '<strong style="color:#fbbf24">' + msg.auteur + ' :</strong> ' + msg.texte;
        chatBox.appendChild(div);
      });
      chatBox.scrollTop = chatBox.scrollHeight;
    });
  } catch (err) {}
  }
// =========================================================
// 2. NAVIGATION, CONNEXION PI & PAIEMENTS
// =========================================================
function toggleMenu() {
  document.getElementById('side-drawer')?.classList.toggle('hidden');
}

function naviguerVers(section) {
  document.getElementById('side-drawer')?.classList.add('hidden');
  showTab(section);
}

function showTab(tabName, depuisRetour = false) {
  ['duels', 'terrain', 'tournoi', 'equipe', 'mondial', 'vestiaire', 'palmares', 'regles'].forEach(sec => {
    document.getElementById('sec-' + sec)?.classList.add('hidden');
  });
  ['duels', 'terrain', 'tournoi', 'equipe'].forEach(tab => {
    document.getElementById('tab-' + tab)?.classList.remove('active');
  });

  document.getElementById('sec-' + tabName)?.classList.remove('hidden');
  document.getElementById('tab-' + tabName)?.classList.add('active');

  if (!depuisRetour && tabName !== vueActuelle) historiqueVues.push(tabName);
  vueActuelle = tabName;

  const btnRetour = document.getElementById('btn-retour');
  if (btnRetour) {
    if (historiqueVues.length > 1 && tabName !== 'duels') btnRetour.classList.remove('hidden');
    else btnRetour.classList.add('hidden');
  }

  if (tabName === 'terrain' && !matchEnCours) dessinerStadeUltraRealiste();
}

function retourArriere() {
  if (historiqueVues.length > 1) {
    historiqueVues.pop();
    showTab(historiqueVues[historiqueVues.length - 1] || 'duels', true);
  } else {
    showTab('duels', true);
  }
}

function connecterPi() {
  if (!window.Pi) {
    alert("⚠️ Ouvrez l'application dans le Pi Browser pour connecter votre compte Pi.");
    return;
  }
  window.Pi.authenticate(['username', 'payments'], () => {})
    .then(auth => {
      piUser = auth.user;
      const statusEl = document.getElementById('user-status');
      if (statusEl) statusEl.textContent = "✅ Connecté : @" + piUser.username;
      const btn = document.getElementById('btn-login');
      if (btn) {
        btn.textContent = "@" + piUser.username;
        btn.style.background = "#059669";
        btn.style.color = "#fff";
      }
    })
    .catch(() => alert("Connexion Pi annulée."));
}

function executerPaiementPi(montant, memo, onSuccess) {
  if (montant <= 0) { onSuccess(); return; }
  if (!window.Pi || !piUser) {
    if (confirm("Mode Test / Invité.\nConfirmer le blocage par contrat intelligent de " + montant + " Pi pour : " + memo + " ?")) {
      onSuccess();
    }
    return;
  }
  window.Pi.createPayment({
    amount: parseFloat(montant),
    memo: memo,
    metadata: { app: "PiFootballClash" }
  }, {
    onReadyForServerApproval: (paymentId) => {
      fetch('/api/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId })
      }).catch(() => {});
    },
    onReadyForServerCompletion: (paymentId, txid) => {
      fetch('/api/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId, txid })
      }).catch(() => {});
      onSuccess();
    },
    onCancel: () => alert("Paiement Pi annulé."),
    onError: () => alert("Erreur lors de la transaction Pi.")
  });
}

// =========================================================
// 3. DUELS LIBRES, EXPIRATION 72H, RELANCE & CHAT DUEL
// =========================================================
function sauvegarderDefis() {
  localStorage.setItem('pfc_defis', JSON.stringify(defis));
  localStorage.setItem('pfc_expires', JSON.stringify(defisExpires));
}

function verifierExpirations72h() {
  const maintenant = Date.now();
  const encoreActifs = [];
  let modifie = false;

  defis.forEach(d => {
    if (d.statut === "ouverte" && !String(d.id).startsWith("init_") && d.creeLe && (maintenant - d.creeLe >= DUREE_72H)) {
      defisExpires.unshift({ ...d, statut: "expiree", expireLe: maintenant });
      modifie = true;
    } else {
      encoreActifs.push(d);
    }
  });

  if (modifie) {
    defis = encoreActifs;
    sauvegarderDefis();
    afficherDefis();
    afficherExpires();
  }
}

function relancerDefiExpire(id) {
  const idx = defisExpires.findIndex(d => String(d.id) === String(id));
  if (idx === -1) return;
  const defi = defisExpires[idx];

  executerPaiementPi(defi.mise, "Relance Duel Libre (" + defi.club + ")", () => {
    defisExpires.splice(idx, 1);
    defi.statut = "ouverte";
    defi.adversaire = "";
    defi.creeLe = Date.now();
    defis.unshift(defi);
    sauvegarderDefis();
    afficherDefis();
    afficherExpires();
    alert("🔄 Invitation \"" + defi.club + "\" relancée pour 72h !");
  });
}

function verifierHeureMatchAutorisee(dateStr, heureStr) {
  if (!heureStr || heureStr === "Immédiat") return true;
  if (!dateStr) return true;
  const cible = new Date(dateStr + "T" + heureStr + ":00");
  if (isNaN(cible.getTime())) return true;
  return Date.now() >= cible.getTime();
                                                    }
async function creerDefi() {
  const inClub = document.getElementById('in-club');
  const inMise = document.getElementById('in-mise');
  const inDate = document.getElementById('in-date');
  const inHeure = document.getElementById('in-heure');

  const club = inClub?.value.trim() || (piUser ? "@" + piUser.username : "Mon Club FC");
  const mise = parseFloat(inMise?.value || "0");
  const date = inDate?.value || "";
  const heure = inHeure?.value || "Immédiat";

  executerPaiementPi(mise, "Création Duel Libre (" + club + ")", async () => {
    const nouveauDefi = {
      id: "local_" + Date.now(),
      club,
      adversaire: "",
      statut: "ouverte",
      date,
      heure,
      mise,
      creeLe: Date.now()
    };

    if (window.db && window.firestoreTools) {
      try {
        const { collection, addDoc } = window.firestoreTools;
        const docRef = await addDoc(collection(window.db, "defis"), nouveauDefi);
        nouveauDefi.id = docRef.id;
      } catch (e) {}
    }

    defis.unshift(nouveauDefi);
    sauvegarderDefis();
    afficherDefis();
    if (inClub) inClub.value = "";
    alert("✅ Invitation publiée ! Elle restera active pendant 72h avant annulation automatique.");
  });
}

function afficherDefis() {
  const box = document.getElementById('liste-defis');
  if (!box) return;
  if (defis.length === 0) {
    box.innerHTML = '<p style="font-size:12px;color:#94a3b8">Aucune invitation ouverte actuellement.</p>';
    return;
  }
  box.innerHTML = defis.map(d => {
    const estRecue = d.statut === "recue";
    const clubSafe = String(d.club).replace(/'/g, "\\'");
    const badge = estRecue
      ? '<span style="background:#10b981;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">✅ INVITATION REÇUE • MATCH CONFIRMÉ</span>'
      : (d.mise === 0
        ? '<span class="badge-free">Amical (Gratuit)</span>'
        : '<span style="background:#f59e0b;color:#000;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">Mise 0.25 Pi (Gain 75%)</span>');

    const titreMatch = estRecue
      ? '⚔️ ' + d.club + ' <span style="color:#fbbf24">VS</span> ' + d.adversaire
      : '🛡️ ' + d.club + ' (11)';

    const boutonAction = estRecue
      ? '<button type="button" class="btn-pi" style="background:#10b981;color:#fff" onclick="tenterLancementDuel(\'' + clubSafe + '\', \'' + (d.date || '') + '\', \'' + (d.heure || 'Immédiat') + '\', \'DUEL CONFIRMÉ\')">Jouer</button>'
      : '<button type="button" class="btn-pi" onclick="accepterDefi(\'' + d.id + '\')">Défier</button>';

    return '<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:10px;margin-bottom:8px;' + (estRecue ? 'border:1px solid #10b981' : '') + '">' +
      '<div>' +
        '<div style="font-weight:800;font-size:13px">' + titreMatch + '</div>' +
        '<div style="font-size:11px;color:#94a3b8">📅 ' + (d.date || "Aujourd'hui") + ' • ' + (d.heure || "Immédiat") + '</div>' +
        '<div style="margin-top:4px">' + badge + '</div>' +
      '</div>' +
      boutonAction +
    '</div>';
  }).join('');
}

function tenterLancementDuel(adversaire, dateStr, heureStr, badge) {
  if (!verifierHeureMatchAutorisee(dateStr, heureStr)) {
    alert("⏳ MATCH PROGRAMMÉ :\nCe duel est prévu le " + (dateStr || "Aujourd'hui") + " à " + heureStr + ".\nVeuillez attendre l'heure officielle du coup d'envoi !");
    return;
  }
  preparerAvantMatch(adversaire, badge);
}

function afficherExpires() {
  const box = document.getElementById('box-expires');
  const liste = document.getElementById('liste-expires');
  if (!box || !liste) return;
  if (defisExpires.length === 0) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  liste.innerHTML = defisExpires.map(d =>
    '<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px;border-left:3px solid #f87171">' +
      '<div style="font-size:12px"><strong>' + d.club + '</strong> (Expirée après 72h)</div>' +
      '<button type="button" class="btn-tool" onclick="relancerDefiExpire(\'' + d.id + '\')">🔄 Relancer</button>' +
    '</div>'
  ).join('');
}

function accepterDefi(id) {
  const defi = defis.find(d => String(d.id) === String(id));
  if (!defi) return;

  const monClub = prompt("Entrez le nom de votre club pour accepter ce défi :", piUser ? "@" + piUser.username : "Mon Club FC");
  if (!monClub || !monClub.trim()) return;

  executerPaiementPi(defi.mise, "Défi contre " + defi.club, async () => {
    defi.statut = "recue";
    defi.adversaire = monClub.trim();

    if (window.db && window.firestoreTools && !String(defi.id).startsWith("init_") && !String(defi.id).startsWith("local_")) {
      try {
        const { doc, updateDoc } = window.firestoreTools;
        await updateDoc(doc(window.db, "defis", defi.id), { statut: "recue", adversaire: defi.adversaire });
      } catch (e) {}
    }

    sauvegarderDefis();
    afficherDefis();

    if (verifierHeureMatchAutorisee(defi.date, defi.heure)) {
      preparerAvantMatch(defi.club, defi.mise > 0 ? "DUEL PI" : "AMICAL");
    } else {
      matchsProgrammes.push(defi);
      localStorage.setItem('pfc_prog', JSON.stringify(matchsProgrammes));
      afficherProgrammes();
      alert("✅ Invitation reçue ! Le match " + defi.club + " VS " + defi.adversaire + " débutera à " + defi.heure + ".");
    }
  });
}

function afficherProgrammes() {
  const box = document.getElementById('box-programmes');
  const liste = document.getElementById('liste-programmes');
  if (!box || !liste) return;
  if (matchsProgrammes.length === 0) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  liste.innerHTML = matchsProgrammes.map((m, idx) =>
    '<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px;border-left:3px solid #fbbf24">' +
      '<div style="font-size:12px"><strong>vs ' + m.club + '</strong> • ' + (m.date || "Aujourd'hui") + ' à ' + m.heure + '</div>' +
      '<button type="button" class="btn-pi" onclick="lancerMatchProgrammeIndex(' + idx + ')">Jouer</button>' +
    '</div>'
  ).join('');
}

function lancerMatchProgrammeIndex(idx) {
  const m = matchsProgrammes[idx];
  if (m) tenterLancementDuel(m.club, m.date, m.heure, "PROGRAMMÉ");
}

function declencherMatchProgramme() {
  document.getElementById('alarm-banner')?.classList.add('hidden');
  preparerAvantMatch("Adversaire Officiel", "DUEL LIVE");
}

async function envoyerChatDuel() {
  const input = document.getElementById('in-chat-duel');
  if (!input || !input.value.trim()) return;
  const texte = input.value.trim();
  const auteur = piUser ? "@" + piUser.username : "Joueur Invité";
  input.value = "";

  if (window.db && window.firestoreTools) {
    try {
      const { collection, addDoc } = window.firestoreTools;
      await addDoc(collection(window.db, "chat_duels"), { auteur, texte, timestamp: Date.now() });
      return;
    } catch (e) {}
  }

  const chatBox = document.getElementById('chat-duel-messages');
  if (chatBox) {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = '<strong style="color:#fbbf24">' + auteur + ' :</strong> ' + texte;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}

// =========================================================
// 4. ÉCRAN 4-3-3, CINÉMATIQUES & MOTEUR MATCH 11 VS 11
// =========================================================
function lancerEntrainementSolo() {
  document.getElementById('side-drawer')?.classList.add('hidden');
  preparerAvantMatch("IA Club (11)", "SOLO IA");
}

function preparerAvantMatch(nomAdversaire, modeBadge) {
  showTab('terrain');
  const elTeamB = document.getElementById('team-b-name');
  const elBadge = document.getElementById('mode-badge');
  if (elTeamB) elTeamB.textContent = nomAdversaire;
  if (elBadge) elBadge.textContent = modeBadge;

  scoreA = 0;
  scoreB = 0;
  tempsRestant = 120;
  majScoreboard();
  initEquipes11v11();
  matchEnCours = false;
  gameState = 'compo';

  const ecranCompo = document.getElementById('ecran-compo');
  const affiche = document.getElementById('compo-affiche');
  const grille = document.getElementById('grille-433');
  if (affiche) affiche.textContent = "🇹🇬 Mon Club (4-3-3) VS 🇧🇷 " + nomAdversaire + " (4-3-3)";
  if (grille) {
    const lignes = [
      { titre: "ATTAQUE (3)", joueurs: ["🧑🏾‍🦱 #11 AG", "🧑🏽‍🦱 #9 BU", "🧑🏿‍🦱 #7 AD"] },
      { titre: "MILIEU (3)", joueurs: ["🧑🏽 #8 MC", "🧑🏾 #6 MDC", "🧑🏼 #10 MOC"] },
      { titre: "DÉFENSE (4)", joueurs: ["🧑🏿 #3 DG", "🧑🏾 #4 DC", "🧑🏽 #5 DC", "🧑🏾‍🦱 #2 DD"] },
      { titre: "GARDIEN (1)", joueurs: ["🧤 #1 GB"] }
    ];
    grille.innerHTML = lignes.map(l =>
      '<div style="text-align:center">' +
        '<div style="font-size:9px;color:#fbbf24;font-weight:800">' + l.titre + '</div>' +
        '<div style="display:flex;justify-content:center;gap:8px;margin-top:2px">' +
          l.joueurs.map(j => '<span style="background:rgba(255,255,255,0.12);padding:3px 7px;border-radius:12px;font-size:10px;color:#fff;border:1px solid rgba(255,255,255,0.25)">🇹🇬 ' + j + '</span>').join('') +
        '</div>' +
      '</div>'
    ).join('');
  }
  if (ecranCompo) ecranCompo.classList.remove('hidden');
}
function passerAuStadeVide() {
  document.getElementById('ecran-compo')?.classList.add('hidden');
  document.getElementById('ecran-touchez')?.classList.remove('hidden');
  gameState = 'touchez';
  dessinerStadeUltraRealiste(true);
}

function lancerCinematiqueTunnel() {
  document.getElementById('ecran-touchez')?.classList.add('hidden');
  equipeA.forEach((j, i) => { j.x = 30 + i * 12; j.y = 165; });
  equipeB.forEach((j, i) => { j.x = 30 + i * 12; j.y = 195; });

  matchEnCours = true;
  gameState = 'walkout';
  cineTimer = 95;
  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = "🎺 Sortie des deux équipes du tunnel en ligne...";

  if (animFrameId) cancelAnimationFrame(animFrameId);
  boucleJeu();
}

function demarrerChronoMatch() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (!matchEnCours || gameState !== 'playing') return;
    tempsRestant--;
    const min = String(Math.floor(tempsRestant / 60)).padStart(2, '0');
    const sec = String(tempsRestant % 60).padStart(2, '0');
    const chronoEl = document.getElementById('chrono');
    if (chronoEl) chronoEl.textContent = min + ":" + sec;
    if (tempsRestant <= 0) terminerMatchEtRepartirGains();
  }, 1000);
}

function terminerMatch() {
  terminerMatchEtRepartirGains();
}

function initEquipes11v11() {
  const posA = [
    { x: 52, y: 180, role: 'GK' },
    { x: 125, y: 65 }, { x: 120, y: 140 }, { x: 120, y: 220 }, { x: 125, y: 295 },
    { x: 210, y: 95 }, { x: 195, y: 180 }, { x: 210, y: 265 },
    { x: 285, y: 75 }, { x: 300, y: 180, actif: true }, { x: 285, y: 285 }
  ];
  const posB = [
    { x: 588, y: 180, role: 'GK' },
    { x: 515, y: 65 }, { x: 520, y: 140 }, { x: 520, y: 220 }, { x: 515, y: 295 },
    { x: 430, y: 95 }, { x: 445, y: 180 }, { x: 430, y: 265 },
    { x: 355, y: 75 }, { x: 340, y: 180 }, { x: 355, y: 285 }
  ];

  equipeA = posA.map((p, i) => ({
    ...p,
    baseX: p.x,
    baseY: p.y,
    vx: 0,
    vy: 0,
    dirX: 1,
    dirY: 0,
    num: i + 1,
    pas: 0,
    tirAnim: 0,
    plongeon: 0,
    expulse: false,
    peau: i % 2 === 0 ? '#8d5524' : '#e0ac69'
  }));
  equipeB = posB.map((p, i) => ({
    ...p,
    baseX: p.x,
    baseY: p.y,
    vx: 0,
    vy: 0,
    dirX: -1,
    dirY: 0,
    num: i + 1,
    pas: 0,
    tirAnim: 0,
    plongeon: 0,
    expulse: false,
    peau: i % 3 === 0 ? '#5c3818' : '#f1c27d'
  }));
  cartonsJoueurs = {};
  ballon = { x: 320, y: 180, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, porteur: equipeA[9], dernierCamp: 'A' };
}
function deplacerAvecContournement(j, cibleX, cibleY, vitesse, adversaires) {
  let dx = cibleX - j.x;
  let dy = cibleY - j.y;
  const dist = Math.hypot(dx, dy) || 1;
  dx /= dist;
  dy /= dist;

  const tous = [...equipeA, ...equipeB];
  for (let i = 0; i < tous.length; i++) {
    const autre = tous[i];
    if (autre === j || autre.expulse) continue;
    const ox = j.x - autre.x;
    const oy = j.y - autre.y;
    const dAutre = Math.hypot(ox, oy);
    const rayonMin = adversaires.includes(autre) ? 34 : 52;
    if (dAutre > 0.1 && dAutre < rayonMin) {
      const rep = (rayonMin - dAutre) / rayonMin;
      dx += (ox / dAutre) * rep * 2.1;
      dy += (oy / dAutre) * rep * 2.1;
    }
  }

  const norm = Math.hypot(dx, dy) || 1;
  const pas = Math.min(dist, vitesse);
  j.vx = (dx / norm) * pas;
  j.vy = (dy / norm) * pas;
  const minX = j.role === 'GK' ? 22 : 95;
  const maxX = j.role === 'GK' ? 618 : 545;
  j.x = Math.max(minX, Math.min(maxX, j.x + j.vx));
  j.y = Math.max(24, Math.min(336, j.y + j.vy));
  if (pas > 0.25) {
    j.dirX = dx / norm;
    j.dirY = dy / norm;
    j.pas += pas * 0.18;
  }
}

function remiseEnJeu(type, x, y, couleur = '#fbbf24', msg = '') {
  declencherArbitrage(type, msg, couleur, () => {
    ballon.x = Math.max(44, Math.min(596, x));
    ballon.y = Math.max(42, Math.min(318, y));
    ballon.z = 0;
    ballon.vx = 0;
    ballon.vy = 0;
    ballon.vz = 0;
    ballon.porteur = null;
  });
}

function boucleJeu() {
  if (!matchEnCours) return;
  mettreAJourPhysique();
  dessinerStadeUltraRealiste(false);
  animFrameId = requestAnimationFrame(boucleJeu);
}

function mettreAJourPhysique() {
  pubOffset = (pubOffset + 1.2) % 640;
  if (cameraShake > 0.1) cameraShake *= 0.86;
  else cameraShake = 0;
  if (filetImpact.force > 0.1) filetImpact.force *= 0.9;
  else filetImpact.force = 0;

  for (let i = particules.length - 1; i >= 0; i--) {
    const p = particules[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.vie--;
    if (p.vie <= 0) particules.splice(i, 1);
  }

  if (arbitrageState.actif) {
    arbitrageState.timer--;
    if (arbitrageState.timer <= 0) {
      const cb = arbitrageState.callbackFin;
      arbitrageState.actif = false;
      if (typeof cb === 'function') cb();
    }
    return;
  }

  if (gameState === 'walkout') {
    cineTimer--;
    equipeA.forEach((j, i) => { j.x += ((190 + i * 11) - j.x) * 0.08; j.y += (165 - j.y) * 0.08; j.pas += 0.3; });
    equipeB.forEach((j, i) => { j.x += ((190 + i * 11) - j.x) * 0.08; j.y += (195 - j.y) * 0.08; j.pas += 0.3; });
    if (cineTimer <= 0) {
      gameState = 'handshake';
      cineTimer = 60;
      const comm = document.getElementById('commentaire');
      if (comm) comm.textContent = "🤝 Alignement et poignée de mains officielle...";
    }
    return;
  }

  if (gameState === 'handshake') {
    cineTimer--;
    equipeA.forEach(j => { j.x += (j.baseX - j.x) * 0.1; j.y += (j.baseY - j.y) * 0.1; j.pas += 0.25; });
    equipeB.forEach(j => { j.x += (j.baseX - j.x) * 0.1; j.y += (j.baseY - j.y) * 0.1; j.pas += 0.25; });
    if (cineTimer <= 0) {
      gameState = 'playing';
      jouerSonStade('sifflet');
      demarrerChronoMatch();
      activerPleinEcranMatchAuto();
      const comm = document.getElementById('commentaire');
      if (comm) comm.textContent = "⚽ Coup d'envoi ! Appui court = Passe proche • Appui long = Profondeur";
    }
    return;
  }

  const vitesseJoueur = 3.25 * (clubEndurance / 70);
  let joueurActif = equipeA.find(j => j.actif && !j.expulse) || equipeA.find(j => !j.expulse) || equipeA[9];

  if (!ballon.porteur || !equipeA.includes(ballon.porteur)) {
    let plusProche = joueurActif;
    let minDist = 9999;
    equipeA.forEach(j => {
      if (j.role === 'GK' || j.expulse) return;
      const d = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      if (d < minDist) { minDist = d; plusProche = j; }
    });
    equipeA.forEach(p => p.actif = false);
    plusProche.actif = true;
    joueurActif = plusProche;
  }

  if (joyInput.actif && joueurActif && !joueurActif.expulse) {
    joueurActif.vx = joyInput.dx * vitesseJoueur;
    joueurActif.vy = joyInput.dy * vitesseJoueur;
    joueurActif.x = Math.max(38, Math.min(602, joueurActif.x + joueurActif.vx));
    joueurActif.y = Math.max(38, Math.min(322, joueurActif.y + joueurActif.vy));
    joueurActif.dirX = joyInput.dx;
    joueurActif.dirY = joyInput.dy;
    joueurActif.pas += Math.hypot(joueurActif.vx, joueurActif.vy) * 0.18;
  } else if (joueurActif) {
    joueurActif.vx *= 0.7;
    joueurActif.vy *= 0.7;
  }

  const aPossessionA = ballon.porteur && equipeA.includes(ballon.porteur);
  equipeA.forEach((j, idx) => {
    if (j.tirAnim > 0) j.tirAnim--;
    if (j.plongeon !== 0) j.plongeon *= 0.88;
    if (Math.abs(j.plongeon) < 0.05) j.plongeon = 0;
    if (j.expulse || j.actif) return;

    if (j.role === 'GK') {
      const cibleY = Math.max(140, Math.min(220, ballon.y));
      if (ballon.vx < -5 && ballon.x < 180 && Math.abs(cibleY - j.y) > 10) {
        j.plongeon = cibleY > j.y ? 1 : -1;
      }
      j.x = 50;
      j.y += (cibleY - j.y) * 0.14;
      j.y = Math.max(138, Math.min(222, j.y));
    } else if (aPossessionA && idx >= 5) {
      const decalageAppel = (idx % 2 === 0 ? -28 : 28) + Math.sin(Date.now() * 0.003 + idx) * 18;
      const cibleX = Math.min(565, Math.max(j.baseX + 45, ballon.x + 75 + (idx >= 8 ? 55 : 0)));
      const cibleY = Math.max(52, Math.min(308, j.baseY + decalageAppel));
      deplacerAvecContournement(j, cibleX, cibleY, 2.35, equipeB);
    } else {
      const distBallon = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      let cibleX = j.baseX + (ballon.x - 320) * 0.38;
      let cibleY = j.baseY + (ballon.y - 180) * 0.28;
      if (!aPossessionA && distBallon < 115) {
        cibleX = ballon.x;
        cibleY = ballon.y;
      }
      deplacerAvecContournement(j, cibleX, cibleY, 2.1, equipeB);
    }
  });

  const ordonnesB = [...equipeB].filter(j => j.role !== 'GK' && !j.expulse).sort((a, b) =>
    Math.hypot(ballon.x - a.x, ballon.y - a.y) - Math.hypot(ballon.x - b.x, ballon.y - b.y)
  );
  const presseursB = ordonnesB.slice(0, 2);

  equipeB.forEach((j, idx) => {
    if (j.tirAnim > 0) j.tirAnim--;
    if (j.plongeon !== 0) j.plongeon *= 0.88;
    if (Math.abs(j.plongeon) < 0.05) j.plongeon = 0;
    if (j.expulse) return;

    if (j.role === 'GK') {
      const cibleY = Math.max(140, Math.min(220, ballon.y));
      if (ballon.vx > 5 && ballon.x > 460 && Math.abs(cibleY - j.y) > 10) {
        j.plongeon = cibleY > j.y ? 1 : -1;
      }
      j.x = 590;
      j.y += (cibleY - j.y) * 0.14;
      j.y = Math.max(138, Math.min(222, j.y));
    } else if (presseursB.includes(j) && ballon.porteur !== j) {
      deplacerAvecContournement(j, ballon.x, ballon.y, 2.2, equipeA);
    } else if (ballon.porteur !== j) {
      const appelX = ballon.porteur && equipeB.includes(ballon.porteur) && idx >= 7 ? ballon.x - 70 : j.baseX + (ballon.x - 320) * 0.34;
      const cibleY = j.baseY + (ballon.y - 180) * 0.26;
      deplacerAvecContournement(j, Math.max(65, appelX), cibleY, 1.95, equipeA);
    }
  });

  if (ballon.porteur) {
    const p = ballon.porteur;
    const estA = equipeA.includes(p);
    ballon.dernierCamp = estA ? 'A' : 'B';
    const dirX = p.dirX || (estA ? 1 : -1);
    const dirY = p.dirY || 0;
    const toucheDribble = 10 + Math.abs(Math.sin(p.pas * 1.4)) * 6;
    const cibleBx = p.x + dirX * toucheDribble;
    const cibleBy = p.y + dirY * toucheDribble + 4;
    ballon.vx = (cibleBx - ballon.x) * 0.42;
    ballon.vy = (cibleBy - ballon.y) * 0.42;
    ballon.x += ballon.vx;
    ballon.y += ballon.vy;
    ballon.z = Math.max(0, ballon.z * 0.7);

    if (!estA) {
      deplacerAvecContournement(p, 95, 180 + Math.sin(Date.now() / 240) * 38, 2.25, equipeA);
      if (p.x < 155 && Math.random() < 0.045) {
        const angle = Math.atan2(180 + (Math.random() - 0.5) * 52 - ballon.y, 44 - ballon.x);
        p.tirAnim = 12;
        ballon.porteur = null;
        ballon.vx = Math.cos(angle) * 8.8;
        ballon.vy = Math.sin(angle) * 8.8;
        ballon.vz = 2.6;
        cameraShake = 5;
        emettreParticules(ballon.x, ballon.y, '#fde047', 8, 2.5);
        jouerSonStade('frappe');
      }
    }
  } else {
    ballon.x += ballon.vx;
    ballon.y += ballon.vy;
    ballon.vx *= 0.968;
    ballon.vy *= 0.968;
    if (ballon.z > 0 || ballon.vz !== 0) {
      ballon.z += ballon.vz;
      ballon.vz -= 0.28;
      if (ballon.z <= 0) {
        ballon.z = 0;
        ballon.vz = Math.abs(ballon.vz) > 0.9 ? -ballon.vz * 0.48 : 0;
        if (Math.abs(ballon.vz) > 0.6) jouerSonStade('passe');
      }
    }

    const poteaux = [
      { x: 34, y: 135 }, { x: 34, y: 225 },
      { x: 606, y: 135 }, { x: 606, y: 225 }
    ];
    for (let i = 0; i < poteaux.length; i++) {
      const pot = poteaux[i];
      const dp = Math.hypot(ballon.x - pot.x, ballon.y - pot.y);
      if (dp < 7.5) {
        const nx = (ballon.x - pot.x) / (dp || 1);
        const ny = (ballon.y - pot.y) / (dp || 1);
        ballon.vx = nx * Math.max(4.5, Math.hypot(ballon.vx, ballon.vy) * 0.8);
        ballon.vy = ny * Math.max(4.5, Math.hypot(ballon.vx, ballon.vy) * 0.8);
        cameraShake = 6;
        emettreParticules(pot.x, pot.y, '#ffffff', 12, 3.2);
        jouerSonStade('poteau');
      }
    }

    if (ballon.y < 34 || ballon.y > 326) {
      const toucheY = ballon.y < 34 ? 46 : 314;
      remiseEnJeu('TOUCHE', ballon.x, toucheY, '#38bdf8', '🚩 Touche signalée par l’arbitre de touche');
      return;
    }

    if (ballon.x > 604 && ballon.y > 135 && ballon.y < 225) {
      filetImpact = { cote: 'D', y: ballon.y, force: 14 };
      cameraShake = 9;
      emettreParticules(604, ballon.y, '#34d399', 18, 4);
      jouerSonStade('filet');
      scoreA++;
      signalerBut("⚽ BUUUUT POUR MON CLUB !");
      return;
    }
    if (ballon.x < 36 && ballon.y > 135 && ballon.y < 225) {
      filetImpact = { cote: 'G', y: ballon.y, force: 14 };
      cameraShake = 9;
      emettreParticules(36, ballon.y, '#f87171', 18, 4);
      jouerSonStade('filet');
      scoreB++;
      signalerBut("⚽ BUT DE L'ADVERSAIRE !");
      return;
    }

    if (ballon.x > 604) {
      if (ballon.dernierCamp === 'A') {
        remiseEnJeu('6M', 555, 180, '#e2e8f0', '🥅 Sortie de but (6 mètres)');
      } else {
        remiseEnJeu('CORNER', 596, ballon.y < 180 ? 44 : 316, '#fbbf24', '🚩 Corner accordé !');
      }
      return;
    }
    if (ballon.x < 36) {
      if (ballon.dernierCamp === 'B') {
        remiseEnJeu('6M', 85, 180, '#e2e8f0', '🥅 Sortie de but (6 mètres)');
      } else {
        remiseEnJeu('CORNER', 44, ballon.y < 180 ? 44 : 316, '#fbbf24', '🚩 Corner accordé !');
      }
      return;
    }

    if (ballon.z < 14) {
      [...equipeA, ...equipeB].forEach(j => {
        if (j.expulse) return;
        const rayon = j.role === 'GK' && j.plongeon !== 0 ? 22 : 14;
        if (Math.hypot(ballon.x - j.x, ballon.y - j.y) < rayon) {
          ballon.porteur = j;
          ballon.vx = 0;
          ballon.vy = 0;
          ballon.vz = 0;
          if (equipeA.includes(j) && j.role !== 'GK') {
            equipeA.forEach(p => p.actif = false);
            j.actif = true;
          }
        }
      });
    }
  }

  cameraFocus.x += (ballon.x - cameraFocus.x) * 0.1;
  cameraFocus.y += (ballon.y - cameraFocus.y) * 0.1;
  cameraZoom = 1.24;
}

function actionTacle() {
  if (!matchEnCours || arbitrageState.actif) return;
  const joueur = equipeA.find(j => j.actif && !j.expulse) || equipeA[9];
  if (!joueur) return;
  const dist = Math.hypot(ballon.x - joueur.x, ballon.y - joueur.y) || 1;
  joueur.x = Math.max(38, Math.min(602, joueur.x + ((ballon.x - joueur.x) / dist) * 24));
  joueur.y = Math.max(38, Math.min(322, joueur.y + ((ballon.y - joueur.y) / dist) * 24));
  emettreParticules(joueur.x, joueur.y + 9, '#4ade80', 12, 3.0);
  emettreParticules(joueur.x, joueur.y + 9, '#a16207', 6, 2.2);

  if (ballon.porteur && equipeB.includes(ballon.porteur) && Math.hypot(ballon.porteur.x - joueur.x, ballon.porteur.y - joueur.y) < 22 && Math.random() < 0.18) {
    const cle = 'A_' + joueur.num;
    cartonsJoueurs[cle] = (cartonsJoueurs[cle] || 0) + 1;
    const dansSurface = joueur.x < 122 && joueur.y > 105 && joueur.y < 255;
    if (cartonsJoueurs[cle] >= 2) {
      joueur.expulse = true;
      joueur.actif = false;
      declencherArbitrage('VAR • ROUGE', '🟥 VAR : 2e carton jaune = EXPULSION (# ' + joueur.num + ')', '#ef4444', () => {
        ballon.porteur = null;
      });
    } else if (dansSurface) {
      declencherArbitrage('VAR • PENALTY', '📺 VAR confirmée : PENALTY + 🟨 Carton jaune (# ' + joueur.num + ')', '#facc15', () => {
        ballon.x = 104;
        ballon.y = 180;
        ballon.porteur = null;
      });
    } else {
      declencherArbitrage('FAUTE • JAUNE', '🟨 Faute sifflée : Carton jaune (# ' + joueur.num + ')', '#facc15', () => {
        ballon.porteur = null;
      });
    }
    return;
  }

  if (Math.hypot(ballon.x - joueur.x, ballon.y - joueur.y) < 30) {
    ballon.porteur = joueur;
    ballon.vx = 0;
    ballon.vy = 0;
    ballon.z = 0;
    jouerSonStade('frappe');
    const comm = document.getElementById('commentaire');
    if (comm) comm.textContent = "🛡️ Tacle glissé propre ! Ballon récupéré !";
  }
}

function actionPasse(enProfondeur = false) {
  if (!matchEnCours || arbitrageState.actif) return;
  const joueur = equipeA.find(j => j.actif && !j.expulse) || equipeA[9];
  if (ballon.porteur !== joueur) { actionTacle(); return; }

  const duree = passeAppuiDebut > 0 ? Date.now() - passeAppuiDebut : 0;
  passeAppuiDebut = 0;
  const modeProfondeur = enProfondeur || duree > 220;

  let cible = null;
  let meilleurScore = -99999;
  equipeA.forEach(j => {
    if (j === joueur || j.role === 'GK' || j.expulse) return;
    const d = Math.hypot(j.x - joueur.x, j.y - joueur.y);
    if (d < 18) return;
    let minAdv = 999;
    equipeB.forEach(adv => {
      if (!adv.expulse) minAdv = Math.min(minAdv, Math.hypot(adv.x - j.x, adv.y - j.y));
    });
    const bonusAvant = modeProfondeur ? (j.x - joueur.x) * 1.6 : -d * 0.9;
    const score = bonusAvant + Math.min(minAdv, 70) * 0.8;
    if (score > meilleurScore) {
      meilleurScore = score;
      cible = j;
    }
  });

  if (cible) {
    const avanceX = modeProfondeur ? Math.min(585, cible.x + 48) : cible.x + (cible.vx || 0) * 6;
    const avanceY = modeProfondeur ? Math.max(46, Math.min(314, cible.y + (cible.vy || 0) * 8)) : cible.y + (cible.vy || 0) * 6;
    const angle = Math.atan2(avanceY - ballon.y, avanceX - ballon.x);
    const vitesse = modeProfondeur ? 9.1 : 7.4;
    joueur.tirAnim = 9;
    ballon.porteur = null;
    ballon.vx = Math.cos(angle) * vitesse;
    ballon.vy = Math.sin(angle) * vitesse;
    ballon.vz = modeProfondeur ? 1.8 : 0.4;
    equipeA.forEach(p => p.actif = false);
    cible.actif = true;
    emettreParticules(ballon.x, ballon.y, '#38bdf8', 6, 2.0);
    jouerSonStade('passe');
    const comm = document.getElementById('commentaire');
    if (comm) comm.textContent = modeProfondeur ? "⚡ Passe en profondeur dans l’espace !" : "👟 Passe courte au coéquipier démarqué !";
  }
}

function actionTir() {
  if (!matchEnCours || arbitrageState.actif) return;
  const joueur = equipeA.find(j => j.actif && !j.expulse) || equipeA[9];
  if (ballon.porteur !== joueur) { actionTacle(); return; }
  const cibleY = 180 + (Math.random() - 0.5) * 58;
  const angle = Math.atan2(cibleY - ballon.y, 608 - ballon.x);
  joueur.tirAnim = 14;
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 11.2;
  ballon.vy = Math.sin(angle) * 11.2;
  ballon.vz = 2.9;
  cameraShake = 6.5;
  modulerFoule(0.11, 1000);
  emettreParticules(ballon.x, ballon.y, '#fbbf24', 12, 3.6);
  jouerSonStade('frappe');
  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = "🔥 Frappe puissante au but !";
      }

function signalerBut(texte) {
  jouerSonStade('but');
  majScoreboard();
  const banner = document.getElementById('goal-msg');
  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = texte;
  if (banner) {
    banner.textContent = texte;
    banner.classList.remove('hidden');
    setTimeout(() => banner.classList.add('hidden'), 2200);
  }
  initEquipes11v11();
}

function majScoreboard() {
  const sA = document.getElementById('score-a');
  const sB = document.getElementById('score-b');
  if (sA) sA.textContent = scoreA;
  if (sB) sB.textContent = scoreB;
}

// =========================================================
// 5. FIN DE MATCH AUTOMATIQUE, RÉPARTITION PI (75/15/10) & PLEIN ÉCRAN
// =========================================================
function activerPleinEcranMatchAuto() {
  if (!modePleinEcranActif) {
    togglePleinEcran();
  }
}

function terminerMatchEtRepartirGains() {
  matchEnCours = false;
  gameState = 'idle';
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  if (animFrameId) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }
  jouerSonStade('sifflet');

  if (modePleinEcranActif) {
    togglePleinEcran();
  }

  const monNom = piUser ? "@" + piUser.username : "Mon Club";
  const advNom = document.getElementById('team-b-name')?.textContent || "Adversaire";
  const modeBadge = document.getElementById('mode-badge')?.textContent || "";

  let gagnant = monNom;
  let perdant = advNom;
  let estVictoireJoueur = true;

  if (scoreB > scoreA) {
    gagnant = advNom;
    perdant = monNom;
    estVictoireJoueur = false;
  } else if (scoreA === scoreB) {
    const tabA = Math.floor(Math.random() * 3) + 4;
    const tabB = tabA - 1;
    alert("⚖️ Match nul (" + scoreA + "-" + scoreB + ") ! Séance de tirs au but remportée " + tabA + "-" + tabB + " par " + monNom + " !");
  }

  if (estVictoireJoueur) {
    clubEndurance = Math.min(90, clubEndurance + 2);
    localStorage.setItem('pfc_endurance', clubEndurance);
    majInterfaceClub();
  }

  if (modeBadge.includes("MONDIAL")) {
    const paysDetecte = modeBadge.replace("MONDIAL • ", "").trim();
    const clePays = Object.keys(sallesPays).find(p => p.toUpperCase() === paysDetecte) || "Togo";
    const salle = etatMondial[clePays];
    if (salle && salle.couples) {
      const idx = salle.couples.findIndex(c => c.gagnant === null);
      if (idx !== -1) {
        enregistrerResultatTourPays(clePays, idx, gagnant, perdant);
      }
    }
    if (estVictoireJoueur) {
      proclamerVictoire(
        monNom + " bat " + advNom + " (" + scoreA + "-" + scoreB + ") en Coupe du Monde (" + clePays + ") et passe au tour suivant !",
        "🌍 Qualifié Mondial (" + clePays + ")"
      );
    }
    return;
  }

  if (modeBadge.includes("DUEL") || modeBadge.includes("CONFIRMÉ")) {
    const cagnotteTotale = 0.50;
    const partGagnant = (cagnotteTotale * 0.75).toFixed(3);
    const partPerdant = (cagnotteTotale * 0.15).toFixed(3);
    const fraisApp = (cagnotteTotale * 0.10).toFixed(3);

    proclamerVictoire(
      "DUEL LIBRE : " + gagnant + " bat " + perdant + " (" + scoreA + "-" + scoreB + ") ! Contrat Pi : " + partGagnant + " Pi (75%) au gagnant, " + partPerdant + " Pi (15%) au perdant.",
      estVictoireJoueur ? "⚔️ Vainqueur Duel Pi" : null,
      estVictoireJoueur ? "Trophée Duel Libre Pi" : null
    );

    alert(
      "🏁 FIN DU DUEL (" + scoreA + " - " + scoreB + ")\n" +
      "🏆 Vainqueur : " + gagnant + "\n" +
      "💰 Répartition automatique du contrat Pi :\n" +
      "• Gagnant (75%) : +" + partGagnant + " Pi\n" +
      "• Perdant (15%) : +" + partPerdant + " Pi\n" +
      "• Frais plateforme (10%) : " + fraisApp + " Pi"
    );
    return;
  }

  if (estVictoireJoueur) {
    proclamerVictoire(
      "AMICAL : " + monNom + " remporte le match contre " + advNom + " (" + scoreA + "-" + scoreB + ") !",
      "⚽ Vainqueur Amical"
    );
  }
  alert("🏁 Fin du match (" + scoreA + " - " + scoreB + ") ! Vainqueur : " + gagnant + ".");
}

// =========================================================
// 6. RENDU 2D : JOUEURS ANIMÉS & BALLON HAUTE VISIBILITÉ
// =========================================================
function dessinerJambeIK(ctx, hx, hy, angleCuisse, pliGenou, couleurPeau, couleurChaussette) {
  const lenCuisse = 6.2;
  const lenTibia = 6.0;
  const gx = hx + Math.sin(angleCuisse) * lenCuisse;
  const gy = hy + Math.cos(angleCuisse) * lenCuisse;
  const angleTibia = angleCuisse - pliGenou;
  const px = gx + Math.sin(angleTibia) * lenTibia;
  const py = gy + Math.cos(angleTibia) * lenTibia;

  ctx.strokeStyle = couleurPeau;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(gx, gy);
  ctx.stroke();

  ctx.strokeStyle = couleurChaussette;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(px, py);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 2.2, py - 1.2, 4.8, 2.8);
}

function dessinerJoueurHumain(ctx, j, couleurMaillot, couleurShort, estActif, aLeBallon, estMonEquipe) {
  if (j.expulse) return;
  const x = j.x;
  const y = j.y;
  const vitesse = Math.hypot(j.vx || 0, j.vy || 0);
  const enCourse = vitesse > 0.25 || gameState === 'walkout' || gameState === 'handshake';
  const t = j.pas || 0;
  const amp = enCourse ? Math.min(1, 0.35 + vitesse * 0.25) : 0.08;
  const rebond = enCourse ? Math.abs(Math.cos(t)) * 1.9 * amp : 0;

  if (estActif) {
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 16, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VOUS', x, y - 30);
  } else if (estMonEquipe) {
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  if (aLeBallon) {
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(x, y - 36);
    ctx.lineTo(x - 6, y - 44);
    ctx.lineTo(x + 6, y - 44);
    ctx.closePath();
    ctx.fill();
  }

  ctx.beginPath();
  ctx.ellipse(x, y + 12, 10, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  if (j.plongeon && Math.abs(j.plongeon) > 0.05) {
    ctx.rotate(j.plongeon * 0.95);
    ctx.translate(0, Math.abs(j.plongeon) * 4);
  }

  const peau = j.peau || '#8d5524';
  const tirSwing = j.tirAnim > 0 ? Math.sin((j.tirAnim / 14) * Math.PI) * 0.95 : 0;
  const angG = Math.sin(t) * 0.65 * amp;
  const angD = Math.sin(t + Math.PI) * 0.65 * amp + tirSwing;
  const pliG = Math.max(0.08, Math.cos(t) * 0.55 * amp);
  const pliD = Math.max(0.08, Math.cos(t + Math.PI) * 0.55 * amp + tirSwing * 0.45);

  dessinerJambeIK(ctx, -3.5, 1 - rebond, angG, pliG, peau, couleurShort);
  dessinerJambeIK(ctx, 3.5, 1 - rebond, angD, pliD, peau, couleurShort);

  ctx.fillStyle = couleurShort;
  ctx.fillRect(-7, -3 - rebond, 14, 6);

  ctx.fillStyle = j.role === 'GK' ? '#10b981' : couleurMaillot;
  ctx.fillRect(-8, -15 - rebond, 16, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-8, -15 - rebond, 16, 12);

  if (j.num) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(j.num, 0, -6 - rebond);
  }

  const bras = Math.sin(t) * 4.5 * amp;
  ctx.strokeStyle = peau;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-8, -13 - rebond);
  ctx.lineTo(-12 - bras * 0.5, -4 - rebond);
  ctx.moveTo(8, -13 - rebond);
  ctx.lineTo(12 + bras * 0.5, -4 - rebond);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -20 - rebond, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = peau;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -21.5 - rebond, 5.2, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.restore();
}
function dessinerFilet(ctx, cote, xLigne, yHaut, yBas) {
  const dir = cote === 'G' ? -1 : 1;
  const prof = 18 * dir;
  const impact = filetImpact.cote === cote ? filetImpact.force : 0;

  ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
  ctx.beginPath();
  ctx.moveTo(xLigne, yHaut);
  ctx.lineTo(xLigne + prof, yHaut + 5);
  ctx.lineTo(xLigne + prof, yBas - 5);
  ctx.lineTo(xLigne, yBas);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 0.9;
  for (let y = yHaut; y <= yBas; y += 8) {
    const dist = Math.max(0, 1 - Math.abs(y - filetImpact.y) / 45);
    const decal = dir * impact * dist;
    ctx.beginPath();
    ctx.moveTo(xLigne, y);
    ctx.lineTo(xLigne + prof + decal, y + (180 - y) * 0.05);
    ctx.stroke();
  }
  for (let s = 1; s <= 3; s++) {
    const t = s / 3;
    const xBase = xLigne + prof * t;
    ctx.beginPath();
    ctx.moveTo(xBase, yHaut + 5 * t);
    ctx.lineTo(xBase, yBas - 5 * t);
    ctx.stroke();
  }

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(xLigne, yHaut);
  ctx.lineTo(xLigne, yBas);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(xLigne, yHaut, 3.4, 0, Math.PI * 2);
  ctx.arc(xLigne, yBas, 3.4, 0, Math.PI * 2);
  ctx.fill();
    }

function dessinerStadeUltraRealiste(stadeVide = false) {
  const canvas = document.getElementById('stade');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = 640;
  const h = 360;

  ctx.save();
  ctx.scale(canvas.width / w, canvas.height / h);

  const shakeX = cameraShake > 0 ? (Math.random() - 0.5) * cameraShake * 2 : 0;
  const shakeY = cameraShake > 0 ? (Math.random() - 0.5) * cameraShake * 2 : 0;
  if (!stadeVide && (cameraZoom > 1.01 || cameraShake > 0)) {
    const halfW = (w / 2) / cameraZoom;
    const halfH = (h / 2) / cameraZoom;
    const fx = Math.max(halfW, Math.min(w - halfW, cameraFocus.x));
    const fy = Math.max(halfH, Math.min(h - halfH, cameraFocus.y));
    ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
    ctx.scale(cameraZoom, cameraZoom);
    ctx.translate(-fx, -fy);
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(40, 14, 180, 6);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(420, 14, 180, 6);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(180, h - 20, 280, 6);

  if (!stadeVide) {
    const couleursFoule = ['#f59e0b', '#38bdf8', '#ef4444', '#10b981', '#ffffff', '#a855f7'];
    const saut = Math.sin(Date.now() / 160) * 2;
    for (let sx = 24; sx < w - 20; sx += 11) {
      ctx.fillStyle = couleursFoule[Math.floor(sx / 11) % couleursFoule.length];
      ctx.beginPath();
      ctx.arc(sx, 8 + saut, 3.5, 0, Math.PI * 2);
      ctx.arc(sx, h - 8 - saut, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#020617';
  ctx.fillRect(28, 21, w - 56, 9);
  ctx.fillRect(28, h - 30, w - 56, 9);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'left';
  const pubTexte = "⚽ PI NETWORK • PI FOOTBALL CLASH • TOURNOI MONDIAL 80% • FAIR-PLAY • ";
  ctx.fillText(pubTexte + pubTexte, 30 - (pubOffset % 260), 28);
  ctx.fillText(pubTexte + pubTexte, 30 - (pubOffset % 260), h - 23);

  const px = 18, py = 14, pw = w - 36, ph = h - 28;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
    ctx.fillRect(px + i * (pw / 14), py, pw / 14, ph);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 4, py + 4, pw - 8, ph - 8);
  ctx.beginPath();
  ctx.moveTo(w / 2, py + 4);
  ctx.lineTo(w / 2, py + ph - 4);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeRect(px + 4, h / 2 - 75, 88, 150);
  ctx.strokeRect(px + pw - 92, h / 2 - 75, 88, 150);
  ctx.strokeRect(px + 4, h / 2 - 38, 34, 76);
  ctx.strokeRect(px + pw - 38, h / 2 - 38, 34, 76);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(104, h / 2, 2.5, 0, Math.PI * 2);
  ctx.arc(w - 104, h / 2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(104, h / 2, 34, -0.68, 0.68);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - 104, h / 2, 34, Math.PI - 0.68, Math.PI + 0.68);
  ctx.stroke();

  dessinerFilet(ctx, 'G', px + 4, h / 2 - 45, h / 2 + 45);
  dessinerFilet(ctx, 'D', px + pw - 4, h / 2 - 45, h / 2 + 45);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.strokeRect(px - 9, h / 2 - 45, 13, 90);
  ctx.strokeRect(px + pw - 4, h / 2 - 45, 13, 90);

  if (!stadeVide) {
    dessinerJoueurHumain(ctx, { x: w / 2, y: 120, pas: 0, peau: '#e0ac69' }, '#111827', '#111827', false, false, false);
    dessinerJoueurHumain(ctx, { x: Math.min(w / 2, ballon.x), y: 26, pas: 0, peau: '#e0ac69' }, '#facc15', '#111827', false, false, false);
    dessinerJoueurHumain(ctx, { x: Math.max(w / 2, ballon.x), y: h - 22, pas: 0, peau: '#e0ac69' }, '#facc15', '#111827', false, false, false);

    equipeA.forEach(j => dessinerJoueurHumain(ctx, j, tenueA.principal, tenueA.secondaire, j.actif, ballon.porteur === j, true));
    equipeB.forEach(j => dessinerJoueurHumain(ctx, j, tenueB.principal, tenueB.secondaire, false, ballon.porteur === j, false));

    for (let i = 0; i < particules.length; i++) {
      const p = particules[i];
      ctx.globalAlpha = Math.max(0, p.vie / p.maxVie);
      ctx.fillStyle = p.couleur;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.taille, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const bz = ballon.z || 0;
    const rayonBalle = 6.2 + Math.min(3.5, bz * 0.14);
    ctx.beginPath();
    ctx.ellipse(ballon.x, ballon.y + 4, 6.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ballon.x, ballon.y - bz, rayonBalle, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ballon.x, ballon.y - bz, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
  }

  if (stadeVide) {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 320);
    grad.addColorStop(0, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1, 'rgba(2,6,23,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();

  if (!stadeVide) {
    ctx.save();
    ctx.scale(canvas.width / w, canvas.height / h);

    if (arbitrageState.actif) {
      ctx.fillStyle = 'rgba(2,6,23,0.88)';
      ctx.fillRect(145, 16, 350, 32);
      ctx.strokeStyle = arbitrageState.couleur;
      ctx.lineWidth = 2;
      ctx.strokeRect(145, 16, 350, 32);
      ctx.fillStyle = arbitrageState.couleur;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(arbitrageState.type + ' — ' + arbitrageState.message, w / 2, 36);
    }

    const mw = 136, mh = 76;
    const mx = (w - mw) / 2, my = h - mh - 5;
    ctx.fillStyle = 'rgba(2,6,23,0.84)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(mx, my, mw, mh);
    ctx.beginPath();
    ctx.moveTo(mx + mw / 2, my);
    ctx.lineTo(mx + mw / 2, my + mh);
    ctx.stroke();

    equipeA.forEach(j => {
      if (j.expulse) return;
      ctx.fillStyle = j.actif ? '#38bdf8' : tenueA.principal;
      ctx.beginPath();
      ctx.arc(mx + (j.x / w) * mw, my + (j.y / h) * mh, j.actif ? 3 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    });
    equipeB.forEach(j => {
      if (j.expulse) return;
      ctx.fillStyle = tenueB.principal;
      ctx.beginPath();
      ctx.arc(mx + (j.x / w) * mw, my + (j.y / h) * mh, 2.1, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(mx + (ballon.x / w) * mw, my + (ballon.y / h) * mh, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// =========================================================
// 7. JOYSTICK TACTILE & PLEIN ÉCRAN HORIZONTAL AUTOMATIQUE
// =========================================================
function initJoystick() {
  const zone = document.getElementById('joy-zone');
  const knob = document.getElementById('joy-knob');
  if (!zone || !knob) return;

  const resetJoy = () => {
    knob.style.transform = "translate(0px, 0px)";
    joyInput = { dx: 0, dy: 0, actif: false };
  };

  const gererMouvement = (clientX, clientY) => {
    if (!matchEnCours) return;
    if (gameState !== 'playing') gameState = 'playing';

    const rect = zone.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let dx = clientX - centerX;
    let dy = clientY - centerY;

    const estPivote = modePleinEcranActif && window.innerHeight > window.innerWidth;
    if (estPivote) {
      const tempX = dx;
      dx = dy;
      dy = -tempX;
    }

    const dist = Math.hypot(dx, dy);
    const maxDist = 30;
    if (dist > maxDist) {
      dx = (dx / dist) * maxDist;
      dy = (dy / dist) * maxDist;
    }
    knob.style.transform = "translate(" + dx + "px, " + dy + "px)";
    joyInput = { dx: dx / maxDist, dy: dy / maxDist, actif: true };
  };

  zone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (e.touches && e.touches[0]) gererMouvement(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });

  zone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches && e.touches[0]) gererMouvement(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });

  zone.addEventListener('touchend', resetJoy);
  zone.addEventListener('mousedown', (e) => gererMouvement(e.clientX, e.clientY));
  window.addEventListener('mousemove', (e) => { if (joyInput.actif) gererMouvement(e.clientX, e.clientY); });
  window.addEventListener('mouseup', resetJoy);
}

function appliquerStylesPleinEcran() {
  const container = document.getElementById('game-container');
  const btnExit = document.getElementById('btn-exit-fs');
  const comm = document.getElementById('commentaire');
  const controls = document.getElementById('controls-bar');
  const canvas = document.getElementById('stade');
  if (!container) return;

  if (!modePleinEcranActif) {
    container.style = 'position:relative;background:#020617;border-radius:10px;overflow:hidden';
    if (canvas) canvas.style = 'width:100%;max-height:74vh;display:block';
    if (comm) comm.style.display = 'block';
    if (controls) controls.style = 'display:flex;justify-content:space-between;align-items:center;padding:8px 14px;background:rgba(15,23,42,0.92)';
    if (btnExit) btnExit.classList.add('hidden');
    return;
  }

  const estPortrait = window.innerHeight > window.innerWidth;
  container.style.position = 'fixed';
  container.style.zIndex = '99999';
  container.style.background = '#020617';
  container.style.display = 'flex';
  container.style.flexDirection = 'column';
  container.style.justifyContent = 'space-between';

  if (estPortrait) {
    container.style.width = '100vh';
    container.style.height = '100vw';
    container.style.top = '50%';
    container.style.left = '50%';
    container.style.transform = 'translate(-50%, -50%) rotate(90deg)';
    if (canvas) {
      canvas.style.width = '100vh';
      canvas.style.height = 'calc(100vw - 32px)';
      canvas.style.maxHeight = 'none';
    }
  } else {
    container.style.inset = '0';
    container.style.width = '100vw';
    container.style.height = '100vh';
    container.style.top = '0';
    container.style.left = '0';
    container.style.transform = 'none';
    if (canvas) {
      canvas.style.width = '100vw';
      canvas.style.height = 'calc(100vh - 32px)';
      canvas.style.maxHeight = 'none';
    }
  }

  if (comm) comm.style.display = 'none';
  if (controls) {
    controls.style.position = 'absolute';
    controls.style.bottom = '8px';
    controls.style.left = '14px';
    controls.style.right = '14px';
    controls.style.background = 'transparent';
  }
  if (btnExit) {
    btnExit.classList.remove('hidden');
    btnExit.style.position = 'absolute';
    btnExit.style.top = '6px';
    btnExit.style.right = '6px';
    btnExit.style.zIndex = '100005';
  }
}

window.addEventListener('resize', appliquerStylesPleinEcran);

function togglePleinEcran() {
  const container = document.getElementById('game-container');
  if (!container) return;

  modePleinEcranActif = !modePleinEcranActif;
  container.classList.toggle('fullscreen-mode', modePleinEcranActif);

  if (modePleinEcranActif) {
    if (container.requestFullscreen) container.requestFullscreen().catch(() => {});
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } else {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch (e) {} }
  }
  appliquerStylesPleinEcran();
    }
// =========================================================
// 8. COUPE DU MONDE PAR PAYS, SALLES, SUPPORTERS & TOURNOIS
// =========================================================
function initialiserSallePays(pays) {
  if (!etatMondial[pays]) {
    const base = sallesPays[pays] || { drapeau: "🌍", equipes: [] };
    etatMondial[pays] = {
      drapeau: base.drapeau,
      equipes: [...base.equipes],
      ouverteDepuis: Date.now(),
      fermee: false,
      couples: [],
      tourActuel: "Quarts de finale",
      championNational: null,
      cagnottePays: base.equipes.length * 1.0,
      chatVestiaire: [
        { auteur: "Officiel FIFA Pi", texte: "Salle " + pays + " ouverte (48h max ou 8 équipes). Mise : 1 Pi." }
      ]
    };
    localStorage.setItem('pfc_etat_mondial', JSON.stringify(etatMondial));
  }
  return etatMondial[pays];
}

function verifierClotureEtTiragePays(pays) {
  const salle = initialiserSallePays(pays);
  const ecoule = Date.now() - salle.ouverteDepuis;

  if (!salle.fermee && (salle.equipes.length >= 8 || ecoule >= DUREE_48H)) {
    salle.fermee = true;
    const melange = [...salle.equipes].sort(() => Math.random() - 0.5);
    salle.couples = [];
    for (let i = 0; i < melange.length; i += 2) {
      if (melange[i + 1]) {
        salle.couples.push({
          eq1: melange[i],
          eq2: melange[i + 1],
          heure: "18:00",
          gagnant: null
        });
      } else {
        salle.couples.push({
          eq1: melange[i],
          eq2: "Qualifié d'office",
          heure: "18:00",
          gagnant: melange[i]
        });
      }
    }
    salle.chatVestiaire.push({
      auteur: "Arbitre Officiel",
      texte: "🔒 Inscriptions fermées (" + salle.equipes.length + " équipes) ! Tirage au sort 2x2 effectué. Coup d'envoi à 18:00 !"
    });
    localStorage.setItem('pfc_etat_mondial', JSON.stringify(etatMondial));
  }
}

function changerSallePays() {
  const sel = document.getElementById('select-pays-mondial') || document.getElementById('select-pays');
  const pays = sel?.value || "Togo";
  verifierClotureEtTiragePays(pays);
  const salle = initialiserSallePays(pays);

  const infoEl = document.getElementById('info-salle-pays');
  const listeEl = document.getElementById('liste-equipes-pays');
  const tirageEl = document.getElementById('tirage-pays-box');

  if (infoEl) {
    const statutTxt = salle.fermee ? "🔒 Salle Fermée (Tournoi en cours)" : "🟢 Ouverte (" + salle.equipes.length + "/8 équipes • Clôture 48h)";
    infoEl.innerHTML = salle.drapeau + " <strong>" + pays + "</strong> • " + statutTxt + " • Cagnotte : <strong>" + salle.cagnottePays.toFixed(2) + " Pi</strong>";
  }

  if (listeEl) {
    const paysSafe = String(pays).replace(/'/g, "\\'");
    listeEl.innerHTML = salle.equipes.map((eq, i) => {
      const eqSafe = String(eq).replace(/'/g, "\\'");
      const nbSup = supportersMondial[eq] || 0;
      return '<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px">' +
        '<div><strong>#' + (i + 1) + ' ' + eq + '</strong> <span style="font-size:11px;color:#fbbf24">📣 ' + nbSup + '</span></div>' +
        '<button type="button" class="btn-tool" onclick="soutenirEquipePays(\'' + paysSafe + '\', \'' + eqSafe + '\')">Soutenir (0.10 Pi)</button>' +
      '</div>';
    }).join('');
  }

  if (tirageEl) {
    if (salle.couples.length === 0) {
      tirageEl.innerHTML = '<p style="font-size:11px;color:#94a3b8">Le tirage au sort automatique 2x2 s\'affichera dès 8 équipes inscrites ou après 48h.</p>';
    } else {
      const paysSafe = String(pays).replace(/'/g, "\\'");
      tirageEl.innerHTML = '<div style="font-weight:800;font-size:12px;color:#fbbf24;margin-bottom:6px">🏆 ' + salle.tourActuel + ' (18:00)</div>' +
        salle.couples.map((c, idx) => {
          const actionBtn = c.gagnant
            ? '<span style="color:#10b981;font-weight:800;font-size:11px">✅ ' + c.gagnant + '</span>'
            : '<button type="button" class="btn-pi" onclick="lancerMatchMondial(\'' + paysSafe + '\', ' + idx + ')">Jouer</button>';
          return '<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px">' +
            '<div style="font-size:12px">⚔️ <strong>' + c.eq1 + '</strong> VS <strong>' + c.eq2 + '</strong></div>' +
            actionBtn +
          '</div>';
        }).join('');
    }
  }

  afficherChatVestiairePays(pays);
}

function lancerMatchMondial(pays, indexCouple) {
  const salle = initialiserSallePays(pays);
  const couple = salle.couples[indexCouple];
  if (!couple) return;
  const adversaire = couple.eq2 !== "Qualifié d'office" ? couple.eq2 : couple.eq1;
  preparerAvantMatch(adversaire, "MONDIAL • " + pays.toUpperCase());
}

function enregistrerResultatTourPays(pays, indexCouple, gagnant, perdant) {
  const salle = initialiserSallePays(pays);
  if (!salle.couples[indexCouple]) return;
  salle.couples[indexCouple].gagnant = gagnant;

  const tousTermines = salle.couples.every(c => c.gagnant !== null);
  if (tousTermines) {
    const qualifies = salle.couples.map(c => c.gagnant);
    if (qualifies.length === 1) {
      salle.championNational = qualifies[0];
      salle.chatVestiaire.push({
        auteur: "FIFA Pi Network",
        texte: "👑 " + qualifies[0] + " est sacré CHAMPION NATIONAL (" + pays + ") et représente le pays en phase finale mondiale !"
      });
      proclamerVictoire(
        "👑 " + qualifies[0] + " remporte la salle " + pays + " et se qualifie pour la Phase Finale de la Coupe du Monde Pi !",
        "👑 Champion " + pays,
        "Coupe Nationale " + pays
      );
    } else {
      const prochains = [];
      for (let i = 0; i < qualifies.length; i += 2) {
        prochains.push({
          eq1: qualifies[i],
          eq2: qualifies[i + 1] || "Qualifié d'office",
          heure: "18:00",
          gagnant: qualifies[i + 1] ? null : qualifies[i]
        });
      }
      salle.couples = prochains;
      salle.tourActuel = qualifies.length === 2 ? "Finale Nationale" : "Demi-finales";
    }
  }
  localStorage.setItem('pfc_etat_mondial', JSON.stringify(etatMondial));
  changerSallePays();
}

function soutenirEquipePays(pays, equipe) {
  executerPaiementPi(0.10, "Supporter Officiel : " + equipe + " (" + pays + ")", () => {
    supportersMondial[equipe] = (supportersMondial[equipe] || 0) + 1;
    localStorage.setItem('pfc_supporters', JSON.stringify(supportersMondial));
    const salle = initialiserSallePays(pays);
    salle.cagnottePays += 0.10;
    salle.chatVestiaire.push({
      auteur: "Tribune Supporters",
      texte: "📣 " + (piUser ? "@" + piUser.username : "Un Pionnier") + " soutient officiellement " + equipe + " ! (Bonus supporter partagé en cas de victoire)"
    });
    localStorage.setItem('pfc_etat_mondial', JSON.stringify(etatMondial));
    changerSallePays();
    alert("📣 Vous êtes désormais Supporter Officiel de " + equipe + " (" + pays + ") !");
  });
}

function ouvrirInscriptionTournoi(nomTournoi) {
  tournoiSelectionne = nomTournoi || "Tournoi Officiel Pi";
  const modal = document.getElementById('modal-tournoi');
  const titre = document.getElementById('modal-tournoi-titre');
  if (titre) titre.textContent = tournoiSelectionne;
  if (modal) modal.classList.remove('hidden');
}

function fermerInscriptionTournoi() {
  document.getElementById('modal-tournoi')?.classList.add('hidden');
}

function validerInscriptionTournoi() {
  const club = document.getElementById('in-club-tournoi')?.value.trim();
  const cap = document.getElementById('in-capitaine-tournoi')?.value.trim();
  if (!club) { alert("Veuillez entrer le nom officiel de votre club."); return; }

  const estMondial = tournoiSelectionne.includes("Coupe du Monde");
  const montantMise = estMondial ? 1.0 : 0.50;

  executerPaiementPi(montantMise, "Contrat Smart Pi : " + tournoiSelectionne + " (" + club + ")", async () => {
    if (estMondial) {
      const sel = document.getElementById('select-pays-mondial') || document.getElementById('select-pays');
      const pays = sel?.value || "Togo";
      const salle = initialiserSallePays(pays);

      if (salle.fermee || salle.equipes.length >= 8) {
        alert("⚠️ La salle " + pays + " est déjà complète (8/8 équipes) ou fermée.");
        return;
      }
      salle.equipes.push(club);
      salle.cagnottePays += montantMise;
      salle.chatVestiaire.push({
        auteur: "Système",
        texte: "✅ " + club + " (" + (cap || 'Pionnier') + ") a rejoint la salle " + pays + " (" + salle.equipes.length + "/8) !"
      });
      verifierClotureEtTiragePays(pays);
      changerSallePays();
    }

    if (window.db && window.firestoreTools) {
      try {
        const { collection, addDoc } = window.firestoreTools;
        await addDoc(collection(window.db, "inscriptions_tournois"), {
          tournoi: tournoiSelectionne, club, capitaine: cap || "Capitaine Pi", mise: montantMise, date: Date.now()
        });
      } catch (e) {}
    }

    fermerInscriptionTournoi();
    alert("✅ Contrat Pi validé (" + montantMise + " Pi bloqués) ! Club \"" + club + "\" inscrit à : " + tournoiSelectionne + ".");
  });
}

// =========================================================
// 9. CHAT VESTIAIRE PAYS, PROCLAMATIONS & PALMARÈS
// =========================================================
function afficherChatVestiairePays(pays) {
  const chatBox = document.getElementById('chat-vestiaire-messages');
  if (!chatBox) return;
  const salle = initialiserSallePays(pays);
  chatBox.innerHTML = salle.chatVestiaire.map(m =>
    '<div class="chat-msg"><strong style="color:#38bdf8">' + m.auteur + ' :</strong> ' + m.texte + '</div>'
  ).join('');
  chatBox.scrollTop = chatBox.scrollHeight;
}

function envoyerChatVestiaire() {
  const input = document.getElementById('in-chat-vestiaire');
  const sel = document.getElementById('select-pays-mondial') || document.getElementById('select-pays');
  if (!input || !input.value.trim()) return;
  const pays = sel?.value || "Togo";
  const salle = initialiserSallePays(pays);
  const auteur = piUser ? "@" + piUser.username : "Pionnier " + pays;

  salle.chatVestiaire.push({ auteur, texte: input.value.trim() });
  input.value = "";
  localStorage.setItem('pfc_etat_mondial', JSON.stringify(etatMondial));
  afficherChatVestiairePays(pays);
}

function proclamerVictoire(message, badge = null, trophee = null) {
  const banner = document.getElementById('proclamation-banner');
  const texteEl = document.getElementById('proclamation-texte');
  if (texteEl) texteEl.textContent = "📢 " + message;
  if (banner) banner.classList.remove('hidden');

  if (badge && !palmaresBadges.includes(badge)) {
    palmaresBadges.push(badge);
    localStorage.setItem('pfc_badges', JSON.stringify(palmaresBadges));
  }
  if (trophee && !palmaresTrophees.includes(trophee)) {
    palmaresTrophees.push(trophee);
    localStorage.setItem('pfc_trophees', JSON.stringify(palmaresTrophees));
  }
  majAffichagePalmares();
}

function majAffichagePalmares() {
  const boxBadges = document.getElementById('liste-badges');
  const boxTrophees = document.getElementById('liste-trophees');
  if (boxBadges) {
    boxBadges.innerHTML = palmaresBadges.map(b =>
      '<span style="display:inline-block;background:rgba(251,191,36,0.18);border:1px solid #fbbf24;color:#fbbf24;padding:4px 8px;border-radius:12px;font-size:11px;margin:3px">' + b + '</span>'
    ).join('');
  }
  if (boxTrophees) {
    boxTrophees.innerHTML = palmaresTrophees.length === 0
      ? '<p style="font-size:12px;color:#94a3b8">Aucun trophée remporté pour le moment.</p>'
      : palmaresTrophees.map(t => '<div style="padding:6px;background:rgba(16,185,129,0.15);border-left:3px solid #10b981;margin-bottom:5px;font-size:12px">🏆 ' + t + '</div>').join('');
  }
}

// =========================================================
// 10. RECRUTEMENT JOUEURS (ÉLITE 0.05 / STAR 0.06 / LÉGENDE 0.07) & PACK 0.25 PI
// =========================================================
function recruterNiveauJoueur(niveau) {
  const configs = {
    "Elite": { prix: 0.05, gainEndurance: 10, titre: "Élite Pi" },
    "Star": { prix: 0.06, gainEndurance: 15, titre: "Star Pi" },
    "Legende": { prix: 0.07, gainEndurance: 30, titre: "Légende Pi" }
  };
  const cfg = configs[niveau];
  if (!cfg) return;

  if (clubEndurance >= 90) {
    alert("⭐ Votre équipe a déjà atteint le niveau maximal (90/100 Légende) !");
    return;
  }

  executerPaiementPi(cfg.prix, "Recrutement " + cfg.titre, () => {
    clubEndurance = Math.min(90, clubEndurance + cfg.gainEndurance);
    clubRang = cfg.titre;
    localStorage.setItem('pfc_endurance', clubEndurance);
    localStorage.setItem('pfc_rang', clubRang);
    majInterfaceClub();
    proclamerVictoire("Un club vient de recruter un joueur rang " + cfg.titre + " (" + clubEndurance + "/100) !", "⚡ Recrue " + cfg.titre);
    alert("✅ Recrutement " + cfg.titre + " réussi ! Endurance équipe : " + clubEndurance + "/100.");
  });
}

function acheterPackEntrainement() {
  executerPaiementPi(0.25, "Pack d'Entraînement Intensif", () => {
    clubEndurance = Math.min(90, clubEndurance + 12);
    if (clubEndurance >= 90) clubRang = "Légende Pi";
    else if (clubEndurance >= 80) clubRang = "Star Pi";
    else if (clubEndurance >= 70) clubRang = "Élite Pi";
    localStorage.setItem('pfc_endurance', clubEndurance);
    localStorage.setItem('pfc_rang', clubRang);
    majInterfaceClub();
    alert("💪 Pack d'entraînement (0.25 Pi) activé ! Endurance : " + clubEndurance + "/100 (" + clubRang + ").");
  });
}

function entrainerClub() {
  acheterPackEntrainement();
}

function majInterfaceClub() {
  const elEnd = document.getElementById('club-endurance');
  const elRang = document.getElementById('club-rang');
  if (elEnd) elEnd.textContent = clubEndurance + "/100";
  if (elRang) elRang.textContent = clubRang;
}

// =========================================================
// 11. TENUES & MAILLOTS
// =========================================================
function appliquerCouleursTenuesUI() {
  const dotA = document.getElementById('dot-team-a');
  const dotB = document.getElementById('dot-team-b');
  if (dotA) dotA.style.background = tenueA.principal;
  if (dotB) dotB.style.background = tenueB.principal;
}

function choisirTenue(maillotA, shortA, maillotB, shortB) {
  tenueA = { principal: maillotA, secondaire: shortA || '#1e293b' };
  tenueB = { principal: maillotB || '#0284c7', secondaire: shortB || '#ffffff' };
  localStorage.setItem('pfc_tenueA', JSON.stringify(tenueA));
  localStorage.setItem('pfc_tenueB', JSON.stringify(tenueB));
  appliquerCouleursTenuesUI();
  if (!matchEnCours) dessinerStadeUltraRealiste(false);
  alert("👕 Nouvelles tenues sélectionnées et appliquées sur le terrain !");
        }
