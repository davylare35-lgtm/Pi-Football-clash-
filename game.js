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
    if (confirm(`Mode Test / Invité.\nConfirmer le blocage de ${montant} Pi pour : ${memo} ?`)) onSuccess();
    return;
  }
  window.Pi.createPayment({
    amount: parseFloat(montant),
    memo: memo,
    metadata: { app: "PiFootballClash" }
  }, {
    onReadyForServerApproval: () => {},
    onReadyForServerCompletion: () => onSuccess(),
    onCancel: () => alert("Transaction annulée."),
    onError: () => alert("Erreur lors de la transaction Pi.")
  });
}

// =========================================================
// 3. DUELS LIBRES, VÉRIFICATION HEURE PROGRAMMÉE & CHAT
// =========================================================
function creerDefi() {
  const inEquipe = document.getElementById('in-equipe');
  const club = inEquipe ? inEquipe.value.trim() : "";
  const date = document.getElementById('in-date')?.value || "";
  const heure = document.getElementById('in-heure')?.value || "Immédiat";
  const mise = parseFloat(document.getElementById('in-mise')?.value || 0);

  if (!club) { alert("Veuillez saisir le nom de votre club."); return; }

  executerPaiementPi(mise, `Invitation Duel Libre (${club})`, async () => {
    const nouveau = {
      club: club,
      adversaire: "",
      statut: "ouverte",
      date: date,
      heure: heure,
      mise: mise,
      creeLe: Date.now()
    };

    if (window.db && window.firestoreTools) {
      try {
        const { collection, addDoc } = window.firestoreTools;
        await addDoc(collection(window.db, "defis"), nouveau);
      } catch (e) {
        nouveau.id = "local_" + Date.now();
        defis.unshift(nouveau);
        sauvegarderDefis();
        afficherDefis();
      }
    } else {
      nouveau.id = "local_" + Date.now();
      defis.unshift(nouveau);
      sauvegarderDefis();
      afficherDefis();
    }

    if (inEquipe) inEquipe.value = "";
    alert("✅ Invitation publiée en direct ! Elle restera active pendant 72 heures.");
  });
}

function verifierHeureMatchAutorisee(dateStr, heureStr) {
  if (!heureStr || heureStr === "Immédiat") return true;
  const maintenant = new Date();
  const dateCibleStr = dateStr || maintenant.toISOString().split('T')[0];
  const cible = new Date(`${dateCibleStr}T${heureStr}:00`);
  if (isNaN(cible.getTime())) return true;
  return maintenant >= cible;
}

function verifierExpirations72h() {
  const maintenant = Date.now();
  const actifs = [];
  let modifie = false;
  defis.forEach(d => {
    if (d.statut !== "recue" && maintenant - (d.creeLe || maintenant) >= DUREE_72H) {
      if (!defisExpires.some(exp => exp.id === d.id)) defisExpires.unshift(d);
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
  const idx = defisExpires.findIndex(d => String(d.id) === String(id));
  if (idx === -1) return;
  const defi = defisExpires.splice(idx, 1)[0];
  defi.creeLe = Date.now();
  defi.statut = "ouverte";
  defis.unshift(defi);
  sauvegarderDefis();
  afficherDefis();
  afficherExpires();
}

function sauvegarderDefis() {
  localStorage.setItem('pfc_defis', JSON.stringify(defis));
  localStorage.setItem('pfc_expires', JSON.stringify(defisExpires));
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
        : `<span style="background:#f59e0b;color:#000;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">Mise 0.25 Pi (Gain 80%)</span>`);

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

  // 7. MINI-CARTE RADAR EN BAS AU CENTRE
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

// =========================================================
// 6. JOYSTICK TACTILE & PLEIN ÉCRAN PAYSAGE OBLIGATOIRE
// =========================================================
function verifierOrientationPaysage() {
  const overlay = document.getElementById('rotate-overlay');
  const container = document.getElementById('game-container');
  if (!overlay || !container) return;

  const estPleinEcran = container.classList.contains('fullscreen-mode');
  const estPortrait = window.innerHeight > window.innerWidth;

  if (estPleinEcran && estPortrait) {
    overlay.style.display = 'flex';
    overlay.classList.remove('hidden');
  } else {
    overlay.style.display = 'none';
    overlay.classList.add('hidden');
  }
}

window.addEventListener('resize', verifierOrientationPaysage);
window.addEventListener('orientationchange', verifierOrientationPaysage);

function initJoystick() {
  const zone = document.getElementById('joy-zone');
  const knob = document.getElementById('joy-knob');
  if (!zone || !knob) return;

  const resetJoy = () => {
    knob.style.transform = `translate(0px, 0px)`;
    joyInput = { dx: 0, dy: 0, actif: false };
  };

  const gererMouvement = (clientX, clientY) => {
    if (gameState !== 'playing') return;
    const rect = zone.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let dx = clientX - centerX;
    let dy = clientY - centerY;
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

function togglePleinEcran() {
  const container = document.getElementById('game-container');
  const btnExit = document.getElementById('btn-exit-fs');
  const comm = document.getElementById('commentaire');
  const controls = document.getElementById('controls-bar');
  const canvas = document.getElementById('stade');
  if (!container) return;

  const estPleinEcran = container.classList.toggle('fullscreen-mode');
  if (estPleinEcran) {
    if (container.requestFullscreen) container.requestFullscreen().catch(() => {});
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});

    container.style.position = 'fixed';
    container.style.inset = '0';
    container.style.width = '100vw';
    container.style.height = '100vh';
    container.style.zIndex = '99999';
    container.style.background = '#020617';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.justifyContent = 'space-between';

    if (canvas) {
      canvas.style.width = '100vw';
      canvas.style.height = 'calc(100vh - 34px)';
      canvas.style.maxHeight = 'none';
      canvas.style.objectFit = 'contain';
    }
    if (comm) comm.style.display = 'none';
    function mettreAJourPhysique() {
  pubOffset = (pubOffset + 1.2) % 640;

  // 1. SORTIE DU TUNNEL EN LIGNE
  if (gameState === 'walkout') {
    cineTimer--;
    equipeA.forEach((j, i) => {
      j.x += ((190 + i * 11) - j.x) * 0.08;
      j.y += (165 - j.y) * 0.08;
      j.pas += 0.3;
    });
    equipeB.forEach((j, i) => {
      j.x += ((190 + i * 11) - j.x) * 0.08;
      j.y += (195 - j.y) * 0.08;
      j.pas += 0.3;
    });
    if (cineTimer <= 0) {
      gameState = 'handshake';
      cineTimer = 60;
      const comm = document.getElementById('commentaire');
      if (comm) comm.textContent = "🤝 Alignement et poignée de mains officielle...";
    }
    return;
  }

  // 2. POIGNÉE DE MAINS & PLACEMENT SUR LE TERRAIN
  if (gameState === 'handshake') {
    cineTimer--;
    equipeA.forEach(j => {
      j.x += (j.baseX - j.x) * 0.1;
      j.y += (j.baseY - j.y) * 0.1;
      j.pas += 0.25;
    });
    equipeB.forEach(j => {
      j.x += (j.baseX - j.x) * 0.1;
      j.y += (j.baseY - j.y) * 0.1;
      j.pas += 0.25;
    });
    if (cineTimer <= 0) {
      gameState = 'playing';
      jouerSonStade('sifflet');
      demarrerChronoMatch();
      const comm = document.getElementById('commentaire');
      if (comm) comm.textContent = "⚽ Coup d'envoi sifflé ! Guidez votre joueur avec le joystick !";
    }
    return;
  }

  // 3. JEU EN COURS : FLUIDITÉ, LIMITES DU TERRAIN & LUTTE POUR LE BALLON
  const vitesseJoueur = 3.2 * (clubEndurance / 70);
  let joueurActif = equipeA.find(j => j.actif) || equipeA[9];

  // Sélection automatique du coéquipier le plus proche si le ballon est libre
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

  // Déplacement fluide avec joystick + blocage strict aux lignes du terrain (38..602, 38..322)
  if (joyInput.actif && joueurActif) {
    joueurActif.x = Math.max(38, Math.min(602, joueurActif.x + joyInput.dx * vitesseJoueur));
    joueurActif.y = Math.max(38, Math.min(322, joueurActif.y + joyInput.dy * vitesseJoueur));
    joueurActif.pas += 0.42;
  }

  // Mouvement intelligent des coéquipiers A (restent strictement dans le terrain)
  equipeA.forEach(j => {
    if (j.actif) return;
    if (j.role === 'GK') {
      j.x = 52;
      j.y += (Math.max(142, Math.min(218, ballon.y)) - j.y) * 0.12;
    } else {
      const distBallon = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      let cibleX = j.baseX + (ballon.x - 320) * 0.35;
      let cibleY = j.baseY + (ballon.y - 180) * 0.25;

      // Si l'adversaire a le ballon et passe à proximité, le coéquipier presse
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

  // Adversaires B : Les 2 joueurs les plus proches poursuivent et luttent pour le ballon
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

  // Gestion du ballon aux pieds ou en course
  if (ballon.porteur) {
    const dir = equipeA.includes(ballon.porteur) ? 1 : -1;
    ballon.x = ballon.porteur.x + dir * 12;
    ballon.y = ballon.porteur.y + 8;

    // L'IA dribble, esquive et tire vers le but gauche
    if (equipeB.includes(ballon.porteur)) {
      ballon.porteur.x = Math.max(45, ballon.porteur.x - 2.2);
      ballon.porteur.y += (180 - ballon.porteur.y) * 0.03;
      ballon.porteur.pas += 0.35;

      if (ballon.porteur.x < 165 || Math.random() < 0.018) {
        ballon.vx = -10.5;
        ballon.vy = ((150 + Math.random() * 60) - ballon.y) * 0.06;
        ballon.porteur = null;
        jouerSonStade('frappe');
      }
    }
  } else {
    ballon.x += ballon.vx;
    ballon.y += ballon.vy;
    ballon.vx *= 0.96;
    ballon.vy *= 0.96;

    if (ballon.y < 36 || ballon.y > 324) ballon.vy *= -0.8;

    // Buts à droite (Équipe A) et à gauche (Équipe B)
    if (ballon.x >= 604 && ballon.y > 135 && ballon.y < 225) {
      scoreA++;
      signalerBut("⚽ BUUUUT POUR VOTRE CLUB !");
      return;
    }
    if (ballon.x <= 36 && ballon.y > 135 && ballon.y < 225) {
      scoreB++;
      signalerBut("⚽ But de l'adversaire !");
      return;
    }
    if (ballon.x < 36 || ballon.x > 604) ballon.vx *= -0.8;
  }

  // Duel physique et lutte au contact pour arracher le ballon
  [...equipeA, ...equipeB].forEach(j => {
    if (j === ballon.porteur) return;
    if (Math.hypot(ballon.x - j.x, ballon.y - j.y) < 16) {
      if (!ballon.porteur || Math.random() < 0.18) {
        ballon.porteur = j;
        ballon.vx = 0;
        ballon.vy = 0;
        jouerSonStade('frappe');
        if (equipeA.includes(j)) {
          equipeA.forEach(p => p.actif = false);
          j.actif = true;
        }
      }
    }
  });

  // Caméra verrouillée aux limites strictes du terrain
  const procheBut = ballon.x > 460 || ballon.x < 180;
  const cibleZoom = procheBut ? 1.18 : 1.0;
  cameraZoom += (cibleZoom - cameraZoom) * 0.08;

  const cibleX = (ballon.x + joueurActif.x) / 2;
  const cibleY = (ballon.y + joueurActif.y) / 2;
  cameraFocus.x += (cibleX - cameraFocus.x) * 0.12;
  cameraFocus.y += (cibleY - cameraFocus.y) * 0.12;

  const halfW = (640 / 2) / cameraZoom;
  const halfH = (360 / 2) / cameraZoom;
  cameraFocus.x = Math.max(halfW, Math.min(640 - halfW, cameraFocus.x));
  cameraFocus.y = Math.max(halfH, Math.min(360 - halfH, cameraFocus.y));
}

function actionPasse() {
  if (!matchEnCours) return;
  gameState = 'playing';
  const porteur = equipeA.find(j => j.actif) || equipeA[9];
  if (ballon.porteur !== porteur) {
    // Si le joueur n'a pas le ballon, il appelle la balle / change de joueur actif
    let proche = equipeA[9];
    let minD = 9999;
    equipeA.forEach(j => {
      if (j.role === 'GK') return;
      const d = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      if (d < minD) { minD = d; proche = j; }
    });
    equipeA.forEach(p => p.actif = false);
    proche.actif = true;
    return;
  }

  let cible = equipeA.find(j => j !== porteur && j.x > porteur.x) || equipeA[8];
  const angle = Math.atan2(cible.y - porteur.y, cible.x - porteur.x);
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 11.5;
  ballon.vy = Math.sin(angle) * 11.5;
  jouerSonStade('frappe');
  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = "👟 Belle passe vers l'avant !";
}

function actionTacle() {
  if (!matchEnCours) return;
  gameState = 'playing';
  const joueurActif = equipeA.find(j => j.actif) || equipeA[9];
  const angle = Math.atan2(ballon.y - joueurActif.y, ballon.x - joueurActif.x);
  joueurActif.x = Math.max(38, Math.min(602, joueurActif.x + Math.cos(angle) * 28));
  joueurActif.y = Math.max(38, Math.min(322, joueurActif.y + Math.sin(angle) * 28));
  joueurActif.pas += 2;
  jouerSonStade('frappe');

  if (Math.hypot(ballon.x - joueurActif.x, ballon.y - joueurActif.y) < 36) {
    ballon.porteur = joueurActif;
    ballon.vx = 0;
    ballon.vy = 0;
    const comm = document.getElementById('commentaire');
    if (comm) comm.textContent = "🛡️ Tacle glissé réussi ! Ballon récupéré !";
  }
}

function actionTir() {
  if (!matchEnCours) return;
  gameState = 'playing';
  const porteur = equipeA.find(j => j.actif) || equipeA[9];
  if (ballon.porteur !== porteur) return;

  const cibleY = 148 + Math.random() * 64;
  const angle = Math.atan2(cibleY - porteur.y, 610 - porteur.x);
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 15;
  ballon.vy = Math.sin(angle) * 15;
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
// =========================================================
// 7. COUPE EXPRESS, TOURNOIS, TENUES & CLUB
// =========================================================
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

function validerInscriptionTournoi() {
  const club = document.getElementById('in-club-tournoi')?.value.trim();
  const cap = document.getElementById('in-capitaine-tournoi')?.value.trim();
  if (!club) { alert("Veuillez entrer le nom officiel de votre club."); return; }

  executerPaiementPi(0.50, `Inscription ${tournoiSelectionne} (${club})`, async () => {
    if (window.db && window.firestoreTools) {
      try {
        const { collection, addDoc } = window.firestoreTools;
        await addDoc(collection(window.db, "inscriptions_tournois"), {
          tournoi: tournoiSelectionne, club, capitaine: cap || "Capitaine Pi", date: Date.now()
        });
      } catch (e) {}
    }
    fermerInscriptionTournoi();
    alert(`✅ Club "${club}" inscrit avec succès à : ${tournoiSelectionne} !`);
    preparerAvantMatch("Adversaire " + tournoiSelectionne, tournoiSelectionne.toUpperCase());
  });
}

function majInterfaceClub() {
  const elEnd = document.getElementById('club-endurance');
  const elRang = document.getElementById('club-rang');
  if (elEnd) elEnd.textContent = clubEndurance + "/100";
  if (elRang) elRang.textContent = clubRang;
}

function changerSallePays() {
  const select = document.getElementById('select-pays-mondial');
  const liste = document.getElementById('liste-equipes-pays');
  if (!select || !liste) return;
  const salle = sallesPays[select.value];
  if (!salle) return;
  liste.innerHTML = salle.equipes.map(eq => `<div style="padding:4px 0;font-size:12px">${salle.drapeau} ${eq}</div>`).join('');
}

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
  dessinerStadeUltraRealiste(false);
  alert("👕 Tenues mises à jour et appliquées sur le terrain !");
}
    function lancerEntrainementSolo() {
    // 1. Ferme le menu si tu en as un
    document.getElementById('menu')?.classList.add('hidden'); 
    
    // 2. Lance le match en mode Solo vs IA
    modeJeu = 'entrainement'; // pour savoir que c'est gratuit, pas de Pi
    equipeAdverse = 'IA'; 
    difficulte = 'moyenne';
    
    // 3. Reset et démarre
    resetMatch();
    demarrerMatch();
    
    console.log("Mode Entraînement Solo 11 vs 11 lancé");
            }
    function creerDefi() {
    // 1. Vérifie si le joueur est connecté à Pi
    if(!Pi || !Pi.currentUser) {
        alert("Connecte-toi avec Pi pour créer un défi");
        return;
    }
    
    // 2. Ouvre la fenêtre de paiement Pi de 1 Pi pour créer le défi
    const paymentData = {
        amount: 1,
        memo: "Creation defi Football Clash",
        metadata: { type: "creerDefi" }
    };

    Pi.createPayment(paymentData, {
        onReadyForServerApproval: (paymentId) => {
            console.log("Défi créé, paymentId:", paymentId);
            // Ici tu envoies paymentId à ton serveur pour enregistrer le défi
        },
        onReadyForServerCompletion: (paymentId, txid) => {},
        onCancel: () => { alert("Défi annulé"); },
        onError: (error) => { console.error(error); }
    });
    
    console.log("Ouverture création de défi Pi");
}
    
