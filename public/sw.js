
self.addEventListener("push", (event) => {
  let payload = {
    title: "SMART-POND",
    body: "Anda memiliki pengingat baru.",
    url: "/notifications",
  };

  if (event.data) {
    try {
      payload = {
        ...payload,
        ...event.data.json(),
      };
    } catch {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    tag: payload.tag || "smart-pond-notification",
    data: {
      url: payload.url || "/notifications",
    },
    renotify: false,
    requireInteraction: true,
  };

  event.waitUntil(
    self.registration.showNotification(
      payload.title || "SMART-POND",
      options
    )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const target = new URL(
    event.notification.data?.url || "/notifications",
    self.location.origin
  );

  // Jangan membuka alamat eksternal.
  if (target.origin !== self.location.origin) {
    return;
  }

  event.waitUntil(
    self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    }).then(async (windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          await client.focus();

          if (client.url !== target.href) {
            await client.navigate(target.href);
          }

          return;
        }
      }

      await self.clients.openWindow(target.href);
    })
  );
});
