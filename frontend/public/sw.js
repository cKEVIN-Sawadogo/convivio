// LE SERVICE WORKER DE CONVIVIO — les notifications, et RIEN d'autre
// (ADR-011, 2026-11-24 ; serveur : backend/notifications.py, push_web.py).
//
// Il ne met rien en cache et n'intercepte aucune requête : un service worker
// qui cache peut servir un vieux site après un déploiement, et ce n'est pas
// son rôle ici. Il reçoit le message chiffré, l'affiche, et répond aux
// boutons « Accepter / Retirer » sans ouvrir l'application.
//
// Les boutons : le service worker n'a pas la session de l'organisateur. La
// notification porte un jeton signé (propre à ce compte, cette fête, ces
// photos, 72 h) ; le serveur revérifie l'accès. Si le bouton échoue (jeton
// expiré, plus d'accès, pas de réseau), on ouvre la page où décider.
// iPhone n'affiche pas les boutons : toucher la notification ouvre la page.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corps: e.data ? e.data.text() : "" }; }
  const actions = Array.isArray(d.actions) ? d.actions.map((a) => ({ action: a.action, title: a.titre })) : [];
  e.waitUntil(self.registration.showNotification(d.titre || "Convivio", {
    body: d.corps || "",
    // Une étiquette PAR événement (choix de Christian) : chaque notification
    // s'ajoute aux autres au lieu de remplacer la précédente.
    tag: d.tag || undefined,
    icon: "/icone-192.png",
    badge: "/badge-96.png",
    data: { url: d.url || "/mes-fetes", jeton: d.jeton || null },
    actions,
  }));
});

function ouvrir(url) {
  const cible = new URL(url, self.location.origin).href;
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((fenetres) => {
    for (const f of fenetres) {
      // Une fenêtre de Convivio est déjà ouverte : on la met devant (d'abord,
      // tant que le toucher compte comme un geste de l'utilisateur), puis on
      // l'emmène à la bonne page.
      if (new URL(f.url).origin === self.location.origin) {
        return f.focus().then((g) => (g || f).navigate(cible)).catch(() => self.clients.openWindow(cible));
      }
    }
    return self.clients.openWindow(cible);
  });
}

self.addEventListener("notificationclick", (e) => {
  const n = e.notification;
  const { url, jeton } = n.data || {};
  n.close();
  if (e.action && jeton) {
    e.waitUntil(
      fetch("/api/push/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jeton, decision: e.action }),
      }).then((r) => (r.ok ? null : ouvrir(url))).catch(() => ouvrir(url)),
    );
    return;
  }
  e.waitUntil(ouvrir(url));
});
