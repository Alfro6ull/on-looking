// Keep each outline in image pixels. Replace arrays on edits so the applied
// selection stays untouched if the user cancels this draft.
class Lasso {
  constructor(photo, path) {
    this.photo = photo;
    this.paths = MuseumRegion.paths(path);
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
    return this.paths.some(path => MuseumRegion.contains(path,x,y));
  }
  down(d, geo) {
    this.cancel();
    d.origin = this.point(d.x, d.y, geo);
    d.index = this.paths.findLastIndex(path => MuseumRegion.contains(path,...d.origin));
    if (d.index >= 0) {
      d.kind = 'slide';
      d.path = this.paths[d.index];
      d.box = MuseumRegion.box(d.path);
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
      const moved = d.path.map((n, i) => n + (i % 2 ? dy : dx));
      this.paths = this.paths.map((p,i) => i === d.index ? moved : p);
    } else {
      const p = this.stroke;
      if (p.at(-2) !== u || p.at(-1) !== v) p.push(u, v);
      if (p.length > 8192) this.stroke = this.simplify(geo);
    }
  }
  cancel(d) {
    if (d?.path) this.paths = this.paths.map((p,i) => i === d.index ? d.path : p);
    this.stroke = this.cursor = this.error = null;
  }
  redraw() {
    if (this.stroke) {
      this.cancel();
      return;
    }
    this.cancel();
    [this.previous, this.paths] = this.paths.length ? [this.paths, []] : [null, this.previous || []];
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
      this.error = '最多可圈选 ' + MuseumRegion.maxPaths + ' 处。';
    } else if (path.length >= 6 && MuseumRegion.valid(this.photo, path)) {
      this.paths = [...this.paths, path];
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
    const outline = line => {
      ctx.strokeStyle = '#14120ee6';
      ctx.lineWidth = 3.5;
      ctx.stroke(line);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 1.6;
      ctx.stroke(line);
    };
    const lineFor = p => {
      const line = new Path2D();
      line.moveTo(ix + p[0]*sx, iy + p[1]*sy);
      for (let i=2; i<p.length; i+=2) line.lineTo(ix + p[i]*sx, iy + p[i+1]*sy);
      return line;
    };
    const lines = this.paths.map(lineFor);
    ctx.lineJoin = 'round';
    for (const line of lines) line.closePath();
    if (lines.length && !this.stroke) {
      // Shade only the part outside every contour. One even-odd fill over
      // all outlines would darken the intersection of overlapping selections.
      ctx.save();
      for (const line of lines) {
        const shade = new Path2D(line);
        shade.rect(0,0,w,h);
        ctx.clip(shade, 'evenodd');
      }
      ctx.fillStyle = 'rgba(15,14,10,.42)';
      ctx.fillRect(0,0,w,h);
      ctx.restore();
    }
    lines.forEach(outline);
    if (this.stroke) {
      const p = this.stroke;
      outline(lineFor(p));
      const close = new Path2D();
      close.moveTo(ix + p.at(-2)*sx, iy + p.at(-1)*sy);
      if (this.cursor) close.lineTo(...this.cursor);
      close.lineTo(ix + p[0]*sx, iy + p[1]*sy);
      ctx.setLineDash([4,5]);
      outline(close);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(ix + p[0]*sx, iy + p[1]*sy, 4, 0, 2*Math.PI);
      ctx.fillStyle = 'white';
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
