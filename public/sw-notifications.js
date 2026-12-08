/* Service worker listener for OS desktop notification clicks & Snooze/Dismiss actions */
self.addEventListener('notificationclick', function (event) {
  var notification = event.notification;
  var action = event.action || 'open';
  var data = (notification && notification.data) || {};
  notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      var targetClient = clientList && clientList.length > 0 ? clientList[0] : null;
      if (targetClient) {
        var focusPromise =
          action === 'dismiss' || action === 'snooze_5m'
            ? Promise.resolve(targetClient)
            : typeof targetClient.focus === 'function'
            ? targetClient.focus()
            : Promise.resolve(targetClient);
        return focusPromise.then(function () {
          try {
            targetClient.postMessage({
              type: 'PTT_NOTIF_ACTION',
              action: action,
              id: data.id,
              kind: data.kind,
              periodId: data.periodId,
              routeTarget: data.routeTarget,
            });
          } catch (e) {
            // ignore postMessage failure
          }
        });
      }
      if (action !== 'dismiss' && action !== 'snooze_5m' && self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});
