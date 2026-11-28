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
  { id: 101, club: "Lions de Dakar", date: "Aujourd'hui", heure: "20:00", mise: 0, creeLe: Date.now() },
  { id: 102, club: "FC Lomé Stars", date: "Aujourd'hui", heure: "21:30", mise: 0.25, creeLe: Date.now() }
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

document.addEventListener("DOMContentLoaded", () => {
  if (window.Pi) {
    try {
      window.Pi.init({ version: "2.0", sandbox: true }); // Passez à false en production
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
  setInterval(verifierExpirations72h, 30000);
});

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

  // Gestion du bouton Retour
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
      document.getElementById('user-status').textContent = "✅ Connecté : @" + piUser.username;
      const btn = document.getElementById('btn-login');
      btn.textContent = "@" + piUser.username;
      btn.style.background = "#059669";
      btn.style.color = "#fff";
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
// 4. DUELS LIBRES (MISE 0.25 PI, EXPIRATION 72H, CHAT)
// =========================================================
function creerDefi() {
  const club = document.getElementById('in-equipe').value.trim();
  const date = document.getElementById('in-date').value;
  const heure = document.getElementById('in-heure').value;
  const mise = parseFloat(document.getElementById('in-mise').value);

  if (!club) {
    alert("Veuillez saisir le nom de votre club.");
    return;
  }

  executerPaiementPi(mise, `Invitation Duel Libre (${club})`, () => {
    const nouveau = {
      id: Date.now(),
      club: club,
      date: date || "Aujourd'hui",
      heure: heure || "Immédiat",
      mise: mise,
      creeLe: Date.now()
    };
    defis.unshift(nouveau);
    sauvegarderDefis();
    afficherDefis();
    document.getElementById('in-equipe').value = "";
    alert("✅ Invitation publiée ! Elle restera active pendant 72 heures.");
  });
}

function verifierExpirations72h() {
  const maintenant = Date.now();
  const actifs = [];
  let modifie = false;

  defis.forEach(d => {
    if (maintenant - (d.creeLe || maintenant) >= DUREE_72H) {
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
  const idx = defisExpires.findIndex(d => d.id === id);
  if (idx === -1) return;
  const defi = defisExpires.splice(idx, 1)[0];
  defi.creeLe = Date.now();
  defi.id = Date.now();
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
        <button type="button" class="btn-pi" onclick="accepterDefi(${d.id})">Défier</button>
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
      <button type="button" class="btn-tool" onclick="relancerDefiExpire(${d.id})">🔄 Relancer</button>
    </div>
  `).join('');
}

function accepterDefi(id) {
  const defi = defis.find(d => d.id === id);
