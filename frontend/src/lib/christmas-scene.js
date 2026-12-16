var PALETTES = {
  gold: { light: '#e8c785', leaf: '#72ad87', accent: '#fff1c4' },
  rose: { light: '#efaaa1', leaf: '#72a68f', accent: '#ffe0cf' },
  ice: { light: '#abcfd9', leaf: '#6caca3', accent: '#e4f4ee' }
};
function random(seed) {
  return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
function roundedRect(ctx, x, y, w, h, radius) {
  var r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function cover(ctx, image, x, y, width, height) {
  var ratio = Math.max(width / image.width, height / image.height);
  var sw = width / ratio, sh = height / ratio;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, width, height);
}
function Scene(canvas, options) {
  options = options || {};
  this.canvas = canvas; this.ctx = canvas.getContext('2d');
  this.resolvePath = options.resolvePath || function (p) { return p; };
  this.requestFrame = options.requestFrame || function (fn) { return canvas.requestAnimationFrame ? canvas.requestAnimationFrame(fn) : requestAnimationFrame(fn); };
  this.cancelFrame = options.cancelFrame || function (id) { if (canvas.cancelAnimationFrame) canvas.cancelAnimationFrame(id); else cancelAnimationFrame(id); };
  this.palette = 'gold'; this.angle = 0.1; this.pauseUntil = 0; this.active = false;
  this.images = {}; this.photos = []; this.hitboxes = []; this.elapsed = 0; this.lastTime = 0;
  this.points = []; this.snow = []; this.stars = []; this.loadGeneration = 0;
  this.snowMode = 'light'; this.fireworks = [];
  var rand = random(25122026);
  for (var i = 0; i < 1150; i++) {
    var u = Math.pow(rand(), 0.77), a = rand() * Math.PI * 2;
    var r = (0.025 + 0.38 * Math.pow(u, 0.9)) * (0.5 + rand() * 0.5);
    this.points.push({ u: u, x: Math.cos(a) * r, z: Math.sin(a) * r,
      size: 0.3 + rand() * 0.9, twinkle: rand() * 6.28, ribbon: false });
  }
  for (var j = 0; j < 330; j++) {
    var t = j / 330, theta = t * Math.PI * 8 + 0.5;
    var radius = 0.025 + 0.39 * Math.pow(t, 0.9);
    this.points.push({ u: t, x: Math.cos(theta) * radius, z: Math.sin(theta) * radius,
      size: 0.65 + rand() * 0.7, twinkle: rand() * 6.28, ribbon: true });
  }
  for (var k = 0; k < 96; k++) this.snow.push({ x: rand(), y: rand(), speed: 0.015 + rand() * 0.025, size: 0.45 + rand() * 1.1, phase: rand() * 6.28 });
  for (var s = 0; s < 30; s++) this.stars.push({ x: rand(), y: rand(), a: 0.08 + rand() * 0.3, phase: rand() * 6.28 });
  this.resize(options.width || 375, options.height || 340, options.dpr || 1);
}
Scene.prototype.resize = function (width, height, dpr) {
  this.width = width; this.height = height; this.dpr = Math.min(dpr || 1, 2);
  this.canvas.width = Math.round(width * this.dpr); this.canvas.height = Math.round(height * this.dpr);
  this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.draw();
};
Scene.prototype.setPalette = function (id) { this.palette = PALETTES[id] ? id : 'gold'; this.draw(); };
Scene.prototype.setSnow = function (mode) { this.snowMode = ['off', 'light', 'heavy'].includes(mode) ? mode : 'light'; this.draw(); };
Scene.prototype.burst = function (x, y, delay) {
  var colors = [PALETTES[this.palette].light, '#f0b1a0', '#acd2d2', '#f4e7c1'];
  var sparks = [];
  for (var i = 0; i < 30; i++) sparks.push({ angle: i / 30 * Math.PI * 2 + Math.random() * 0.15, radius: 25 + Math.random() * 60, color: colors[i % colors.length] });
  this.fireworks.push({ x: Math.max(15, Math.min(this.width - 15, x)), y: Math.max(20, Math.min(this.height - 25, y)), started: this.elapsed + (delay || 0), sparks: sparks });
  this.fireworks = this.fireworks.slice(-5);
};
Scene.prototype.drawFireworks = function () {
  var ctx = this.ctx, now = this.elapsed;
  this.fireworks = this.fireworks.filter(function (burst) { return now - burst.started < 1450; });
  this.fireworks.forEach(function (burst) {
    var t = (now - burst.started) / 1450;
    if (t < 0) return;
    var reach = 1 - Math.pow(1 - t, 2), tail = 1 - Math.pow(1 - Math.max(0, t - 0.05), 2);
    ctx.globalAlpha = Math.pow(1 - t, 1.3); ctx.lineWidth = 1.4;
    burst.sparks.forEach(function (spark) {
      var dx = Math.cos(spark.angle) * spark.radius, dy = Math.sin(spark.angle) * spark.radius;
      var x = burst.x + dx * reach, y = burst.y + dy * reach + t * t * 24;
      ctx.strokeStyle = spark.color; ctx.fillStyle = spark.color;
      ctx.beginPath(); ctx.moveTo(burst.x + dx * tail, burst.y + dy * tail + t * t * 24); ctx.lineTo(x, y); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 1, 0, Math.PI * 2); ctx.fill();
    });
  });
  ctx.globalAlpha = 1;
};
Scene.prototype.setPhotos = function (photos) {
  var self = this, generation = ++this.loadGeneration;
  this.photos = photos.slice(0, 6).map(function (photo) { return Object.assign({}, photo); });
  var pending = this.photos.map(function (photo) {
    if (self.images[photo.path]) return Promise.resolve();
    return new Promise(function (resolve) {
      var image = self.canvas.createImage ? self.canvas.createImage() : new Image();
      image.onload = function () { if (generation === self.loadGeneration) { self.images[photo.path] = image; self.draw(); } resolve(); };
      image.onerror = function () { resolve(); };
      image.src = self.resolvePath(photo.path);
    });
  });
  return Promise.all(pending);
};
Scene.prototype.drag = function (dx) { this.angle += dx * 0.008; this.pauseUntil = Date.now() + 4000; this.draw(); };
Scene.prototype.project = function (x, z, u, height, top, cos, sin) {
  var rx = (x * cos - z * sin) * height, rz = (x * sin + z * cos) * height;
  var scale = 620 / (620 - rz);
  return { x: this.width / 2 + rx * scale, y: top + u * height + rz * 0.07, z: rz, scale: scale };
};
Scene.prototype.draw = function () {
  var ctx = this.ctx, w = this.width, h = this.height, time = this.elapsed / 1000;
  var pixelWidth = Math.round(w * this.dpr), pixelHeight = Math.round(h * this.dpr);
  if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
  if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
  // The H5 canvas component may reset its backing-store transform after mounting.
  ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  var palette = PALETTES[this.palette], height = Math.min(h * 0.78, w * 0.87), top = h * 0.105;
  var cos = Math.cos(this.angle), sin = Math.sin(this.angle), self = this;
  ctx.globalAlpha = 1; ctx.fillStyle = '#09231e'; ctx.fillRect(0, 0, w, h);
  var glow = ctx.createRadialGradient(w / 2, h * 0.53, 0, w / 2, h * 0.53, w * 0.58);
  glow.addColorStop(0, '#1c4934'); glow.addColorStop(0.55, '#103325'); glow.addColorStop(1, '#09231e');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  this.stars.forEach(function (star) {
    ctx.globalAlpha = star.a * (0.7 + Math.sin(time * 0.7 + star.phase) * 0.3);
    ctx.fillStyle = '#e5dcc0'; ctx.fillRect(star.x * w, star.y * h, 0.8, 0.8);
  });
  ctx.globalAlpha = 0.45; ctx.strokeStyle = '#8b8553'; ctx.lineWidth = 0.45;
  ctx.beginPath(); ctx.ellipse(w / 2, top + height + 9, height * 0.39, 8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.1; ctx.fillStyle = palette.light;
  ctx.beginPath(); ctx.ellipse(w / 2, top + height + 9, height * 0.25, 4, 0, 0, Math.PI * 2); ctx.fill();
  var objects = this.points.map(function (point) {
    var pos = self.project(point.x, point.z, point.u, height, top, cos, sin);
    pos.point = point; return pos;
  });
  var anchors = [{ u: 0.32, a: 2.7 }, { u: 0.48, a: 0.18 }, { u: 0.68, a: 2.87 }, { u: 0.81, a: 0.17 }, { u: 0.56, a: 4.68 }, { u: 0.87, a: 1.46 }];
  this.photos.forEach(function (photo, index) {
    var a = anchors[index], radius = (0.025 + 0.38 * Math.pow(a.u, 0.9)) * 1.13;
    var pos = self.project(Math.cos(a.a) * radius, Math.sin(a.a) * radius, a.u, height, top, cos, sin);
    pos.photo = photo; pos.index = index; objects.push(pos);
  });
  objects.sort(function (a, b) { return a.z - b.z; }); this.hitboxes = [];
  objects.forEach(function (item) {
    if (item.point) {
      var p = item.point, pulse = 0.7 + Math.sin(time * 1.1 + p.twinkle) * 0.3;
      ctx.globalAlpha = (p.ribbon ? 0.8 : 0.36) * pulse * (item.z < 0 ? 0.55 : 1);
      ctx.fillStyle = p.ribbon ? palette.light : palette.leaf;
      ctx.beginPath(); ctx.arc(item.x, item.y, p.size * item.scale, 0, Math.PI * 2); ctx.fill();
      if (p.ribbon && p.size > 1.2 && item.z > 0 && pulse > 0.93) {
        ctx.globalAlpha = 0.42; ctx.strokeStyle = palette.accent; ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(item.x - 2.8, item.y); ctx.lineTo(item.x + 2.8, item.y); ctx.moveTo(item.x, item.y - 2.8); ctx.lineTo(item.x, item.y + 2.8); ctx.stroke();
      }
    } else {
      var size = Math.max(32, Math.min(47, height * 0.158)) * item.scale;
      var ph = size * 1.22, tilt = item.index % 2 ? 0.11 : -0.09;
      ctx.save(); ctx.globalAlpha = item.z < -20 ? 0.7 : 1;
      ctx.translate(item.x, item.y); ctx.rotate(tilt);
      ctx.strokeStyle = palette.light; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(0, -ph / 2 - 12); ctx.lineTo(0, -ph / 2 + 3); ctx.stroke();
      ctx.shadowColor = 'rgba(0, 10, 4, 0.5)'; ctx.shadowBlur = 9; ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#f2ead7'; roundedRect(ctx, -size / 2, -ph / 2, size, ph, 1); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      var image = self.images[item.photo.path];
      if (image) cover(ctx, image, -size / 2 + 3, -ph / 2 + 3, size - 6, ph - 13);
      else { ctx.fillStyle = '#769580'; ctx.fillRect(-size / 2 + 3, -ph / 2 + 3, size - 6, ph - 13); }
      ctx.fillStyle = '#8b8a6c'; ctx.textAlign = 'center'; ctx.font = '5.8px sans-serif';
      ctx.fillText('圣诞留念', 0, ph / 2 - 3.5); ctx.restore();
      self.hitboxes.push({ index: item.index, x: item.x - size / 2, y: item.y - ph / 2, width: size, height: ph });
    }
  });
  var starY = top - 4;
  ctx.globalAlpha = 0.58;
  var halo = ctx.createRadialGradient(w / 2, starY, 1, w / 2, starY, 33);
  halo.addColorStop(0, palette.light); halo.addColorStop(1, 'rgba(223, 197, 150, 0)');
  ctx.fillStyle = halo; ctx.fillRect(w / 2 - 33, starY - 33, 66, 66);
  ctx.globalAlpha = 1; ctx.fillStyle = palette.accent; ctx.beginPath();
  for (var n = 0; n < 10; n++) { var r = n % 2 ? 4.8 : 11.5, a = n * Math.PI / 5 - Math.PI / 2; var x = w / 2 + Math.cos(a) * r, y = starY + Math.sin(a) * r; if (!n) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  ctx.closePath(); ctx.fill();
  var snowCount = this.snowMode === 'off' ? 0 : this.snowMode === 'heavy' ? 96 : 38;
  this.snow.slice(0, snowCount).forEach(function (flake) {
    var y = (flake.y + time * flake.speed * (self.snowMode === 'heavy' ? 1.5 : 1)) % 1;
    ctx.globalAlpha = 0.15 + flake.size * 0.18; ctx.fillStyle = '#e6e5cc';
    ctx.beginPath(); ctx.arc(flake.x * w + Math.sin(time * 0.2 + flake.phase) * 9, y * h, flake.size, 0, Math.PI * 2); ctx.fill();
  });
  this.drawFireworks();
  ctx.globalAlpha = 1;
};
Scene.prototype.hitTest = function (x, y) {
  for (var i = this.hitboxes.length - 1; i >= 0; i--) { var b = this.hitboxes[i]; if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return b.index; }
  return -1;
};
Scene.prototype.start = function () {
  if (this.active) return; this.active = true; this.lastTime = 0;
  var self = this;
  function frame(timestamp) {
    if (!self.active) return;
    if (!self.lastTime || timestamp - self.lastTime >= 32) {
      var dt = self.lastTime ? Math.min(timestamp - self.lastTime, 80) : 33;
      self.lastTime = timestamp; self.elapsed += dt;
      if (Date.now() > self.pauseUntil) self.angle += dt * 0.0001;
      self.draw();
    }
    self.frame = self.requestFrame(frame);
  }
  this.frame = this.requestFrame(frame);
};
Scene.prototype.stop = function () { this.active = false; if (this.frame !== undefined) this.cancelFrame(this.frame); };
Scene.prototype.dispose = function () { this.stop(); this.loadGeneration++; this.images = {}; this.photos = []; this.fireworks = []; };
function wrapText(ctx, text, maxWidth) {
  var lines = [], line = '';
  Array.from(text).forEach(function (character) {
    if (character === '\n') { lines.push(line); line = ''; }
    else if (ctx.measureText(line + character).width > maxWidth && line) { lines.push(line); line = character; }
    else line += character;
  });
  if (line) lines.push(line); return lines;
}
function drawPostcard(ctx, image, options) {
  var w = options.width || 750, h = options.height || 1200;
  ctx.fillStyle = '#f5f2e9'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center'; ctx.fillStyle = '#647469'; ctx.font = '20px sans-serif';
  ctx.fillText(options.year + ' 年 12 月 25 日', w / 2, 73);
  ctx.fillStyle = '#234c37'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('圣诞快乐', w / 2, 143);
  var ratio = Math.min((w - 90) / image.width, 680 / image.height);
  var iw = image.width * ratio, ih = image.height * ratio;
  ctx.drawImage(image, (w - iw) / 2, 185 + (680 - ih) / 2, iw, ih);
  ctx.strokeStyle = '#d9ddcf'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(90, 908); ctx.lineTo(w - 90, 908); ctx.stroke();
  ctx.fillStyle = '#647469'; ctx.font = '21px sans-serif'; ctx.fillText('给 ' + (options.recipient || '特别的你'), w / 2, 949);
  ctx.fillStyle = '#283d30'; ctx.font = '27px sans-serif';
  wrapText(ctx, options.message, w - 150).slice(0, 3).forEach(function (line, index) { ctx.fillText(line, w / 2, 999 + index * 37); });
  ctx.font = '17px sans-serif'; ctx.fillStyle = '#7d8c77'; ctx.fillText('照片圣诞树', w / 2, h - 53);
}
export { Scene, PALETTES, drawPostcard, wrapText };
