// =========================================================
// 1. INITIALISATION, SONS DU STADE & ÉTAT GLOBAL
// =========================================================
let piUser = null;
let historiqueVues = ['duels'];
let vueActuelle = 'duels';
let gameState = 'idle'; // idle, compo, touchez, walkout, handshake, playing

let clubEndurance = parseInt(localStorage.getItem('pfc_endurance')) || 60;
let clubRang = localStorage.getItem('pfc_rang') || "Académie";

let tenueA = JSON.parse(localStorage.getItem('pfc_tenueA')) || { principal: '#f59e0b', secondaire: '#1e293b' };
let tenueB = JSON.parse(localStorage.getItem('pfc_tenueB')) || { principal: '#0284c7', secondaire: '#ffffff' };

const DUREE_72H = 72 * 3600 * 1000;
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

function jouerSonStade(type) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'sifflet') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2800, ctx.currentTime);
      osc.frequency.setValueAtTime(2400, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } else if (type === 'frappe') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } else if (type === 'but') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(640, ctx.currentTime + 0.5);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.55);
    }
  } catch (e) {}
}

document.addEventListener("DOMContentLoaded", () => {
  if (window.Pi) {
    try { window.Pi.init({ version: "2.0", sandbox: true }); } catch (e) {}
  }

  appliquerCouleursTenuesUI();
  verifierExpirations72h();
  majInterfaceClub();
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
      chatBox.innerHTML = `<div class="chat-msg"><em>Bienvenue dans le salon mondial des duels libres.</em></div>`;
      snapshot.forEach((docSnap) => {
        const msg = docSnap.data();
        const div = document.createElement('div');
        div.className = 'chat-msg';
        div.innerHTML = `<strong style="color:#fbbf24">${msg.auteur} :</strong> ${msg.texte}`;
        chatBox.appendChild(div);
      });
      chatBox.scrollTop = chatBox.scrollHeight;
    });
  } catch (err) {}
}

// =========================================================
// 2. NAVIGATION & CONNEXION PI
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
      document.getElementById('user-status').textContent = "✅ Connecté : @" + piUser.username;
      const btn = document.getElementById('btn-login');
      btn.textContent = "@" + piUser.username;
      btn.style.background = "#059669";
      btn.style.color = "#fff";
    })
    .catch(() => alert("Connexion Pi annulée."));
}
function executerPaiementPi(montant, memo, onSuccess) {
  if (montant <= 0) { onSuccess(); return; }
  if (!window.Pi || !piUser) {
    if (confirm(`Mode Test / Invité.\nConfirmer le blocage par contrat intelligent de ${montant} Pi pour : ${memo} ?`)) {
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
    onCancel: () => alert("Transaction annulée."),
    onError: () => alert("Erreur lors du paiement Pi.")
  });
}

// =========================================================
// 3. DUELS LIBRES, EXPIRATION 72H & RELANCE AUTOMATIQUE
// =========================================================
function sauvegarderDefis() {
  localStorage.setItem('pfc_defis', JSON.stringify(defis));
  localStorage.setItem('pfc_expires', JSON.stringify(defisExpires));
}

function verifierExpirations72h() {
  const maintenant = Date.now();
  const actifs = [];
  let modifie = false;

  defis.forEach(d => {
    const age = maintenant - (d.creeLe || maintenant);
    if (d.statut === "ouverte" && age >= DUREE_72H && !String(d.id).startsWith("init_")) {
      d.statut = "expiree";
      defisExpires.unshift(d);
      modifie = true;
    } else {
      actifs.push(d);
    }
  });

  if (modifie) {
    defis = actifs;
    sauvegarderDefis();
    afficherDefis();
    afficherExpires();
  }
}

function relancerDefiExpire(id) {
  const index = defisExpires.findIndex(d => String(d.id) === String(id));
  if (index === -1) return;

  const defiRelance = defisExpires.splice(index, 1)[0];
  defiRelance.statut = "ouverte";
  defiRelance.creeLe = Date.now();
  defiRelance.adversaire = "";
  defis.unshift(defiRelance);

  sauvegarderDefis();
  afficherDefis();
  afficherExpires();
  alert(`🔄 Invitation "${defiRelance.club}" relancée avec succès pour une nouvelle durée de 72h !`);
}

function verifierHeureMatchAutorisee(dateStr, heureStr) {
  if (!heureStr || heureStr === "Immédiat") return true;
  if (!dateStr) return true;
  const cible = new Date(`${dateStr}T${heureStr}:00`);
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

  executerPaiementPi(mise, `Création Duel Libre (${club})`, async () => {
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
    alert(`✅ Invitation publiée ! Elle restera active pendant 72h avant annulation automatique.`);
  });
}

function afficherDefis() {
  const box = document.getElementById('liste-defis');
  if (!box) return;
  if (defis.length === 0) {
    box.innerHTML = `<p style="font-size:12px;color:#94a3b8">Aucune invitation ouverte actuellement.</p>`;
    return;
  }
  box.innerHTML = defis.map(d => {
    const estRecue = d.statut === "recue";
    const badge = estRecue
      ? `<span style="background:#10b981;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">✅ INVITATION REÇUE • MATCH CONFIRMÉ</span>`
      : (d.mise === 0
        ? `<span class="badge-free">Amical (Gratuit)</span>`
        : `<span style="background:#f59e0b;color:#000;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">Mise 0.25 Pi (Gain 75%)</span>`);

    const titreMatch = estRecue
      ? `⚔️ ${d.club} <span style="color:#fbbf24">VS</span> ${d.adversaire}`
      : `🛡️ ${d.club} (11)`;

    const boutonAction = estRecue
      ? `<button type="button" class="btn-pi" style="background:#10b981;color:#fff" onclick="tenterLancementDuel('${d.club}', '${d.date || ''}', '${d.heure || 'Immédiat'}', 'DUEL CONFIRMÉ')">Jouer</button>`
      : `<button type="button" class="btn-pi" onclick="accepterDefi('${d.id}')">Défier</button>`;

    return `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:10px;margin-bottom:8px;${estRecue ? 'border:1px solid #10b981' : ''}">
        <div>
          <div style="font-weight:800;font-size:13px">${titreMatch}</div>
          <div style="font-size:11px;color:#94a3b8">📅 ${d.date || "Aujourd'hui"} • ${d.heure || "Immédiat"}</div>
          <div style="margin-top:4px">${badge}</div>
        </div>
        ${boutonAction}
      </div>
    `;
  }).join('');
}

function tenterLancementDuel(adversaire, dateStr, heureStr, badge) {
  if (!verifierHeureMatchAutorisee(dateStr, heureStr)) {
    alert(`⏳ MATCH PROGRAMMÉ :\nCe duel est prévu le ${dateStr || "Aujourd'hui"} à ${heureStr}.\nVeuillez attendre l'heure officielle du coup d'envoi !`);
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
  liste.innerHTML = defisExpires.map(d => `
    <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px;border-left:3px solid #f87171">
      <div style="font-size:12px"><strong>${d.club}</strong> (Expirée après 72h)</div>
      <button type="button" class="btn-tool" onclick="relancerDefiExpire('${d.id}')">🔄 Relancer</button>
    </div>
  `).join('');
}

function accepterDefi(id) {
  const defi = defis.find(d => String(d.id) === String(id));
  if (!defi) return;

  const monClub = prompt("Entrez le nom de votre club pour accepter ce défi :", piUser ? "@" + piUser.username : "Mon Club FC");
  if (!monClub || !monClub.trim()) return;

  executerPaiementPi(defi.mise, `Défi contre ${defi.club}`, async () => {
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
      alert(`✅ Invitation reçue ! Le match ${defi.club} VS ${defi.adversaire} débutera à ${defi.heure}.`);
    }
  });
}

function afficherProgrammes() {
  const box = document.getElementById('box-programmes');
  const liste = document.getElementById('liste-programmes');
  if (!box || !liste) return;
  if (matchsProgrammes.length === 0) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  liste.innerHTML = matchsProgrammes.map((m, idx) => `
    <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px;border-left:3px solid #fbbf24">
      <div style="font-size:12px"><strong>vs ${m.club}</strong> • ${m.date || "Aujourd'hui"} à ${m.heure}</div>
      <button type="button" class="btn-pi" onclick="lancerMatchProgrammeIndex(${idx})">Jouer</button>
    </div>
  `).join('');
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
    div.innerHTML = `<strong style="color:#fbbf24">${auteur} :</strong> ${texte}`;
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

  // Afficher composition 4-3-3 avec visages et drapeaux
  const ecranCompo = document.getElementById('ecran-compo');
  const affiche = document.getElementById('compo-affiche');
  const grille = document.getElementById('grille-433');
  if (affiche) affiche.textContent = `🇹🇬 Mon Club (4-3-3) VS 🇧🇷 ${nomAdversaire} (4-3-3)`;
  if (grille) {
    const lignes = [
      { titre: "ATTAQUE (3)", joueurs: ["🧑🏾‍🦱 #11 AG", "🧑🏽‍🦱 #9 BU", "🧑🏿‍🦱 #7 AD"] },
      { titre: "MILIEU (3)", joueurs: ["🧑🏽 #8 MC", "🧑🏾 #6 MDC", "🧑🏼 #10 MOC"] },
      { titre: "DÉFENSE (4)", joueurs: ["🧑🏿 #3 DG", "🧑🏾 #4 DC", "🧑🏽 #5 DC", "🧑🏾‍🦱 #2 DD"] },
      { titre: "GARDIEN (1)", joueurs: ["🧤 #1 GB"] }
    ];
    grille.innerHTML = lignes.map(l => `
      <div style="text-align:center">
        <div style="font-size:9px;color:#fbbf24;font-weight:800">${l.titre}</div>
        <div style="display:flex;justify-content:center;gap:8px;margin-top:2px">
          ${l.joueurs.map(j => `<span style="background:rgba(255,255,255,0.12);padding:3px 7px;border-radius:12px;font-size:10px;color:#fff;border:1px solid rgba(255,255,255,0.25)">🇹🇬 ${j}</span>`).join('')}
        </div>
      </div>
    `).join('');
  }
  if (ecranCompo) ecranCompo.classList.remove('hidden');
}

function passerAuStadeVide() {
  document.getElementById('ecran-compo')?.classList.add('hidden');
  document.getElementById('ecran-touchez')?.classList.remove('hidden');
  gameState = 'touchez';
  dessinerStadeUltraRealiste(true); // Stade vide éclairé
}

function lancerCinematiqueTunnel() {
  document.getElementById('ecran-touchez')?.classList.add('hidden');
  // Placement en 2 lignes dans le tunnel gauche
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
    if (chronoEl) chronoEl.textContent = `${min}:${sec}`;
    if (tempsRestant <= 0) terminerMatch();
  }, 1000);
}

function terminerMatch() {
  matchEnCours = false;
  gameState = 'idle';
  clearInterval(timerInterval);
  jouerSonStade('sifflet');
  const vainqueur = scoreA > scoreB ? "Votre Club" : (scoreB > scoreA ? "Adversaire" : "Match Nul");
  alert(`⏱️ FIN DU MATCH !\nScore : ${scoreA} - ${scoreB}\nRésultat : ${vainqueur}`);

  if (scoreA > scoreB) {
    clubEndurance = Math.min(90, clubEndurance + 2);
    localStorage.setItem('pfc_endurance', clubEndurance);
    majInterfaceClub();
  }
}

function initEquipes11v11() {
  // Terrain horizontal 640x360 : Équipe A à gauche, Équipe B à droite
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

  equipeA = posA.map((p, i) => ({ ...p, baseX: p.x, baseY: p.y, num: i + 1, pas: 0, peau: i % 2 === 0 ? '#8d5524' : '#e0ac69' }));
  equipeB = posB.map((p, i) => ({ ...p, baseX: p.x, baseY: p.y, num: i + 1, pas: 0, peau: i % 3 === 0 ? '#5c3818' : '#f1c27d' }));
  ballon = { x: 320, y: 180, vx: 0, vy: 0, porteur: equipeA[9] };
}

function boucleJeu() {
  if (!matchEnCours) return;
  mettreAJourPhysique();
  dessinerStadeUltraRealiste(false);
  animFrameId = requestAnimationFrame(boucleJeu);
}      
function mettreAJourPhysique() {
  pubOffset = (pubOffset + 1.2) % 640;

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
      const comm = document.getElementById('commentaire');
      if (comm) comm.textContent = "⚽ Coup d'envoi sifflé ! Guidez votre joueur avec le joystick !";
    }
    return;
  }

  const vitesseJoueur = 3.2 * (clubEndurance / 70);
  let joueurActif = equipeA.find(j => j.actif) || equipeA[9];

  if (!ballon.porteur || !equipeA.includes(ballon.porteur)) {
    let plusProche = equipeA[9];
    let minDist = 9999;
    equipeA.forEach(j => {
      if (j.role === 'GK') return;
      const d = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      if (d < minDist) { minDist = d; plusProche = j; }
    });
    equipeA.forEach(p => p.actif = false);
    plusProche.actif = true;
    joueurActif = plusProche;
  }

  if (joyInput.actif && joueurActif) {
    joueurActif.x = Math.max(38, Math.min(602, joueurActif.x + joyInput.dx * vitesseJoueur));
    joueurActif.y = Math.max(38, Math.min(322, joueurActif.y + joyInput.dy * vitesseJoueur));
    joueurActif.pas += 0.42;
  }

  equipeA.forEach(j => {
    if (j.actif) return;
    if (j.role === 'GK') {
      j.x = 52;
      j.y += (Math.max(142, Math.min(218, ballon.y)) - j.y) * 0.12;
    } else {
      const distBallon = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      let cibleX = j.baseX + (ballon.x - 320) * 0.35;
      let cibleY = j.baseY + (ballon.y - 180) * 0.25;
      if (ballon.porteur && equipeB.includes(ballon.porteur) && distBallon < 110) {
        cibleX = ballon.x;
        cibleY = ballon.y;
      }
      j.x += (cibleX - j.x) * 0.045;
      j.y += (cibleY - j.y) * 0.045;
      j.x = Math.max(40, Math.min(600, j.x));
      j.y = Math.max(40, Math.min(320, j.y));
      j.pas += 0.18;
    }
  });

  const ordonnesB = [...equipeB].filter(j => j.role !== 'GK').sort((a, b) =>
    Math.hypot(ballon.x - a.x, ballon.y - a.y) - Math.hypot(ballon.x - b.x, ballon.y - b.y)
  );
  const presseursB = ordonnesB.slice(0, 2);

  equipeB.forEach(j => {
    if (j.role === 'GK') {
      j.x = 588;
      j.y += (Math.max(142, Math.min(218, ballon.y)) - j.y) * 0.12;
    } else if (presseursB.includes(j) && ballon.porteur !== j) {
      const dist = Math.hypot(ballon.x - j.x, ballon.y - j.y) || 1;
      j.x += ((ballon.x - j.x) / dist) * 2.15;
      j.y += ((ballon.y - j.y) / dist) * 2.15;
      j.pas += 0.32;
    } else if (ballon.porteur !== j) {
      const cibleX = j.baseX + (ballon.x - 320) * 0.3;
      const cibleY = j.baseY + (ballon.y - 180) * 0.25;
      j.x += (cibleX - j.x) * 0.04;
      j.y += (cibleY - j.y) * 0.04;
      j.pas += 0.16;
    }
    j.x = Math.max(40, Math.min(600, j.x));
    j.y = Math.max(40, Math.min(320, j.y));
  });

  if (ballon.porteur) {
    const dir = equipeA.includes(ballon.porteur) ? 1 : -1;
    ballon.x = ballon.porteur.x + dir * 12;
    ballon.y = ballon.porteur.y + 8;

    if (equipeB.includes(ballon.porteur)) {
      ballon.porteur.x -= 2.3;
      ballon.porteur.y += Math.sin(Date.now() / 220) * 1.6;
      ballon.porteur.pas += 0.38;
      if (ballon.porteur.x < 145 && Math.random() < 0.045) {
        const angle = Math.atan2(180 - ballon.y, 48 - ballon.x);
        ballon.porteur = null;
        ballon.vx = Math.cos(angle) * 8.5;
        ballon.vy = Math.sin(angle) * 8.5;
        jouerSonStade('frappe');
      }
    }
  } else {
    ballon.x += ballon.vx;
    ballon.y += ballon.vy;
    ballon.vx *= 0.96;
    ballon.vy *= 0.96;

    if (ballon.y < 36 || ballon.y > 324) {
      ballon.vy *= -0.8;
      ballon.y = Math.max(36, Math.min(324, ballon.y));
    }

    if (ballon.x > 602 && ballon.y > 135 && ballon.y < 225) {
      scoreA++;
      signalerBut("⚽ BUUUUT POUR MON CLUB !");
      return;
    }
    if (ballon.x < 38 && ballon.y > 135 && ballon.y < 225) {
      scoreB++;
      signalerBut("⚽ BUT DE L'ADVERSAIRE !");
      return;
    }
    if (ballon.x < 36 || ballon.x > 604) {
      ballon.vx *= -0.7;
      ballon.x = Math.max(36, Math.min(604, ballon.x));
    }

    [...equipeA, ...equipeB].forEach(j => {
      if (Math.hypot(ballon.x - j.x, ballon.y - j.y) < 15) {
        ballon.porteur = j;
        ballon.vx = 0;
        ballon.vy = 0;
        if (equipeA.includes(j) && j.role !== 'GK') {
          equipeA.forEach(p => p.actif = false);
          j.actif = true;
        }
      }
    });
  }
}

function actionTacle() {
  if (!matchEnCours) return;
  const joueur = equipeA.find(j => j.actif) || equipeA[9];
  if (!joueur) return;
  const dist = Math.hypot(ballon.x - joueur.x, ballon.y - joueur.y) || 1;
  joueur.x = Math.max(38, Math.min(602, joueur.x + ((ballon.x - joueur.x) / dist) * 22));
  joueur.y = Math.max(38, Math.min(322, joueur.y + ((ballon.y - joueur.y) / dist) * 22));
  if (Math.hypot(ballon.x - joueur.x, ballon.y - joueur.y) < 28) {
    ballon.porteur = joueur;
    ballon.vx = 0;
    ballon.vy = 0;
    jouerSonStade('frappe');
    const comm = document.getElementById('commentaire');
    if (comm) comm.textContent = "🛡️ Tacle glissé propre ! Ballon récupéré !";
  }
}

function actionPasse() {
  if (!matchEnCours) return;
  const joueur = equipeA.find(j => j.actif) || equipeA[9];
  if (ballon.porteur !== joueur) { actionTacle(); return; }
  let cible = null;
  let minDist = 9999;
  equipeA.forEach(j => {
    if (j === joueur || j.role === 'GK') return;
    const d = Math.hypot(j.x - joueur.x, j.y - joueur.y);
    if (d < minDist) { minDist = d; cible = j; }
  });
  if (cible) {
    const angle = Math.atan2(cible.y - ballon.y, cible.x - ballon.x);
    ballon.porteur = null;
    ballon.vx = Math.cos(angle) * 7.8;
    ballon.vy = Math.sin(angle) * 7.8;
    equipeA.forEach(p => p.actif = false);
    cible.actif = true;
    jouerSonStade('frappe');
    const comm = document.getElementById('commentaire');
    if (comm) comm.textContent = "👟 Passe précise vers le coéquipier !";
  }
}

function actionTir() {
  if (!matchEnCours) return;
  const joueur = equipeA.find(j => j.actif) || equipeA[9];
  if (ballon.porteur !== joueur) { actionTacle(); return; }
  const cibleY = 180 + (Math.random() - 0.5) * 55;
  const angle = Math.atan2(cibleY - ballon.y, 608 - ballon.x);
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 10.5;
  ballon.vy = Math.sin(angle) * 10.5;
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
// FIN DE MATCH AUTOMATIQUE, RÉPARTITION PI (75/15/10) & PLEIN ÉCRAN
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
    alert(`⚖️ Match nul (${scoreA}-${scoreB}) ! Séance de tirs au but remportée ${tabA}-${tabB} par ${monNom} !`);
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
        `${monNom} bat ${advNom} (${scoreA}-${scoreB}) en Coupe du Monde (${clePays}) et passe au tour suivant !`,
        `🌍 Qualifié Mondial (${clePays})`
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
      `DUEL LIBRE : ${gagnant} bat ${perdant} (${scoreA}-${scoreB}) ! Contrat Pi : ${partGagnant} Pi (75%) au gagnant, ${partPerdant} Pi (15%) au perdant.`,
      estVictoireJoueur ? "⚔️ Vainqueur Duel Pi" : null,
      estVictoireJoueur ? "Trophée Duel Libre Pi" : null
    );

    alert(
      `🏁 FIN DU DUEL (${scoreA} - ${scoreB})\n` +
      `🏆 Vainqueur : ${gagnant}\n` +
      `💰 Répartition automatique du contrat Pi :\n` +
      `• Gagnant (75%) : +${partGagnant} Pi\n` +
      `• Perdant (15%) : +${partPerdant} Pi\n` +
      `• Frais plateforme (10%) : ${fraisApp} Pi`
    );
    return;
  }

  if (estVictoireJoueur) {
    proclamerVictoire(
      `AMICAL : ${monNom} remporte le match contre ${advNom} (${scoreA}-${scoreB}) !`,
      "⚽ Vainqueur Amical"
    );
  }
  alert(`🏁 Fin du match (${scoreA} - ${scoreB}) ! Vainqueur : ${gagnant}.`);
      }

// =========================================================
// 5. RENDU 2D : JOUEURS ANIMÉS & BALLON HAUTE VISIBILITÉ
// =========================================================
function dessinerJoueurHumain(ctx, j, couleurMaillot, couleurShort, estActif, aLeBallon, estMonEquipe) {
  const x = j.x;
  const y = j.y;
  const t = (j.pas || 0) + Date.now() * 0.008;
  const jambeG = Math.sin(t) * 5;
  const jambeD = Math.sin(t + Math.PI) * 5;
  const rebond = Math.abs(Math.cos(t)) * 1.8;

  if (estActif) {
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 16, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VOUS', x, y - 30);
  } else if (estMonEquipe) {
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
    ctx.lineWidth = 1.5;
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

  ctx.strokeStyle = j.peau || '#8d5524';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 1 - rebond);
  ctx.lineTo(x - 4 + jambeG * 0.6, y + 11);
  ctx.moveTo(x + 4, y + 1 - rebond);
  ctx.lineTo(x + 4 + jambeD * 0.6, y + 11);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 6 + jambeG * 0.6, y + 10, 4, 3);
  ctx.fillRect(x + 2 + jambeD * 0.6, y + 10, 4, 3);

  ctx.fillStyle = couleurShort;
  ctx.fillRect(x - 7, y - 3 - rebond, 14, 6);

  ctx.fillStyle = j.role === 'GK' ? '#10b981' : couleurMaillot;
  ctx.fillRect(x - 8, y - 15 - rebond, 16, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 8, y - 15 - rebond, 16, 12);

  if (j.num) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(j.num, x, y - 6 - rebond);
  }

  ctx.strokeStyle = j.peau || '#8d5524';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 13 - rebond);
  ctx.lineTo(x - 12 - jambeG * 0.5, y - 4 - rebond);
  ctx.moveTo(x + 8, y - 13 - rebond);
  ctx.lineTo(x + 12 - jambeD * 0.5, y - 4 - rebond);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y - 20 - rebond, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = j.peau || '#8d5524';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - 21.5 - rebond, 5.2, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
}

function dessinerStadeUltraRealiste(stadeVide = false) {
  const canvas = document.getElementById('stade');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.save();
  if (!stadeVide && cameraZoom > 1.01) {
    const halfW = (w / 2) / cameraZoom;
    const halfH = (h / 2) / cameraZoom;
    const fx = Math.max(halfW, Math.min(w - halfW, cameraFocus.x));
    const fy = Math.max(halfH, Math.min(h - halfH, cameraFocus.y));

    ctx.translate(w / 2, h / 2);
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
      ctx.fillStyle = couleursFoule[(sx / 11) % couleursFoule.length];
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

  const px = 30, py = 32, pw = w - 60, ph = h - 64;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
    ctx.fillRect(px + i * (pw / 14), py, pw / 14, ph);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 4, py + 4, pw - 8, ph - 8);
  ctx.beginPath();
  ctx.moveTo(w / 2, py + 4);
  ctx.lineTo(w / 2, py + ph - 4);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeRect(px + 4, h / 2 - 75, 78, 150);
  ctx.strokeRect(px + pw - 82, h / 2 - 75, 78, 150);

  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(px - 6, h / 2 - 45, 10, 90);
  ctx.fillRect(px + pw - 4, h / 2 - 45, 10, 90);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(px - 6, h / 2 - 45, 10, 90);
  ctx.strokeRect(px + pw - 4, h / 2 - 45, 10, 90);

  if (!stadeVide) {
    dessinerJoueurHumain(ctx, { x: w / 2, y: 120, pas: 0, peau: '#e0ac69' }, '#111827', '#111827', false, false, false);
    dessinerJoueurHumain(ctx, { x: Math.min(w / 2, ballon.x), y: 26, pas: 0, peau: '#e0ac69' }, '#facc15', '#111827', false, false, false);
    dessinerJoueurHumain(ctx, { x: Math.max(w / 2, ballon.x), y: h - 22, pas: 0, peau: '#e0ac69' }, '#facc15', '#111827', false, false, false);

    equipeA.forEach(j => dessinerJoueurHumain(ctx, j, tenueA.principal, tenueA.secondaire, j.actif, ballon.porteur === j, true));
    equipeB.forEach(j => dessinerJoueurHumain(ctx, j, tenueB.principal, tenueB.secondaire, false, ballon.porteur === j, false));

    // Ballon haute visibilité dessiné AU-DESSUS des joueurs
    ctx.beginPath();
    ctx.arc(ballon.x, ballon.y + 3, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ballon.x, ballon.y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ballon.x, ballon.y, 2.5, 0, Math.PI * 2);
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
    const mw = 110, mh = 62;
    const mx = (w - mw) / 2, my = h - mh - 6;
    ctx.fillStyle = 'rgba(2,6,23,0.78)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx, my, mw, mh);

    equipeA.forEach(j => {
      ctx.fillStyle = tenueA.principal;
      ctx.fillRect(mx + (j.x / w) * mw - 1.5, my + (j.y / h) * mh - 1.5, 3, 3);
    });
    equipeB.forEach(j => {
      ctx.fillStyle = tenueB.principal;
      ctx.fillRect(mx + (j.x / w) * mw - 1.5, my + (j.y / h) * mh - 1.5, 3, 3);
    });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx + (ballon.x / w) * mw - 1.5, my + (ballon.y / h) * mh - 1.5, 3, 3);
  }
}

// =========================================================
// 6. JOYSTICK TACTILE & PLEIN ÉCRAN HORIZONTAL AUTOMATIQUE
// =========================================================
let modePleinEcranActif = false;

function initJoystick() {
  const zone = document.getElementById('joy-zone');
  const knob = document.getElementById('joy-knob');
  if (!zone || !knob) return;

  const resetJoy = () => {
    knob.style.transform = `translate(0px, 0px)`;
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

    // Si l'écran a été pivoté automatiquement de 90° en mode portrait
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
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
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
    // Pivotage automatique 90° pour afficher tout le stade horizontalement même si le téléphone est vertical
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
  tenueA = { principal: c1, secondaire: c2 };
  tenueB = { principal: c3, secondaire: c4 };
  localStorage.setItem('pfc_tenueA', JSON.stringify(tenueA));
  localStorage.
    // =========================================================
// 7. COUPE DU MONDE (8 ÉQUIPES/PAYS, 48H/24H), VESTIAIRE, RECRUTEMENT & RÉPARTITION PI
// =========================================================
const DUREE_48H = 48 * 3600 * 1000;
const DUREE_24H = 24 * 3600 * 1000;

let palmares = JSON.parse(localStorage.getItem('pfc_palmares')) || {
  badges: ["🏅 Pionnier Fondateur"],
  trophees: [],
  proclamations: ["📢 Bienvenue dans Pi Football Clash ! Les inscriptions Coupe du Monde (1 Pi) sont ouvertes."]
};

let etatMondial = JSON.parse(localStorage.getItem('pfc_etat_mondial')) || {};

function formaterDateHeure(timestamp) {
  const d = new Date(timestamp);
  const jour = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${jour} à ${heure}`;
}

function proclamerVictoire(texteProclamation, badgeGagne = null, tropheeGagne = null) {
  palmares.proclamations.unshift(`🏆 ${texteProclamation} (${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})`);
  if (palmares.proclamations.length > 10) palmares.proclamations.pop();

  if (badgeGagne && !palmares.badges.includes(badgeGagne)) {
    palmares.badges.push(badgeGagne);
  }
  if (tropheeGagne) {
    palmares.trophees.push(`${tropheeGagne} • ${new Date().toLocaleDateString('fr-FR')}`);
  }
  localStorage.setItem('pfc_palmares', JSON.stringify(palmares));
  majAffichagePalmaresEtBanniere();
}

function majAffichagePalmaresEtBanniere() {
  const banniere = document.getElementById('proclamation-banner') || document.getElementById('alarm-banner');
  if (banniere && palmares.proclamations.length > 0) {
    banniere.textContent = palmares.proclamations[0];
    banniere.classList.remove('hidden');
  }
  const boxBadges = document.getElementById('liste-badges');
  if (boxBadges) {
    boxBadges.innerHTML = palmares.badges.map(b => `<span style="background:#1e293b;border:1px solid #fbbf24;padding:4px 8px;border-radius:12px;font-size:11px;margin:2px;display:inline-block">${b}</span>`).join('');
  }
  const boxTrophees = document.getElementById('liste-trophees');
  if (boxTrophees) {
    boxTrophees.innerHTML = palmares.trophees.length === 0
      ? `<p style="font-size:12px;color:#94a3b8">Aucun trophée remporté pour le moment.</p>`
      : palmares.trophees.map(t => `<div class="card" style="padding:8px;margin-bottom:6px;border-left:3px solid #fbbf24;font-size:12px">🏆 <strong>${t}</strong></div>`).join('');
  }
}

// =========================================================
// GESTION AUTOMATIQUE DES SALLES PAYS (8 MAX, 48H, TIRAGE 2x2 À 18H)
// =========================================================
function initialiserSallePays(pays) {
  if (!etatMondial[pays]) {
    const base = sallesPays[pays] || { drapeau: "🌍", equipes: [] };
    etatMondial[pays] = {
      drapeau: base.drapeau,
      equipes: [...base.equipes],
      creeLe: Date.now(),
      fermee: false,
      tourActuel: "Quarts de Finale (National)",
      couples: [],
      dateProchainMatch: null,
      championNational: null,
      supporters: [],
      cagnottePays: base.equipes.length * 1.0,
      chatVestiaire: [
        { auteur: "Système FIFA-Pi", texte: `Bienvenue dans le vestiaire national (${pays}). Max 8 équipes, fermeture auto à 8 inscrits ou après 48h.` }
      ]
    };
  }
  verifierClotureEtTiragePays(pays);
  return etatMondial[pays];
}

function verifierClotureEtTiragePays(pays) {
  const salle = etatMondial[pays];
  if (!salle) return;

  const delai48hDepasse = (Date.now() - salle.creeLe) >= DUREE_48H;
  if (!salle.fermee && (salle.equipes.length >= 8 || delai48hDepasse)) {
    salle.fermee = true;
    genererCouplesEtHoraire18h(pays);
  }
  localStorage.setItem('pfc_etat_mondial', JSON.stringify(etatMondial));
}

function genererCouplesEtHoraire18h(pays) {
  const salle = etatMondial[pays];
  if (!salle || salle.equipes.length < 2) return;

  // Programmation automatique le lendemain (24h après sortie de la liste) à 18h00
  const demain18h = new Date(Date.now() + DUREE_24H);
  demain18h.setHours(18, 0, 0, 0);
  salle.dateProchainMatch = demain18h.getTime();

  const listeMelangee = [...salle.equipes].sort(() => Math.random() - 0.5);
  const couples = [];
  for (let i = 0; i < listeMelangee.length; i += 2) {
    if (listeMelangee[i + 1]) {
      couples.push({
        equipe1: listeMelangee[i],
        equipe2: listeMelangee[i + 1],
        heureMatch: formaterDateHeure(salle.dateProchainMatch),
        gagnant: null
      });
    } else {
      couples.push({
        equipe1: listeMelangee[i],
        equipe2: "Qualifié d'office (Bye)",
        heureMatch: formaterDateHeure(salle.dateProchainMatch),
        gagnant: listeMelangee[i]
      });
    }
  }
  salle.couples = couples;
  salle.chatVestiaire.push({
    auteur: "Arbitre Officiel",
    texte: `📋 Liste des couples générée (${salle.tourActuel}) ! Coup d'envoi programmé le ${formaterDateHeure(salle.dateProchainMatch)}.`
  });
}

function enregistrerResultatTourPays(pays, indexCouple, nomGagnant, nomPerdant) {
  const salle = etatMondial[pays];
  if (!salle || !salle.couples[indexCouple]) return;

  salle.couples[indexCouple].gagnant = nomGagnant;
  if (nomPerdant && !salle.supporters.includes(nomPerdant)) {
    salle.supporters.push(nomPerdant);
    salle.chatVestiaire.push({
      auteur: "Système Supporter",
      texte: `📣 ${nomPerdant} devient Supporter officiel de ${pays} et recevra un bonus si le champion gagne la Coupe du Monde !`
    });
  }

  const tousJoues = salle.couples.every(c => c.gagnant !== null);
  if (tousJoues) {
    const qualifies = salle.couples.map(c => c.gagnant);
    if (qualifies.length === 1) {
      // Champion National désigné -> Lancement Coupe du Monde 48h après !
      salle.championNational = qualifies[0];
      const lancementMondial = new Date(Date.now() + DUREE_48H);
      lancementMondial.setHours(18, 0, 0, 0);
      const gainNational = (salle.cagnottePays * 0.10).toFixed(2);

      proclamerVictoire(
        `${salle.championNational} est CHAMPION NATIONAL (${pays}) ! Gain : ${gainNational} Pi (10%). Phase Mondiale lancée le ${formaterDateHeure(lancementMondial.getTime())} !`,
        `🎖️ Champion National ${pays}`,
        `Trophée National ${pays}`
      );
      salle.chatVestiaire.push({
        auteur: "FIFA-Pi Mondial",
        texte: `🌍 ${salle.championNational} représentera ${pays} à la Coupe du Monde le ${formaterDateHeure(lancementMondial.getTime())} !`
      });
    } else {
      // Tour suivant le lendemain à 18h
      salle.equipes = qualifies;
      salle.tourActuel = qualifies.length === 4 ? "Demi-Finales (National)" : "Finale Nationale";
      genererCouplesEtHoraire18h(pays);
    }
  }
  localStorage.setItem('pfc_etat_mondial', JSON.stringify(etatMondial));
  changerSallePays();
}

function changerSallePays() {
  const sel = document.getElementById('select-pays-mondial') || document.getElementById('select-pays');
  const box = document.getElementById('liste-equipes-pays');
  if (!sel || !box) return;

  const pays = sel.value || "Togo";
  const salle = initialiserSallePays(pays);
  const statutSalle = salle.fermee ? "🔒 SALLE FERMÉE (Tirage effectué)" : `🟢 OUVERTE (${salle.equipes.length}/8 équipes • 48h max)`;

  let html = `
    <div style="margin-bottom:8px;padding:8px;background:rgba(15,23,42,0.85);border-radius:8px;border:1px solid #334155">
      <div style="font-weight:800;font-size:13px;color:#fbbf24">${salle.drapeau} Salle ${pays} — ${statutSalle}</div>
      <div style="font-size:11px;color:#cbd5e1;margin-top:4px">Équipes : ${salle.equipes.join(' • ')}</div>
      <div style="font-size:11px;color:#34d399;margin-top:3px">💰 Cagnotte Salle : ${salle.cagnottePays.toFixed(2)} Pi (10% Final National • 80% Champion Mondial • 10% Frais)</div>
    </div>
  `;

  if (salle.couples.length > 0) {
    html += `<div style="font-weight:800;font-size:12px;color:#38bdf8;margin:6px 0">⚔️ ${salle.tourActuel} :</div>`;
    html += salle.couples.map((c, idx) => `
      <div class="card" style="padding:8px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-size:12px;font-weight:800">${c.equipe1} <span style="color:#fbbf24">VS</span> ${c.equipe2}</div>
          <div style="font-size:10px;color:#94a3b8">📅 ${c.heureMatch}</div>
        </div>
        ${c.gagnant
          ? `<span style="color:#10b981;font-size:11px;font-weight:800">✅ ${c.gagnant}</span>`
          : `<button type="button" class="btn-pi" onclick="jouerMatchCoupeDuMonde('${pays}', ${idx})">Jouer</button>`}
      </div>
    `).join('');
  }

  if (salle.supporters.length > 0) {
    html += `<div style="font-size:11px;color:#fbbf24;margin-top:6px">📣 Supporters officiels (Bonus Mondial) : ${salle.supporters.join(', ')}</div>`;
  }

  box.innerHTML = html;
  afficherChatVestiairePays(pays);
}

function jouerMatchCoupeDuMonde(pays, indexCouple) {
  const salle = etatMondial[pays];
  const couple = salle?.couples[indexCouple];
  if (!couple) return;
  preparerAvantMatch(couple.equipe2, `MONDIAL • ${pays.toUpperCase()}`);
}

function participerCoupeDuMonde() {
  const sel = document.getElementById('select-pays-mondial') || document.getElementById('select-pays');
  const pays = sel?.value || "Togo";
  tournoiSelectionne = `Coupe du Monde (${pays})`;
  ouvrirInscriptionTournoi(tournoiSelectionne);
}

function rejoindreCoupeExpress() {
  ouvrirInscriptionTournoi('Coupe 8 Express');
}

function ouvrirInscriptionTournoi(nomTournoi) {
  tournoiSelectionne = nomTournoi;
  const modal = document.getElementById('modal-inscription');
  const titre = document.getElementById('modal-tournoi-titre');
  const inCap = document.getElementById('in-capitaine-tournoi');
  if (titre) titre.textContent = "🏆 Inscription : " + nomTournoi;
  if (inCap && piUser) inCap.value = "@" + piUser.username;
  if (modal) modal.classList.remove('hidden');
}

function fermerInscriptionTournoi() {
  document.getElementById('modal-inscription')?.classList.add('hidden');
}

function fermerModalInscription() {
  fermerInscriptionTournoi();
}

function validerInscriptionTournoi() {
  const club = document.getElementById('in-club-tournoi')?.value.trim();
  const cap = document.getElementById('in-capitaine-tournoi')?.value.trim();
  if (!club) { alert("Veuillez entrer le nom officiel de votre club."); return; }

  const estMondial = tournoiSelectionne.includes("Coupe du Monde");
  const montantMise = estMondial ? 1.0 : 0.50;

  executerPaiementPi(montantMise, `Contrat Smart Pi : ${tournoiSelectionne} (${club})`, async () => {
    if (estMondial) {
      const sel = document.getElementById('select-pays-mondial') || document.getElementById('select-pays');
      const pays = sel?.value || "Togo";
      const salle = initialiserSallePays(pays);

      if (salle.fermee || salle.equipes.length >= 8) {
        alert(`⚠️ La salle ${pays} est déjà complète (8/8 équipes) ou fermée.`);
        return;
      }
      salle.equipes.push(club);
      salle.cagnottePays += montantMise;
      salle.chatVestiaire.push({
        auteur: "Système",
        texte: `✅ ${club} (${cap || 'Pionnier'}) a rejoint la salle ${pays} (${salle.equipes.length}/8) !`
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
    alert(`✅ Contrat Pi validé (${montantMise} Pi bloqués) ! Club "${club}" inscrit à : ${tournoiSelectionne}.`);
  });
}

// =========================================================
// CHAT VESTIAIRE PAYS & CHAT PRIVÉ DUEL
// =========================================================
function afficherChatVestiairePays(pays) {
  const chatBox = document.getElementById('chat-vestiaire-messages');
  if (!chatBox) return;
  const salle = initialiserSallePays(pays);
  chatBox.innerHTML = salle.chatVestiaire.map(m =>
    `<div class="chat-msg"><strong style="color:#38bdf8">${m.auteur} :</strong> ${m.texte}</div>`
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

// =========================================================
// RECRUTEMENT JOUEURS (ÉLITE 0.05 / STAR 0.06 / LÉGENDE 0.07) & PACK 0.25 PI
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

  executerPaiementPi(cfg.prix, `Recrutement ${cfg.titre}`, () => {
    clubEndurance = Math.min(90, clubEndurance + cfg.gainEndurance);
    clubRang = cfg.titre;
    localStorage.setItem('pfc_endurance', clubEndurance);
    localStorage.setItem('pfc_rang', clubRang);
    majInterfaceClub();
    proclamerVictoire(`Un club vient de recruter un joueur rang ${cfg.titre} (${clubEndurance}/100) !`, `⚡ Recrue ${cfg.titre}`);
    alert(`✅ Recrutement ${cfg.titre} réussi ! Endurance équipe : ${clubEndurance}/100.`);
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
    alert(`💪 Pack d'entraînement (0.25 Pi) activé ! Endurance : ${clubEndurance}/100 (${clubRang}).`);
  });
}

function entrainerClub() {
  acheterPackEntrainement();
}

function majInterfaceClub() {
  const elEnd = document.getElementById('club-endurance');
  const elRang = document.getElementById('club-rang');
  if (elEnd) elEnd.textContent = `${clubEndurance}/100`;
  if (elRang) elRang.textContent = clubRang;
}

// =========================================================
// TENUES & MAILLOTS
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
