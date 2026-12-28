/* Motion: small spring physics helper for the album cleanup gesture UI. */
(function () {
  'use strict';

  var SUBSTEP = 1 / 240;
  var MAX_DT = 0.064;

  function reducedMotion() {
    try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (e) { return false; }
  }

  function Spring(opts) {
    opts = opts || {};
    this.onUpdate = opts.onUpdate || function () {};
    this.onRest = opts.onRest || function () {};
    this.to = opts.to || 0;
    this.damping = opts.damping == null ? 1 : opts.damping;
    this.response = opts.response == null ? 0.35 : opts.response;
    this.x = opts.from || 0;
    this.v = opts.velocity || 0;
    this.stopped = false;
    this.raf = 0;
    this.last = 0;
    if (Motion.reduced) {
      this.x = this.to;
      this.v = 0;
      this.onUpdate(this.x);
      this.stopped = true;
      var self = this;
      setTimeout(function () { self.onRest(); }, 0);
      return;
    }
    this.last = performance.now();
    this.tick = this.tick.bind(this);
    this.raf = requestAnimationFrame(this.tick);
  }

  Spring.prototype.tick = function (now) {
    if (this.stopped) return;
    var dt = Math.min(MAX_DT, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    var omega = 2 * Math.PI / Math.max(0.06, this.response);
    var zeta = this.damping;
    var remaining = dt;
    while (remaining > 1e-9) {
      var h = Math.min(SUBSTEP, remaining);
      var a = -omega * omega * (this.x - this.to) - 2 * zeta * omega * this.v;
      this.v += a * h;
      this.x += this.v * h;
      remaining -= h;
    }
    if (Math.abs(this.x - this.to) < 0.12 && Math.abs(this.v) < 0.6) {
      this.x = this.to;
      this.v = 0;
      this.stopped = true;
      this.raf = 0;
      this.onUpdate(this.x);
      this.onRest();
      return;
    }
    this.onUpdate(this.x);
    this.raf = requestAnimationFrame(this.tick);
  };

  Spring.prototype.stop = function () {
    if (this.stopped) return;
    this.stopped = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  };

  Spring.prototype.setTarget = function (to, velocity) {
    this.to = to;
    if (velocity != null) this.v = velocity;
    if (this.stopped) {
      this.x = to;
      this.v = 0;
      this.onUpdate(this.x);
      this.onRest();
      return;
    }
    this.last = performance.now();
  };

  var Motion = {
    Spring: Spring,
    project: function (v, d) {
      d = d == null ? 0.998 : d;
      return (v / 1000) * d / (1 - d);
    },
    rubberband: function (overshoot, dim, constant) {
      constant = constant == null ? 0.55 : constant;
      if (!overshoot || !dim || overshoot * dim <= 0) return 0;
      return overshoot * dim * constant / (dim + constant * Math.abs(overshoot));
    }
  };

  Object.defineProperty(Motion, 'reduced', { get: reducedMotion });
  window.Motion = Motion;
})();
