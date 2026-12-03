// =========================================================
// 1. INITIALISATION, ÉTAT GLOBAL & HISTORIQUE NAVIGATION
// =========================================================
let piUser = null;
let historiqueVues = ['duels'];
let vueActuelle = 'duels';

// Endurance & Niveau du Club (Départ : Académie 60/100 -> Max 90/100)
let clubEndurance = parseInt(localStorage.getItem('pfc_endurance')) || 60;
let clubRang = localStorage.getItem('pfc_rang') || "Académie";

// Tenues / Maillots choisis
let tenueA = { principal: '#f59e0b', secondaire: '#1e293b' };
let tenueB = { principal: '#0284c7', secondaire: '#ffffff' };

// Duels libres avec gestion d'expiration 72h (259200000 ms)
const DUREE_72H = 72 * 3600 * 1000;
let defis = JSON.parse(localStorage.getItem('pfc_defis')) || [
  { id: "init_1", club: "Lions de Dakar", date: "Aujourd'hui", heure: "20:00", mise: 0, creeLe: Date.now() },
  { id: "init_2", club: "FC Lomé Stars", date: "Aujourd'hui", heure: "21:30", mise: 0.25, creeLe: Date.now() }
];
let defisExpires = JSON.parse(localStorage.getItem('pfc_expires')) || [];
let matchsProgrammes = JSON.parse(localStorage.getItem('pfc_prog')) || [];

// Coupe Express & Coupe du Monde
let coupeInscrits = 6;
let inscritCoupe = false;
let estSupporterMondial = false;
let paysSupporter = "";

const sallesPays = {
  "Togo": { inscrits: 6, equipes: ["FC Lomé", "Éperviers Pi", "Kara United", "Sokodé FC", "Atakpamé Stars", "Dapaong City"] },
  "Côte d'Ivoire": { inscrits: 5, equipes: ["Abidjan Stars", "Éléphants Pi", "Bouaké FC", "Yamoussoukro AC", "San-Pédro United"] },
  "Sénégal": { inscrits: 7, equipes: ["Dakar Lions", "Teranga Pi", "Saint-Louis FC", "Thiès United", "Ziguinchor AC", "Touba Stars", "Kaolack FC"] },
  "Cameroun": { inscrits: 4, equipes: ["Douala Lions", "Yaoundé FC", "Garoua Stars", "Bafoussam United"] },
  "Bénin": { inscrits: 6, equipes: ["Cotonou FC", "Guépards Pi", "Porto-Novo AC", "Parakou Stars", "Abomey United", "Ouidah FC"] },
  "France": { inscrits: 5, equipes: ["Paris Pi FC", "Lyon Stars", "Marseille United", "Lille AC", "Bordeaux FC"] }
};

// Variables du moteur de match 11 vs 11
let matchEnCours = false;
let tempsRestant = 120;
let timerInterval = null;
let animFrameId = null;
let scoreA = 0;
let scoreB = 0;
let equipeA = [];
let equipeB = [];
let ballon = { x: 180, y: 240, vx: 0, vy: 0, porteur: null };
let joyInput = { dx: 0, dy: 0, actif: false };

document.addEventListener("DOMContentLoaded", () => {
  if (window.Pi) {
    try {
      window.Pi.init({ version: "2.0", sandbox: true });
    } catch (e) {
      console.warn("SDK Pi en attente :", e);
    }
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

  // Connexion en temps réel avec Firebase Firestore
  setTimeout(connecterEcouteursFirebase, 800);
  setInterval(verifierExpirations72h, 30000);
});

// =========================================================
// 1B. SYNCHRONISATION TEMPS RÉEL FIREBASE FIRESTORE
// =========================================================
function connecterEcouteursFirebase() {
  if (!window.db || !window.firestoreTools) {
    console.warn("Firebase non détecté, fonctionnement en mode local.");
    return;
  }

  const { collection, onSnapshot, query, orderBy } = window.firestoreTools;

  // Écoute en direct des défis ouverts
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
  } catch (err) {
    console.error("Erreur écoute défis Firebase :", err);
  }

  // Écoute en direct du Chat des Duels Libres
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
  } catch (err) {
    console.error("Erreur écoute chat Firebase :", err);
  }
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

  const ongletsPrincipaux = ['duels', 'terrain', 'tournoi', 'equipe'];
  ongletsPrincipaux.forEach(tab => {
    const elTab = document.getElementById('tab-' + tab);
    if (elTab) elTab.classList.remove('active');
  });

  const targetSec = document.getElementById('sec-' + tabName);
  if (targetSec) targetSec.classList.remove('hidden');

  const targetTab = document.getElementById('tab-' + tabName);
  if (targetTab) targetTab.classList.add('active');

  if (!depuisRetour && tabName !== vueActuelle) {
    historiqueVues.push(tabName);
  }
  vueActuelle = tabName;

  const btnRetour = document.getElementById('btn-retour');
  if (btnRetour) {
    if (historiqueVues.length > 1 && tabName !== 'duels') {
      btnRetour.classList.remove('hidden');
    } else {
      btnRetour.classList.add('hidden');
    }
  }

  if (tabName === 'terrain' && !matchEnCours) {
    dessinerStadeUltraRealiste();
  }
}

function retourArriere() {
  if (historiqueVues.length > 1) {
    historiqueVues.pop();
    const precedente = historiqueVues[historiqueVues.length - 1] || 'duels';
    showTab(precedente, true);
  } else {
    showTab('duels', true);
  }
}

// =========================================================
// 3. CONNEXION PI NETWORK & PAIEMENTS SÉCURISÉS
// =========================================================
function connecterPi() {
  if (!window.Pi) {
    alert("⚠️ Ouvrez l'application dans le Pi Browser pour connecter votre compte Pi.");
    return;
  }
  window.Pi.authenticate(['username', 'payments'], (p) => console.log("Paiement incomplet:", p))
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
    const ok = confirm(`Mode Test / Invité.\nConfirmer le blocage de ${montant} Pi pour : ${memo} ?`);
    if (ok) onSuccess();
    return;
  }
  window.Pi.createPayment({
    amount: parseFloat(montant),
    memo: memo,
    metadata: { app: "PiFootballClash" }
  }, {
    onReadyForServerApproval: (id) => console.log("Approbation serveur:", id),
    onReadyForServerCompletion: (id, txid) => {
      console.log("Transaction validée:", txid);
      onSuccess();
    },
    onCancel: () => alert("Transaction annulée."),
    onError: () => alert("Erreur lors de la transaction Pi.")
  });
}

// =========================================================
// 4. DUELS LIBRES (MISE 0.25 PI, EXPIRATION 72H, CHAT FIREBASE)
// =========================================================
function creerDefi() {
  const inEquipe = document.getElementById('in-equipe');
  const inDate = document.getElementById('in-date');
  const inHeure = document.getElementById('in-heure');
  const inMise = document.getElementById('in-mise');

  const club = inEquipe ? inEquipe.value.trim() : "";
  const date = inDate ? inDate.value : "";
  const heure = inHeure ? inHeure.value : "";
  const mise = inMise ? parseFloat(inMise.value) : 0;

  if (!club) {
    alert("Veuillez saisir le nom de votre club.");
    return;
  }

  executerPaiementPi(mise, `Invitation Duel Libre (${club})`, async () => {
    const nouveau = {
      club: club,
      date: date || "Aujourd'hui",
      heure: heure || "Immédiat",
      mise: mise,
      creeLe: Date.now(),
      createur: piUser ? piUser.username : "Invité"
    };

    if (window.db && window.firestoreTools) {
      try {
        const { collection, addDoc } = window.firestoreTools;
        await addDoc(collection(window.db, "defis"), nouveau);
      } catch (e) {
        console.error("Erreur enregistrement Firebase:", e);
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
    if (maintenant - (d.creeLe || maintenant) >= DUREE_72H) {
      if (!defisExpires.some(exp => exp.id === d.id)) {
        defisExpires.unshift(d);
      }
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
  defi.id = "local_" + Date.now();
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
    const heuresRestantes = Math.max(1, Math.round((DUREE_72H - (Date.now() - (d.creeLe || Date.now()))) / 3600000));
    const badge = d.mise === 0
      ? `<span class="badge-free">Amical (Gratuit)</span>`
      : `<span style="background:#f59e0b;color:#000;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800">Mise 0.25 Pi (Gain 80%)</span>`;
    return `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:10px;margin-bottom:8px">
        <div>
          <div style="font-weight:800;font-size:13px">🛡️ ${d.club} (11)</div>
          <div style="font-size:11px;color:#94a3b8">📅 ${d.date} • ${d.heure} • Expire dans ${heuresRestantes}h</div>
          <div style="margin-top:4px">${badge}</div>
        </div>
        <button type="button" class="btn-pi" onclick="accepterDefi('${d.id}')">Défier</button>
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

  executerPaiementPi(defi.mise, `Défi contre ${defi.club}`, () => {
    if (defi.heure === "Immédiat" || !defi.date || defi.date === "Aujourd'hui") {
      demarrerMatchLive(defi.club, defi.mise > 0 ? "DUEL PI" : "AMICAL");
    } else {
      matchsProgrammes.push(defi);
      localStorage.setItem('pfc_prog', JSON.stringify(matchsProgrammes));
      afficherProgrammes();
      alert(`📅 Match programmé contre ${defi.club} le ${defi.date} à ${defi.heure} !`);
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
  if (!m) return;
  demarrerMatchLive(m.club, m.mise > 0 ? "DUEL PI" : "PROGRAMMÉ");
}

function declencherMatchProgramme() {
  const alarm = document.getElementById('alarm-banner');
  if (alarm) alarm.classList.add('hidden');
  demarrerMatchLive("Adversaire Officiel", "DUEL LIVE");
}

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
// 6. ENTRAÎNEMENT SOLO & MOTEUR MATCH 11 VS 11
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
  initEquipes11v11();
  matchEnCours = true;
  lancerSequencePreMatch();

  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (!matchEnCours) return;
    tempsRestant--;
    const min = String(Math.floor(tempsRestant / 60)).padStart(2, '0');
    const sec = String(tempsRestant % 60).padStart(2, '0');
    const chronoEl = document.getElementById('chrono');
    if (chronoEl) chronoEl.textContent = `${min}:${sec}`;

    if (tempsRestant <= 0) {
      terminerMatch();
    }
  }, 1000);

  if (animFrameId) cancelAnimationFrame(animFrameId);
  boucleJeu();
}

function terminerMatch() {
  matchEnCours = false;
  clearInterval(timerInterval);
  const vainqueur = scoreA > scoreB ? "Votre Club" : (scoreB > scoreA ? "Adversaire" : "Match Nul");
  alert(`⏱️ FIN DU MATCH !\nScore : ${scoreA} - ${scoreB}\nRésultat : ${vainqueur}`);

  if (scoreA > scoreB) {
    clubEndurance = Math.min(90, clubEndurance + 2);
    localStorage.setItem('pfc_endurance', clubEndurance);
    majInterfaceClub();
  }
}

function initEquipes11v11() {
  const posA = [
    { x: 180, y: 455, role: 'GK' },
    { x: 60, y: 390 }, { x: 140, y: 395 }, { x: 220, y: 395 }, { x: 300, y: 390 },
    { x: 90, y: 320 }, { x: 180, y: 330 }, { x: 270, y: 320 },
    { x: 70, y: 260 }, { x: 180, y: 255, actif: true }, { x: 290, y: 260 }
  ];
  const posB = [
    { x: 180, y: 25, role: 'GK' },
    { x: 60, y: 90 }, { x: 140, y: 85 }, { x: 220, y: 85 }, { x: 300, y: 90 },
    { x: 90, y: 160 }, { x: 180, y: 150 }, { x: 270, y: 160 },
    { x: 70, y: 215 }, { x: 180, y: 220 }, { x: 290, y: 215 }
  ];

  equipeA = posA.map((p, i) => ({ ...p, baseX: p.x, baseY: p.y, num: i + 1 }));
  equipeB = posB.map((p, i) => ({ ...p, baseX: p.x, baseY: p.y, num: i + 1 }));
  ballon = { x: 180, y: 240, vx: 0, vy: 0, porteur: equipeA };
}

function boucleJeu() {
  if (!matchEnCours) return;
  mettreAJourPhysique();
  dessinerStadeUltraRealiste();
  animFrameId = requestAnimationFrame(boucleJeu);
}

function mettreAJourPhysique() {
  const vitesseJoueur = 2.2 * (clubEndurance / 70);
  const joueurActif = equipeA.find(j => j.actif) || equipeA;

  if (joyInput.actif) {
    joueurActif.x = Math.max(15, Math.min(345, joueurActif.x + joyInput.dx * vitesseJoueur));
    joueurActif.y = Math.max(15, Math.min(465, joueurActif.y + joyInput.dy * vitesseJoueur));
  }

  equipeA.forEach(j => {
    if (j.actif) return;
    if (j.role === 'GK') {
      j.x += (Math.max(135, Math.min(225, ballon.x)) - j.x) * 0.08;
    } else {
      const cibleY = j.baseY + (ballon.y - 240) * 0.35;
      const cibleX = j.baseX + (ballon.x - 180) * 0.25;
      j.x += (cibleX - j.x) * 0.03;
      j.y += (cibleY - j.y) * 0.03;
    }
  });

  equipeB.forEach(j => {
    if (j.role === 'GK') {
      j.x += (Math.max(135, Math.min(225, ballon.x)) - j.x) * 0.08;
    } else {
      const distBallon = Math.hypot(ballon.x - j.x, ballon.y - j.y);
      if (distBallon < 95) {
        j.x += ((ballon.x - j.x) / distBallon) * 1.4;
        j.y += ((ballon.y - j.y) / distBallon) * 1.4;
      } else {
        j.x += (j.baseX - j.x) * 0.03;
        j.y += (j.baseY - j.y) * 0.03;
      }
    }
  });

  if (ballon.porteur) {
    ballon.x = ballon.porteur.x;
    ballon.y = ballon.porteur.y - (equipeA.includes(ballon.porteur) ? 8 : -8);

    if (equipeB.includes(ballon.porteur)) {
      ballon.porteur.y += 1.5;
      if (ballon.porteur.y > 370 || Math.random() < 0.015) {
        ballon.vx = (180 - ballon.x) * 0.04;
        ballon.vy = 6.5;
        ballon.porteur = null;
      }
    }
  } else {
    ballon.x += ballon.vx;
    ballon.y += ballon.vy;
    ballon.vx *= 0.96;
    ballon.vy *= 0.96;

    if (ballon.x < 12 || ballon.x > 348) ballon.vx *= -0.8;

    if (ballon.y <= 12 && ballon.x > 130 && ballon.x < 230) {
      scoreA++;
      signalerBut("⚽ BUUUUT POUR VOTRE CLUB !");
      return;
    }
    if (ballon.y >= 468 && ballon.x > 130 && ballon.x < 230) {
      scoreB++;
      signalerBut("⚽ But de l'adversaire !");
      return;
    }
    if (ballon.y < 12 || ballon.y > 468) ballon.vy *= -0.8;
  }

  [...equipeA, ...equipeB].forEach(j => {
    if (j === ballon.porteur) return;
    if (Math.hypot(ballon.x - j.x, ballon.y - j.y) < 11) {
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
  if (!matchEnCours) return;
  const porteur = equipeA.find(j => j.actif) || equipeA;
  if (ballon.porteur !== porteur) return;

  let cible = equipeA.find(j => j !== porteur && j.y < porteur.y) || equipeA;
  const angle = Math.atan2(cible.y - porteur.y, cible.x - porteur.x);
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 7.5;
  ballon.vy = Math.sin(angle) * 7.5;
}

function actionTir() {
  if (!matchEnCours) return;
  const porteur = equipeA.find(j => j.actif) || equipeA;
  if (ballon.porteur !== porteur) return;

  const cibleX = 150 + Math.random() * 60;
  const angle = Math.atan2(10 - porteur.y, cibleX - porteur.x);
  ballon.porteur = null;
  ballon.vx = Math.cos(angle) * 10.5;
  ballon.vy = Math.sin(angle) * 10.5;
}

function signalerBut(texte) {
  majScoreboard();
  const banner = document.getElementById('goal-msg');
  const comm = document.getElementById('commentaire');
  if (comm) comm.textContent = texte;
  if (banner) {
    banner.textContent = texte;
    banner.classList.remove('hidden');
    setTimeout(() => banner.classList.add('hidden'), 2000);
  }
  initEquipes11v11();
}

function majScoreboard() {
  const sA = document.getElementById('score-a');
  const sB = document.getElementById('score-b');
  if (sA) sA.textContent = scoreA;
  if (sB) sB.textContent = scoreB;
}
// BOUGER LE JOUEUR AVEC LE JOYSTICK
if (gameState === 'playing' && joyInput.actif) {
  const joueur = equipeA.find(j => j.actif);
  if (joueur) {
    joueur.x += joyInput.dx * 4;
    joueur.y += joyInput.dy * 4;
  }
}

function dessinerStadeUltraRealiste() {
  const canvas = document.getElementById('stade');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  if (gameState === 'playing' && joyInput.actif) {
    const joueur = equipeA.find(j => j.actif);
    if (joueur) {
      joueur.x += joyInput.dx * 4;
      joueur.y += joyInput.dy * 4;
      joueur.x = Math.max(20, Math.min(w - 20, joueur.x));
      joueur.y = Math.max(20, Math.min(h - 20, joueur.y));
    }
  }

  ctx.clearRect(0,0,w,h);
  dessinerPublic(ctx, w, h);

  for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534'; ctx.fillRect(0, i * (h / 12), w, h / 12); }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.beginPath(); ctx.moveTo(12, h / 2); ctx.lineTo(w - 12, h / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 42, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(95, 12, 170, 65); ctx.strokeRect(95, h - 77, 170, 65);
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(130, 3, 100, 9); ctx.fillRect(130, h - 12, 100, 9);
  ctx.strokeStyle = '#ffffff'; ctx.strokeRect(130, 3, 100, 9); ctx.strokeRect(130, h - 12, 100, 9);
  dessinerJoueurHumain(ctx, { x: 80, y: 240, peau: '#e0ac69' }, '#111827', '#111827', false);
  equipeA.forEach(j => dessinerJoueurHumain(ctx, j, tenueA.principal, tenueA.secondaire, j.actif));
  equipeB.forEach(j => dessinerJoueurHumain(ctx, j, tenueB.principal, tenueB.secondaire, false));
  ctx.beginPath(); ctx.arc(ballon.x + 1, ballon.y + 2, 4.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
  ctx.beginPath(); ctx.arc(ballon.x, ballon.y, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.2; ctx.stroke();
    }

  // Lignes blanches du terrain
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.beginPath();
  ctx.moveTo(12, h / 2);
  ctx.lineTo(w - 12, h / 2);
  ctx.stroke();

  // Rond central
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 42, 0, Math.PI * 2);
  ctx.stroke();

  // Surfaces de réparation et filets de buts
  ctx.strokeRect(95, 12, 170, 65);
  ctx.strokeRect(95, h - 77, 170, 65);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(130, 3, 100, 9);
  ctx.fillRect(130, h - 12, 100, 9);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(130, 3, 100, 9);
  ctx.strokeRect(130, h - 12, 100, 9);

  // Arbitre central en noir
  dessinerJoueurHumain(ctx, { x: 80, y: 240, pas: 0, peau: '#e0ac69' }, '#111827', '#111827', false);

  // Joueurs Équipe A & B avec apparence humaine
  equipeA.forEach(j => dessinerJoueurHumain(ctx, j, tenueA.principal, tenueA.secondaire, j.actif));
  equipeB.forEach(j => dessinerJoueurHumain(ctx, j, tenueB.principal, tenueB.secondaire, false));

  // Ballon avec ombre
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
// 7. JOYSTICK TACTILE & PLEIN ÉCRAN (CORRIGÉ MOBILE)
// =========================================================
// VARIABLE GLOBALE - À METTRE UNE SEULE FOIS EN HAUT DU FICHIER
let gameState = 'idle'; // idle, walkout, lineup, kickoff, playing
let joyInput = { dx: 0, dy: 0, actif: false };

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
    if (gameState !== 'playing') return; // bloque hors match
    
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
    if (e.touches && e.touches[0]) {
      gererMouvement(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  zone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches && e.touches[0]) {
      gererMouvement(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });
  
  zone.addEventListener('touchend', resetJoy);
  zone.addEventListener('mousedown', (e) => gererMouvement(e.clientX, e.clientY));
  window.addEventListener('mousemove', (e) => { if (joyInput.actif) gererMouvement(e.clientX, e.clientY); });
  window.addEventListener('mouseup', resetJoy);
    }
function dessinerJoueurHumain(ctx, joueur, couleurMaillot, couleurShort, estActif) {
  const {x, y} = joueur;
  const peau = joueur.peau || '#e0ac69';
  ctx.beginPath(); ctx.ellipse(x, y+8, 6, 2, 0, 0, Math.PI*2); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y-8, 5, 0, Math.PI*2); ctx.fillStyle = peau; ctx.fill();
  ctx.fillStyle = couleurMaillot; ctx.fillRect(x-4, y-5, 8, 10);
  ctx.fillStyle = couleurShort; ctx.fillRect(x-3, y+5, 6, 5);
  ctx.fillStyle = peau; ctx.fillRect(x-3, y+10, 2, 5); ctx.fillRect(x+1, y+10, 2, 5); ctx.fillRect(x-6, y-2, 2, 7); ctx.fillRect(x+4, y-2, 2, 7);
  if(estActif){ ctx.strokeStyle = '#00ff00'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI*2); ctx.stroke(); }
}

function dessinerPublic(ctx, w, h) { 
  ctx.fillStyle = 'rgba(200,200,200,0.7)'; 
  for(let i=0; i<300; i++){ ctx.fillRect(Math.random() * w, Math.random() * 60 + 5, 2, 2); } 
}

function dessinerTexteCentre(texte, offsetY = 0, taille=24){
  const canvas = document.getElementById('stade'); 
  const ctx = canvas.getContext('2d'); 
  ctx.fillStyle = '#ffffff'; 
  ctx.font = `bold ${taille}px Arial`; 
  ctx.textAlign = 'center'; 
  ctx.fillText(texte, canvas.width/2, canvas.height/2 + offsetY); 
}

function playSound(nom) { try { new Audio(`assets/audio/${nom}.mp3`).play().catch(()=>{}); } catch(e){} }

function lancerSequencePreMatch() { 
  gameState = 'walkout'; 
  playSound('crowd'); 
  let timer = 5; 
  const interval = setInterval(() => { 
    timer--; 
    dessinerStadeUltraRealiste(); 
    dessinerTexteCentre(`ENTREE DES EQUIPES... ${timer}s`); 
    equipeA.forEach(j => j.y -= 3); 
    equipeB.forEach(j => j.y += 3); 
    if(timer <= 0) { clearInterval(interval); lancerEcranFormation(); } 
  }, 1000); 
}

function lancerEcranFormation() { 
  gameState = 'lineup'; 
  const canvas = document.getElementById('stade'); 
  const ctx = canvas.getContext('2d'); 
  ctx.fillStyle = 'rgba(0,0,0,0.8)'; 
  ctx.fillRect(0,0,canvas.width, canvas.height); 
  dessinerTexteCentre("COMPOSITION : 4-3-3", -10); 
  dessinerTexteCentre("FRANCE VS BRESIL", 20, 20); 
  setTimeout(() => { lancerCoupEnvoi(); }, 3000); 
}

function lancerCoupEnvoi() { 
  gameState = 'kickoff'; 
  playSound('whistle'); 
  const canvas = document.getElementById('stade'); 
  ballon.x = canvas.width / 2; 
  ballon.y = canvas.height / 2; 
  dessinerStadeUltraRealiste(); 
  dessinerTexteCentre("COUP D'ENVOI !", 0, 30); 
  setTimeout(() => { gameState = 'playing'; activerPremierPasse(); }, 1500); 
}

function activerPremierPasse() { 
  const joueurCentre = equipeA.find(j => j.actif); 
  if(joueurCentre){ ballon.x = joueurCentre.x + 15; ballon.y = joueurCentre.y; playSound('kick'); } 
    }

  zone.addEventListener('touchend', resetJoy);
  zone.addEventListener('mousedown', (e) => gererMouvement(e.clientX, e.clientY));
  window.addEventListener('mousemove', (e) => { if (joyInput.actif) gererMouvement(e.clientX, e.clientY); });
  window.addEventListener('mouseup', resetJoy);
}

function togglePleinEcran() {
  const container = document.getElementById('game-container');
  const btnExit = document.getElementById('btn-exit-fs');
  if (!container) return;

  const estPleinEcran = container.classList.toggle('fullscreen-mode');
  if (estPleinEcran) {
    container.style.position = 'fixed';
    container.style.top = '0';
    container.style.left = '0';
    container.style.width = '100vw';
    container.style.height = '100vh';
    container.style.zIndex = '9999';
    container.style.background = '#020617';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.justifyContent = 'space-between';
    if (btnExit) btnExit.classList.remove('hidden');
  } else {
    container.style = '';
    if (btnExit) btnExit.classList.add('hidden');
  }
}

// =========================================================
// 8. TOURNOIS, COUPE DU MONDE, TENUES & MON CLUB
// =========================================================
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
