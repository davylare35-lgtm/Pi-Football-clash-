// =========================================================
// 1. INITIALISATION, SONS DU STADE & ÉTAT GLOBAL
// =========================================================
let piUser = null;
let historiqueVues = ['duels'];
let vueActuelle = 'duels';
let gameState = 'idle'; // idle, walkout, playing

let clubEndurance = parseInt(localStorage.getItem('pfc_endurance')) || 60;
let clubRang = localStorage.getItem('pfc_rang') || "Académie";

let tenueA = { principal: '#f59e0b', secondaire: '#1e293b' };
let tenueB = { principal: '#0284c7', secondaire: '#ffffff' };

const DUREE_72H = 72 * 3600 * 1000;
let defis = JSON.parse(localStorage.getItem('pfc_defis')) || [
  { id: "init_1", club: "Lions de Dakar", adversaire: "", statut: "ouverte", date: "Aujourd'hui", heure: "20:00", mise: 0, creeLe: Date.now() },
  { id: "init_2", club: "FC Lomé Stars", adversaire: "", statut: "ouverte", date: "Aujourd'hui", heure: "21:30", mise: 0.25, creeLe: Date.now() }
];
let defisExpires = JSON.parse(localStorage.getItem('pfc_expires')) || [];
let matchsProgrammes = JSON.parse(localStorage.getItem('pfc_prog')) || [];
let tournoiSelectionne = "";

const sallesPays = {
  "Togo": { inscrits: 6, equipes: ["FC Lomé", "Éperviers Pi", "Kara United", "Sokodé FC", "Atakpamé Stars", "Dapaong City"] },
  "Côte d'Ivoire": { inscrits: 5, equipes: ["Abidjan Stars", "Éléphants Pi", "Bouaké FC", "Yamoussoukro AC", "San-Pédro United"] },
  "Sénégal": { inscrits: 7, equipes: ["Dakar Lions", "Teranga Pi", "Saint-Louis FC", "Thiès United", "Ziguinchor AC", "Touba Stars", "Kaolack FC"] },
  "Cameroun": { inscrits: 4, equipes: ["Douala Lions", "Yaoundé FC", "Garoua Stars", "Bafoussam United"] },
  "Bénin": { inscrits: 6, equipes: ["Cotonou FC", "Guépards Pi", "Porto-Novo AC", "Parakou Stars", "Abomey United", "Ouidah FC"] },
  "France": { inscrits: 5, equipes: ["Paris Pi FC", "Lyon Stars", "Marseille United", "Lille AC", "Bordeaux FC"] }
};

let matchEnCours = false;
let tempsRestant = 120;
let timerInterval = null;
let animFrameId = null;
let walkoutTimer = 0;
let scoreA = 0;
let scoreB = 0;
let equipeA = [];
let equipeB = [];
let ballon = { x: 180, y: 240, vx: 0, vy: 0, porteur: null };
let joyInput = { dx: 0, dy: 0, actif: false };

// GÉNÉRATEUR DE SONS DU STADE (SIFFLET, FRAPPE, BUT)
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
    try {
      window.Pi.init({ version: "2.0", sandbox: true });
    } catch (e) {}
  }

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

// =========================================================
// 1B. SYNCHRONISATION FIREBASE FIRESTORE (DÉFIS & CHAT)
// =========================================================
function connecterEcouteursFirebase() {
  if (!window.db || !window.firestoreTools) return;
  const { collection, onSnapshot, query, orderBy } = window.firestoreTools;

  try {
    const qDefis = query(collection(window.db, "defis"), orderBy("creeLe", "desc"));
    onSnapshot(qDefis, (snapshot) => {
      const defisFirebase = [];
      snapshot.forEach((docSnap) => {
        defisFirebase.push({ id: docSnap.id, ...docSnap.data() });
      });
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
// 2. MENU 3 BARRES, BOUTON RETOUR & NAVIGATION
// =========================================================
function toggleMenu() {
  const drawer = document.getElementById('side-drawer');
  if (drawer) drawer.classList.toggle('hidden');
}

function naviguerVers(section) {
  const drawer = document.getElementById('side-drawer');
  if (drawer) drawer.classList.add('hidden');
  showTab(section);
}

function showTab(tabName, depuisRetour = false) {
  const toutesSections = ['duels', 'terrain', 'tournoi', 'equipe', 'mondial', 'vestiaire', 'palmares', 'regles'];
  toutesSections.forEach(sec => {
    const elSec = document.getElementById('sec-' + sec);
    if (elSec) elSec.classList.add('hidden');
  });

  ['duels', 'terrain', 'tournoi', 'equipe'].forEach(tab => {
    const elTab = document.getElementById('tab-' + tab);
    if (elTab) elTab.classList.remove('active');
  });

  const targetSec = document.getElementById('sec-' + tabName);
  if (targetSec) targetSec.classList.remove('hidden');

  const targetTab = document.getElementById('tab-' + tabName);
  if (targetTab) targetTab.classList.add('active');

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

// =========================================================
// 3. CONNEXION PI NETWORK & PAIEMENTS
// =========================================================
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
  if (montant <= 0) {
    onSuccess();
    return;
  }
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
function creerDefi() {
  const inEquipe = document.getElementById('in-equipe');
  const club = inEquipe ? inEquipe.value.trim() : "";
  const date = document.getElementById('in-date')?.value || "Aujourd'hui";
  const heure = document.getElementById('in-heure')?.value || "Immédiat";
  const mise = parseFloat(document.getElementById('in-mise')?.value || 0);

  if (!club) {
    alert("Veuillez saisir le nom de votre club.");
    return;
  }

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
  alert(`🔄 L'invitation de ${defi.club} a été relancée pour 72h !`);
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
    const heuresRestantes = Math.max(1, Math.round((DUREE_72H - (Date.now() - (d.creeLe || Date.now()))) / 3600000));
    const badge = estRecue
      ? `<span style="background:#10b981;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">✅ INVITATION REÇUE • MATCH CONFIRMÉ</span>`
      : (d.mise === 0
        ? `<span class="badge-free">Amical (Gratuit)</span>`
        : `<span style="background:#f59e0b;color:#000;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">Mise 0.25 Pi (Gain 80%)</span>`);

    const titreMatch = estRecue
      ? `⚔️ ${d.club} <span style="color:#fbbf24">VS</span> ${d.adversaire}`
      : `🛡️ ${d.club} (11)`;

    const boutonAction = estRecue
      ? `<button type="button" class="btn-pi" style="background:#10b981;color:#fff" onclick="demarrerMatchLive('${d.club}', 'DUEL CONFIRMÉ')">Entrer</button>`
      : `<button type="button" class="btn-pi" onclick="accepterDefi('${d.id}')">Défier</button>`;

    return `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:10px;margin-bottom:8px;${estRecue ? 'border:1px solid #10b981' : ''}">
        <div>
          <div style="font-weight:800;font-size:13px">${titreMatch}</div>
          <div style="font-size:11px;color:#94a3b8">📅 ${d.date} • ${d.heure} ${estRecue ? '• Duel validé publiquement' : '• Expire dans ' + heuresRestantes + 'h'}</div>
          <div style="margin-top:4px">${badge}</div>
        </div>
        ${boutonAction}
      </div>
    `;
  }).join('');
}

function afficherExpires() {
  const box = document.getElementById('box-expires');
  const liste = document.getElementById('liste-expires');
  if (!box || !liste) return;
  if (defisExpires.length === 0) {
    box.classList.add('hidden');
    return;
  }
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
        await updateDoc(doc(window.db, "defis", defi.id), {
          statut: "recue",
          adversaire: defi.adversaire
        });
      } catch (e) {}
    }

    sauvegarderDefis();
    afficherDefis();

    if (defi.heure === "Immédiat" || !defi.date || defi.date === "Aujourd'hui") {
      demarrerMatchLive(defi.club, defi.mise > 0 ? "DUEL PI" : "AMICAL");
    } else {
      matchsProgrammes.push(defi);
      localStorage.setItem('pfc_prog', JSON.stringify(matchsProgrammes));
      afficherProgrammes();
      alert(`✅ Invitation reçue ! Le match ${defi.club} VS ${defi.adversaire} est affiché publiquement.`);
    }
  });
}

function afficherProgrammes() {
  const box = document.getElementById('box-programmes');
  const liste = document.getElementById('liste-programmes');
  if (!box || !liste) return;
  if (matchsProgrammes.length === 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  liste.innerHTML = matchsProgrammes.map((m, idx) => `
    <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px;border-left:3px solid #fbbf24">
      <div style="font-size:12px"><strong>vs ${m.club}</strong> • ${m.date} à ${m.heure}</div>
      <button type="button" class="btn-pi" onclick="lancerMatchProgrammeIndex(${idx})">Jouer</button>
    </div>
  `).join('');
}

function lancerMatchProgrammeIndex(idx) {
  const m = matchsProgrammes[idx];
  if (m) demarrerMatchLive(m.club, m.mise > 0 ? "DUEL PI" : "PROGRAMMÉ");
}

function declencherMatchProgramme() {
  const alarm = document.getElementById('alarm-banner');
  if (alarm) alarm.classList.add('hidden');
  demarrerMatchLive("Adversaire Officiel", "DUEL LIVE");
               }
// =========================================================
// 4. DUELS LIBRES & STATUT PUBLIC "INVITATION REÇUE"
// =========================================================

      
// =========================================================
// 5. CHAT DUEL LIBRE (CONNECTÉ À FIREBASE)
// =========================================================
async function envoyerChatDuel() {
  const input = document.getElementById('in-chat-duel');
  if (!input) return;
  const texte = input.value.trim();
  if (!texte) return;

  const auteur = piUser ? "@" + piUser.username : "Joueur Invité";
  input.value = "";

  if (window.db && window.firestoreTools) {
    try {
      const { collection, addDoc } = window.firestoreTools;
      await addDoc(collection(window.db, "chat_duels"), {
        auteur: auteur,
        texte: texte,
        timestamp: Date.now()
      });
      return;
    } catch (e) {
      console.error("Erreur envoi message Firebase:", e);
    }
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
// 6. ENTRÉE DES JOUEURS, SPECTATEURS & MATCH 11 VS 11
// =========================================================
function lancerEntrainementSolo() {
  const drawer = document.getElementById('side-drawer');
  if (drawer) drawer.classList.add('hidden');
  demarrerMatchLive("IA Club (11)", "SOLO IA");
}

function demarrerMatchLive(nomAdversaire, modeBadge) {
  showTab('terrain');
  const elTeamB = document.getElementById('team-b-name');
  const elBadge = document.getElementById('mode-badge');
  if (elTeamB) elTeamB.textContent = nomAdversaire;
  if (elBadge) elBadge.textContent = modeBadge;

  scoreA = 0;
  scoreB = 0;
  tempsRestant = 120;
  majScoreboard();
  preparerEntreeJoueurs();
  matchEnCours = true;
  gameState = 'walkout';
  walkoutTimer = 110;

  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = "🎺 Entrée des 22 joueurs et de l'arbitre sur la pelouse...";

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

  if (animFrameId) cancelAnimationFrame(animFrameId);
  boucleJeu();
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

function preparerEntreeJoueurs() {
  initEquipes11v11();
  // Positionnement dans le tunnel gauche avant l'entrée
  equipeA.forEach((j, i) => {
    j.x = 18;
    j.y = 248 + i * 14;
  });
  equipeB.forEach((j, i) => {
    j.x = 18;
    j.y = 232 - i * 14;
  });
}

function initEquipes11v11() {
  const posA = [
    { x: 180, y: 442, role: 'GK' },
    { x: 60, y: 380 }, { x: 140, y: 388 }, { x: 220, y: 388 }, { x: 300, y: 380 },
    { x: 88, y: 315 }, { x: 180, y: 325 }, { x: 272, y: 315 },
    { x: 68, y: 258 }, { x: 180, y: 245, actif: true }, { x: 292, y: 258 }
  ];
  const posB = [
    { x: 180, y: 38, role: 'GK' },
    { x: 60, y: 100 }, { x: 140, y: 92 }, { x: 220, y: 92 }, { x: 300, y: 100 },
    { x: 88, y: 165 }, { x: 180, y: 155 }, { x: 272, y: 165 },
    { x: 68, y: 215 }, { x: 180, y: 220 }, { x: 292, y: 215 }
  ];

  equipeA = posA.map((p, i) => ({ ...p, baseX: p.x, baseY: p.y, num: i + 1, pas: 0, peau: i % 2 === 0 ? '#8d5524' : '#e0ac69' }));
  equipeB = posB.map((p, i) => ({ ...p, baseX: p.x, baseY: p.y, num: i + 1, pas: 0, peau: i % 3 === 0 ? '#5c3818' : '#f1c27d' }));
  ballon = { x: 180, y: 240, vx: 0, vy: 0, porteur: equipeA[9] };
}

function boucleJeu() {
  if (!matchEnCours) return;
  mettreAJourPhysique();
  dessinerStadeUltraRealiste();
  animFrameId = requestAnimationFrame(boucleJeu);
}

function mettreAJourPhysique() {
  // ANIMATION D'ENTRÉE DES JOUEURS (WALKOUT)
  if (gameState === 'walkout') {
    walkoutTimer--;
    equipeA.forEach(j => {
      j.x += (j.baseX - j.x) * 0.06;
      j.y += (j.baseY - j.y) * 0.06;
      j.pas += 0.3;
    });
    equipeB.forEach(j => {
      j.x += (j.baseX - j.x) * 0.06;
      j.y += (j.baseY - j.y) * 0.06;
      j.pas += 0.3;
    });
    if (walkoutTimer <= 0) {
      gameState = 'playing';
      jouerSonStade('sifflet');
      const comm = document.getElementById('commentaire');
      if (comm) comm.textContent = "⚽ Coup d'envoi sifflé ! À vous de jouer !";
    }
    return;
  }

  const vitesseJoueur = 2.4 * (clubEndurance / 70);
  const joueurActif = equipeA.find(j => j.actif) || equipeA[9];

  if (joyInput.actif && joueurActif) {
    joueurActif.x = Math.max(22, Math.min(338, joueurActif.x + joyInput.dx * vitesseJoueur));
    joueurActif.y = Math.max(24, Math.min(456, joueurActif.y + joyInput.dy * vitesseJoueur));
    joueurActif.pas += 0.35;
  }

  equipeA.forEach(j => {
    if (j.actif) return;
    if (j.role === 'GK') {
      j.x += (Math.max(135, Math.min(225, ballon.x)) - j.x) * 0.09;
    } else {
      const cibleY = j.baseY + (ballon.y - 240) * 0.35;
      const cibleX = j.baseX + (ballon.x - 180) * 0.25;
      j.x += (cibleX - j.x) * 0.035;
      j.y += (cibleY - j.y) * 0.035;
      j.pas += 0.15;
    }
  });

  equipeB.forEach(j => {
    if (j.role === 'GK') {
      j.x += (Math.max(135, Math.min(225, ballon.x)) - j.x) * 0.09;
    } else {
      const distBallon = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      if (distBallon < 110) {
        j.x += ((ballon.x - j.x) / distBallon) * 1.45;
        j.y += ((ballon.y - j.y) / distBallon) * 1.45;
        j.pas += 0.25;
      } else {
        j.x += (j.baseX - j.x) * 0.03;
        j.y += (j.baseY - j.y) * 0.03;
      }
    }
  });

  if (ballon.porteur) {
    ballon.x = ballon.porteur.x;
    ballon.y = ballon.porteur.y - (equipeA.includes(ballon.porteur) ? 9 : -9);

    if (equipeB.includes(ballon.porteur)) {
      ballon.porteur.y += 1.6;
      ballon.porteur.pas += 0.3;
      if (ballon.porteur.y > 365 || Math.random() < 0.015) {
        ballon.vx = (180 - ballon.x) * 0.04;
        ballon.vy = 6.8;
        ballon.porteur = null;
        jouerSonStade('frappe');
      }
    }
  } else {
    ballon.x += ballon.vx;
    ballon.y += ballon.vy;
    ballon.vx *= 0.96;
    ballon.vy *= 0.96;

    if (ballon.x < 18 || ballon.x > 342) ballon.vx *= -0.8;

    if (ballon.y <= 22 && ballon.x > 130 && ballon.x < 230) {
      scoreA++;
      signalerBut("⚽ BUUUUT POUR VOTRE CLUB !");
      return;
    }
    if (ballon.y >= 458 && ballon.x > 130 && ballon.x < 230) {
      scoreB++;
      signalerBut("⚽ But de l'adversaire !");
      return;
    }
    if (ballon.y < 22 || ballon.y > 458) ballon.vy *= -0.8;
  }

  [...equipeA, ...equipeB].forEach(j => {
    if (j === ballon.porteur) return;
    if (Math.hypot(ballon.x - j.x, ballon.y - j.y) < 12) {
      ballon.porteur = j;
      ballon.vx = 0;
      ballon.vy = 0;
      if (equipeA.includes(j)) {
        equipeA.forEach(p => p.actif = false);
        j.actif = true;
      }
    }
  });
    }
function actionPasse() {
  if (!matchEnCours || gameState !== 'playing') return;
  const porteur = equipeA.find(j => j.actif) || equipeA[9];
  if (ballon.porteur !== porteur) return;

  let cible = equipeA.find(j => j !== porteur && j.y < porteur.y) || equipeA[8];
  const angle = Math.atan2(cible.y - porteur.y, cible.x - porteur.x);
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 8;
  ballon.vy = Math.sin(angle) * 8;
  jouerSonStade('frappe');
  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = "👟 Belle passe vers l'avant !";
}

function actionTacle() {
  if (!matchEnCours || gameState !== 'playing') return;
  const joueurActif = equipeA.find(j => j.actif) || equipeA[9];
  const angle = Math.atan2(ballon.y - joueurActif.y, ballon.x - joueurActif.x);
  joueurActif.x += Math.cos(angle) * 18;
  joueurActif.y += Math.sin(angle) * 18;
  jouerSonStade('frappe');

  if (Math.hypot(ballon.x - joueurActif.x, ballon.y - joueurActif.y) < 24) {
    ballon.porteur = joueurActif;
    ballon.vx = 0;
    ballon.vy = 0;
    const comm = document.getElementById('commentaire');
    if (comm) comm.textContent = "🛡️ Tacle glissé réussi ! Ballon récupéré !";
  }
}

function actionTir() {
  if (!matchEnCours || gameState !== 'playing') return;
  const porteur = equipeA.find(j => j.actif) || equipeA[9];
  if (ballon.porteur !== porteur) return;

  const cibleX = 145 + Math.random() * 70;
  const angle = Math.atan2(18 - porteur.y, cibleX - porteur.x);
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 11;
  ballon.vy = Math.sin(angle) * 11;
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

function dessinerJoueurHumain(ctx, j, couleurMaillot, couleurShort, estActif) {
  const x = j.x;
  const y = j.y;
  const balancement = Math.sin(j.pas || 0) * 3;

  if (estActif) {
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 11, 5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(x, y + 7, 7, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();

  ctx.strokeStyle = j.peau || '#8d5524';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - 3, y + 1);
  ctx.lineTo(x - 3, y + 7 + balancement);
  ctx.moveTo(x + 3, y + 1);
  ctx.lineTo(x + 3, y + 7 - balancement);
  ctx.stroke();

  ctx.fillStyle = couleurShort;
  ctx.fillRect(x - 5, y - 1, 10, 4);

  ctx.fillStyle = j.role === 'GK' ? '#10b981' : couleurMaillot;
  ctx.fillRect(x - 6, y - 9, 12, 9);

  ctx.strokeStyle = j.peau || '#8d5524';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 8);
  ctx.lineTo(x - 8, y - 2 - balancement * 0.5);
  ctx.moveTo(x + 6, y - 8);
  ctx.lineTo(x + 8, y - 2 + balancement * 0.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y - 13, 4, 0, Math.PI * 2);
  ctx.fillStyle = j.peau || '#8d5524';
  ctx.fill();
}

function dessinerStadeUltraRealiste() {
  const canvas = document.getElementById('stade');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // 1. Tribunes sombres autour du stade
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // 2. Spectateurs animés dans les tribunes gauche et droite
  const couleursFoule = ['#f59e0b', '#38bdf8', '#ef4444', '#10b981', '#ffffff', '#a855f7'];
  const animFoule = Math.sin(Date.now() / 180) * 1.8;
  for (let sy = 14; sy < h - 10; sy += 10) {
    const colG = couleursFoule[(sy / 10) % couleursFoule.length];
    const colD = couleursFoule[((sy / 10) + 2) % couleursFoule.length];
    ctx.fillStyle = colG;
    ctx.beginPath();
    ctx.arc(7, sy + (matchEnCours ? animFoule : 0), 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colD;
    ctx.beginPath();
    ctx.arc(w - 7, sy - (matchEnCours ? animFoule : 0), 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Pelouse rayée à l'intérieur des tribunes
  const marge = 14;
  const terrainH = h - marge * 2;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
    ctx.fillRect(marge, marge + i * (terrainH / 12), w - marge * 2, terrainH / 12);
  }

  // 4. Lignes blanches du terrain
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 20, w - 36, h - 40);
  ctx.beginPath();
  ctx.moveTo(18, h / 2);
  ctx.lineTo(w - 18, h / 2);
  ctx.stroke();

  // Rond central
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 40, 0, Math.PI * 2);
  ctx.stroke();

  // Surfaces de réparation et buts
  ctx.strokeRect(95, 20, 170, 62);
  ctx.strokeRect(95, h - 82, 170, 62);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(130, 11, 100, 9);
  ctx.fillRect(130, h - 20, 100, 9);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(130, 11, 100, 9);
  ctx.strokeRect(130, h - 20, 100, 9);

  // Arbitre, joueurs et ballon
  dessinerJoueurHumain(ctx, { x: 80, y: 240, pas: 0, peau: '#e0ac69' }, '#111827', '#111827', false);
  equipeA.forEach(j => dessinerJoueurHumain(ctx, j, tenueA.principal, tenueA.secondaire, j.actif));
  equipeB.forEach(j => dessinerJoueurHumain(ctx, j, tenueB.principal, tenueB.secondaire, false));

  ctx.beginPath();
  ctx.arc(ballon.x + 1, ballon.y + 2, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(ballon.x, ballon.y, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

// =========================================================
// 7. JOYSTICK TACTILE & PLEIN ÉCRAN IMMERSIF HORIZONTAL
// =========================================================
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
    const maxDist = 32;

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
  const canvas = document.getElementById('stade');
  const comm = document.getElementById('commentaire');
  if (!container) return;

  const estPleinEcran = container.classList.toggle('fullscreen-mode');
  if (estPleinEcran) {
    container.style.position = 'fixed';
    container.style.inset = '0';
    container.style.width = '100vw';
    container.style.height = '100vh';
    container.style.zIndex = '99999';
    container.style.background = '#020617';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.justifyContent = 'space-between';
    container.style.padding = '4px';
    if (comm) comm.style.display = 'none';
    if (canvas) {
      canvas.style.height = '76vh';
      canvas.style.width = 'auto';
      canvas.style.margin = '0 auto';
    }
    if (btnExit) {
      btnExit.classList.remove('hidden');
      btnExit.style.position = 'fixed';
      btnExit.style.top = '8px';
      btnExit.style.right = '8px';
      btnExit.style.zIndex = '100000';
    }
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } else {
    container.style = '';
    if (comm) comm.style.display = '';
    if (canvas) canvas.style = '';
    if (btnExit) btnExit.classList.add('hidden');
    if (screen.orientation && screen.orientation.unlock) {
      try { screen.orientation.unlock(); } catch (e) {}
    }
  }
}

// =========================================================
// 8. INSCRIPTIONS TOURNOIS (COUPE 8 & MONDIAL), TENUES & CLUB
// =========================================================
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
  const modal = document.getElementById('modal-inscription');
  if (modal) modal.classList.add('hidden');
}

function validerInscriptionTournoi() {
  const club = document.getElementById('in-club-tournoi')?.value.trim();
  const cap = document.getElementById('in-capitaine-tournoi')?.value.trim();
  if (!club) {
    alert("Veuillez entrer le nom officiel de votre club.");
    return;
  }

  executerPaiementPi(0.50, `Inscription ${tournoiSelectionne} (${club})`, async () => {
    if (window.db && window.firestoreTools) {
      try {
        const { collection, addDoc } = window.firestoreTools;
        await addDoc(collection(window.db, "inscriptions_tournois"), {
          tournoi: tournoiSelectionne,
          club: club,
          capitaine: cap || "Capitaine Pi",
          date: Date.now()
        });
      } catch (e) {}
    }

    fermerInscriptionTournoi();
    alert(`✅ Félicitations ! Le club "${club}" est officiellement inscrit à : ${tournoiSelectionne}.`);
    demarrerMatchLive("Adversaire " + tournoiSelectionne, tournoiSelectionne.toUpperCase());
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
  liste.innerHTML = salle.equipes.map(eq => `<div style="padding:4px 0;font-size:12px">🛡️ ${eq}</div>`).join('');
}

function choisirTenue(couleurA, couleurB) {
  tenueA.principal = couleurA;
  tenueB.principal = couleurB;
  const dotA = document.getElementById('dot-team-a');
  const dotB = document.getElementById('dot-team-b');
  if (dotA) dotA.style.background = couleurA;
  if (dotB) dotB.style.background = couleurB;
  dessinerStadeUltraRealiste();
  alert("👕 Tenues mises à jour !");
}
