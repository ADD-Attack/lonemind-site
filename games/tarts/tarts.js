(() => {
  // src/vendor/animkit.module.js
  var E = {
    lin: (t) => t,
    in: (t) => t * t,
    out: (t) => 1 - (1 - t) * (1 - t),
    io: (t) => t * t * (3 - 2 * t),
    step: (t) => t < 1 ? 0 : 1,
    back: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
    bounce: (t) => t < 0.36363636363636365 ? 7.5625 * t * t : t < 0.7272727272727273 ? 7.5625 * (t -= 0.5454545454545454) * t + 0.75 : t < 0.9090909090909091 ? 7.5625 * (t -= 0.8181818181818182) * t + 0.9375 : 7.5625 * (t -= 0.9545454545454546) * t + 0.984375
  }, DEF = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, s: 1, a: 1, frame: 0 };
  function track(k, t) {
    if (typeof k == "number") return k;
    if (!(!k || !k.length)) {
      if (t <= k[0][0]) return k[0][1];
      for (let i = 1; i < k.length; i++)
        if (t <= k[i][0]) {
          let [t0, v0] = k[i - 1], [t1, v1, e] = k[i], u = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
          return v0 + (v1 - v0) * (E[e || "lin"] || E.lin)(u);
        }
      return k[k.length - 1][1];
    }
  }
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => (s ^= s << 13, s >>>= 0, s ^= s >> 17, s ^= s << 5, s >>>= 0, s / 4294967296);
  }
  var R = (r, v) => Array.isArray(v) ? v[0] + (v[1] - v[0]) * r() : v || 0, AnimKit = class _AnimKit {
    constructor(json, base) {
      this.j = json, this.base = base || "", this.img = {}, this._pcache = {};
    }
    static async load(url) {
      let j = await (await fetch(url)).json();
      return new _AnimKit(j, url.replace(/[^/]*$/, ""));
    }
    duration(id) {
      return this.j.anims[id].dur;
    }
    loops(id) {
      return !!this.j.anims[id].loop;
    }
    ids() {
      return Object.keys(this.j.anims);
    }
    async loadImages() {
      let ps = Object.entries(this.j.sprites).map(([k, s]) => new Promise((ok, no) => {
        let im = new Image();
        im.onload = () => {
          this.img[k] = im, ok();
        }, im.onerror = () => no(new Error("sprite " + s.src)), im.src = this.base + s.src;
      }));
      return await Promise.all(ps), this;
    }
    _particles(L, id, li) {
      let key = id + "#" + li;
      if (this._pcache[key]) return this._pcache[key];
      let p = L.particles, r = rng(p.seed || 1), out2 = [];
      for (let i = 0; i < p.n; i++) {
        let born = p.t0 + (p.t1 - p.t0) * (p.n > 1 ? i / (p.n - 1) : 0) * (p.even, 1) + (p.jitter ? R(r, [0, p.jitter]) : 0);
        out2.push({ born, life: R(r, p.life), x: R(r, p.x), y: R(r, p.y), vx: R(r, p.vx), vy: R(r, p.vy), rot: R(r, p.rot), vr: R(r, p.vr), s: R(r, p.s), frame: Array.isArray(p.frame) ? Math.floor(R(r, p.frame)) : p.frame || 0 });
      }
      return this._pcache[key] = out2;
    }
    sample(id, t) {
      let A = this.j.anims[id];
      if (!A) throw new Error("animkit: no anim " + id);
      A.loop ? t = (t % A.dur + A.dur) % A.dur : t = Math.min(Math.max(t, 0), A.dur);
      let out2 = [];
      return A.layers.forEach((L, li) => {
        if (L.particles) {
          let p = L.particles, g2 = p.g || 0, dr = p.drag || 0;
          for (let q of this._particles(L, id, li)) {
            let u = t - q.born;
            if (A.loop && u < 0 && (u += A.dur), u < 0 || u > q.life) continue;
            let f = dr ? (1 - Math.exp(-dr * u)) / dr : u, k = u / q.life;
            out2.push({
              sprite: p.sprite,
              frame: q.frame,
              x: q.x + q.vx * f,
              y: q.y + q.vy * f + 0.5 * g2 * u * u,
              rot: q.rot + q.vr * u,
              sx: q.s * (p.s1 != null ? 1 + (p.s1 - 1) * k : 1),
              sy: q.s * (p.s1 != null ? 1 + (p.s1 - 1) * k : 1),
              a: (p.a0 != null ? p.a0 : 1) * (p.fade === "in-out" ? Math.sin(Math.PI * k) : 1 - Math.pow(k, p.fadePow || 2)),
              blend: p.blend || "normal",
              z: p.z || 0
            });
          }
          return;
        }
        if (L.t0 != null && t < L.t0 || L.t1 != null && t > L.t1) return;
        let v = {};
        for (let k in DEF) {
          let x = track(L.tracks && L.tracks[k], t);
          v[k] = x === void 0 ? DEF[k] : x;
        }
        v.a <= 1e-3 || out2.push({ sprite: L.sprite, frame: Math.round(v.frame), x: v.x, y: v.y, rot: v.rot, sx: v.sx * v.s, sy: v.sy * v.s, a: Math.min(1, v.a), blend: L.blend || "normal", z: L.z || 0, clip: L.clip });
      }), out2.sort((a, b) => a.z - b.z);
    }
    frameRect(sp, f) {
      let s = this.j.sprites[sp];
      return s.frames ? s.frames[Math.max(0, Math.min(s.frames.length - 1, f))] : [0, 0, s.w, s.h];
    }
    draw(ctx, id, t, ox = 0, oy = 0, scale = 1) {
      for (let d of this.sample(id, t)) {
        let s = this.j.sprites[d.sprite], im = this.img[d.sprite];
        if (!im) continue;
        let [fx, fy, fw, fh] = this.frameRect(d.sprite, d.frame);
        ctx.save(), d.clip && (ctx.beginPath(), ctx.rect(ox + d.clip[0] * scale, oy + d.clip[1] * scale, d.clip[2] * scale, d.clip[3] * scale), ctx.clip()), ctx.globalAlpha = d.a, ctx.globalCompositeOperation = d.blend === "add" ? "lighter" : "source-over", ctx.translate(ox + d.x * scale, oy + d.y * scale), ctx.rotate(d.rot * Math.PI / 180), ctx.scale(d.sx * scale * (s.scale || 1), d.sy * scale * (s.scale || 1)), ctx.drawImage(im, fx, fy, fw, fh, -fw * (s.ax ?? 0.5), -fh * (s.ay ?? 0.5), fw, fh), ctx.restore();
      }
    }
  };

  // assets/tarts/tarts.anim.json
  var tarts_anim_default = {
    format: "animkit/1",
    units: "game pixels (1280x720 screen), top-down; anchors at object centres",
    fps: 30,
    sprites: {
      arena_flat: {
        src: "spr/arena_flat.png",
        w: 1280,
        h: 853,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T02 arena with the painted window light divided out (light is a separate drifting layer)"
      },
      arena: {
        src: "spr/arena.png",
        w: 1280,
        h: 853,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T02 arena as painted"
      },
      window_light: {
        src: "spr/window_light.png",
        w: 5120,
        h: 427,
        ax: 0.5,
        ay: 0.5,
        scale: 2,
        source: "T02 painted window light (low-pass of the dough luminance), shifted in 8 steps; drawn at 2x",
        frames: [
          [
            0,
            0,
            640,
            427
          ],
          [
            640,
            0,
            640,
            427
          ],
          [
            1280,
            0,
            640,
            427
          ],
          [
            1920,
            0,
            640,
            427
          ],
          [
            2560,
            0,
            640,
            427
          ],
          [
            3200,
            0,
            640,
            427
          ],
          [
            3840,
            0,
            640,
            427
          ],
          [
            4480,
            0,
            640,
            427
          ]
        ]
      },
      hole: {
        src: "spr/hole.png",
        w: 240,
        h: 240,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T02 slate margin, tiled into a cut-hole patch with a dark inner lip"
      },
      wheel: {
        src: "spr/wheel.png",
        w: 110,
        h: 31,
        ax: 0.62,
        ay: 0.5,
        scale: 1,
        source: "T03 view 1, from above pointing right (anchor on the wheel hub)"
      },
      wheel_boost: {
        src: "spr/wheel_boost.png",
        w: 150,
        h: 33,
        ax: 0.7,
        ay: 0.5,
        scale: 1,
        source: "T03 view 5, flour-boost pose"
      },
      wheel_side: {
        src: "spr/wheel_side.png",
        w: 149,
        h: 64,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T03 view 4, side"
      },
      crimp_tile: {
        src: "spr/crimp_tile.png",
        w: 21,
        h: 26,
        ax: 0,
        ay: 0.5,
        scale: 1,
        period: 21,
        source: "T04 straight crimp line, one 92 px period (tiles)"
      },
      crimp_curve: {
        src: "spr/crimp_curve.png",
        w: 160,
        h: 149,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T04 curved crimp line"
      },
      lifted_piece: {
        src: "spr/lifted_piece.png",
        w: 230,
        h: 207,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T04 lifted-out piece with spices on it"
      },
      flour_puff: {
        src: "spr/flour_puff.png",
        w: 200,
        h: 199,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T04 flour puff"
      },
      anise: {
        src: "spr/anise.png",
        w: 46,
        h: 45,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T05 star anise"
      },
      nutmeg: {
        src: "spr/nutmeg.png",
        w: 62,
        h: 65,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T05 nutmeg"
      },
      nutmeg_split: {
        src: "spr/nutmeg_split.png",
        w: 96,
        h: 114,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T05 nutmeg splitting into two star anise"
      },
      spice_dust: {
        src: "spr/spice_dust.png",
        w: 90,
        h: 84,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T05 spilled spice dust"
      },
      pepper: {
        src: "spr/pepper.png",
        w: 32,
        h: 34,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T05b peppercorn, stopped"
      },
      pepper_trail: {
        src: "spr/pepper_trail.png",
        w: 30,
        h: 30,
        ax: 1,
        ay: 0.5,
        scale: 1,
        source: "T05b peppercorn rolling: its dust trail"
      },
      pepper_roll: {
        src: "spr/pepper_roll.png",
        w: 240,
        h: 40,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T05b peppercorn, rotated in 6 steps for the roll",
        frames: [
          [
            0,
            0,
            40,
            40
          ],
          [
            40,
            0,
            40,
            40
          ],
          [
            80,
            0,
            40,
            40
          ],
          [
            120,
            0,
            40,
            40
          ],
          [
            160,
            0,
            40,
            40
          ],
          [
            200,
            0,
            40,
            40
          ]
        ]
      },
      shelf: {
        src: "spr/shelf.png",
        w: 1280,
        h: 84,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T06 dark walnut shelf strip"
      },
      teeth5: {
        src: "spr/teeth5.png",
        w: 100,
        h: 96,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T06 wheel 1 (whole)"
      },
      teeth4: {
        src: "spr/teeth4.png",
        w: 100,
        h: 96,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T06 wheel 1 with one tooth bent (refined, NOTE-4)"
      },
      teeth3: {
        src: "spr/teeth3.png",
        w: 99,
        h: 96,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T06 wheel 3"
      },
      teeth2: {
        src: "spr/teeth2.png",
        w: 104,
        h: 96,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T06 wheel 4"
      },
      teeth1: {
        src: "spr/teeth1.png",
        w: 104,
        h: 96,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T06 wheel 4 with one more tooth bent (refined)"
      },
      teeth0: {
        src: "spr/teeth0.png",
        w: 104,
        h: 40,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T06 wheel 4, bent flat"
      },
      case_empty: {
        src: "spr/case_empty.png",
        w: 64,
        h: 58,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T07 tray row 1, first case (empty)"
      },
      tart_full: {
        src: "spr/tart_full.png",
        w: 64,
        h: 58,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T07 tray row 2, first tart (filled)"
      },
      tray_empty: {
        src: "spr/tray_empty.png",
        w: 540,
        h: 95,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T07 tray, all seven cases empty"
      },
      tray_all: {
        src: "spr/tray_all.png",
        w: 540,
        h: 95,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T07 tray, all seven filled with glow"
      },
      sifter: {
        src: "spr/sifter.png",
        w: 548,
        h: 92,
        ax: 0.5,
        ay: 0.6,
        scale: 1,
        source: "T08 sifter: empty, quarter, half, full (glow)",
        frames: [
          [
            0,
            0,
            137,
            92
          ],
          [
            137,
            0,
            137,
            92
          ],
          [
            274,
            0,
            137,
            92
          ],
          [
            411,
            0,
            137,
            92
          ]
        ]
      },
      lifted_icon: {
        src: "spr/lifted_icon.png",
        w: 44,
        h: 40,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "T04 lifted piece, scaled down as the score icon (Darkroom ART.md note)"
      }
    },
    anims: {
      arena_base: {
        dur: 1,
        loop: !0,
        desc: "The arena base layer: T02 dough on slate with its painted light divided out (window_light goes on top)",
        layers: [
          {
            sprite: "arena_flat",
            tracks: {}
          }
        ]
      },
      wheel_roll: {
        dur: 0.5,
        loop: !0,
        desc: "The pastry wheel rolling across the dough (build rotates it to its heading): a slight jitter of the wheel on the dough, the brass catching the light",
        layers: [
          {
            sprite: "wheel",
            tracks: {
              y: [
                [
                  0,
                  0
                ],
                [
                  0.125,
                  -0.8
                ],
                [
                  0.25,
                  0.4
                ],
                [
                  0.375,
                  -0.6
                ],
                [
                  0.5,
                  0
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.25,
                  1.2
                ],
                [
                  0.5,
                  0
                ]
              ]
            }
          },
          {
            sprite: "wheel",
            blend: "add",
            tracks: {
              a: [
                [
                  0,
                  0
                ],
                [
                  0.25,
                  0.18
                ],
                [
                  0.5,
                  0
                ]
              ]
            }
          }
        ]
      },
      wheel_steer_left: {
        dur: 0.5,
        loop: !1,
        desc: "Steering left (Left/A): the wheel banks into the turn (narrows and swings 25 deg) \u2014 the build adds its own heading",
        layers: [
          {
            sprite: "wheel",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.5,
                  -25,
                  "out"
                ]
              ],
              sy: [
                [
                  0,
                  1
                ],
                [
                  0.15,
                  0.86
                ],
                [
                  0.5,
                  1,
                  "out"
                ]
              ]
            }
          }
        ]
      },
      wheel_steer_right: {
        dur: 0.5,
        loop: !1,
        desc: "Steering right (Right/D): the wheel banks into the turn",
        layers: [
          {
            sprite: "wheel",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.5,
                  25,
                  "out"
                ]
              ],
              sy: [
                [
                  0,
                  1
                ],
                [
                  0.15,
                  0.86
                ],
                [
                  0.5,
                  1,
                  "out"
                ]
              ]
            }
          }
        ]
      },
      crimp_lay: {
        dur: 0.35,
        loop: !1,
        desc: "The crimped line laid behind the wheel: each 92 px tile presses into the dough (rises from a faint groove to the full crimp). The build lays tiles along the path, rotated to it.",
        layers: [
          {
            sprite: "crimp_tile",
            tracks: {
              sy: [
                [
                  0,
                  0.5
                ],
                [
                  0.2,
                  1.08,
                  "out"
                ],
                [
                  0.35,
                  1
                ]
              ],
              a: [
                [
                  0,
                  0.2
                ],
                [
                  0.12,
                  1
                ]
              ]
            }
          }
        ]
      },
      crimp_corner: {
        dur: 0.35,
        loop: !1,
        desc: "A crimped curve laid on a sharp turn (same press-in)",
        layers: [
          {
            sprite: "crimp_curve",
            tracks: {
              s: [
                [
                  0,
                  0.9
                ],
                [
                  0.2,
                  1.04,
                  "out"
                ],
                [
                  0.35,
                  1
                ]
              ],
              a: [
                [
                  0,
                  0.2
                ],
                [
                  0.12,
                  1
                ]
              ]
            }
          }
        ]
      },
      loop_lift: {
        dur: 1.3,
        loop: !1,
        desc: "Crossing your own line lifts out the piece inside, with any spices on it: the bare slate shows beneath as the piece rises, turns, and floats off in a flour puff",
        layers: [
          {
            sprite: "hole",
            z: 0,
            tracks: {
              s: [
                [
                  0,
                  0.6
                ],
                [
                  0.15,
                  0.95,
                  "out"
                ],
                [
                  1.3,
                  0.95
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.1,
                  1
                ]
              ]
            }
          },
          {
            sprite: "lifted_piece",
            z: 2,
            tracks: {
              s: [
                [
                  0,
                  0.92
                ],
                [
                  0.3,
                  1.1,
                  "out"
                ],
                [
                  1.1,
                  1.18
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  -22,
                  "out"
                ],
                [
                  1.3,
                  -110,
                  "in"
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  1.3,
                  14
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.8,
                  1
                ],
                [
                  1.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "lifted_piece",
            z: 1,
            tracks: {
              s: [
                [
                  0,
                  0.92
                ],
                [
                  0.3,
                  1.06,
                  "out"
                ],
                [
                  1.1,
                  1.1
                ]
              ],
              x: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  10
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  14,
                  "out"
                ],
                [
                  1.3,
                  10
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.2,
                  0.25
                ],
                [
                  1,
                  0.1
                ],
                [
                  1.3,
                  0
                ]
              ],
              sx: 1
            }
          },
          {
            sprite: "flour_puff",
            z: 3,
            t0: 0.05,
            tracks: {
              s: [
                [
                  0.05,
                  0.3
                ],
                [
                  0.6,
                  1.2,
                  "out"
                ]
              ],
              a: [
                [
                  0.05,
                  0.9
                ],
                [
                  0.6,
                  0
                ]
              ]
            }
          }
        ]
      },
      hole_close: {
        dur: 2.2,
        loop: !1,
        desc: "The dough closes over the cut: the bare slate shrinks to nothing (until it does, a cut centred on it does not count)",
        layers: [
          {
            sprite: "hole",
            tracks: {
              s: [
                [
                  0,
                  0.95
                ],
                [
                  1.6,
                  0.04,
                  "io"
                ],
                [
                  2.2,
                  0
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  2.2,
                  40
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  1.9,
                  1
                ],
                [
                  2.2,
                  0
                ]
              ]
            }
          }
        ]
      },
      flour_throw: {
        dur: 0.9,
        loop: !1,
        desc: "Space throws flour for speed: the wheel switches to its boost pose, a puff of flour bursts behind it and trails off",
        layers: [
          {
            sprite: "flour_puff",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  -40
                ],
                [
                  0.9,
                  -120,
                  "out"
                ]
              ],
              s: [
                [
                  0,
                  0.2
                ],
                [
                  0.35,
                  0.8,
                  "out"
                ],
                [
                  0.9,
                  1.1
                ]
              ],
              a: [
                [
                  0,
                  0.95
                ],
                [
                  0.9,
                  0
                ]
              ]
            }
          },
          {
            sprite: "wheel_boost",
            z: 1,
            t1: 0.7,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  0.15,
                  10,
                  "out"
                ],
                [
                  0.7,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.6,
                  1
                ],
                [
                  0.7,
                  0
                ]
              ]
            }
          },
          {
            sprite: "wheel",
            z: 1,
            t0: 0.6,
            tracks: {
              a: [
                [
                  0.6,
                  0
                ],
                [
                  0.7,
                  1
                ]
              ]
            }
          },
          {
            particles: {
              sprite: "flour_puff",
              n: 10,
              seed: 81,
              t0: 0.05,
              t1: 0.5,
              life: [
                0.3,
                0.6
              ],
              x: [
                -60,
                -40
              ],
              y: [
                -10,
                10
              ],
              vx: [
                -220,
                -120
              ],
              vy: [
                -60,
                60
              ],
              drag: 3,
              rot: [
                0,
                360
              ],
              vr: [
                -90,
                90
              ],
              s: [
                0.12,
                0.25
              ],
              z: -1
            }
          }
        ]
      },
      wheel_on_slate: {
        dur: 0.4,
        loop: !0,
        desc: "Bare slate slows the wheel: it judders and kicks up a little grey dust while it is off the dough",
        layers: [
          {
            sprite: "wheel",
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  0.05,
                  1.5
                ],
                [
                  0.1,
                  -1
                ],
                [
                  0.15,
                  1.5
                ],
                [
                  0.2,
                  -1.5
                ],
                [
                  0.3,
                  1
                ],
                [
                  0.4,
                  0
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.07,
                  -1.5
                ],
                [
                  0.14,
                  1
                ],
                [
                  0.25,
                  -1
                ],
                [
                  0.4,
                  0
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.1,
                  3
                ],
                [
                  0.2,
                  -3
                ],
                [
                  0.4,
                  0
                ]
              ]
            }
          },
          {
            particles: {
              sprite: "flour_puff",
              n: 5,
              seed: 82,
              t0: 0,
              t1: 0.4,
              life: [
                0.25,
                0.4
              ],
              x: [
                -30,
                -20
              ],
              y: [
                -8,
                8
              ],
              vx: [
                -60,
                -20
              ],
              vy: [
                -30,
                30
              ],
              rot: [
                0,
                360
              ],
              vr: [
                0,
                0
              ],
              s: [
                0.06,
                0.1
              ],
              a0: 0.5,
              z: -1
            }
          }
        ]
      },
      wheel_hit: {
        dur: 1.6,
        loop: !1,
        desc: "A spice reaches the wheel: it is knocked back with a burst of spice dust, a tooth bends (see teeth_*), and it blinks while safe (2 s in the game)",
        layers: [
          {
            sprite: "wheel",
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  0.08,
                  -16,
                  "out"
                ],
                [
                  0.3,
                  0
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -14
                ],
                [
                  0.14,
                  10
                ],
                [
                  0.24,
                  -5
                ],
                [
                  0.34,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1,
                  "step"
                ],
                [
                  0.133,
                  0.25,
                  "step"
                ],
                [
                  0.266,
                  1,
                  "step"
                ],
                [
                  0.399,
                  0.25,
                  "step"
                ],
                [
                  0.532,
                  1,
                  "step"
                ],
                [
                  0.665,
                  0.25,
                  "step"
                ],
                [
                  0.798,
                  1,
                  "step"
                ],
                [
                  0.931,
                  0.25,
                  "step"
                ],
                [
                  1.064,
                  1,
                  "step"
                ],
                [
                  1.197,
                  0.25,
                  "step"
                ],
                [
                  1.33,
                  1,
                  "step"
                ],
                [
                  1.463,
                  0.25,
                  "step"
                ],
                [
                  1.596,
                  1,
                  "step"
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            tracks: {
              x: 14,
              s: [
                [
                  0,
                  0.4
                ],
                [
                  0.5,
                  1.2,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.5,
                  0
                ]
              ]
            }
          }
        ]
      },
      wheel_bent_flat: {
        dur: 1.4,
        loop: !1,
        desc: 'The last tooth goes ("The wheel is bent flat"): the wheel wobbles, tips onto its side and lies still',
        layers: [
          {
            sprite: "wheel",
            t1: 0.6,
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.15,
                  12
                ],
                [
                  0.3,
                  -16
                ],
                [
                  0.45,
                  20
                ],
                [
                  0.6,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.5,
                  1
                ],
                [
                  0.6,
                  0
                ]
              ]
            }
          },
          {
            sprite: "wheel_side",
            t0: 0.5,
            tracks: {
              rot: [
                [
                  0.5,
                  30
                ],
                [
                  0.9,
                  0,
                  "bounce"
                ]
              ],
              sy: [
                [
                  0.5,
                  0.8
                ],
                [
                  0.9,
                  1
                ]
              ],
              a: [
                [
                  0.5,
                  0
                ],
                [
                  0.6,
                  1
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            t0: 0.8,
            tracks: {
              s: [
                [
                  0.8,
                  0.4
                ],
                [
                  1.4,
                  1.1,
                  "out"
                ]
              ],
              a: [
                [
                  0.8,
                  0.8
                ],
                [
                  1.4,
                  0
                ]
              ]
            }
          }
        ]
      },
      anise_chase: {
        dur: 2,
        loop: !0,
        desc: "Star anise follows the wheel: it turns slowly as it slides and its points flex (the build moves it toward the wheel)",
        layers: [
          {
            sprite: "anise",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  2,
                  180
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.5,
                  1.06,
                  "io"
                ],
                [
                  1,
                  1,
                  "io"
                ],
                [
                  1.5,
                  1.06,
                  "io"
                ],
                [
                  2,
                  1,
                  "io"
                ]
              ]
            }
          }
        ]
      },
      pepper_roll: {
        dur: 0.5,
        loop: !0,
        desc: "A peppercorn rolls: the berry turns over (6 steps) with a dust trail behind it (build rotates the clip to its direction of travel)",
        layers: [
          {
            sprite: "pepper_trail",
            z: 0,
            tracks: {
              x: -6,
              a: [
                [
                  0,
                  0.7
                ],
                [
                  0.25,
                  0.9
                ],
                [
                  0.5,
                  0.7
                ]
              ]
            }
          },
          {
            sprite: "pepper_roll",
            z: 1,
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.041666666666666664,
                  1,
                  "step"
                ],
                [
                  0.08333333333333333,
                  2,
                  "step"
                ],
                [
                  0.125,
                  3,
                  "step"
                ],
                [
                  0.16666666666666666,
                  4,
                  "step"
                ],
                [
                  0.20833333333333334,
                  5,
                  "step"
                ],
                [
                  0.25,
                  0,
                  "step"
                ],
                [
                  0.2916666666666667,
                  1,
                  "step"
                ],
                [
                  0.3333333333333333,
                  2,
                  "step"
                ],
                [
                  0.375,
                  3,
                  "step"
                ],
                [
                  0.4166666666666667,
                  4,
                  "step"
                ],
                [
                  0.4583333333333333,
                  5,
                  "step"
                ],
                [
                  0.5,
                  0,
                  "step"
                ]
              ]
            }
          }
        ]
      },
      pepper_stop: {
        dur: 0.8,
        loop: !1,
        desc: "A peppercorn stops: it slows, rocks back and settles, its trail fading (it starts again after a while: pepper_roll)",
        layers: [
          {
            sprite: "pepper_trail",
            tracks: {
              x: -6,
              a: [
                [
                  0,
                  0.7
                ],
                [
                  0.4,
                  0
                ]
              ]
            }
          },
          {
            sprite: "pepper_roll",
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.08,
                  1,
                  "step"
                ],
                [
                  0.2,
                  2,
                  "step"
                ],
                [
                  0.38,
                  3,
                  "step"
                ]
              ],
              x: [
                [
                  0,
                  0
                ],
                [
                  0.4,
                  6,
                  "out"
                ],
                [
                  0.55,
                  4
                ],
                [
                  0.8,
                  5
                ]
              ],
              rot: [
                [
                  0.38,
                  0
                ],
                [
                  0.5,
                  -8
                ],
                [
                  0.62,
                  4
                ],
                [
                  0.8,
                  0
                ]
              ]
            }
          }
        ]
      },
      nutmeg_roll: {
        dur: 1.6,
        loop: !0,
        desc: "A nutmeg trundles after the wheel: slow, heavy, rocking end to end",
        layers: [
          {
            sprite: "nutmeg",
            tracks: {
              rot: [
                [
                  0,
                  -10
                ],
                [
                  0.8,
                  10,
                  "io"
                ],
                [
                  1.6,
                  -10,
                  "io"
                ]
              ],
              sx: [
                [
                  0,
                  1
                ],
                [
                  0.4,
                  0.94,
                  "io"
                ],
                [
                  0.8,
                  1,
                  "io"
                ],
                [
                  1.2,
                  0.94,
                  "io"
                ],
                [
                  1.6,
                  1,
                  "io"
                ]
              ]
            }
          }
        ]
      },
      nutmeg_split: {
        dur: 1.1,
        loop: !1,
        desc: "A nutmeg caught in a cut splits into two star anise: it shakes, cracks open, the shells fall away and two anise spin out to either side (the build then spawns them, stunned)",
        layers: [
          {
            sprite: "nutmeg",
            t1: 0.3,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  0.05,
                  3
                ],
                [
                  0.1,
                  -3
                ],
                [
                  0.15,
                  3
                ],
                [
                  0.2,
                  -3
                ],
                [
                  0.3,
                  0
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  1.1
                ]
              ]
            }
          },
          {
            sprite: "nutmeg_split",
            t0: 0.28,
            tracks: {
              s: [
                [
                  0.28,
                  0.8
                ],
                [
                  0.4,
                  1.05,
                  "out"
                ]
              ],
              a: [
                [
                  0.28,
                  1
                ],
                [
                  0.6,
                  1
                ],
                [
                  0.9,
                  0
                ]
              ]
            }
          },
          {
            sprite: "anise",
            t0: 0.45,
            tracks: {
              x: [
                [
                  0.45,
                  0
                ],
                [
                  1.1,
                  -40,
                  "out"
                ]
              ],
              y: [
                [
                  0.45,
                  -6
                ],
                [
                  1.1,
                  -24,
                  "out"
                ]
              ],
              rot: [
                [
                  0.45,
                  0
                ],
                [
                  1.1,
                  -300,
                  "out"
                ]
              ],
              a: [
                [
                  0.45,
                  0
                ],
                [
                  0.55,
                  1
                ]
              ]
            }
          },
          {
            sprite: "anise",
            t0: 0.45,
            tracks: {
              x: [
                [
                  0.45,
                  0
                ],
                [
                  1.1,
                  40,
                  "out"
                ]
              ],
              y: [
                [
                  0.45,
                  6
                ],
                [
                  1.1,
                  24,
                  "out"
                ]
              ],
              rot: [
                [
                  0.45,
                  0
                ],
                [
                  1.1,
                  300,
                  "out"
                ]
              ],
              a: [
                [
                  0.45,
                  0
                ],
                [
                  0.55,
                  1
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            t0: 0.28,
            tracks: {
              s: [
                [
                  0.28,
                  0.5
                ],
                [
                  0.9,
                  1.3,
                  "out"
                ]
              ],
              a: [
                [
                  0.28,
                  0.9
                ],
                [
                  0.9,
                  0
                ]
              ]
            }
          }
        ]
      },
      spice_spill: {
        dur: 0.7,
        loop: !1,
        desc: "A spice tips onto the dough (each one launched from the edge): it drops in from above with a bounce and a puff of spice dust. Use with anise, pepper or nutmeg (the build swaps the sprite id).",
        layers: [
          {
            sprite: "spice_dust",
            t0: 0.2,
            tracks: {
              s: [
                [
                  0.2,
                  0.3
                ],
                [
                  0.7,
                  0.9,
                  "out"
                ]
              ],
              a: [
                [
                  0.2,
                  0.8
                ],
                [
                  0.7,
                  0
                ]
              ]
            }
          },
          {
            sprite: "anise",
            tracks: {
              s: [
                [
                  0,
                  1.8
                ],
                [
                  0.25,
                  0.9,
                  "in"
                ],
                [
                  0.4,
                  1.05,
                  "out"
                ],
                [
                  0.55,
                  1
                ]
              ],
              y: [
                [
                  0,
                  -40
                ],
                [
                  0.25,
                  0,
                  "in"
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.12,
                  1
                ]
              ],
              rot: [
                [
                  0,
                  -60
                ],
                [
                  0.4,
                  0,
                  "out"
                ]
              ]
            }
          }
        ]
      },
      window_light: {
        dur: 16,
        loop: !0,
        desc: "Window light drifts across the dough: the painted mullion light, separated from T02, slides slowly and back (draw over arena_flat)",
        layers: [
          {
            sprite: "window_light",
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  1.1428571428571428,
                  1,
                  "step"
                ],
                [
                  2.2857142857142856,
                  2,
                  "step"
                ],
                [
                  3.4285714285714284,
                  3,
                  "step"
                ],
                [
                  4.571428571428571,
                  4,
                  "step"
                ],
                [
                  5.714285714285714,
                  5,
                  "step"
                ],
                [
                  6.857142857142857,
                  6,
                  "step"
                ],
                [
                  8,
                  7,
                  "step"
                ],
                [
                  9.142857142857142,
                  6,
                  "step"
                ],
                [
                  10.285714285714286,
                  5,
                  "step"
                ],
                [
                  11.428571428571429,
                  4,
                  "step"
                ],
                [
                  12.571428571428571,
                  3,
                  "step"
                ],
                [
                  13.714285714285714,
                  2,
                  "step"
                ],
                [
                  14.857142857142858,
                  1,
                  "step"
                ],
                [
                  16,
                  0,
                  "step"
                ]
              ],
              x: 0,
              y: 0
            }
          }
        ]
      },
      teeth_5to4: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a hit bends a tooth (5 -> 4 of 5): the brass wheel jolts and spits spice dust",
        layers: [
          {
            sprite: "teeth5",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth4",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  0.94
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            tracks: {
              s: [
                [
                  0,
                  0.3
                ],
                [
                  0.4,
                  0.7,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0.9
                ],
                [
                  0.4,
                  0
                ]
              ]
            }
          }
        ]
      },
      teeth_4to3: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a hit bends a tooth (4 -> 3 of 5): the brass wheel jolts and spits spice dust",
        layers: [
          {
            sprite: "teeth4",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth3",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  0.94
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            tracks: {
              s: [
                [
                  0,
                  0.3
                ],
                [
                  0.4,
                  0.7,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0.9
                ],
                [
                  0.4,
                  0
                ]
              ]
            }
          }
        ]
      },
      teeth_3to2: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a hit bends a tooth (3 -> 2 of 5): the brass wheel jolts and spits spice dust",
        layers: [
          {
            sprite: "teeth3",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth2",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  0.94
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            tracks: {
              s: [
                [
                  0,
                  0.3
                ],
                [
                  0.4,
                  0.7,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0.9
                ],
                [
                  0.4,
                  0
                ]
              ]
            }
          }
        ]
      },
      teeth_2to1: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a hit bends a tooth (2 -> 1 of 5): the brass wheel jolts and spits spice dust",
        layers: [
          {
            sprite: "teeth2",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth1",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  0.94
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            tracks: {
              s: [
                [
                  0,
                  0.3
                ],
                [
                  0.4,
                  0.7,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0.9
                ],
                [
                  0.4,
                  0
                ]
              ]
            }
          }
        ]
      },
      teeth_1to0: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a hit bends a tooth (1 -> 0 of 5): the brass wheel jolts and spits spice dust",
        layers: [
          {
            sprite: "teeth1",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth0",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  -10
                ],
                [
                  0.14,
                  8
                ],
                [
                  0.22,
                  -4
                ],
                [
                  0.3,
                  0
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  0.94
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "spice_dust",
            tracks: {
              s: [
                [
                  0,
                  0.3
                ],
                [
                  0.4,
                  0.7,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0.9
                ],
                [
                  0.4,
                  0
                ]
              ]
            }
          }
        ]
      },
      teeth_1to2: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a cleared wave straightens one tooth (1 -> 2): the wheel turns a fifth and glints",
        layers: [
          {
            sprite: "teeth1",
            tracks: {
              rot: 0,
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth2",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.6,
                  72,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  1.12
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "teeth2",
            blend: "add",
            tracks: {
              a: [
                [
                  0.2,
                  0.8
                ],
                [
                  0.6,
                  0
                ]
              ],
              s: [
                [
                  0.2,
                  1
                ],
                [
                  0.6,
                  1.15
                ]
              ]
            }
          }
        ]
      },
      teeth_2to3: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a cleared wave straightens one tooth (2 -> 3): the wheel turns a fifth and glints",
        layers: [
          {
            sprite: "teeth2",
            tracks: {
              rot: 0,
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth3",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.6,
                  72,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  1.12
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "teeth3",
            blend: "add",
            tracks: {
              a: [
                [
                  0.2,
                  0.8
                ],
                [
                  0.6,
                  0
                ]
              ],
              s: [
                [
                  0.2,
                  1
                ],
                [
                  0.6,
                  1.15
                ]
              ]
            }
          }
        ]
      },
      teeth_3to4: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a cleared wave straightens one tooth (3 -> 4): the wheel turns a fifth and glints",
        layers: [
          {
            sprite: "teeth3",
            tracks: {
              rot: 0,
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth4",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.6,
                  72,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  1.12
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "teeth4",
            blend: "add",
            tracks: {
              a: [
                [
                  0.2,
                  0.8
                ],
                [
                  0.6,
                  0
                ]
              ],
              s: [
                [
                  0.2,
                  1
                ],
                [
                  0.6,
                  1.15
                ]
              ]
            }
          }
        ]
      },
      teeth_4to5: {
        dur: 0.6,
        loop: !1,
        desc: "HUD health: a cleared wave straightens one tooth (4 -> 5): the wheel turns a fifth and glints",
        layers: [
          {
            sprite: "teeth4",
            tracks: {
              rot: 0,
              a: [
                [
                  0,
                  1
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "teeth5",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.6,
                  72,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.3,
                  1
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  1.12
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "teeth5",
            blend: "add",
            tracks: {
              a: [
                [
                  0.2,
                  0.8
                ],
                [
                  0.6,
                  0
                ]
              ],
              s: [
                [
                  0.2,
                  1
                ],
                [
                  0.6,
                  1.15
                ]
              ]
            }
          }
        ]
      },
      tray_base: {
        dur: 1,
        loop: !0,
        desc: "HUD tray of seven empty cases (static base)",
        layers: [
          {
            sprite: "tray_empty",
            tracks: {}
          }
        ]
      },
      shelf_base: {
        dur: 1,
        loop: !0,
        desc: "HUD shelf strip (static base)",
        layers: [
          {
            sprite: "shelf",
            tracks: {}
          }
        ]
      },
      tart_fill: {
        dur: 0.8,
        loop: !1,
        desc: "HUD waves: a wave cleared fills its tart case: the tart drops into the case with a bounce and a warm glow (the build places it on case k of the tray)",
        layers: [
          {
            sprite: "case_empty",
            tracks: {}
          },
          {
            sprite: "tart_full",
            tracks: {
              y: [
                [
                  0,
                  -46
                ],
                [
                  0.35,
                  0,
                  "bounce"
                ]
              ],
              s: [
                [
                  0,
                  1.2
                ],
                [
                  0.35,
                  1
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.1,
                  1
                ]
              ]
            }
          },
          {
            sprite: "tart_full",
            blend: "add",
            tracks: {
              a: [
                [
                  0.35,
                  0.7
                ],
                [
                  0.8,
                  0
                ]
              ],
              s: [
                [
                  0.35,
                  1
                ],
                [
                  0.8,
                  1.18
                ]
              ]
            }
          }
        ]
      },
      seven_tarts: {
        dur: 2,
        loop: !0,
        desc: "All seven filled (the win): the full tray glows and its sparkles pulse",
        layers: [
          {
            sprite: "tray_all",
            tracks: {}
          },
          {
            sprite: "tray_all",
            blend: "add",
            tracks: {
              a: [
                [
                  0,
                  0
                ],
                [
                  1,
                  0.3,
                  "io"
                ],
                [
                  2,
                  0,
                  "io"
                ]
              ]
            }
          }
        ]
      },
      sifter_level: {
        dur: 1,
        loop: !1,
        desc: "HUD flour: the sifter fills as the flour recharges. Scrub: time = flour level 0..1 (frames empty, quarter, half, full)",
        layers: [
          {
            sprite: "sifter",
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.25,
                  1,
                  "step"
                ],
                [
                  0.5,
                  2,
                  "step"
                ],
                [
                  0.999,
                  3,
                  "step"
                ]
              ]
            }
          }
        ]
      },
      sifter_ready: {
        dur: 1.2,
        loop: !0,
        desc: 'HUD flour full ("Space: flour"): the full sifter breathes a soft glow',
        layers: [
          {
            sprite: "sifter",
            tracks: {
              frame: 3
            }
          },
          {
            sprite: "sifter",
            blend: "add",
            tracks: {
              frame: 3,
              a: [
                [
                  0,
                  0.05
                ],
                [
                  0.6,
                  0.35,
                  "io"
                ],
                [
                  1.2,
                  0.05,
                  "io"
                ]
              ]
            }
          }
        ]
      },
      sifter_use: {
        dur: 0.6,
        loop: !1,
        desc: "HUD flour thrown: the sifter tips, flour puffs out and it shows empty",
        layers: [
          {
            sprite: "sifter",
            tracks: {
              frame: [
                [
                  0,
                  3,
                  "step"
                ],
                [
                  0.15,
                  0,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.12,
                  -18,
                  "out"
                ],
                [
                  0.45,
                  0,
                  "out"
                ]
              ]
            }
          },
          {
            sprite: "flour_puff",
            tracks: {
              y: -40,
              s: [
                [
                  0.05,
                  0.15
                ],
                [
                  0.5,
                  0.45,
                  "out"
                ]
              ],
              a: [
                [
                  0.05,
                  0.9
                ],
                [
                  0.5,
                  0
                ]
              ]
            }
          }
        ]
      },
      sifter_refill: {
        dur: 0.7,
        loop: !1,
        desc: "Lifting two or more at once refills the flour: the sifter jumps straight to full with a bright flash",
        layers: [
          {
            sprite: "sifter",
            tracks: {
              frame: [
                [
                  0,
                  1,
                  "step"
                ],
                [
                  0.12,
                  3,
                  "step"
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.12,
                  1.15,
                  "out"
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          },
          {
            sprite: "sifter",
            blend: "add",
            tracks: {
              frame: 3,
              a: [
                [
                  0.12,
                  0.9
                ],
                [
                  0.7,
                  0
                ]
              ]
            }
          }
        ]
      },
      lifted_bump: {
        dur: 0.45,
        loop: !1,
        desc: "HUD score: lifted-out count +n: the little lifted-piece icon hops and turns (the build sets the new number at 0.1 s)",
        layers: [
          {
            sprite: "lifted_icon",
            tracks: {
              y: [
                [
                  0,
                  0
                ],
                [
                  0.15,
                  -10,
                  "out"
                ],
                [
                  0.45,
                  0,
                  "bounce"
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.45,
                  20
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.15,
                  1.25
                ],
                [
                  0.45,
                  1
                ]
              ]
            }
          }
        ]
      }
    }
  };

  // src/tarts/geom.gen.js
  var geom_gen_default = { K: 0.795, OX: 131.2, OY: -14, arenaW: 1280, arenaH: 853, cx: 633.3, cy: 428.2, rim: [581.3, 580.4, 580.6, 581.6, 583.4, 586.3, 589.6, 593.1, 596.9, 600.3, 603.3, 605.7, 607.6, 609.4, 611.4, 614.1, 617.6, 621.6, 626.1, 630.7, 635, 638.9, 642, 644.7, 647.4, 649.7, 652, 654.1, 656.1, 657.4, 657.7, 656.4, 653.7, 649.4, 643.9, 637.4, 630.1, 622.1, 613.1, 603.4, 593.3, 583.1, 572.4, 561.3, 549.9, 538.9, 528.7, 519.3, 510.6, 502.6, 495.7, 490.1, 485.6, 481.4, 477.7, 474, 470.3, 466.3, 461.7, 456.7, 451, 445, 438.9, 432.6, 426.6, 420.9, 415.6, 411.1, 407.4, 404, 401.4, 399.3, 397.6, 396.3, 395.1, 393.9, 392.9, 391.6, 390.1, 388.4, 386.4, 384.4, 382.4, 380.4, 378.6, 377, 375.9, 375.1, 374.9, 375, 375.6, 376.9, 378.4, 380.4, 382.6, 384.9, 387.1, 389.4, 391.3, 393, 394.6, 396.3, 398.1, 400.3, 402.6, 405, 407.6, 410.1, 412.6, 414.7, 416.7, 418.4, 419.9, 421.1, 422.4, 423.9, 425.3, 427.1, 429.3, 432, 435.4, 439.3, 443.9, 449.4, 455.7, 463.1, 471.3, 479.9, 488.7, 497.4, 506, 514, 521.4, 528.3, 535, 542, 549.6, 558.3, 568.3, 579, 590.3, 601.3, 611.9, 621.9, 630.7, 637.9, 643.6, 648.1, 651.7, 654.3, 655.3, 654.9, 653.7, 652.3, 650.3, 647.9, 644.7, 641.1, 637, 632.7, 628, 623.6, 619.6, 616.3, 613.4, 611, 608.1, 605, 601.6, 597.7, 593.7, 590.1, 587.1, 585, 583.3, 581.9, 580.6, 579.6, 578.7, 578.1, 577.9, 578.3, 579.4, 581.7, 584.4, 587.4, 590.3, 592.9, 595, 596.6, 597.6, 598.3, 599, 600, 601.4, 603.7, 606.7, 610.4, 614.7, 619.3, 623.7, 627.9, 631.1, 633.7, 635.6, 637.3, 639, 640.7, 642.4, 644.3, 646, 647, 646.9, 645.4, 642.9, 639, 633.7, 626.7, 618.6, 609.6, 600.1, 590.3, 580.1, 569.7, 559.3, 548.7, 538.3, 528, 518, 508.7, 500.3, 493.3, 487.7, 482.7, 478, 473.4, 468.6, 463.4, 457.9, 451.9, 446, 440.4, 435.1, 430.6, 426.7, 423.6, 421.1, 419.1, 417.6, 416.7, 416.1, 415.6, 415, 414.6, 413.9, 412.9, 411.4, 409.7, 408.3, 406.9, 405.1, 403.6, 402, 400.3, 398.4, 396.1, 393.7, 391.3, 388.9, 386.4, 384.4, 382.7, 381.4, 380.4, 379.9, 379.7, 380.1, 380.9, 382, 383.6, 385.4, 387.4, 389.6, 391.7, 393.7, 395.6, 397, 398.3, 399.3, 400.3, 401.3, 402.4, 403.7, 405.4, 407.7, 410.7, 414.1, 418.4, 423.6, 429.4, 436, 442.6, 449.1, 455.6, 461.7, 467.7, 473.7, 480, 487.1, 495.1, 504, 513, 522, 531.1, 540.1, 549.6, 559.3, 569.3, 579.6, 589.9, 599.9, 609.3, 617.7, 625, 631.1, 636.1, 640.3, 643.7, 646.3, 647.6, 647.6, 646.3, 644, 641.3, 638.1, 635, 632, 629.3, 626.7, 624.1, 620.9, 617, 612.4, 607.4, 602.4, 597.7, 593.7, 590.9, 588.9, 587.9, 587.6, 587.7, 588.3, 588.7, 588.7, 588.1, 587.1, 585.9, 584.3, 582.6], cases: [-205, -135, -66, 3, 72, 141, 210], caseY: 0.5 };

  // src/shared/common.js
  var SER = '"Loom Serif",Georgia,serif';
  function stage(canvases, opt = {}) {
    let box = document.getElementById("stage"), scale = 1;
    function fit() {
      let s = Math.min(innerWidth / 1280, innerHeight / 720);
      scale = s;
      let cw = Math.round(1280 * s), ch = Math.round(720 * s);
      box.style.width = cw + "px", box.style.height = ch + "px";
      let d = Math.min(window.devicePixelRatio || 1, opt.maxDpr || 2);
      for (let c of canvases)
        c.__three || (c.width = Math.round(cw * d), c.height = Math.round(ch * d), c.style.width = cw + "px", c.style.height = ch + "px");
      opt.onResize && opt.onResize(cw, ch, d);
    }
    return addEventListener("resize", fit), fit(), { fit, get scale() {
      return scale;
    }, box };
  }
  function makeAudio() {
    let ac = null, mute = !1, master = null;
    function wake() {
      if (ac) {
        ac.state === "suspended" && ac.resume();
        return;
      }
      let A = window.AudioContext || window.webkitAudioContext;
      A && (ac = new A(), master = ac.createGain(), master.gain.value = 0.9, master.connect(ac.destination));
    }
    function tone(f, d, type, v, slide, delay = 0) {
      if (!ac || mute) return;
      let o = ac.createOscillator(), q = ac.createGain(), n = ac.currentTime + delay;
      o.type = type || "sine", o.frequency.setValueAtTime(f, n), slide && o.frequency.exponentialRampToValueAtTime(slide, n + d), q.gain.setValueAtTime(1e-4, n), q.gain.exponentialRampToValueAtTime(v || 0.06, n + 0.012), q.gain.exponentialRampToValueAtTime(8e-4, n + d), o.connect(q), q.connect(master), o.start(n), o.stop(n + d + 0.02);
    }
    function noise(d, v, freq = 900, delay = 0) {
      if (!ac || mute) return;
      let n = ac.currentTime + delay, len = Math.max(1, Math.floor(ac.sampleRate * d)), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      let s = ac.createBufferSource(), f = ac.createBiquadFilter(), q = ac.createGain();
      s.buffer = buf, f.type = "bandpass", f.frequency.value = freq, f.Q.value = 0.8, q.gain.value = v || 0.08, s.connect(f), f.connect(q), q.connect(master), s.start(n);
    }
    return { wake, tone, noise, get mute() {
      return mute;
    }, set mute(m) {
      mute = m;
    } };
  }
  function drawList(ctx, kit2, list, ox, oy, scale, edit) {
    for (let d0 of list) {
      let d = edit ? edit(Object.assign({}, d0)) : d0;
      if (!d) continue;
      let s = kit2.j.sprites[d.sprite], im = kit2.img[d.sprite];
      if (!im) continue;
      let [fx, fy, fw, fh] = kit2.frameRect(d.sprite, d.frame);
      ctx.save(), d.clip && (ctx.beginPath(), ctx.rect(ox + d.clip[0] * scale, oy + d.clip[1] * scale, d.clip[2] * scale, d.clip[3] * scale), ctx.clip()), ctx.globalAlpha *= d.a, ctx.globalCompositeOperation = d.blend === "add" ? "lighter" : "source-over", ctx.translate(ox + d.x * scale, oy + d.y * scale), ctx.rotate(d.rot * Math.PI / 180), ctx.scale(d.sx * scale * (s.scale || 1), d.sy * scale * (s.scale || 1)), ctx.drawImage(im, fx, fy, fw, fh, -fw * (s.ax ?? 0.5), -fh * (s.ay ?? 0.5), fw, fh), ctx.restore();
    }
  }
  function sprite(ctx, kit2, id, x, y, scale = 1, opt = {}) {
    let s = kit2.j.sprites[id], im = kit2.img[id];
    if (!im) return;
    let [fx, fy, fw, fh] = kit2.frameRect(id, opt.frame || 0);
    ctx.save(), ctx.globalAlpha *= opt.a ?? 1, opt.blend === "add" && (ctx.globalCompositeOperation = "lighter"), ctx.translate(x, y), opt.rot && ctx.rotate(opt.rot);
    let k = scale * (s.scale || 1);
    ctx.scale(k * (opt.sx ?? 1), k * (opt.sy ?? 1)), ctx.drawImage(im, fx, fy, fw, fh, -fw * (opt.ax ?? s.ax ?? 0.5), -fh * (opt.ay ?? s.ay ?? 0.5), fw, fh), ctx.restore();
  }
  function text(ctx, s, x, y, font, color, align = "left", shadow = "rgba(10,8,4,.75)", blur = 6) {
    ctx.save(), ctx.font = font, ctx.textAlign = align, ctx.textBaseline = "alphabetic", shadow && (ctx.shadowColor = shadow, ctx.shadowBlur = blur, ctx.shadowOffsetY = 1), ctx.fillStyle = color, ctx.fillText(s, x, y), ctx.restore();
  }
  var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function backLink() {
    let a = document.querySelector(".back");
    if (!a) return;
    let t = 0, show = () => {
      a.classList.add("on"), clearTimeout(t), t = setTimeout(() => a.classList.remove("on"), 3e3);
    };
    addEventListener("mousemove", (e) => {
      (e.movementX || e.movementY) && show();
    }), addEventListener("keydown", (e) => {
      e.code === "Escape" && (show(), a.focus());
    });
  }
  function otext(ctx, s, x, y, font, color, align = "left", stroke = "rgba(14,8,4,.92)", lw = 5) {
    ctx.save(), ctx.font = font, ctx.textAlign = align, ctx.textBaseline = "alphabetic", ctx.lineJoin = "round", ctx.lineWidth = lw, ctx.strokeStyle = stroke, ctx.strokeText(s, x, y), ctx.fillStyle = color, ctx.fillText(s, x, y), ctx.restore();
  }
  function plate(ctx, x, y, w, h, r = 10, fill = "rgba(16,10,6,.78)", edge2 = "rgba(214,170,96,.55)") {
    ctx.save(), ctx.beginPath(), ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h), ctx.fillStyle = fill, ctx.fill(), edge2 && (ctx.lineWidth = 1.5, ctx.strokeStyle = edge2, ctx.stroke()), ctx.restore();
  }
  function softwareGL() {
    try {
      let c = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl"), e = c && c.getExtension("WEBGL_debug_renderer_info"), r = c ? String(e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER)) : "";
      if (c) {
        let lose = c.getExtension("WEBGL_lose_context");
        lose && lose.loseContext();
      }
      return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r);
    } catch {
      return !1;
    }
  }

  // src/tarts/main.js
  var P = new URLSearchParams(location.search), status = window.__status = { errors: [], ready: !1, frames: 0 };
  addEventListener("error", (e) => status.errors.push(String(e.message)));
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches, LITE = !P.get("capture") && softwareGL(), cv = document.getElementById("c"), g = cv.getContext("2d", LITE ? { willReadFrequently: !0 } : void 0);
  status.lite = LITE;
  stage([cv], { maxDpr: P.get("capture") ? 1 : 2 });
  tarts_anim_default.sprites.table = { src: "spr/table.png", w: 1280, h: 720, ax: 0, ay: 0, scale: 1 };
  tarts_anim_default.sprites.slate_tile = { src: "spr/slate_tile.png", w: 256, h: 256, ax: 0, ay: 0, scale: 1 };
  var kit = new AnimKit(tarts_anim_default, ""), audio = makeAudio();
  backLink();
  var TAU = Math.PI * 2, LAST = 7, K = geom_gen_default.K, C = { x: geom_gen_default.cx, y: geom_gen_default.cy }, INK = "#3a2418", CREAM = "#fff4dc", SK = 1.6, WK = 1.9;
  function rimAt(a) {
    let n = geom_gen_default.rim.length, f = (a / TAU % 1 + 1) % 1 * n, i = Math.floor(f), u = f - i;
    return geom_gen_default.rim[i % n] * (1 - u) + geom_gen_default.rim[(i + 1) % n] * u;
  }
  function edge(a, k) {
    let r = rimAt(a) * (k || 1);
    return [C.x + Math.cos(a) * r, C.y + Math.sin(a) * r];
  }
  function out(x, y, k) {
    let dx = x - C.x, dy = y - C.y;
    return Math.hypot(dx, dy) > rimAt(Math.atan2(dy, dx)) * (k || 1);
  }
  var SP = 1.18, S, T = 0, inputs = 0, down = {};
  function reset() {
    S = {
      mode: "ready",
      x: C.x,
      y: C.y + 90,
      a: -0.5,
      v: 0,
      turn: 0,
      teeth: 5,
      safe: 0,
      flour: 1,
      push: 0,
      trail: [],
      tiles: [],
      dist: 0,
      holes: [],
      spices: [],
      wave: 0,
      left: 0,
      wait: 0,
      rest: 0,
      lifted: 0,
      pops: [],
      dust: [],
      stains: [],
      waveT: -9,
      soundT: -9,
      best: S ? S.best : 0,
      fx: [],
      hud: [],
      overT: 0,
      bakedT: 0,
      slateT: 0,
      hitT: -9,
      boostT: -9,
      teethFrom: 5,
      teethT: -9,
      liftT: -9,
      fillT: [],
      flourT: -9,
      flourA: ""
    };
  }
  reset();
  function begin() {
    S.mode === "ready" && (S.mode = "play", S.rest = 90, pop(S.x, S.y - 60, "The spice jar has tipped over"));
  }
  function stain(id, x, y, k) {
    S.stains.push({ id, x, y, k: k * (0.8 + Math.random() * 0.5), r: Math.random() * TAU, t0: T }), S.stains.length > 70 && S.stains.shift();
  }
  function pop(x, y, s, c) {
    S.pops.push({ x, y, s, c: c || INK, t0: T });
  }
  function fxAt(id, x, y, opt = {}) {
    S.fx.push(Object.assign({ id, t0: T, x, y }, opt));
  }
  function launch() {
    let a = Math.random() * TAU, p = edge(a, 0.93), roll = Math.random(), k = S.wave >= 3 && roll < 0.2 ? "nutmeg" : S.wave >= 2 && roll < 0.5 ? "pepper" : "anise";
    Math.hypot(p[0] - S.x, p[1] - S.y) < 280 && (a += Math.PI, p = edge(a, 0.93));
    let h = Math.atan2(S.y - p[1], S.x - p[0]), n = Math.min(S.left, k === "nutmeg" ? 1 : 4);
    for (let i = 0; i < n; i++) {
      let q = make(k, p[0] + (Math.random() - 0.5) * 120, p[1] + (Math.random() - 0.5) * 120, h + (Math.random() - 0.5) * 0.6);
      S.spices.push(q);
    }
    S.left -= n - 1, stain("spice_dust", p[0], p[1], 0.9), audio.tone(900 + Math.random() * 300, 0.05, "sine", 0.02);
  }
  function make(k, x, y, h) {
    let v = { anise: (0.45 + S.wave * 0.05) * SP, pepper: 1.7 * SP, nutmeg: 0.5 * SP }[k];
    return { k, x, y, r: k === "nutmeg" ? 44 : k === "pepper" ? 22 : 29, vx: Math.cos(h) * v, vy: Math.sin(h) * v, v, born: 0, t0: T, seed: Math.random() * 9, stopT: -9 };
  }
  function inside(x, y, Pl) {
    let c = !1;
    for (let i = 0, j = Pl.length - 1; i < Pl.length; j = i++)
      Pl[i].y > y != Pl[j].y > y && x < (Pl[j].x - Pl[i].x) * (y - Pl[i].y) / (Pl[j].y - Pl[i].y) + Pl[i].x && (c = !c);
    return c;
  }
  function cross(a, b, c, d) {
    let o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  }
  var HOLE_OPEN = 8, HOLE_CLOSE = 2.2;
  function bare(x, y) {
    return S.holes.some((h) => T - h.t0 < HOLE_OPEN && inside(x, y, h.p));
  }
  function cut(i) {
    let Pl = S.trail.slice(i).map((p) => ({ x: p.x, y: p.y })), ar = 0, cx = 0, cy = 0;
    Pl.forEach((p, k) => {
      let q = Pl[(k + 1) % Pl.length];
      ar += p.x * q.y - q.x * p.y, cx += p.x, cy += p.y;
    }), ar = Math.abs(ar / 2), cx /= Pl.length, cy /= Pl.length;
    let tiles = S.tiles.filter((t) => t.i >= S.trail[i].i);
    if (S.trail = S.trail.slice(-1), S.tiles = S.tiles.filter((t) => !tiles.includes(t)), ar < 3600) return;
    if (bare(cx, cy)) {
      pop(cx, cy, "no dough left here yet");
      return;
    }
    let n = 0, add = [], gone = [];
    if (S.spices = S.spices.filter((b) => {
      if (!inside(b.x, b.y, Pl)) return !0;
      if (n++, gone.push(b), b.k === "nutmeg") {
        fxAt("nutmeg_split", b.x, b.y, { k: SK });
        let h = Math.atan2(b.y - S.y, b.x - S.x);
        return [-0.7, 0.7].forEach((d) => {
          let m = make("anise", b.x + Math.cos(h + d) * 44, b.y + Math.sin(h + d) * 44, h + d);
          m.stun = 70, m.hideUntil = T + 0.9, add.push(m);
        }), pop(b.x, b.y - 40, "split in half"), !1;
      }
      return !1;
    }), S.spices = S.spices.concat(add), S.lifted += n, S.holes.push({ p: Pl, t0: T, x: cx, y: cy, tiles, spices: gone.filter((b) => b.k !== "nutmeg") }), gone.forEach((b) => stain("spice_dust", b.x, b.y, 0.6)), n) {
      S.liftT = T, n > 2 && (cam.sh = 0.18), pop(cx, cy, n === 1 ? "lifted out" : n + " lifted in one cut", "#8f2f1e");
      for (let k = 0; k < Math.min(n, 5); k++) audio.tone(294 * Math.pow(1.19, k), 0.6, "triangle", 0.06, 150 * Math.pow(1.19, k), k * 0.05);
      n > 1 && (S.flour = 1, S.flourA = "sifter_refill", S.flourT = T);
    } else audio.tone(1400, 0.12, "sine", 0.03, 700);
    audio.noise(0.3, 0.05, 2400);
  }
  function hit() {
    return S.safe > 0 ? !1 : (cam.sh = 0.35, S.teethFrom = S.teeth, S.teeth--, S.teethT = T, S.safe = 2, S.hitT = T, S.trail = [], S.tiles = [], audio.tone(110, 0.4, "sawtooth", 0.06, 45), audio.noise(0.3, 0.08, 600), S.teeth <= 0 && (S.mode = "over", S.overT = T, S.best = Math.max(S.best, S.lifted)), !0);
  }
  var idx = 0;
  function step() {
    if (!(S.mode === "play")) return;
    let l = down.ArrowLeft || down.KeyA, r = down.ArrowRight || down.KeyD;
    S.turn = (r ? 1 : 0) - (l ? 1 : 0), S.a += S.turn * 0.052, S.push > 0 && S.push--, S.flour < 1 && (S.flour = Math.min(1, S.flour + 35e-4));
    let w = bare(S.x, S.y);
    w ? S.slateT += 1 / 60 : S.slateT = 0;
    let goal = (S.push > 0 ? 6.6 : 3.7) * SP * (w ? 0.5 : 1);
    S.v += (goal - S.v) * 0.09;
    let nx = S.x + Math.cos(S.a) * S.v, ny = S.y + Math.sin(S.a) * S.v;
    if (out(nx, ny, 0.955)) {
      let tc = Math.atan2(C.y - S.y, C.x - S.x), df = Math.atan2(Math.sin(tc - S.a), Math.cos(tc - S.a));
      S.a += (df < 0 ? -1 : 1) * 0.16, nx = S.x + Math.cos(tc) * 1.8, ny = S.y + Math.sin(tc) * 1.8;
    }
    let dd = Math.hypot(nx - S.x, ny - S.y);
    for (S.x = nx, S.y = ny, S.safe > 0 && (S.safe -= 1 / 60), S.trail.push({ x: S.x, y: S.y, t: T, i: idx++ }), idx % (S.push > 0 ? 3 : 9) === 0 && S.dust.push({ x: S.x - Math.cos(S.a) * 26 + (Math.random() - 0.5) * 14, y: S.y - Math.sin(S.a) * 26 + (Math.random() - 0.5) * 14, t0: T, k: 0.07 + Math.random() * 0.06 + (S.push > 0 ? 0.05 : 0), r: Math.random() * 6 }), S.dust = S.dust.filter((d) => T - d.t0 < 1.1), S.dist += dd; S.dist >= 21; )
      S.dist -= 21, S.tiles.push({ x: S.x, y: S.y, a: S.a, t0: T, i: idx - 1 });
    for (; S.trail.length && T - S.trail[0].t > 230 / 60; ) S.trail.shift();
    if (S.trail.length) {
      let first = S.trail[0].i;
      S.tiles = S.tiles.filter((t) => t.i >= first);
    }
    let n = S.trail.length;
    if (n > 20) {
      let A = S.trail[n - 2], B = S.trail[n - 1];
      for (let i = 0; i < n - 14; i++) if (cross(A, B, S.trail[i], S.trail[i + 1])) {
        cut(i + 1);
        break;
      }
    }
    S.rest > 0 ? --S.rest === 0 && (S.wave++, S.left = 14 + S.wave * 6, S.wait = 0, S.waveT = T) : (S.left > 0 && --S.wait <= 0 && (launch(), S.left--, S.wait = Math.max(40, 100 - S.wave * 10)), !S.left && !S.spices.length && S.wave && (S.fillT[S.wave - 1] = T, audio.tone(587, 0.3, "triangle", 0.05), audio.tone(784, 0.4, "triangle", 0.05, 0, 0.12), S.wave >= LAST ? (S.mode = "baked", S.bakedT = T, S.best = Math.max(S.best, S.lifted), [294, 370, 440, 587].forEach((f, i) => audio.tone(f, 0.8, "triangle", 0.07, 0, i * 0.17))) : (S.rest = 120, S.teeth < 5 ? (S.teethFrom = S.teeth, S.teeth++, S.teethT = T, pop(S.x, S.y - 60, "one tooth straightened, tart " + (S.wave + 1) + " next")) : pop(S.x, S.y - 60, "tart " + (S.wave + 1) + " next")))), S.spices = S.spices.filter((b) => {
      if (b.born++, b.stun > 0) b.stun--;
      else if (b.k === "pepper" && b.born % 200 > 90)
        b.stopT < 0 && (b.stopT = T);
      else {
        if (b.stopT >= 0 && (b.stopT = -9), b.k !== "pepper") {
          let h = Math.atan2(S.y - b.y, S.x - b.x);
          b.vx += (Math.cos(h) * b.v - b.vx) * 0.025, b.vy += (Math.sin(h) * b.v - b.vy) * 0.025;
        } else if (out(b.x + b.vx * 3, b.y + b.vy * 3, 0.95)) {
          let m = Math.atan2(C.y - b.y + Math.sin(T * 60) * 160, C.x - b.x + Math.cos(T * 100) * 280);
          b.vx = Math.cos(m) * b.v, b.vy = Math.sin(m) * b.v;
        }
        b.x += b.vx, b.y += b.vy, b.born % 50 === 25 && stain("spice_dust", b.x, b.y, 0.35);
      }
      return Math.hypot(b.x - S.x, b.y - S.y) < b.r + 18 && !(b.stun > 0) && !(b.hideUntil > T) && hit() ? (fxAt("wheel_hit_dust", b.x, b.y), !1) : !0;
    }), S.holes = S.holes.filter((h) => T - h.t0 < HOLE_OPEN + HOLE_CLOSE);
  }
  var USED = { ArrowLeft: 1, ArrowRight: 1, KeyA: 1, KeyD: 1, Space: 1, Enter: 1, KeyM: 1 };
  addEventListener("keydown", (e) => {
    if (!(e.target.closest && e.target.closest("a")) && !(!USED[e.code] || e.ctrlKey || e.metaKey || e.altKey) && (e.preventDefault(), !e.repeat)) {
      if (audio.wake(), inputs++, down[e.code] = !0, e.code === "KeyM") {
        audio.mute = !audio.mute, S.soundT = T;
        return;
      }
      if (S.mode === "over" || S.mode === "baked") {
        e.code === "Enter" && T - (S.overT || S.bakedT) > 1 && reset();
        return;
      }
      begin(), e.code === "Space" && S.flour >= 1 && (S.flour = 0, S.push = 48, S.boostT = T, stain("flour_puff", S.x, S.y, 0.5), S.flourA = "sifter_use", S.flourT = T, audio.tone(180, 0.7, "triangle", 0.05, 620), audio.noise(0.5, 0.05, 3e3));
    }
  });
  addEventListener("keyup", (e) => {
    down[e.code] = !1;
  });
  addEventListener("blur", () => {
    down = {};
  });
  var ZM = 1.3, cam = { x: 640, y: 360, sh: 0 };
  function camStep() {
    let wx = S.x * K + geom_gen_default.OX, wy = S.y * K + geom_gen_default.OY, hw = 640 / ZM, hh = 330 / ZM;
    cam.x += (clamp(wx, hw, 1280 - hw) - cam.x) * 0.08, cam.y += (clamp(wy, hh, 670 - hh) - cam.y) * 0.08, cam.sh = Math.max(0, cam.sh - 1 / 60);
  }
  var camT = () => {
    let j = cam.sh > 0 ? cam.sh * 14 : 0;
    return [640 - cam.x * ZM + Math.sin(T * 91) * j, 330 - cam.y * ZM + Math.cos(T * 77) * j];
  }, world = () => {
    let [ox, oy] = camT();
    g.setTransform(cv.width / 1280 * ZM, 0, 0, cv.height / 720 * ZM, cv.width / 1280 * ox, cv.height / 720 * oy);
  }, view = () => {
    let [ox, oy] = camT();
    g.setTransform(cv.width / 1280 * K * ZM, 0, 0, cv.height / 720 * K * ZM, cv.width / 1280 * (ox + geom_gen_default.OX * ZM), cv.height / 720 * (oy + geom_gen_default.OY * ZM));
  }, screen = () => g.setTransform(cv.width / 1280, 0, 0, cv.height / 720, 0, 0), vig = null, slatePat = null;
  var lg = null;
  function polyPath(pts, cx, cy, s, rot) {
    let c = Math.cos(rot || 0), sn = Math.sin(rot || 0);
    g.beginPath(), pts.forEach((p, i) => {
      let dx = (p.x - cx) * s, dy = (p.y - cy) * s, x = cx + dx * c - dy * sn, y = cy + dx * sn + dy * c;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }), g.closePath();
  }
  function crimpTile(t, alpha, ox = 0, oy = 0) {
    let u = T - t.t0, lay = kit.sample("crimp_lay", Math.min(u, 0.35))[0];
    sprite(g, kit, "crimp_tile", t.x + ox, t.y + oy, 1, { rot: t.a, sy: lay.sy, a: lay.a * alpha, ax: 0, ay: 0.5 });
  }
  function holes() {
    for (let h of S.holes) {
      let u = T - h.t0, closing = u > HOLE_OPEN ? u - HOLE_OPEN : 0, lift = kit.sample("loop_lift", Math.min(u, 1.3)), base = lift.find((d) => d.sprite === "hole"), hc = closing ? kit.sample("hole_close", closing)[0] : null, s = hc ? hc.sx : Math.min(1, (base ? base.sx : 1) / 0.95), rot = hc ? hc.rot * Math.PI / 180 : 0;
      s < 0.02 || (g.save(), polyPath(h.p, h.x, h.y, s, rot), g.fillStyle = slatePat, g.fill(), g.clip(), g.globalAlpha = 0.5, h.tiles.forEach((t) => crimpTile(t, 1, 0, 0)), g.restore(), closing || h.tiles.forEach((t) => crimpTile(t, 0.9)));
    }
  }
  function lifted() {
    for (let h of S.holes) {
      let u = T - h.t0;
      if (u > 1.3) continue;
      let L = kit.sample("loop_lift", u), top = L.find((d) => d.sprite === "lifted_piece" && d.z === 2), shade2 = L.find((d) => d.sprite === "lifted_piece" && d.z === 1);
      shade2 && (g.save(), g.globalAlpha = shade2.a * 1.6, polyPath(h.p.map((p) => ({ x: p.x + shade2.x, y: p.y + shade2.y })), h.x + shade2.x, h.y + shade2.y, shade2.sx, 0), g.fillStyle = "rgba(20,24,30,.9)", g.fill(), g.restore()), top && (g.save(), g.globalAlpha = top.a, g.translate(h.x, h.y + top.y), g.rotate(top.rot * Math.PI / 180), g.scale(top.sx, top.sy), g.translate(-h.x, -h.y), polyPath(h.p, h.x, h.y, 1, 0), g.clip(), sprite(g, kit, "arena_flat", geom_gen_default.arenaW / 2, geom_gen_default.arenaH / 2, 1), h.tiles.forEach((t) => crimpTile(t, 1)), h.spices.forEach((b) => drawSpice(b, !0)), g.restore());
      let puff = L.find((d) => d.sprite === "flour_puff");
      puff && sprite(g, kit, "flour_puff", h.x, h.y, puff.sx, { a: puff.a });
    }
  }
  function shade(on, k = 1) {
    let d = cv.width / 1280;
    on ? (g.shadowColor = "rgba(92,48,14,.55)", g.shadowBlur = 7 * d * k, g.shadowOffsetX = 5 * d * k, g.shadowOffsetY = 8 * d * k) : (g.shadowColor = "transparent", g.shadowBlur = 0, g.shadowOffsetX = 0, g.shadowOffsetY = 0);
  }
  function drawSpice(b, frozen) {
    if (b.hideUntil > T) return;
    let u = T - b.t0;
    if (!frozen && u < 0.7) {
      drawList(g, kit, kit.sample("spice_spill", u), b.x, b.y, SK, (d) => (d.sprite === "anise" && (d.sprite = b.k), d));
      return;
    }
    let dir = Math.atan2(b.vy, b.vx) * 180 / Math.PI;
    b.k === "anise" ? drawList(g, kit, kit.sample("anise_chase", u + b.seed), b.x, b.y, SK, (d) => (d.rot += b.seed * 40, d)) : b.k === "nutmeg" ? drawList(g, kit, kit.sample("nutmeg_roll", u + b.seed), b.x, b.y, SK, (d) => (d.rot += dir, d)) : b.stopT >= 0 && !frozen ? drawList(g, kit, kit.sample("pepper_stop", T - b.stopT), b.x, b.y, SK, (d) => (d.rot += dir, d)) : drawList(g, kit, kit.sample("pepper_roll", u), b.x, b.y, SK, (d) => frozen && d.sprite === "pepper_trail" ? null : (d.rot += dir, d));
  }
  function wheel() {
    let deg = S.a * 180 / Math.PI;
    if (S.mode === "over") {
      drawList(g, kit, kit.sample("wheel_bent_flat", T - S.overT), S.x, S.y, WK, (d) => (d.rot += deg, d));
      return;
    }
    let id = "wheel_roll", u = T;
    T - S.boostT < 0.9 ? (id = "flour_throw", u = T - S.boostT) : T - S.hitT < 1.6 ? (id = "wheel_hit", u = T - S.hitT) : S.slateT > 0 && (id = "wheel_on_slate", u = S.slateT);
    let bank = S.turn ? kit.sample(S.turn < 0 ? "wheel_steer_left" : "wheel_steer_right", 0.15)[0] : null;
    drawList(g, kit, kit.sample(id, u), S.x, S.y, WK, (d) => (d.rot += deg, bank && d.sprite.startsWith("wheel") && (d.sy *= bank.sy), d));
  }
  function hud() {
    screen(), sprite(g, kit, "shelf", 640, 678, 1);
    let F = (w, px, it) => (it ? "italic " : "") + w + " " + px + "px " + SER, hx = 60, hy = 676, hk = 0.78;
    if (T - S.teethT < 0.6) {
      let id = `teeth_${S.teethFrom}to${S.teeth}`;
      kit.draw(g, id, T - S.teethT, hx, hy, hk);
    } else sprite(g, kit, "teeth" + S.teeth, hx, hy, hk);
    otext(g, S.teeth + " of 5 teeth", 108, 672, F(700, 31), S.teeth <= 2 ? "#ffb08a" : CREAM), T - S.liftT < 0.45 ? kit.draw(g, "lifted_bump", T - S.liftT, 124, 696, 0.95) : sprite(g, kit, "lifted_icon", 124, 696, 0.95), otext(g, S.lifted + " lifted out", 148, 706, F(700, 25, 1), "#ffe2a6");
    let tk = 0.72, tx = 604, ty = 674;
    if (S.mode === "baked") kit.draw(g, "seven_tarts", T - S.bakedT, tx, ty, tk);
    else {
      sprite(g, kit, "tray_empty", tx, ty, tk);
      for (let i = 0; i < LAST; i++) {
        let x = tx + geom_gen_default.cases[i] * tk, y = ty + geom_gen_default.caseY * tk;
        if (S.fillT[i] != null) {
          let u = T - S.fillT[i];
          u < 0.8 ? kit.draw(g, "tart_fill", u, x, y, tk) : sprite(g, kit, "tart_full", x, y, tk);
        } else i === S.wave - 1 && S.mode === "play" && (g.globalAlpha = 0.45 + 0.3 * Math.sin(T * 4), sprite(g, kit, "tart_full", x, y, tk, { blend: "add" }), g.globalAlpha = 1);
      }
    }
    otext(g, S.mode === "baked" ? "All seven" : S.wave ? "Tart " + S.wave + " of " + LAST : "Seven tarts", 808, 672, F(700, 31), CREAM), otext(g, S.mode === "baked" ? "filled" : S.wave ? S.spices.length + (S.left ? " + " + S.left : "") + (S.spices.length + S.left === 1 ? " spice" : " spices") : "to fill", 808, 706, F(700, 25, 1), "#ffe2a6");
    let sx = 1200, sy = 682, sk = 0.82;
    T - S.flourT < kit.duration(S.flourA || "sifter_use") ? kit.draw(g, S.flourA, T - S.flourT, sx, sy, sk) : S.flour >= 1 ? kit.draw(g, "sifter_ready", T, sx, sy, sk) : kit.draw(g, "sifter_level", S.flour * 0.999, sx, sy, sk), otext(g, S.flour >= 1 ? "Flour ready" : "Flour " + Math.round(S.flour * 100) + "%", 1140, 672, F(700, 31), S.flour >= 1 ? "#fff6c8" : CREAM, "right"), otext(g, S.flour >= 1 ? "Space throws" : "sifting", 1140, 706, F(700, 25, 1), "#ffe2a6", "right"), T - S.soundT < 1.6 && (plate(g, 1080, 18, 180, 40, 8), otext(g, audio.mute ? "Sound off (M)" : "Sound on (M)", 1170, 45, F(600, 21), CREAM, "center"));
  }
  function card(a, b, c, k, y0 = 150) {
    screen(), g.save(), g.globalAlpha = k, g.font = "700 56px " + SER;
    let w = Math.max(g.measureText(a).width, 520) + 90;
    plate(g, 640 - w / 2, y0 - 66, w, c ? 168 : 132, 16, "rgba(255,246,226,.9)", "rgba(120,70,30,.6)"), text(g, a, 640, y0, "700 56px " + SER, INK, "center", null), text(g, b, 640, y0 + 42, "italic 600 25px " + SER, "#5a3420", "center", null), c && text(g, c, 640, y0 + 76, "italic 600 25px " + SER, "#5a3420", "center", null), g.restore();
  }
  function draw() {
    screen(), g.fillStyle = "#2a3442", g.fillRect(0, 0, 1280, 720), world(), sprite(g, kit, "table", 0, 0, 1), slatePat || (slatePat = g.createPattern(kit.img.slate_tile, "repeat")), view(), kit.draw(g, "window_light", calm ? 0 : T, geom_gen_default.arenaW / 2, geom_gen_default.arenaH / 2, 1), lg || (lg = g.createRadialGradient(geom_gen_default.arenaW * 0.28, geom_gen_default.arenaH * 0.2, 40, geom_gen_default.arenaW * 0.4, geom_gen_default.arenaH * 0.35, geom_gen_default.arenaW * 0.8), lg.addColorStop(0, "rgba(255,240,200,.16)"), lg.addColorStop(0.5, "rgba(255,214,150,.03)"), lg.addColorStop(1, "rgba(30,22,40,.28)")), g.fillStyle = lg, g.fillRect(-200, -200, geom_gen_default.arenaW + 400, geom_gen_default.arenaH + 400);
    for (let st of S.stains) sprite(g, kit, st.id, st.x, st.y, st.k, { a: (st.id === "flour_puff" ? 0.3 : 0.45) * clamp((T - st.t0) / 0.4, 0, 1) * clamp((40 - (T - st.t0)) / 4, 0, 1), rot: st.r });
    holes(), S.tiles.forEach((t) => crimpTile(t, clamp((230 / 60 - (T - t.t0)) / 1.1, 0, 1)));
    for (let d of S.dust) {
      let u = T - d.t0;
      sprite(g, kit, "flour_puff", d.x, d.y, d.k * (1 + u * 1.2), { a: 0.42 * (1 - u / 1.1), rot: d.r });
    }
    shade(!0), S.spices.forEach((b) => drawSpice(b)), shade(!1);
    for (let i = S.fx.length - 1; i >= 0; i--) {
      let f = S.fx[i], id = f.id === "wheel_hit_dust" ? "wheel_hit" : f.id, u = T - f.t0;
      if (u > kit.duration(id)) {
        S.fx.splice(i, 1);
        continue;
      }
      drawList(g, kit, kit.sample(id, u), f.x, f.y, f.k || SK, f.id === "wheel_hit_dust" ? (d) => d.sprite === "spice_dust" ? d : null : null);
    }
    S.safe > 0 && S.mode === "play" && Math.floor(S.safe * 7.5) % 2 && T - S.hitT > 1.6 || (shade(!0, 1.4), wheel(), shade(!1)), lifted();
    for (let p of S.pops) {
      let u = T - p.t0;
      if (u > 1.7) continue;
      let x = clamp(p.x, 260, 1020), y = Math.max(60, p.y - u * 30);
      g.save(), g.globalAlpha = clamp((1.7 - u) / 0.4, 0, 1), g.font = "italic 700 34px " + SER, g.textAlign = "center", g.lineJoin = "round", g.lineWidth = 9, g.strokeStyle = "rgba(255,248,232,.95)", g.strokeText(p.s, x, y), g.fillStyle = p.c, g.fillText(p.s, x, y), g.restore();
    }
    S.pops = S.pops.filter((p) => T - p.t0 < 1.7), screen(), vig || (vig = g.createRadialGradient(640, 330, 260, 640, 360, 820), vig.addColorStop(0, "rgba(40,20,6,0)"), vig.addColorStop(1, "rgba(30,16,8,.42)")), g.fillStyle = vig, g.fillRect(0, 0, 1280, 720), hud();
    let k = (m) => clamp((T - m) / 0.5, 0, 1), wu = T - S.waveT;
    S.mode === "play" && S.wave && wu < 2.2 && card("Tart " + S.wave + " of " + LAST, S.wave >= 3 ? "Nutmeg splits in two when you cut it" : S.wave >= 2 ? "Peppercorns roll, stop, and roll again" : "Star anise follows the wheel", "", clamp(Math.min(wu / 0.25, (2.2 - wu) / 0.4), 0, 1), 120), S.mode === "ready" && card("Cut the spices out", "Left and Right steer. Space throws flour for speed.", "Cross your own line to lift the piece out. Esc: all demos.", 1), S.mode === "over" && card("The wheel is bent flat", S.lifted + " lifted out, best " + S.best + ". Enter fits a new one.", "", k(S.overT + 1.2)), S.mode === "baked" && card("Seven tarts, no cloudy filling", S.lifted + " lifted out, " + S.teeth + " teeth left. Enter bakes again.", "", k(S.bakedT + 1));
  }
  var acc = 0, last = 0;
  function frame(dt, drawIt = !0) {
    for (acc += dt; acc >= 1 / 60; )
      step(), camStep(), T += 1 / 60, acc -= 1 / 60;
    S.mode, drawIt && (draw(), status.frames++);
  }
  function loop(n) {
    frame(Math.min(0.1, Math.max(0, (n - last) / 1e3))), last = n, requestAnimationFrame(loop);
  }
  kit.loadImages().then(() => {
    status.ready = !0, cv.focus(), P.get("step") ? (window.__step = (dt, d) => frame(dt, d !== !1), frame(0)) : requestAnimationFrame((n) => {
      last = n, loop(n);
    });
  }).catch((e) => status.errors.push(String(e.message || e)));
  window.__game = () => ({
    t: +T.toFixed(2),
    mode: S.mode,
    x: Math.round(S.x),
    y: Math.round(S.y),
    a: +S.a.toFixed(2),
    teeth: S.teeth,
    wave: S.wave,
    spices: S.spices.map((b) => [b.k, Math.round(b.x), Math.round(b.y)]),
    toCome: S.left,
    lifted: S.lifted,
    loops: S.holes.length,
    bare: bare(S.x, S.y),
    flour: +S.flour.toFixed(2),
    inputs
  });
})();
