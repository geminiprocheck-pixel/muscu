// Ajouté au service worker : toucher la notification ramène dans l'app.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(([ouverte]) => (ouverte ? ouverte.focus() : self.clients.openWindow('./'))),
  )
})
