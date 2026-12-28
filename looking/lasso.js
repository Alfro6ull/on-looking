// Keep each outline in image pixels. Replace arrays on edits so the applied
// selection stays untouched if the user cancels this draft.
class Lasso {
  constructor(photo, path) {
    this.photo = photo;
    this.paths = MuseumRegion.paths(path);
    this.subtract = false;
  }
  get shape() {
    if (this.stroke || !this.paths.length) return null;
    return this.paths.length === 1 ? this.paths[0] : this.paths;
  }
  point(x, y, {ix, iy, iw, ih}) {
    return [
      Math.round(cut((x - ix) / iw, 0, 1) * this.photo.displayWidth),
      Math.round(cut((y - iy) / ih, 0, 1) * this.photo.displayHeight)
    ];
  }
  contains(x, y) {
    return MuseumRegion.contains(this.paths,x,y);
  }
  get cuts() {
    return this.paths.filter(step => step.subtract).length;
  }
  tool(subtract) {
    if (this.stroke || (subtract && !this.paths.length)) return;
    this.cancel();
    this.subtract = subtract;
  }
  down(d, geo) {
    this.cancel();
    d.origin = this.point(d.x, d.y, geo);
    if (!this.subtract && this.contains(...d.origin)) {
      d.kind = 'slide';
      // A cut can span several contours. Keep it aligned when moving the
      // edited selection. Separate, uncut loops still move independently.
      d.original = this.paths;
      d.index = this.cuts ? -1 : this.paths.findLastIndex(path => MuseumRegion.contains(path,...d.origin));
      d.box = MuseumRegion.box(d.index < 0 ? d.original : d.original[d.index], true);
    } else {
      d.kind = 'trace';
      this.stroke = d.origin.slice();
    }
  }
  move(d, x, y, geo) {
    const [u, v] = this.point(x, y, geo);
    if (d.kind === 'slide') {
      const [a, b, r, t] = d.box;
      const dx = cut(u - d.origin[0], -a, this.photo.displayWidth - r);
      const dy = cut(v - d.origin[1], -b, this.photo.displayHeight - t);
      this.paths = d.original.map((step,i) => {
        if (d.index >= 0 && i !== d.index) return step;
        const moved = (step.subtract || step).map((n,j) => n + (j % 2 ? dy : dx));
        return step.subtract ? {subtract:moved} : moved;
      });
    } else {
      const p = this.stroke;
      if (p.at(-2) !== u || p.at(-1) !== v) p.push(u, v);
      if (p.length > 8192) this.stroke = this.simplify(geo);
    }
  }
  cancel(d) {
    if (d?.original) this.paths = d.original;
    this.stroke = this.cursor = this.error = null;
  }
  redraw() {
    if (this.stroke) {
      this.cancel();
      return;
    }
    this.cancel();
    [this.previous, this.paths] = this.paths.length ? [this.paths, []] : [null, this.previous || []];
    this.subtract = false;
  }
  undo() {
    this.cancel();
    if (this.paths.length === 1) this.redraw();
    else this.paths = this.paths.slice(0, -1);
  }
  // Douglas–Peucker in display units. Keep sharp notches in the silhouette
  // and bound the amount of data stored in a share link.
  simplify(geo) {
    const p = this.stroke;
    const limit = MuseumRegion.maxVertices * 2;
    let result, tolerance = .6 * this.photo.displayWidth / geo.iw;
    do {
      const last = p.length - 2;
      const keep = new Set([0, last]), stack = [[0, last]];
      while (stack.length) {
        const [a,b] = stack.pop();
        const dx = p[b] - p[a], dy = p[b+1] - p[a+1], length = dx*dx + dy*dy;
        let far, max = tolerance*tolerance;
        for (let i = a+2; i < b; i += 2) {
          const x = p[i] - p[a], y = p[i+1] - p[a+1];
          const t = length ? cut((x*dx + y*dy) / length, 0, 1) : 0;
          const d = (x-t*dx)**2 + (y-t*dy)**2;
          if (d > max) { far = i; max = d; }
        }
        if (far) {
          keep.add(far);
          stack.push([a,far], [far,b]);
        }
      }
      result = [...keep].sort((a,b) => a-b).flatMap(i => [p[i],p[i+1]]);
      tolerance *= 1.6;
    } while (result.length > limit);
    return result;
  }
  finish(geo) {
    if (!this.stroke) return;
    const path = this.simplify(geo);
    if (path[0] === path.at(-2) && path[1] === path.at(-1)) path.splice(-2);
    this.cancel();
    if (this.paths.length >= MuseumRegion.maxPaths) {
      this.error = '加选和减选合计最多 ' + MuseumRegion.maxPaths + ' 圈。';
    } else if (path.length >= 6 && MuseumRegion.valid(this.photo, path)) {
      const next = [...this.paths, this.subtract ? {subtract:path} : path];
      if (this.subtract) {
        this.error = MuseumRegion.checkCut(next);
        if (this.error) return;
      }
      this.paths = next;
      this.previous = null;
    } else {
      this.error = '请沿轮廓画一圈，圈出一块区域。';
    }
  }
  key(e, dp, geo) {
    if (this.stroke && !this.cursor) return;
    if (dp || e.key === ' ') {
      const {w,h,iw,ih,ix,iy} = geo;
      const [x,y] = this.cursor || [w/2,h/2];
      const step = e.shiftKey ? 20 : 3;
      this.cursor = [cut(x+(dp?.[0] || 0)*step, Math.max(0,ix), Math.min(w,ix+iw)),
        cut(y+(dp?.[1] || 0)*step, Math.max(0,iy), Math.min(h,iy+ih))];
      if (!dp && !e.repeat) {
        this.error = null;
        this.stroke ||= [];
        this.stroke.push(...this.point(...this.cursor,geo));
      }
    } else if (e.key === 'Backspace' && this.stroke) {
      this.stroke.splice(-2);
      if (!this.stroke.length) this.cancel();
    } else if (e.key === 'Backspace' && !e.repeat) {
      this.undo();
    } else if (e.key === 'Enter' && !e.repeat) {
      if (this.stroke) this.finish(geo);
      else $('[data-act=useCrop]').click();
    }
  }
  paint(ctx, {ix,iy,iw,ih,w,h}) {
    const sx = iw / this.photo.displayWidth, sy = ih / this.photo.displayHeight;
    ctx.save();
    const outline = (line, subtract = false) => {
      ctx.save();
      if (subtract) ctx.setLineDash([6,4]);
      ctx.strokeStyle = '#14120ee6';
      ctx.lineWidth = 3.5;
      ctx.stroke(line);
      ctx.strokeStyle = subtract ? '#ffca8c' : 'white';
      ctx.lineWidth = 1.6;
      ctx.stroke(line);
      ctx.restore();
    };
    const lineFor = p => {
      const line = new Path2D();
      line.moveTo(ix + p[0]*sx, iy + p[1]*sy);
      for (let i=2; i<p.length; i+=2) line.lineTo(ix + p[i]*sx, iy + p[i+1]*sy);
      return line;
    };
    const lines = this.paths.map(step => lineFor(step.subtract || step));
    ctx.lineJoin = 'round';
    for (const line of lines) line.closePath();
    if (lines.length) {
      // Paint an opaque mask, then dim it once. Repeated cuts must not
      // darken the same pixels twice, and adding a loop must clear the shade.
      const layer = this.layer ||= document.createElement('canvas');
      if (layer.width !== ctx.canvas.width) layer.width = ctx.canvas.width;
      if (layer.height !== ctx.canvas.height) layer.height = ctx.canvas.height;
      const shade = layer.getContext('2d');
      shade.setTransform(ctx.getTransform());
      shade.globalCompositeOperation = 'source-over';
      shade.fillStyle = '#100e0b';
      shade.fillRect(0,0,w,h);
      lines.forEach((line,i) => {
        shade.globalCompositeOperation = this.paths[i].subtract ? 'source-over' : 'destination-out';
        shade.fill(line,'evenodd');
      });
      ctx.save();
      ctx.globalAlpha = this.stroke && !this.subtract ? .18 : .48;
      ctx.drawImage(layer,0,0,w,h);
      ctx.restore();
    }
    lines.forEach((line,i) => outline(line, !!this.paths[i].subtract));
    if (this.stroke) {
      const p = this.stroke;
      outline(lineFor(p), this.subtract);
      const close = new Path2D();
      close.moveTo(ix + p.at(-2)*sx, iy + p.at(-1)*sy);
      if (this.cursor) close.lineTo(...this.cursor);
      close.lineTo(ix + p[0]*sx, iy + p[1]*sy);
      ctx.setLineDash([4,5]);
      outline(close, this.subtract);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(ix + p[0]*sx, iy + p[1]*sy, 4, 0, 2*Math.PI);
      ctx.fillStyle = this.subtract ? '#ffca8c' : 'white';
      ctx.fill();
      ctx.strokeStyle = '#221e1a';
      ctx.stroke();
    }
    if (this.cursor) {
      const dot = new Path2D();
      dot.arc(...this.cursor, 5, 0, 2*Math.PI);
      outline(dot);
    }
    ctx.restore();
  }
}
