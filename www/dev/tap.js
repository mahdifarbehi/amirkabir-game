// helper for shot.mjs: tap(x, y) with real pointer events on the map canvas (dev only)
window.tapMap = (x, y) => { const c = document.getElementById('map'); const o = { clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', bubbles: true, isPrimary: true };
  c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointerup', o)); return JSON.stringify(window.app.sel); };
