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
      let p = L.particles, r = rng(p.seed || 1), out = [];
      for (let i = 0; i < p.n; i++) {
        let born = p.t0 + (p.t1 - p.t0) * (p.n > 1 ? i / (p.n - 1) : 0) * (p.even, 1) + (p.jitter ? R(r, [0, p.jitter]) : 0);
        out.push({ born, life: R(r, p.life), x: R(r, p.x), y: R(r, p.y), vx: R(r, p.vx), vy: R(r, p.vy), rot: R(r, p.rot), vr: R(r, p.vr), s: R(r, p.s), frame: Array.isArray(p.frame) ? Math.floor(R(r, p.frame)) : p.frame || 0 });
      }
      return this._pcache[key] = out;
    }
    sample(id, t) {
      let A = this.j.anims[id];
      if (!A) throw new Error("animkit: no anim " + id);
      A.loop ? t = (t % A.dur + A.dur) % A.dur : t = Math.min(Math.max(t, 0), A.dur);
      let out = [];
      return A.layers.forEach((L, li) => {
        if (L.particles) {
          let p = L.particles, g2 = p.g || 0, dr = p.drag || 0;
          for (let q of this._particles(L, id, li)) {
            let u = t - q.born;
            if (A.loop && u < 0 && (u += A.dur), u < 0 || u > q.life) continue;
            let f = dr ? (1 - Math.exp(-dr * u)) / dr : u, k = u / q.life;
            out.push({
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
        v.a <= 1e-3 || out.push({ sprite: L.sprite, frame: Math.round(v.frame), x: v.x, y: v.y, rot: v.rot, sx: v.sx * v.s, sy: v.sy * v.s, a: Math.min(1, v.a), blend: L.blend || "normal", z: L.z || 0, clip: L.clip });
      }), out.sort((a, b) => a.z - b.z);
    }
    frameRect(sp, f) {
      let s = this.j.sprites[sp];
      return s.frames ? s.frames[Math.max(0, Math.min(s.frames.length - 1, f))] : [0, 0, s.w, s.h];
    }
    draw(ctx, id, t, ox = 0, oy = 0, scale = 1) {
      for (let d of this.sample(id, t)) {
        let s = this.j.sprites[d.sprite], im = this.img[d.sprite];
        if (!im) continue;
        let [fx2, fy, fw, fh] = this.frameRect(d.sprite, d.frame);
        ctx.save(), d.clip && (ctx.beginPath(), ctx.rect(ox + d.clip[0] * scale, oy + d.clip[1] * scale, d.clip[2] * scale, d.clip[3] * scale), ctx.clip()), ctx.globalAlpha = d.a, ctx.globalCompositeOperation = d.blend === "add" ? "lighter" : "source-over", ctx.translate(ox + d.x * scale, oy + d.y * scale), ctx.rotate(d.rot * Math.PI / 180), ctx.scale(d.sx * scale * (s.scale || 1), d.sy * scale * (s.scale || 1)), ctx.drawImage(im, fx2, fy, fw, fh, -fw * (s.ax ?? 0.5), -fh * (s.ay ?? 0.5), fw, fh), ctx.restore();
      }
    }
  };

  // assets/sawdust/sawdust.anim.json
  var sawdust_anim_default = {
    format: "animkit/1",
    units: "game pixels (1280x720 screen); Mullen anchor = peg tip on the bench",
    fps: 30,
    sprites: {
      mullen_spin3: {
        src: "spr/mullen_spin3.png",
        w: 1336,
        h: 236,
        ax: 0.5,
        ay: 1,
        scale: 0.6,
        source: "S05 view 5 (three rings), spun about its axis (cylindrical remap of the painted inlay)",
        frames: [
          [
            0,
            0,
            167,
            236
          ],
          [
            167,
            0,
            167,
            236
          ],
          [
            334,
            0,
            167,
            236
          ],
          [
            501,
            0,
            167,
            236
          ],
          [
            668,
            0,
            167,
            236
          ],
          [
            835,
            0,
            167,
            236
          ],
          [
            1002,
            0,
            167,
            236
          ],
          [
            1169,
            0,
            167,
            236
          ]
        ]
      },
      mullen_spin2: {
        src: "spr/mullen_spin2.png",
        w: 1344,
        h: 236,
        ax: 0.5,
        ay: 1,
        scale: 0.6,
        source: "S05 view 6 (two rings), spun",
        frames: [
          [
            0,
            0,
            168,
            236
          ],
          [
            168,
            0,
            168,
            236
          ],
          [
            336,
            0,
            168,
            236
          ],
          [
            504,
            0,
            168,
            236
          ],
          [
            672,
            0,
            168,
            236
          ],
          [
            840,
            0,
            168,
            236
          ],
          [
            1008,
            0,
            168,
            236
          ],
          [
            1176,
            0,
            168,
            236
          ]
        ]
      },
      mullen_spin1: {
        src: "spr/mullen_spin1.png",
        w: 1328,
        h: 236,
        ax: 0.5,
        ay: 1,
        scale: 0.6,
        source: "S05 view 7 (one ring), spun",
        frames: [
          [
            0,
            0,
            166,
            236
          ],
          [
            166,
            0,
            166,
            236
          ],
          [
            332,
            0,
            166,
            236
          ],
          [
            498,
            0,
            166,
            236
          ],
          [
            664,
            0,
            166,
            236
          ],
          [
            830,
            0,
            166,
            236
          ],
          [
            996,
            0,
            166,
            236
          ],
          [
            1162,
            0,
            166,
            236
          ]
        ]
      },
      mullen_tilted: {
        src: "spr/mullen_tilted.png",
        w: 186,
        h: 236,
        ax: 0.5,
        ay: 1,
        scale: 0.6,
        source: "S05 view 2 (wobble pose)"
      },
      flying_ring: {
        src: "spr/flying_ring.png",
        w: 89,
        h: 60,
        ax: 0.5,
        ay: 0.5,
        scale: 0.5,
        source: "S06 frame 6, the ring flying off"
      },
      land_dust: {
        src: "spr/land_dust.png",
        w: 150,
        h: 34,
        ax: 0.5,
        ay: 0.8,
        scale: 0.6,
        source: "S06 frame 4, sawdust kicked up at the tip"
      },
      swoosh: {
        src: "spr/swoosh.png",
        w: 295,
        h: 336,
        ax: 0.5,
        ay: 0.5,
        scale: 0.55,
        source: "S06 frame 2, motion marks around the leaning top"
      },
      chisel: {
        src: "spr/chisel.png",
        w: 40,
        h: 230,
        ax: 0.5,
        ay: 1,
        scale: 0.5,
        source: "S07b chisel"
      },
      clamp: {
        src: "spr/clamp.png",
        w: 148,
        h: 250,
        ax: 0.5,
        ay: 1,
        scale: 0.5,
        source: "S07b clamp"
      },
      plane: {
        src: "spr/plane.png",
        w: 183,
        h: 330,
        ax: 0.5,
        ay: 0,
        scale: 0.5,
        source: "S07b plane"
      },
      spare_ring: {
        src: "spr/spare_ring.png",
        w: 94,
        h: 96,
        ax: 0.5,
        ay: 0.5,
        scale: 0.5,
        source: "S07b spare"
      },
      shaving_a: {
        src: "spr/shaving_a.png",
        w: 56,
        h: 56,
        ax: 0.5,
        ay: 0.5,
        scale: 0.5,
        source: "S07b shaving"
      },
      shaving_b: {
        src: "spr/shaving_b.png",
        w: 61,
        h: 56,
        ax: 0.5,
        ay: 0.5,
        scale: 0.5,
        source: "S07b shaving"
      },
      shaving_c: {
        src: "spr/shaving_c.png",
        w: 56,
        h: 56,
        ax: 0.5,
        ay: 0.5,
        scale: 0.5,
        source: "S07b shaving"
      },
      door: {
        src: "spr/door.png",
        w: 307,
        h: 520,
        ax: 0,
        ay: 1,
        scale: 0.5,
        source: "S07b door"
      },
      bench_tile: {
        src: "spr/bench_tile.png",
        w: 392,
        h: 180,
        ax: 0,
        ay: 0,
        scale: 1,
        period: 392,
        source: "S04 long bench, cut between leg centres (one leg-to-leg repeat)"
      },
      bench_end_left: {
        src: "spr/bench_end_left.png",
        w: 578,
        h: 180,
        ax: 1,
        ay: 0,
        scale: 1,
        source: "S04 short bench (the end at a gap)"
      },
      bench_end_right: {
        src: "spr/bench_end_right.png",
        w: 577,
        h: 180,
        ax: 0,
        ay: 0,
        scale: 1,
        source: "S04 short bench (the end at a gap)"
      },
      bg_far: {
        src: "spr/bg_far.png",
        w: 1174,
        h: 520,
        ax: 0,
        ay: 0,
        scale: 1,
        source: "S02 far wall, one panel cycle (1634 px of the sheet: saws to saws)"
      },
      bg_mid: {
        src: "spr/bg_mid.png",
        w: 1207,
        h: 300,
        ax: 0,
        ay: 0,
        scale: 1,
        source: "S03 mid boards, seam cross-faded over 160 px so it repeats"
      },
      hud_rail: {
        src: "spr/hud_rail.png",
        w: 1074,
        h: 80,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "S09 wenge rail with sockets, shaving icon and counter plate"
      },
      socket_ring: {
        src: "spr/socket_ring.png",
        w: 76,
        h: 76,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "S09 rail, first socket (ring in it)"
      },
      socket_empty: {
        src: "spr/socket_empty.png",
        w: 76,
        h: 76,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "S09 rail, third socket (empty)"
      },
      rule_segment: {
        src: "spr/rule_segment.png",
        w: 129,
        h: 24,
        ax: 0.04,
        ay: 0.5,
        scale: 1,
        source: "S09 fully open rule, first of its six parts (pivot at the left)"
      },
      shaving_icon: {
        src: "spr/shaving_icon.png",
        w: 48,
        h: 48,
        ax: 0.5,
        ay: 0.5,
        scale: 1,
        source: "S09 rail, shaving icon"
      }
    },
    anims: {
      run_3: {
        dur: 1,
        loop: !0,
        desc: "Running with 3 rings: spinning, leaning into the run, wobble grows as rings are lost (2.5 deg). Build: playback rate = speed/300.",
        layers: [
          {
            sprite: "mullen_spin3",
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ],
                [
                  0.9583333333333334,
                  7,
                  "step"
                ],
                [
                  1,
                  0,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.03333333333333333,
                  6.519779227044398
                ],
                [
                  0.06666666666666667,
                  7.0168416076895
                ],
                [
                  0.1,
                  7.469463130731183
                ],
                [
                  0.13333333333333333,
                  7.857862063693485
                ],
                [
                  0.16666666666666666,
                  8.165063509461095
                ],
                [
                  0.2,
                  8.377641290737884
                ],
                [
                  0.23333333333333334,
                  8.486304738420683
                ],
                [
                  0.26666666666666666,
                  8.486304738420683
                ],
                [
                  0.3,
                  8.377641290737884
                ],
                [
                  0.3333333333333333,
                  8.165063509461097
                ],
                [
                  0.36666666666666664,
                  7.857862063693486
                ],
                [
                  0.4,
                  7.469463130731183
                ],
                [
                  0.43333333333333335,
                  7.0168416076895
                ],
                [
                  0.4666666666666667,
                  6.519779227044398
                ],
                [
                  0.5,
                  6.000000000000002
                ],
                [
                  0.5333333333333333,
                  5.480220772955603
                ],
                [
                  0.5666666666666667,
                  4.983158392310499
                ],
                [
                  0.6,
                  4.5305368692688175
                ],
                [
                  0.6333333333333333,
                  4.142137936306515
                ],
                [
                  0.6666666666666666,
                  3.834936490538904
                ],
                [
                  0.7,
                  3.6223587092621163
                ],
                [
                  0.7333333333333333,
                  3.5136952615793167
                ],
                [
                  0.7666666666666667,
                  3.5136952615793167
                ],
                [
                  0.8,
                  3.622358709262116
                ],
                [
                  0.8333333333333334,
                  3.8349364905389036
                ],
                [
                  0.8666666666666667,
                  4.142137936306515
                ],
                [
                  0.9,
                  4.530536869268817
                ],
                [
                  0.9333333333333333,
                  4.9831583923105
                ],
                [
                  0.9666666666666667,
                  5.480220772955603
                ],
                [
                  1,
                  5.999999999999997
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.25,
                  -1.5
                ],
                [
                  0.5,
                  0
                ],
                [
                  0.75,
                  -1.5
                ],
                [
                  1,
                  0
                ]
              ]
            }
          },
          {
            particles: {
              sprite: "land_dust",
              n: 8,
              seed: 53,
              t0: 0,
              t1: 1,
              life: [
                0.25,
                0.4
              ],
              x: [
                -6,
                2
              ],
              y: [
                -2,
                2
              ],
              vx: [
                -140,
                -60
              ],
              vy: [
                -40,
                -5
              ],
              g: 200,
              rot: [
                -10,
                10
              ],
              vr: [
                0,
                0
              ],
              s: [
                0.1,
                0.22
              ],
              z: -1
            }
          }
        ]
      },
      run_2: {
        dur: 1,
        loop: !0,
        desc: "Running with 2 rings: spinning, leaning into the run, wobble grows as rings are lost (8.0 deg). Build: playback rate = speed/300.",
        layers: [
          {
            sprite: "mullen_spin2",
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ],
                [
                  0.9583333333333334,
                  7,
                  "step"
                ],
                [
                  1,
                  0,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.03333333333333333,
                  7.663293526542074
                ],
                [
                  0.06666666666666667,
                  9.253893144606401
                ],
                [
                  0.1,
                  10.702282018339785
                ],
                [
                  0.13333333333333333,
                  11.945158603819152
                ],
                [
                  0.16666666666666666,
                  12.928203230275509
                ],
                [
                  0.2,
                  13.60845213036123
                ],
                [
                  0.23333333333333334,
                  13.956175162946186
                ],
                [
                  0.26666666666666666,
                  13.956175162946188
                ],
                [
                  0.3,
                  13.60845213036123
                ],
                [
                  0.3333333333333333,
                  12.92820323027551
                ],
                [
                  0.36666666666666664,
                  11.945158603819156
                ],
                [
                  0.4,
                  10.702282018339787
                ],
                [
                  0.43333333333333335,
                  9.253893144606401
                ],
                [
                  0.4666666666666667,
                  7.663293526542074
                ],
                [
                  0.5,
                  6.000000000000004
                ],
                [
                  0.5333333333333333,
                  4.3367064734579275
                ],
                [
                  0.5666666666666667,
                  2.7461068553935983
                ],
                [
                  0.6,
                  1.2977179816602158
                ],
                [
                  0.6333333333333333,
                  0.05484139618084782
                ],
                [
                  0.6666666666666666,
                  -0.928203230275507
                ],
                [
                  0.7,
                  -1.6084521303612282
                ],
                [
                  0.7333333333333333,
                  -1.9561751629461863
                ],
                [
                  0.7666666666666667,
                  -1.9561751629461872
                ],
                [
                  0.8,
                  -1.6084521303612291
                ],
                [
                  0.8333333333333334,
                  -0.9282032302755088
                ],
                [
                  0.8666666666666667,
                  0.05484139618084782
                ],
                [
                  0.9,
                  1.2977179816602131
                ],
                [
                  0.9333333333333333,
                  2.7461068553935988
                ],
                [
                  0.9666666666666667,
                  4.336706473457928
                ],
                [
                  1,
                  5.999999999999991
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.25,
                  -1.5
                ],
                [
                  0.5,
                  0
                ],
                [
                  0.75,
                  -1.5
                ],
                [
                  1,
                  0
                ]
              ]
            }
          },
          {
            particles: {
              sprite: "land_dust",
              n: 8,
              seed: 52,
              t0: 0,
              t1: 1,
              life: [
                0.25,
                0.4
              ],
              x: [
                -6,
                2
              ],
              y: [
                -2,
                2
              ],
              vx: [
                -140,
                -60
              ],
              vy: [
                -40,
                -5
              ],
              g: 200,
              rot: [
                -10,
                10
              ],
              vr: [
                0,
                0
              ],
              s: [
                0.1,
                0.22
              ],
              z: -1
            }
          }
        ]
      },
      run_1: {
        dur: 1,
        loop: !0,
        desc: "Running with 1 ring: spinning, leaning into the run, wobble grows as rings are lost (15.0 deg). Build: playback rate = speed/300.",
        layers: [
          {
            sprite: "mullen_spin1",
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ],
                [
                  0.9583333333333334,
                  7,
                  "step"
                ],
                [
                  1,
                  0,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.03333333333333333,
                  8.235633992642617
                ],
                [
                  0.06666666666666667,
                  10.421327616163563
                ],
                [
                  0.1,
                  12.508256086763373
                ],
                [
                  0.13333333333333333,
                  14.44980087095433
                ],
                [
                  0.16666666666666666,
                  16.20259106656379
                ],
                [
                  0.2,
                  17.727472237020446
                ],
                [
                  0.23333333333333334,
                  18.99038105676658
                ],
                [
                  0.26666666666666666,
                  19.96310622966306
                ],
                [
                  0.3,
                  20.623918682727354
                ],
                [
                  0.3333333333333333,
                  20.9580569577177
                ],
                [
                  0.36666666666666664,
                  20.9580569577177
                ],
                [
                  0.4,
                  20.623918682727354
                ],
                [
                  0.43333333333333335,
                  19.96310622966306
                ],
                [
                  0.4666666666666667,
                  18.990381056766577
                ],
                [
                  0.5,
                  17.72747223702045
                ],
                [
                  0.5333333333333333,
                  16.20259106656379
                ],
                [
                  0.5666666666666667,
                  14.449800870954327
                ],
                [
                  0.6,
                  12.508256086763375
                ],
                [
                  0.6333333333333333,
                  10.421327616163563
                ],
                [
                  0.6666666666666666,
                  8.23563399264262
                ],
                [
                  0.7,
                  6.000000000000002
                ],
                [
                  0.7333333333333333,
                  3.7643660073573897
                ],
                [
                  0.7666666666666667,
                  1.578672383836441
                ],
                [
                  0.8,
                  -0.5082560867633763
                ],
                [
                  0.8333333333333334,
                  -2.449800870954336
                ],
                [
                  0.8666666666666667,
                  -4.202591066563796
                ],
                [
                  0.9,
                  -5.727472237020445
                ],
                [
                  0.9333333333333333,
                  -6.990381056766582
                ],
                [
                  0.9666666666666667,
                  -7.963106229663065
                ],
                [
                  1,
                  -8.623918682727354
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.25,
                  -1.5
                ],
                [
                  0.5,
                  0
                ],
                [
                  0.75,
                  -1.5
                ],
                [
                  1,
                  0
                ]
              ]
            }
          },
          {
            particles: {
              sprite: "land_dust",
              n: 8,
              seed: 51,
              t0: 0,
              t1: 1,
              life: [
                0.25,
                0.4
              ],
              x: [
                -6,
                2
              ],
              y: [
                -2,
                2
              ],
              vx: [
                -140,
                -60
              ],
              vy: [
                -40,
                -5
              ],
              g: 200,
              rot: [
                -10,
                10
              ],
              vr: [
                0,
                0
              ],
              s: [
                0.1,
                0.22
              ],
              z: -1
            }
          }
        ]
      },
      warm_roll: {
        dur: 1.6,
        loop: !0,
        desc: "Before the first input: Mullen keeps spinning along the bench at warm-up speed, upright and calm",
        layers: [
          {
            sprite: "mullen_spin3",
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.0625,
                  1,
                  "step"
                ],
                [
                  0.125,
                  2,
                  "step"
                ],
                [
                  0.1875,
                  3,
                  "step"
                ],
                [
                  0.25,
                  4,
                  "step"
                ],
                [
                  0.3125,
                  5,
                  "step"
                ],
                [
                  0.375,
                  6,
                  "step"
                ],
                [
                  0.4375,
                  7,
                  "step"
                ],
                [
                  0.5,
                  0,
                  "step"
                ],
                [
                  0.5625,
                  1,
                  "step"
                ],
                [
                  0.625,
                  2,
                  "step"
                ],
                [
                  0.6875,
                  3,
                  "step"
                ],
                [
                  0.75,
                  4,
                  "step"
                ],
                [
                  0.8125,
                  5,
                  "step"
                ],
                [
                  0.875,
                  6,
                  "step"
                ],
                [
                  0.9375,
                  7,
                  "step"
                ],
                [
                  1,
                  0,
                  "step"
                ],
                [
                  1.0625,
                  1,
                  "step"
                ],
                [
                  1.125,
                  2,
                  "step"
                ],
                [
                  1.1875,
                  3,
                  "step"
                ],
                [
                  1.25,
                  4,
                  "step"
                ],
                [
                  1.3125,
                  5,
                  "step"
                ],
                [
                  1.375,
                  6,
                  "step"
                ],
                [
                  1.4375,
                  7,
                  "step"
                ],
                [
                  1.5,
                  0,
                  "step"
                ],
                [
                  1.5625,
                  1,
                  "step"
                ],
                [
                  1.625,
                  2,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  2
                ],
                [
                  0.03333333333333333,
                  2.1957892883300776
                ],
                [
                  0.06666666666666667,
                  2.388228567653781
                ],
                [
                  0.1,
                  2.5740251485476344
                ],
                [
                  0.13333333333333333,
                  2.75
                ],
                [
                  0.16666666666666666,
                  2.913142143513081
                ],
                [
                  0.2,
                  3.060660171779821
                ],
                [
                  0.23333333333333334,
                  3.190030010436853
                ],
                [
                  0.26666666666666666,
                  3.299038105676658
                ],
                [
                  0.3,
                  3.38581929876693
                ],
                [
                  0.3333333333333333,
                  3.4488887394336025
                ],
                [
                  0.36666666666666664,
                  3.4871672920607155
                ],
                [
                  0.4,
                  3.5
                ],
                [
                  0.43333333333333335,
                  3.4871672920607155
                ],
                [
                  0.4666666666666667,
                  3.4488887394336025
                ],
                [
                  0.5,
                  3.3858192987669304
                ],
                [
                  0.5333333333333333,
                  3.299038105676658
                ],
                [
                  0.5666666666666667,
                  3.190030010436853
                ],
                [
                  0.6,
                  3.0606601717798214
                ],
                [
                  0.6333333333333333,
                  2.913142143513081
                ],
                [
                  0.6666666666666666,
                  2.7500000000000004
                ],
                [
                  0.7,
                  2.574025148547635
                ],
                [
                  0.7333333333333333,
                  2.3882285676537824
                ],
                [
                  0.7666666666666667,
                  2.195789288330078
                ],
                [
                  0.8,
                  2
                ],
                [
                  0.8333333333333334,
                  1.804210711669923
                ],
                [
                  0.8666666666666667,
                  1.611771432346219
                ],
                [
                  0.9,
                  1.4259748514523656
                ],
                [
                  0.9333333333333333,
                  1.2500000000000004
                ],
                [
                  0.9666666666666667,
                  1.086857856486919
                ],
                [
                  1,
                  0.9393398282201799
                ],
                [
                  1.0333333333333334,
                  0.8099699895631485
                ],
                [
                  1.0666666666666667,
                  0.7009618943233424
                ],
                [
                  1.1,
                  0.6141807012330702
                ],
                [
                  1.1333333333333333,
                  0.5511112605663975
                ],
                [
                  1.1666666666666667,
                  0.5128327079392845
                ],
                [
                  1.2,
                  0.5
                ],
                [
                  1.2333333333333334,
                  0.5128327079392843
                ],
                [
                  1.2666666666666666,
                  0.5511112605663975
                ],
                [
                  1.3,
                  0.6141807012330696
                ],
                [
                  1.3333333333333333,
                  0.7009618943233416
                ],
                [
                  1.3666666666666667,
                  0.8099699895631465
                ],
                [
                  1.4,
                  0.9393398282201786
                ],
                [
                  1.4333333333333333,
                  1.0868578564869176
                ],
                [
                  1.4666666666666666,
                  1.2499999999999982
                ],
                [
                  1.5,
                  1.4259748514523645
                ],
                [
                  1.5333333333333334,
                  1.6117714323462176
                ],
                [
                  1.5666666666666667,
                  1.8042107116699224
                ],
                [
                  1.6,
                  1.9999999999999996
                ]
              ]
            }
          }
        ]
      },
      jump: {
        dur: 0.95,
        loop: !1,
        desc: "Jump (Space/Up; hold for higher): crouch, stretch off the bench, tilt back on the rise, forward on the fall, squash and dust on landing. The build moves y by its physics; this clip carries pose and dust (sample by airtime: takeoff 0-0.12, air 0.12-0.7, land 0.7-0.95).",
        layers: [
          {
            sprite: "mullen_spin3",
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ],
                [
                  0.9583333333333334,
                  7,
                  "step"
                ]
              ],
              sy: [
                [
                  0,
                  1
                ],
                [
                  0.06,
                  0.86,
                  "out"
                ],
                [
                  0.14,
                  1.12,
                  "out"
                ],
                [
                  0.4,
                  1
                ],
                [
                  0.7,
                  1
                ],
                [
                  0.76,
                  0.8,
                  "out"
                ],
                [
                  0.95,
                  1,
                  "back"
                ]
              ],
              sx: [
                [
                  0,
                  1
                ],
                [
                  0.06,
                  1.1,
                  "out"
                ],
                [
                  0.14,
                  0.92,
                  "out"
                ],
                [
                  0.4,
                  1
                ],
                [
                  0.7,
                  1
                ],
                [
                  0.76,
                  1.16,
                  "out"
                ],
                [
                  0.95,
                  1,
                  "back"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.14,
                  -8,
                  "out"
                ],
                [
                  0.42,
                  0
                ],
                [
                  0.7,
                  10,
                  "in"
                ],
                [
                  0.8,
                  4
                ],
                [
                  0.95,
                  6
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.06,
                  0
                ],
                [
                  0.42,
                  -150,
                  "out"
                ],
                [
                  0.72,
                  0,
                  "in"
                ],
                [
                  0.95,
                  0
                ]
              ]
            }
          },
          {
            sprite: "land_dust",
            t0: 0,
            t1: 0.3,
            tracks: {
              x: -6,
              s: [
                [
                  0,
                  0.4
                ],
                [
                  0.3,
                  0.9,
                  "out"
                ]
              ],
              a: [
                [
                  0,
                  0.9
                ],
                [
                  0.3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "land_dust",
            t0: 0.72,
            t1: 0.95,
            tracks: {
              s: [
                [
                  0.72,
                  0.5
                ],
                [
                  0.95,
                  1.2,
                  "out"
                ]
              ],
              a: [
                [
                  0.72,
                  1
                ],
                [
                  0.95,
                  0
                ]
              ]
            }
          }
        ]
      },
      tuck: {
        dur: 0.9,
        loop: !1,
        desc: "Tuck (Down): Mullen squashes low to pass under a hanging plane, spins faster, and springs back up (build: hold at 0.15-0.6 while Down is held)",
        layers: [
          {
            sprite: "mullen_spin3",
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.027777777777777776,
                  1,
                  "step"
                ],
                [
                  0.05555555555555555,
                  2,
                  "step"
                ],
                [
                  0.08333333333333333,
                  3,
                  "step"
                ],
                [
                  0.1111111111111111,
                  4,
                  "step"
                ],
                [
                  0.1388888888888889,
                  5,
                  "step"
                ],
                [
                  0.16666666666666666,
                  6,
                  "step"
                ],
                [
                  0.19444444444444445,
                  7,
                  "step"
                ],
                [
                  0.2222222222222222,
                  0,
                  "step"
                ],
                [
                  0.25,
                  1,
                  "step"
                ],
                [
                  0.2777777777777778,
                  2,
                  "step"
                ],
                [
                  0.3055555555555556,
                  3,
                  "step"
                ],
                [
                  0.3333333333333333,
                  4,
                  "step"
                ],
                [
                  0.3611111111111111,
                  5,
                  "step"
                ],
                [
                  0.3888888888888889,
                  6,
                  "step"
                ],
                [
                  0.4166666666666667,
                  7,
                  "step"
                ],
                [
                  0.4444444444444444,
                  0,
                  "step"
                ],
                [
                  0.4722222222222222,
                  1,
                  "step"
                ],
                [
                  0.5,
                  2,
                  "step"
                ],
                [
                  0.5277777777777778,
                  3,
                  "step"
                ],
                [
                  0.5555555555555556,
                  4,
                  "step"
                ],
                [
                  0.5833333333333334,
                  5,
                  "step"
                ],
                [
                  0.6111111111111112,
                  6,
                  "step"
                ],
                [
                  0.6388888888888888,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.6944444444444444,
                  1,
                  "step"
                ],
                [
                  0.7222222222222222,
                  2,
                  "step"
                ],
                [
                  0.75,
                  3,
                  "step"
                ],
                [
                  0.7777777777777778,
                  4,
                  "step"
                ],
                [
                  0.8055555555555556,
                  5,
                  "step"
                ],
                [
                  0.8333333333333334,
                  6,
                  "step"
                ],
                [
                  0.8611111111111112,
                  7,
                  "step"
                ],
                [
                  0.8888888888888888,
                  0,
                  "step"
                ]
              ],
              sy: [
                [
                  0,
                  1
                ],
                [
                  0.12,
                  0.52,
                  "out"
                ],
                [
                  0.6,
                  0.52
                ],
                [
                  0.75,
                  1.1,
                  "out"
                ],
                [
                  0.9,
                  1
                ]
              ],
              sx: [
                [
                  0,
                  1
                ],
                [
                  0.12,
                  1.28,
                  "out"
                ],
                [
                  0.6,
                  1.28
                ],
                [
                  0.75,
                  0.94,
                  "out"
                ],
                [
                  0.9,
                  1
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.12,
                  12
                ],
                [
                  0.6,
                  12
                ],
                [
                  0.9,
                  6
                ]
              ]
            }
          },
          {
            sprite: "swoosh",
            t0: 0.1,
            t1: 0.65,
            tracks: {
              x: -18,
              y: -30,
              a: [
                [
                  0.1,
                  0
                ],
                [
                  0.18,
                  0.8
                ],
                [
                  0.55,
                  0.8
                ],
                [
                  0.65,
                  0
                ]
              ],
              sy: 0.6
            }
          }
        ]
      },
      hit_3to2: {
        dur: 1.2,
        loop: !1,
        desc: "Hit an obstacle with 3 rings: one inlaid ring is knocked off and flies away, Mullen flickers (safe time) and wobbles harder",
        layers: [
          {
            sprite: "mullen_spin3",
            t1: 0.12,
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
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.12,
                  -14,
                  "out"
                ]
              ]
            }
          },
          {
            sprite: "mullen_spin2",
            t0: 0.12,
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ],
                [
                  0.9583333333333334,
                  7,
                  "step"
                ],
                [
                  1,
                  0,
                  "step"
                ],
                [
                  1.0416666666666667,
                  1,
                  "step"
                ],
                [
                  1.0833333333333333,
                  2,
                  "step"
                ],
                [
                  1.125,
                  3,
                  "step"
                ],
                [
                  1.1666666666666667,
                  4,
                  "step"
                ],
                [
                  1.2083333333333333,
                  5,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.03333333333333333,
                  11.206229031370242
                ],
                [
                  0.06666666666666667,
                  15.512253766110645
                ],
                [
                  0.1,
                  18.173523408577964
                ],
                [
                  0.13333333333333333,
                  18.729880260713898
                ],
                [
                  0.16666666666666666,
                  17.08512516844082
                ],
                [
                  0.2,
                  13.523651229343658
                ],
                [
                  0.23333333333333334,
                  8.66126964246732
                ],
                [
                  0.26666666666666666,
                  3.338730357532684
                ],
                [
                  0.3,
                  -1.5236512293436553
                ],
                [
                  0.3333333333333333,
                  -5.085125168440811
                ],
                [
                  0.36666666666666664,
                  -6.729880260713898
                ],
                [
                  0.4,
                  -6.173523408577967
                ],
                [
                  0.43333333333333335,
                  -3.5122537661106445
                ],
                [
                  0.4666666666666667,
                  0.793770968629758
                ],
                [
                  0.5,
                  5.999999999999986
                ],
                [
                  0.5333333333333333,
                  11.206229031370237
                ],
                [
                  0.5666666666666667,
                  15.512253766110646
                ],
                [
                  0.6,
                  18.173523408577964
                ],
                [
                  0.6333333333333333,
                  18.729880260713898
                ],
                [
                  0.6666666666666666,
                  17.085125168440822
                ],
                [
                  0.7,
                  13.52365122934366
                ],
                [
                  0.7333333333333333,
                  8.661269642467339
                ],
                [
                  0.7666666666666667,
                  3.3387303575326923
                ],
                [
                  0.8,
                  -1.5236512293436526
                ],
                [
                  0.8333333333333334,
                  -5.0851251684408165
                ],
                [
                  0.8666666666666667,
                  -6.7298802607139
                ],
                [
                  0.9,
                  -6.173523408577969
                ],
                [
                  0.9333333333333333,
                  -3.5122537661106445
                ],
                [
                  0.9666666666666667,
                  0.7937709686297652
                ],
                [
                  1,
                  5.999999999999971
                ],
                [
                  1.0333333333333334,
                  11.206229031370224
                ],
                [
                  1.0666666666666667,
                  15.512253766110637
                ],
                [
                  1.1,
                  18.173523408577964
                ],
                [
                  1.1333333333333333,
                  18.729880260713898
                ],
                [
                  1.1666666666666667,
                  17.085125168440825
                ],
                [
                  1.2,
                  13.523651229343663
                ]
              ],
              a: [
                [
                  0.12,
                  1
                ],
                [
                  0.2,
                  0.3,
                  "step"
                ],
                [
                  0.28,
                  1,
                  "step"
                ],
                [
                  0.36,
                  0.3,
                  "step"
                ],
                [
                  0.44,
                  1,
                  "step"
                ],
                [
                  0.52,
                  0.3,
                  "step"
                ],
                [
                  0.6,
                  1,
                  "step"
                ]
              ]
            }
          },
          {
            sprite: "flying_ring",
            t0: 0.08,
            tracks: {
              x: [
                [
                  0.08,
                  0
                ],
                [
                  1,
                  -170,
                  "out"
                ]
              ],
              y: [
                [
                  0.08,
                  -60
                ],
                [
                  0.35,
                  -170,
                  "out"
                ],
                [
                  1,
                  120,
                  "in"
                ]
              ],
              rot: [
                [
                  0.08,
                  0
                ],
                [
                  1,
                  -540
                ]
              ],
              a: [
                [
                  0.08,
                  1
                ],
                [
                  0.85,
                  1
                ],
                [
                  1,
                  0
                ]
              ]
            }
          },
          {
            particles: {
              sprite: "land_dust",
              n: 12,
              seed: 63,
              t0: 0.08,
              t1: 0.14,
              life: [
                0.3,
                0.55
              ],
              x: [
                -10,
                10
              ],
              y: [
                -70,
                -40
              ],
              vx: [
                -220,
                140
              ],
              vy: [
                -200,
                -40
              ],
              g: 700,
              rot: [
                0,
                360
              ],
              vr: [
                -300,
                300
              ],
              s: [
                0.12,
                0.28
              ],
              z: 3
            }
          }
        ]
      },
      hit_2to1: {
        dur: 1.2,
        loop: !1,
        desc: "Hit an obstacle with 2 rings: one inlaid ring is knocked off and flies away, Mullen flickers (safe time) and wobbles harder",
        layers: [
          {
            sprite: "mullen_spin2",
            t1: 0.12,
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
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.12,
                  -14,
                  "out"
                ]
              ]
            }
          },
          {
            sprite: "mullen_spin1",
            t0: 0.12,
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ],
                [
                  0.9583333333333334,
                  7,
                  "step"
                ],
                [
                  1,
                  0,
                  "step"
                ],
                [
                  1.0416666666666667,
                  1,
                  "step"
                ],
                [
                  1.0833333333333333,
                  2,
                  "step"
                ],
                [
                  1.125,
                  3,
                  "step"
                ],
                [
                  1.1666666666666667,
                  4,
                  "step"
                ],
                [
                  1.2083333333333333,
                  5,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.03333333333333333,
                  15.761679433819204
                ],
                [
                  0.06666666666666667,
                  23.83547581145746
                ],
                [
                  0.1,
                  28.825356391083684
                ],
                [
                  0.13333333333333333,
                  29.86852548883856
                ],
                [
                  0.16666666666666666,
                  26.784609690826528
                ],
                [
                  0.2,
                  20.106846055019357
                ],
                [
                  0.23333333333333334,
                  10.989880579626224
                ],
                [
                  0.26666666666666666,
                  1.0101194203737824
                ],
                [
                  0.3,
                  -8.106846055019354
                ],
                [
                  0.3333333333333333,
                  -14.784609690826521
                ],
                [
                  0.36666666666666664,
                  -17.868525488838557
                ],
                [
                  0.4,
                  -16.825356391083687
                ],
                [
                  0.43333333333333335,
                  -11.835475811457457
                ],
                [
                  0.4666666666666667,
                  -3.7616794338192037
                ],
                [
                  0.5,
                  5.9999999999999725
                ],
                [
                  0.5333333333333333,
                  15.761679433819193
                ],
                [
                  0.5666666666666667,
                  23.835475811457464
                ],
                [
                  0.6,
                  28.825356391083684
                ],
                [
                  0.6333333333333333,
                  29.86852548883856
                ],
                [
                  0.6666666666666666,
                  26.78460969082654
                ],
                [
                  0.7,
                  20.10684605501936
                ],
                [
                  0.7333333333333333,
                  10.98988057962626
                ],
                [
                  0.7666666666666667,
                  1.0101194203737984
                ],
                [
                  0.8,
                  -8.106846055019346
                ],
                [
                  0.8333333333333334,
                  -14.784609690826528
                ],
                [
                  0.8666666666666667,
                  -17.86852548883856
                ],
                [
                  0.9,
                  -16.82535639108369
                ],
                [
                  0.9333333333333333,
                  -11.83547581145746
                ],
                [
                  0.9666666666666667,
                  -3.7616794338191895
                ],
                [
                  1,
                  5.999999999999946
                ],
                [
                  1.0333333333333334,
                  15.761679433819168
                ],
                [
                  1.0666666666666667,
                  23.835475811457442
                ],
                [
                  1.1,
                  28.82535639108368
                ],
                [
                  1.1333333333333333,
                  29.868525488838557
                ],
                [
                  1.1666666666666667,
                  26.784609690826542
                ],
                [
                  1.2,
                  20.106846055019368
                ]
              ],
              a: [
                [
                  0.12,
                  1
                ],
                [
                  0.2,
                  0.3,
                  "step"
                ],
                [
                  0.28,
                  1,
                  "step"
                ],
                [
                  0.36,
                  0.3,
                  "step"
                ],
                [
                  0.44,
                  1,
                  "step"
                ],
                [
                  0.52,
                  0.3,
                  "step"
                ],
                [
                  0.6,
                  1,
                  "step"
                ]
              ]
            }
          },
          {
            sprite: "flying_ring",
            t0: 0.08,
            tracks: {
              x: [
                [
                  0.08,
                  0
                ],
                [
                  1,
                  -170,
                  "out"
                ]
              ],
              y: [
                [
                  0.08,
                  -60
                ],
                [
                  0.35,
                  -170,
                  "out"
                ],
                [
                  1,
                  120,
                  "in"
                ]
              ],
              rot: [
                [
                  0.08,
                  0
                ],
                [
                  1,
                  -540
                ]
              ],
              a: [
                [
                  0.08,
                  1
                ],
                [
                  0.85,
                  1
                ],
                [
                  1,
                  0
                ]
              ]
            }
          },
          {
            particles: {
              sprite: "land_dust",
              n: 12,
              seed: 62,
              t0: 0.08,
              t1: 0.14,
              life: [
                0.3,
                0.55
              ],
              x: [
                -10,
                10
              ],
              y: [
                -70,
                -40
              ],
              vx: [
                -220,
                140
              ],
              vy: [
                -200,
                -40
              ],
              g: 700,
              rot: [
                0,
                360
              ],
              vr: [
                -300,
                300
              ],
              s: [
                0.12,
                0.28
              ],
              z: 3
            }
          }
        ]
      },
      spun_out: {
        dur: 2,
        loop: !1,
        desc: 'The last ring is knocked off: Mullen wobbles wildly, topples onto his side, rolls and stops ("Spun out")',
        layers: [
          {
            sprite: "mullen_spin1",
            t1: 0.7,
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.05555555555555555,
                  1,
                  "step"
                ],
                [
                  0.1111111111111111,
                  2,
                  "step"
                ],
                [
                  0.16666666666666666,
                  3,
                  "step"
                ],
                [
                  0.2222222222222222,
                  4,
                  "step"
                ],
                [
                  0.2777777777777778,
                  5,
                  "step"
                ],
                [
                  0.3333333333333333,
                  6,
                  "step"
                ],
                [
                  0.3888888888888889,
                  7,
                  "step"
                ],
                [
                  0.4444444444444444,
                  0,
                  "step"
                ],
                [
                  0.5,
                  1,
                  "step"
                ],
                [
                  0.5555555555555556,
                  2,
                  "step"
                ],
                [
                  0.6111111111111112,
                  3,
                  "step"
                ],
                [
                  0.6666666666666666,
                  4,
                  "step"
                ],
                [
                  0.7222222222222222,
                  5,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.15,
                  18
                ],
                [
                  0.3,
                  -22
                ],
                [
                  0.45,
                  28
                ],
                [
                  0.6,
                  -30
                ],
                [
                  0.7,
                  0
                ]
              ]
            }
          },
          {
            sprite: "flying_ring",
            t0: 0,
            t1: 1.1,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  1,
                  -190,
                  "out"
                ]
              ],
              y: [
                [
                  0,
                  -60
                ],
                [
                  0.3,
                  -180,
                  "out"
                ],
                [
                  1,
                  130,
                  "in"
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  1,
                  -600
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.9,
                  1
                ],
                [
                  1.1,
                  0
                ]
              ]
            }
          },
          {
            sprite: "mullen_tilted",
            t0: 0.7,
            tracks: {
              rot: [
                [
                  0.7,
                  -10
                ],
                [
                  1.05,
                  -88,
                  "in"
                ],
                [
                  1.2,
                  -80,
                  "out"
                ],
                [
                  1.32,
                  -90,
                  "in"
                ],
                [
                  2,
                  -90
                ]
              ],
              x: [
                [
                  0.7,
                  0
                ],
                [
                  1.3,
                  30,
                  "out"
                ],
                [
                  2,
                  46,
                  "out"
                ]
              ],
              y: [
                [
                  0.7,
                  0
                ],
                [
                  1.05,
                  -8
                ],
                [
                  1.2,
                  -14,
                  "out"
                ],
                [
                  1.32,
                  -8,
                  "in"
                ],
                [
                  2,
                  -8
                ]
              ]
            }
          },
          {
            sprite: "land_dust",
            t0: 1,
            t1: 1.5,
            tracks: {
              x: 40,
              s: [
                [
                  1,
                  0.6
                ],
                [
                  1.5,
                  1.5,
                  "out"
                ]
              ],
              a: [
                [
                  1,
                  1
                ],
                [
                  1.5,
                  0
                ]
              ]
            }
          }
        ]
      },
      ring_regain_1to2: {
        dur: 0.9,
        loop: !1,
        desc: "Spare ring picked up (1 -> 2 rings): the ring flies onto Mullen, snaps into its groove with a glint, and the wobble calms",
        layers: [
          {
            sprite: "mullen_spin1",
            t1: 0.4,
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.03333333333333333,
                  9.882285676537812
                ],
                [
                  0.06666666666666667,
                  13.5
                ],
                [
                  0.1,
                  16.606601717798213
                ],
                [
                  0.13333333333333333,
                  18.99038105676658
                ],
                [
                  0.16666666666666666,
                  20.488887394336025
                ],
                [
                  0.2,
                  21
                ],
                [
                  0.23333333333333334,
                  20.488887394336025
                ],
                [
                  0.26666666666666666,
                  18.99038105676658
                ],
                [
                  0.3,
                  16.606601717798213
                ],
                [
                  0.3333333333333333,
                  13.500000000000005
                ],
                [
                  0.36666666666666664,
                  9.882285676537823
                ],
                [
                  0.4,
                  6.000000000000002
                ]
              ]
            }
          },
          {
            sprite: "mullen_spin2",
            t0: 0.4,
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ]
              ],
              rot: [
                [
                  0.4,
                  6
                ],
                [
                  0.9,
                  6
                ]
              ],
              sx: [
                [
                  0.4,
                  1.12
                ],
                [
                  0.6,
                  1,
                  "back"
                ]
              ],
              sy: [
                [
                  0.4,
                  0.9
                ],
                [
                  0.6,
                  1,
                  "back"
                ]
              ]
            }
          },
          {
            sprite: "spare_ring",
            t1: 0.42,
            tracks: {
              x: [
                [
                  0,
                  120
                ],
                [
                  0.4,
                  0,
                  "in"
                ]
              ],
              y: [
                [
                  0,
                  -170
                ],
                [
                  0.4,
                  -62,
                  "in"
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.4,
                  0.55
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.4,
                  360
                ]
              ]
            }
          },
          {
            sprite: "mullen_spin2",
            t0: 0.4,
            t1: 0.9,
            blend: "add",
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ]
              ],
              rot: 6,
              a: [
                [
                  0.4,
                  0.8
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
      ring_regain_2to3: {
        dur: 0.9,
        loop: !1,
        desc: "Spare ring picked up (2 -> 3 rings): the ring flies onto Mullen, snaps into its groove with a glint, and the wobble calms",
        layers: [
          {
            sprite: "mullen_spin2",
            t1: 0.4,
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.03333333333333333,
                  8.070552360820166
                ],
                [
                  0.06666666666666667,
                  10
                ],
                [
                  0.1,
                  11.65685424949238
                ],
                [
                  0.13333333333333333,
                  12.928203230275509
                ],
                [
                  0.16666666666666666,
                  13.727406610312546
                ],
                [
                  0.2,
                  14
                ],
                [
                  0.23333333333333334,
                  13.727406610312546
                ],
                [
                  0.26666666666666666,
                  12.92820323027551
                ],
                [
                  0.3,
                  11.65685424949238
                ],
                [
                  0.3333333333333333,
                  10.000000000000004
                ],
                [
                  0.36666666666666664,
                  8.070552360820171
                ],
                [
                  0.4,
                  6.000000000000001
                ]
              ]
            }
          },
          {
            sprite: "mullen_spin3",
            t0: 0.4,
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ]
              ],
              rot: [
                [
                  0.4,
                  6
                ],
                [
                  0.9,
                  6
                ]
              ],
              sx: [
                [
                  0.4,
                  1.12
                ],
                [
                  0.6,
                  1,
                  "back"
                ]
              ],
              sy: [
                [
                  0.4,
                  0.9
                ],
                [
                  0.6,
                  1,
                  "back"
                ]
              ]
            }
          },
          {
            sprite: "spare_ring",
            t1: 0.42,
            tracks: {
              x: [
                [
                  0,
                  120
                ],
                [
                  0.4,
                  0,
                  "in"
                ]
              ],
              y: [
                [
                  0,
                  -170
                ],
                [
                  0.4,
                  -62,
                  "in"
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.4,
                  0.55
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.4,
                  360
                ]
              ]
            }
          },
          {
            sprite: "mullen_spin3",
            t0: 0.4,
            t1: 0.9,
            blend: "add",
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ]
              ],
              rot: 6,
              a: [
                [
                  0.4,
                  0.8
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
      fall_in_gap: {
        dur: 1.3,
        loop: !1,
        desc: "Rolling into a gap in the bench: Mullen drops out of sight, is knocked (a ring flies, see hit_*), and pops back up onto the bench (build: its own physics does the same; use hit_* for the ring)",
        layers: [
          {
            sprite: "mullen_spin3",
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
                  6,
                  "step"
                ],
                [
                  0.2916666666666667,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.375,
                  1,
                  "step"
                ],
                [
                  0.4166666666666667,
                  2,
                  "step"
                ],
                [
                  0.4583333333333333,
                  3,
                  "step"
                ],
                [
                  0.5,
                  4,
                  "step"
                ],
                [
                  0.5416666666666666,
                  5,
                  "step"
                ],
                [
                  0.5833333333333334,
                  6,
                  "step"
                ],
                [
                  0.625,
                  7,
                  "step"
                ],
                [
                  0.6666666666666666,
                  0,
                  "step"
                ],
                [
                  0.7083333333333334,
                  1,
                  "step"
                ],
                [
                  0.75,
                  2,
                  "step"
                ],
                [
                  0.7916666666666666,
                  3,
                  "step"
                ],
                [
                  0.8333333333333334,
                  4,
                  "step"
                ],
                [
                  0.875,
                  5,
                  "step"
                ],
                [
                  0.9166666666666666,
                  6,
                  "step"
                ],
                [
                  0.9583333333333334,
                  7,
                  "step"
                ],
                [
                  1,
                  0,
                  "step"
                ],
                [
                  1.0416666666666667,
                  1,
                  "step"
                ],
                [
                  1.0833333333333333,
                  2,
                  "step"
                ],
                [
                  1.125,
                  3,
                  "step"
                ],
                [
                  1.1666666666666667,
                  4,
                  "step"
                ],
                [
                  1.2083333333333333,
                  5,
                  "step"
                ],
                [
                  1.25,
                  6,
                  "step"
                ],
                [
                  1.2916666666666667,
                  7,
                  "step"
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.35,
                  200,
                  "in"
                ],
                [
                  0.45,
                  200
                ],
                [
                  0.8,
                  -120,
                  "out"
                ],
                [
                  1.1,
                  0,
                  "in"
                ],
                [
                  1.3,
                  0
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.35,
                  30
                ],
                [
                  0.8,
                  -10
                ],
                [
                  1.3,
                  6
                ]
              ],
              x: [
                [
                  0,
                  0
                ],
                [
                  1.3,
                  60
                ]
              ]
            }
          },
          {
            sprite: "bench_end_left",
            z: 2,
            tracks: {
              x: -30,
              y: 0
            }
          },
          {
            sprite: "bench_end_right",
            z: 2,
            tracks: {
              x: 120,
              y: 0
            }
          }
        ]
      },
      shaving_idle: {
        dur: 1.6,
        loop: !0,
        desc: "A shaving waiting to be collected: it bobs, turns, and a warm rim glow pulses so it reads as a pickup (Darkroom note: S07b pickups need a glow)",
        layers: [
          {
            sprite: "shaving_a",
            tracks: {
              y: [
                [
                  0,
                  0
                ],
                [
                  0.8,
                  -6,
                  "io"
                ],
                [
                  1.6,
                  0,
                  "io"
                ]
              ],
              rot: [
                [
                  0,
                  -6
                ],
                [
                  0.8,
                  6,
                  "io"
                ],
                [
                  1.6,
                  -6,
                  "io"
                ]
              ]
            }
          },
          {
            sprite: "shaving_a",
            blend: "add",
            tracks: {
              y: [
                [
                  0,
                  0
                ],
                [
                  0.8,
                  -6,
                  "io"
                ],
                [
                  1.6,
                  0,
                  "io"
                ]
              ],
              rot: [
                [
                  0,
                  -6
                ],
                [
                  0.8,
                  6,
                  "io"
                ],
                [
                  1.6,
                  -6,
                  "io"
                ]
              ],
              s: 1.12,
              a: [
                [
                  0,
                  0.15
                ],
                [
                  0.8,
                  0.55,
                  "io"
                ],
                [
                  1.6,
                  0.15,
                  "io"
                ]
              ]
            }
          }
        ]
      },
      shaving_collect: {
        dur: 0.7,
        loop: !1,
        desc: "Shaving collected (score +1): it springs up, spirals toward the shavings counter (up and right) shrinking, with a few sparks",
        layers: [
          {
            sprite: "shaving_b",
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  0.7,
                  260,
                  "in"
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  0.2,
                  -60,
                  "out"
                ],
                [
                  0.7,
                  -340,
                  "in"
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.7,
                  720
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.15,
                  1.4,
                  "out"
                ],
                [
                  0.7,
                  0.4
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
            particles: {
              sprite: "shaving_c",
              n: 6,
              seed: 71,
              t0: 0,
              t1: 0.05,
              life: [
                0.3,
                0.5
              ],
              x: [
                -4,
                4
              ],
              y: [
                -4,
                4
              ],
              vx: [
                -160,
                160
              ],
              vy: [
                -200,
                -40
              ],
              g: 500,
              rot: [
                0,
                360
              ],
              vr: [
                -500,
                500
              ],
              s: [
                0.18,
                0.3
              ]
            }
          }
        ]
      },
      spare_ring_idle: {
        dur: 1.4,
        loop: !0,
        desc: "A spare ring waiting to be collected: hovers, turns, glows",
        layers: [
          {
            sprite: "spare_ring",
            tracks: {
              y: [
                [
                  0,
                  0
                ],
                [
                  0.7,
                  -8,
                  "io"
                ],
                [
                  1.4,
                  0,
                  "io"
                ]
              ],
              sx: [
                [
                  0,
                  1
                ],
                [
                  0.35,
                  0.82,
                  "io"
                ],
                [
                  0.7,
                  1,
                  "io"
                ],
                [
                  1.05,
                  0.82,
                  "io"
                ],
                [
                  1.4,
                  1,
                  "io"
                ]
              ]
            }
          },
          {
            sprite: "spare_ring",
            blend: "add",
            tracks: {
              y: [
                [
                  0,
                  0
                ],
                [
                  0.7,
                  -8,
                  "io"
                ],
                [
                  1.4,
                  0,
                  "io"
                ]
              ],
              s: 1.1,
              a: [
                [
                  0,
                  0.2
                ],
                [
                  0.7,
                  0.65,
                  "io"
                ],
                [
                  1.4,
                  0.2,
                  "io"
                ]
              ]
            }
          }
        ]
      },
      plane_swing: {
        dur: 2.4,
        loop: !0,
        desc: "A hanging plane sways on its rope (pivot = the knot at the top); tuck under it",
        layers: [
          {
            sprite: "plane",
            tracks: {
              rot: [
                [
                  0,
                  -4
                ],
                [
                  1.2,
                  4,
                  "io"
                ],
                [
                  2.4,
                  -4,
                  "io"
                ]
              ]
            }
          }
        ]
      },
      door_open: {
        dur: 1.6,
        loop: !1,
        desc: "The door at 600 hands: it swings open on its left hinge and warm light spills out as Mullen arrives",
        layers: [
          {
            sprite: "door",
            tracks: {
              sx: [
                [
                  0,
                  1
                ],
                [
                  0.9,
                  0.18,
                  "io"
                ],
                [
                  1.6,
                  0.2
                ]
              ],
              x: 0
            }
          },
          {
            sprite: "door",
            blend: "add",
            tracks: {
              x: 0,
              sx: [
                [
                  0,
                  1
                ],
                [
                  0.9,
                  0.18,
                  "io"
                ],
                [
                  1.6,
                  0.2
                ]
              ],
              a: [
                [
                  0.3,
                  0
                ],
                [
                  0.9,
                  0.5
                ],
                [
                  1.6,
                  0.35
                ]
              ]
            }
          }
        ]
      },
      home_arrive: {
        dur: 1.8,
        loop: !1,
        desc: 'Thimble delivered: Mullen slows, his spin winds down, he straightens and gives a little hop that tips the thimble ("Thimble delivered")',
        layers: [
          {
            sprite: "mullen_spin3",
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.03333333333333333,
                  0,
                  "step"
                ],
                [
                  0.06666666666666667,
                  1,
                  "step"
                ],
                [
                  0.1,
                  2,
                  "step"
                ],
                [
                  0.13333333333333333,
                  3,
                  "step"
                ],
                [
                  0.16666666666666666,
                  4,
                  "step"
                ],
                [
                  0.2,
                  5,
                  "step"
                ],
                [
                  0.23333333333333334,
                  6,
                  "step"
                ],
                [
                  0.26666666666666666,
                  6,
                  "step"
                ],
                [
                  0.3,
                  7,
                  "step"
                ],
                [
                  0.3333333333333333,
                  0,
                  "step"
                ],
                [
                  0.36666666666666664,
                  0,
                  "step"
                ],
                [
                  0.4,
                  1,
                  "step"
                ],
                [
                  0.43333333333333335,
                  1,
                  "step"
                ],
                [
                  0.4666666666666667,
                  2,
                  "step"
                ],
                [
                  0.5,
                  2,
                  "step"
                ],
                [
                  0.5333333333333333,
                  3,
                  "step"
                ],
                [
                  0.5666666666666667,
                  3,
                  "step"
                ],
                [
                  0.6,
                  3,
                  "step"
                ],
                [
                  0.6333333333333333,
                  4,
                  "step"
                ],
                [
                  0.6666666666666666,
                  4,
                  "step"
                ],
                [
                  0.7,
                  4,
                  "step"
                ],
                [
                  0.7333333333333333,
                  4,
                  "step"
                ],
                [
                  0.7666666666666667,
                  5,
                  "step"
                ],
                [
                  0.8,
                  5,
                  "step"
                ],
                [
                  0.8333333333333334,
                  5,
                  "step"
                ],
                [
                  0.8666666666666667,
                  5,
                  "step"
                ],
                [
                  0.9,
                  5,
                  "step"
                ],
                [
                  0.9333333333333333,
                  5,
                  "step"
                ],
                [
                  0.9666666666666667,
                  5,
                  "step"
                ],
                [
                  1,
                  5,
                  "step"
                ],
                [
                  1.0333333333333334,
                  4,
                  "step"
                ],
                [
                  1.0666666666666667,
                  4,
                  "step"
                ],
                [
                  1.1,
                  4,
                  "step"
                ],
                [
                  1.1333333333333333,
                  4,
                  "step"
                ],
                [
                  1.1666666666666667,
                  4,
                  "step"
                ],
                [
                  1.2,
                  3,
                  "step"
                ],
                [
                  1.2333333333333334,
                  3,
                  "step"
                ],
                [
                  1.2666666666666666,
                  2,
                  "step"
                ],
                [
                  1.3,
                  2,
                  "step"
                ],
                [
                  1.3333333333333333,
                  2,
                  "step"
                ],
                [
                  1.3666666666666667,
                  1,
                  "step"
                ],
                [
                  1.4,
                  0,
                  "step"
                ],
                [
                  1.4333333333333333,
                  0,
                  "step"
                ],
                [
                  1.4666666666666666,
                  7,
                  "step"
                ],
                [
                  1.5,
                  7,
                  "step"
                ],
                [
                  1.5333333333333334,
                  6,
                  "step"
                ],
                [
                  1.5666666666666667,
                  5,
                  "step"
                ],
                [
                  1.6,
                  4,
                  "step"
                ],
                [
                  1.6333333333333333,
                  3,
                  "step"
                ],
                [
                  1.6666666666666667,
                  3,
                  "step"
                ],
                [
                  1.7,
                  2,
                  "step"
                ],
                [
                  1.7333333333333334,
                  1,
                  "step"
                ],
                [
                  1.7666666666666666,
                  0,
                  "step"
                ],
                [
                  1.8,
                  0,
                  "step"
                ]
              ],
              x: [
                [
                  0,
                  -80
                ],
                [
                  0.9,
                  0,
                  "out"
                ]
              ],
              rot: [
                [
                  0,
                  6
                ],
                [
                  0.9,
                  0
                ],
                [
                  1.2,
                  0
                ],
                [
                  1.35,
                  -6
                ],
                [
                  1.5,
                  0
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  1.1,
                  0
                ],
                [
                  1.3,
                  -36,
                  "out"
                ],
                [
                  1.5,
                  0,
                  "in"
                ],
                [
                  1.8,
                  0
                ]
              ],
              sy: [
                [
                  1.05,
                  1
                ],
                [
                  1.1,
                  0.88
                ],
                [
                  1.3,
                  1.08
                ],
                [
                  1.5,
                  0.9
                ],
                [
                  1.65,
                  1
                ]
              ]
            }
          }
        ]
      },
      hud_rail_still: {
        dur: 1,
        loop: !0,
        desc: "HUD rail (static base for the HUD clips)",
        layers: [
          {
            sprite: "hud_rail",
            tracks: {}
          }
        ]
      },
      parallax: {
        dur: 18,
        loop: !0,
        desc: "The workshop scrolls: far wall, mid boards and the bench each move at their own speed. Seamless 18 s loop: the far wall moves 1 panel cycle (1174 px, 65 px/s), the boards 2 tiles (2414 px, 134 px/s), the bench 15 leg-to-leg repeats (5880 px, 327 px/s). The build drives the same offsets from its camera (far 0.2x, boards 0.42x, bench 1x). Layout: far wall top y=-150, boards y=190, bench top y=470; Mullen peg tip at y=480.",
        layers: [
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  18,
                  -1174
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  1174
                ],
                [
                  18,
                  0
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  2348
                ],
                [
                  18,
                  1174
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  3522
                ],
                [
                  18,
                  2348
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  18,
                  -2414
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  1207
                ],
                [
                  18,
                  -1207
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  2414
                ],
                [
                  18,
                  0
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  3621
                ],
                [
                  18,
                  1207
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  4828
                ],
                [
                  18,
                  2414
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  18,
                  -5880
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  392
                ],
                [
                  18,
                  -5488
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  784
                ],
                [
                  18,
                  -5096
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  1176
                ],
                [
                  18,
                  -4704
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  1568
                ],
                [
                  18,
                  -4312
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  1960
                ],
                [
                  18,
                  -3920
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  2352
                ],
                [
                  18,
                  -3528
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  2744
                ],
                [
                  18,
                  -3136
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  3136
                ],
                [
                  18,
                  -2744
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  3528
                ],
                [
                  18,
                  -2352
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  3920
                ],
                [
                  18,
                  -1960
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  4312
                ],
                [
                  18,
                  -1568
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  4704
                ],
                [
                  18,
                  -1176
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  5096
                ],
                [
                  18,
                  -784
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  5488
                ],
                [
                  18,
                  -392
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  5880
                ],
                [
                  18,
                  0
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  6272
                ],
                [
                  18,
                  392
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  6664
                ],
                [
                  18,
                  784
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  7056
                ],
                [
                  18,
                  1176
                ]
              ],
              y: 470
            }
          },
          {
            sprite: "bench_tile",
            z: 2,
            tracks: {
              x: [
                [
                  0,
                  7448
                ],
                [
                  18,
                  1568
                ]
              ],
              y: 470
            }
          }
        ]
      },
      backdrop: {
        dur: 18,
        loop: !0,
        desc: "Far wall and mid boards only (the bench drawn separately, e.g. at a gap)",
        layers: [
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  18,
                  -1174
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  1174
                ],
                [
                  18,
                  0
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  2348
                ],
                [
                  18,
                  1174
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_far",
            z: 0,
            tracks: {
              x: [
                [
                  0,
                  3522
                ],
                [
                  18,
                  2348
                ]
              ],
              y: -150
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  0
                ],
                [
                  18,
                  -2414
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  1207
                ],
                [
                  18,
                  -1207
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  2414
                ],
                [
                  18,
                  0
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  3621
                ],
                [
                  18,
                  1207
                ]
              ],
              y: 190
            }
          },
          {
            sprite: "bg_mid",
            z: 1,
            tracks: {
              x: [
                [
                  0,
                  4828
                ],
                [
                  18,
                  2414
                ]
              ],
              y: 190
            }
          }
        ]
      },
      speed_up: {
        dur: 3,
        loop: !1,
        desc: "Speed rises along the run: the spin rate climbs and Mullen leans further forward (300 -> 560 px/s over the run; the build scales playback by speed)",
        layers: [
          {
            sprite: "mullen_spin3",
            tracks: {
              frame: [
                [
                  0,
                  0,
                  "step"
                ],
                [
                  0.03333333333333333,
                  0,
                  "step"
                ],
                [
                  0.06666666666666667,
                  1,
                  "step"
                ],
                [
                  0.1,
                  1,
                  "step"
                ],
                [
                  0.13333333333333333,
                  2,
                  "step"
                ],
                [
                  0.16666666666666666,
                  2,
                  "step"
                ],
                [
                  0.2,
                  3,
                  "step"
                ],
                [
                  0.23333333333333334,
                  3,
                  "step"
                ],
                [
                  0.26666666666666666,
                  4,
                  "step"
                ],
                [
                  0.3,
                  4,
                  "step"
                ],
                [
                  0.3333333333333333,
                  5,
                  "step"
                ],
                [
                  0.36666666666666664,
                  6,
                  "step"
                ],
                [
                  0.4,
                  6,
                  "step"
                ],
                [
                  0.43333333333333335,
                  7,
                  "step"
                ],
                [
                  0.4666666666666667,
                  7,
                  "step"
                ],
                [
                  0.5,
                  0,
                  "step"
                ],
                [
                  0.5333333333333333,
                  1,
                  "step"
                ],
                [
                  0.5666666666666667,
                  1,
                  "step"
                ],
                [
                  0.6,
                  2,
                  "step"
                ],
                [
                  0.6333333333333333,
                  2,
                  "step"
                ],
                [
                  0.6666666666666666,
                  3,
                  "step"
                ],
                [
                  0.7,
                  4,
                  "step"
                ],
                [
                  0.7333333333333333,
                  4,
                  "step"
                ],
                [
                  0.7666666666666667,
                  5,
                  "step"
                ],
                [
                  0.8,
                  6,
                  "step"
                ],
                [
                  0.8333333333333334,
                  6,
                  "step"
                ],
                [
                  0.8666666666666667,
                  7,
                  "step"
                ],
                [
                  0.9,
                  7,
                  "step"
                ],
                [
                  0.9333333333333333,
                  0,
                  "step"
                ],
                [
                  0.9666666666666667,
                  1,
                  "step"
                ],
                [
                  1,
                  1,
                  "step"
                ],
                [
                  1.0333333333333334,
                  2,
                  "step"
                ],
                [
                  1.0666666666666667,
                  3,
                  "step"
                ],
                [
                  1.1,
                  3,
                  "step"
                ],
                [
                  1.1333333333333333,
                  4,
                  "step"
                ],
                [
                  1.1666666666666667,
                  5,
                  "step"
                ],
                [
                  1.2,
                  6,
                  "step"
                ],
                [
                  1.2333333333333334,
                  6,
                  "step"
                ],
                [
                  1.2666666666666666,
                  7,
                  "step"
                ],
                [
                  1.3,
                  0,
                  "step"
                ],
                [
                  1.3333333333333333,
                  0,
                  "step"
                ],
                [
                  1.3666666666666667,
                  1,
                  "step"
                ],
                [
                  1.4,
                  2,
                  "step"
                ],
                [
                  1.4333333333333333,
                  2,
                  "step"
                ],
                [
                  1.4666666666666666,
                  3,
                  "step"
                ],
                [
                  1.5,
                  4,
                  "step"
                ],
                [
                  1.5333333333333334,
                  5,
                  "step"
                ],
                [
                  1.5666666666666667,
                  5,
                  "step"
                ],
                [
                  1.6,
                  6,
                  "step"
                ],
                [
                  1.6333333333333333,
                  7,
                  "step"
                ],
                [
                  1.6666666666666667,
                  0,
                  "step"
                ],
                [
                  1.7,
                  0,
                  "step"
                ],
                [
                  1.7333333333333334,
                  1,
                  "step"
                ],
                [
                  1.7666666666666666,
                  2,
                  "step"
                ],
                [
                  1.8,
                  3,
                  "step"
                ],
                [
                  1.8333333333333333,
                  3,
                  "step"
                ],
                [
                  1.8666666666666667,
                  4,
                  "step"
                ],
                [
                  1.9,
                  5,
                  "step"
                ],
                [
                  1.9333333333333333,
                  6,
                  "step"
                ],
                [
                  1.9666666666666666,
                  7,
                  "step"
                ],
                [
                  2,
                  7,
                  "step"
                ],
                [
                  2.033333333333333,
                  0,
                  "step"
                ],
                [
                  2.066666666666667,
                  1,
                  "step"
                ],
                [
                  2.1,
                  2,
                  "step"
                ],
                [
                  2.1333333333333333,
                  3,
                  "step"
                ],
                [
                  2.1666666666666665,
                  3,
                  "step"
                ],
                [
                  2.2,
                  4,
                  "step"
                ],
                [
                  2.2333333333333334,
                  5,
                  "step"
                ],
                [
                  2.2666666666666666,
                  6,
                  "step"
                ],
                [
                  2.3,
                  7,
                  "step"
                ],
                [
                  2.3333333333333335,
                  0,
                  "step"
                ],
                [
                  2.3666666666666667,
                  0,
                  "step"
                ],
                [
                  2.4,
                  1,
                  "step"
                ],
                [
                  2.433333333333333,
                  2,
                  "step"
                ],
                [
                  2.466666666666667,
                  3,
                  "step"
                ],
                [
                  2.5,
                  4,
                  "step"
                ],
                [
                  2.533333333333333,
                  5,
                  "step"
                ],
                [
                  2.566666666666667,
                  6,
                  "step"
                ],
                [
                  2.6,
                  6,
                  "step"
                ],
                [
                  2.6333333333333333,
                  7,
                  "step"
                ],
                [
                  2.6666666666666665,
                  0,
                  "step"
                ],
                [
                  2.7,
                  1,
                  "step"
                ],
                [
                  2.7333333333333334,
                  2,
                  "step"
                ],
                [
                  2.7666666666666666,
                  3,
                  "step"
                ],
                [
                  2.8,
                  4,
                  "step"
                ],
                [
                  2.8333333333333335,
                  5,
                  "step"
                ],
                [
                  2.8666666666666667,
                  6,
                  "step"
                ],
                [
                  2.9,
                  7,
                  "step"
                ],
                [
                  2.933333333333333,
                  7,
                  "step"
                ],
                [
                  2.966666666666667,
                  0,
                  "step"
                ],
                [
                  3,
                  1,
                  "step"
                ]
              ],
              rot: [
                [
                  0,
                  4
                ],
                [
                  3,
                  12
                ]
              ],
              y: [
                [
                  0,
                  0
                ],
                [
                  3,
                  0
                ]
              ]
            }
          },
          {
            sprite: "swoosh",
            t0: 1.5,
            tracks: {
              x: -22,
              y: -55,
              a: [
                [
                  1.5,
                  0
                ],
                [
                  3,
                  0.8
                ]
              ]
            }
          }
        ]
      },
      socket_ring_out: {
        dur: 0.6,
        loop: !1,
        desc: "HUD: a ring lost: the ring jumps out of its socket and falls away, leaving the empty socket",
        layers: [
          {
            sprite: "socket_empty",
            tracks: {}
          },
          {
            sprite: "socket_ring",
            tracks: {
              y: [
                [
                  0,
                  0
                ],
                [
                  0.15,
                  -26,
                  "out"
                ],
                [
                  0.6,
                  60,
                  "in"
                ]
              ],
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.6,
                  200
                ]
              ],
              a: [
                [
                  0,
                  1
                ],
                [
                  0.45,
                  1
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
      socket_ring_in: {
        dur: 0.5,
        loop: !1,
        desc: "HUD: a ring regained: a ring drops into the empty socket with a bounce and a glint",
        layers: [
          {
            sprite: "socket_empty",
            tracks: {}
          },
          {
            sprite: "socket_ring",
            tracks: {
              y: [
                [
                  0,
                  -40
                ],
                [
                  0.3,
                  0,
                  "bounce"
                ]
              ],
              a: [
                [
                  0,
                  0
                ],
                [
                  0.08,
                  1
                ]
              ]
            }
          },
          {
            sprite: "socket_ring",
            blend: "add",
            tracks: {
              a: [
                [
                  0.3,
                  0.7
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
      rule_open_1: {
        dur: 0.7,
        loop: !1,
        desc: "HUD: the folding rule opens its part 1 of 6 (100 hands): the part swings out about its brass pivot",
        layers: [
          {
            sprite: "rule_segment",
            z: 0,
            tracks: {
              x: 0,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 1,
            tracks: {
              x: 0,
              y: -5
            }
          },
          {
            sprite: "rule_segment",
            z: 2,
            tracks: {
              x: 0,
              y: -10
            }
          },
          {
            sprite: "rule_segment",
            z: 3,
            tracks: {
              x: 0,
              y: -15
            }
          },
          {
            sprite: "rule_segment",
            z: 4,
            tracks: {
              x: 0,
              y: -20
            }
          },
          {
            sprite: "rule_segment",
            z: 20,
            tracks: {
              x: 118.68,
              y: -20,
              rot: [
                [
                  0,
                  -180
                ],
                [
                  0.55,
                  8,
                  "out"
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
      rule_open_2: {
        dur: 0.7,
        loop: !1,
        desc: "HUD: the folding rule opens its part 2 of 6 (200 hands): the part swings out about its brass pivot",
        layers: [
          {
            sprite: "rule_segment",
            z: 0,
            tracks: {
              x: 0,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 1,
            tracks: {
              x: 0,
              y: -5
            }
          },
          {
            sprite: "rule_segment",
            z: 2,
            tracks: {
              x: 0,
              y: -10
            }
          },
          {
            sprite: "rule_segment",
            z: 3,
            tracks: {
              x: 0,
              y: -15
            }
          },
          {
            sprite: "rule_segment",
            z: 10,
            tracks: {
              x: 118.68,
              y: -15
            }
          },
          {
            sprite: "rule_segment",
            z: 20,
            tracks: {
              x: 237.36,
              y: -15,
              rot: [
                [
                  0,
                  -180
                ],
                [
                  0.55,
                  8,
                  "out"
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
      rule_open_3: {
        dur: 0.7,
        loop: !1,
        desc: "HUD: the folding rule opens its part 3 of 6 (300 hands): the part swings out about its brass pivot",
        layers: [
          {
            sprite: "rule_segment",
            z: 0,
            tracks: {
              x: 0,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 1,
            tracks: {
              x: 0,
              y: -5
            }
          },
          {
            sprite: "rule_segment",
            z: 2,
            tracks: {
              x: 0,
              y: -10
            }
          },
          {
            sprite: "rule_segment",
            z: 10,
            tracks: {
              x: 118.68,
              y: -10
            }
          },
          {
            sprite: "rule_segment",
            z: 11,
            tracks: {
              x: 237.36,
              y: -10
            }
          },
          {
            sprite: "rule_segment",
            z: 20,
            tracks: {
              x: 356.04,
              y: -10,
              rot: [
                [
                  0,
                  -180
                ],
                [
                  0.55,
                  8,
                  "out"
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
      rule_open_4: {
        dur: 0.7,
        loop: !1,
        desc: "HUD: the folding rule opens its part 4 of 6 (400 hands): the part swings out about its brass pivot",
        layers: [
          {
            sprite: "rule_segment",
            z: 0,
            tracks: {
              x: 0,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 1,
            tracks: {
              x: 0,
              y: -5
            }
          },
          {
            sprite: "rule_segment",
            z: 10,
            tracks: {
              x: 118.68,
              y: -5
            }
          },
          {
            sprite: "rule_segment",
            z: 11,
            tracks: {
              x: 237.36,
              y: -5
            }
          },
          {
            sprite: "rule_segment",
            z: 12,
            tracks: {
              x: 356.04,
              y: -5
            }
          },
          {
            sprite: "rule_segment",
            z: 20,
            tracks: {
              x: 474.72,
              y: -5,
              rot: [
                [
                  0,
                  -180
                ],
                [
                  0.55,
                  8,
                  "out"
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
      rule_open_5: {
        dur: 0.7,
        loop: !1,
        desc: "HUD: the folding rule opens its part 5 of 6 (500 hands): the part swings out about its brass pivot",
        layers: [
          {
            sprite: "rule_segment",
            z: 0,
            tracks: {
              x: 0,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 10,
            tracks: {
              x: 118.68,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 11,
            tracks: {
              x: 237.36,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 12,
            tracks: {
              x: 356.04,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 13,
            tracks: {
              x: 474.72,
              y: 0
            }
          },
          {
            sprite: "rule_segment",
            z: 20,
            tracks: {
              x: 593.4000000000001,
              y: 0,
              rot: [
                [
                  0,
                  -180
                ],
                [
                  0.55,
                  8,
                  "out"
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
      rule_open_6: {
        dur: 0.7,
        loop: !1,
        desc: "HUD: the folding rule opens its part 6 of 6 (600 hands): the part swings out about its brass pivot",
        layers: [
          {
            sprite: "rule_segment",
            z: 10,
            tracks: {
              x: 118.68,
              y: 5
            }
          },
          {
            sprite: "rule_segment",
            z: 11,
            tracks: {
              x: 237.36,
              y: 5
            }
          },
          {
            sprite: "rule_segment",
            z: 12,
            tracks: {
              x: 356.04,
              y: 5
            }
          },
          {
            sprite: "rule_segment",
            z: 13,
            tracks: {
              x: 474.72,
              y: 5
            }
          },
          {
            sprite: "rule_segment",
            z: 14,
            tracks: {
              x: 593.4000000000001,
              y: 5
            }
          },
          {
            sprite: "rule_segment",
            z: 20,
            tracks: {
              x: 712.08,
              y: 5,
              rot: [
                [
                  0,
                  -180
                ],
                [
                  0.55,
                  8,
                  "out"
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
      shavings_bump: {
        dur: 0.4,
        loop: !1,
        desc: "HUD: shavings count +1: the shaving icon twirls and the counter plate bumps (the build sets the new number at 0.1 s)",
        layers: [
          {
            sprite: "shaving_icon",
            tracks: {
              rot: [
                [
                  0,
                  0
                ],
                [
                  0.4,
                  360,
                  "out"
                ]
              ],
              s: [
                [
                  0,
                  1
                ],
                [
                  0.1,
                  1.35,
                  "out"
                ],
                [
                  0.4,
                  1
                ]
              ]
            }
          }
        ]
      }
    }
  };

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
      let [fx2, fy, fw, fh] = kit2.frameRect(d.sprite, d.frame);
      ctx.save(), d.clip && (ctx.beginPath(), ctx.rect(ox + d.clip[0] * scale, oy + d.clip[1] * scale, d.clip[2] * scale, d.clip[3] * scale), ctx.clip()), ctx.globalAlpha *= d.a, ctx.globalCompositeOperation = d.blend === "add" ? "lighter" : "source-over", ctx.translate(ox + d.x * scale, oy + d.y * scale), ctx.rotate(d.rot * Math.PI / 180), ctx.scale(d.sx * scale * (s.scale || 1), d.sy * scale * (s.scale || 1)), ctx.drawImage(im, fx2, fy, fw, fh, -fw * (s.ax ?? 0.5), -fh * (s.ay ?? 0.5), fw, fh), ctx.restore();
    }
  }
  function sprite(ctx, kit2, id, x, y, scale = 1, opt = {}) {
    let s = kit2.j.sprites[id], im = kit2.img[id];
    if (!im) return;
    let [fx2, fy, fw, fh] = kit2.frameRect(id, opt.frame || 0);
    ctx.save(), ctx.globalAlpha *= opt.a ?? 1, opt.blend === "add" && (ctx.globalCompositeOperation = "lighter"), ctx.translate(x, y), opt.rot && ctx.rotate(opt.rot);
    let k = scale * (s.scale || 1);
    ctx.scale(k * (opt.sx ?? 1), k * (opt.sy ?? 1)), ctx.drawImage(im, fx2, fy, fw, fh, -fw * (opt.ax ?? s.ax ?? 0.5), -fh * (opt.ay ?? s.ay ?? 0.5), fw, fh), ctx.restore();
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
  function plate(ctx, x, y, w, h, r = 10, fill = "rgba(16,10,6,.78)", edge = "rgba(214,170,96,.55)") {
    ctx.save(), ctx.beginPath(), ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h), ctx.fillStyle = fill, ctx.fill(), edge && (ctx.lineWidth = 1.5, ctx.strokeStyle = edge, ctx.stroke()), ctx.restore();
  }

  // src/sawdust/main.js
  var P = new URLSearchParams(location.search), status = window.__status = { errors: [], ready: !1, frames: 0 };
  addEventListener("error", (e) => status.errors.push(String(e.message)));
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches, cv = document.getElementById("c"), g = cv.getContext("2d");
  stage([cv], { maxDpr: P.get("capture") ? 1 : 2 });
  var kit = new AnimKit(sawdust_anim_default, ""), audio = makeAudio();
  backLink();
  var GROUND = 480, BENCH_Y = 470, PX = 330, GOAL = 600, HAND = 44, Z = 1.14, MK = 1.3, RAIL = { x: 640, y: 673, k: 1.19 }, SOCK = [-482, -395, -308].map((v) => RAIL.x + v * RAIL.k), SHAV = { x: RAIL.x + 309 * RAIL.k, y: RAIL.y - 1 }, PLATE = { x: RAIL.x + 425 * RAIL.k, y: RAIL.y }, RULE = { x: 338, y: RAIL.y - 2, k: 0.84 }, SETS = [
    [["chisel", 0], ["curl", -10, 190]],
    [["gap", 0, 150], ["curl", 75, 210]],
    [["plane", 0], ["curl", 60, 40], ["curl", 110, 40]],
    [["clamp", 0], ["curl", 15, 230]],
    [["chisel", 0], ["plane", 430]],
    [["gap", 0, 170], ["chisel", 560]],
    [["plane", 0], ["clamp", 450], ["ring", 700, 70]],
    [["chisel", 0], ["chisel", 60], ["curl", 30, 220]]
  ], S, T = 0, inputs = 0, down = {}, fx = [];
  function reset() {
    S = {
      mode: "warm",
      o: 0,
      x: 0,
      y: 0,
      vy: 0,
      v: 300,
      rings: 3,
      safe: 0,
      air: !1,
      airT: 0,
      landT: -9,
      tuckT: -9,
      tucking: !1,
      items: [],
      next: 0,
      set: 0,
      curls: 0,
      best: S ? S.best : 0,
      hold: 0,
      phase: 0,
      overT: 0,
      homeT: 0,
      ruleShown: 0,
      ruleT: -9,
      sockets: [1, 1, 1],
      sockT: [-9, -9, -9],
      sockA: ["", "", ""],
      bumpT: -9,
      soundT: -9,
      dust: [],
      falling: !1,
      hitT: -9,
      regainT: -9,
      hitFrom: 3
    }, fx.length = 0;
  }
  reset();
  function spawn() {
    if (S.mode === "run")
      for (; S.next < S.x + 1600 && S.next < S.o + GOAL * HAND - 900; ) {
        let set = SETS[S.set < SETS.length ? S.set : (S.set * 5 + 3) % SETS.length], far = 0;
        set.forEach((o) => {
          let it = { k: o[0], x: S.next + o[1], n: o[2] || 0, done: !1, t0: T + Math.random() };
          it.k === "gap" && (it.lb = Math.round((it.x - 509) / 392) * 392, it.rb = it.lb + 3 * 392, it.x = it.lb + 509, it.n = it.rb - 507.5 - it.x), S.items.push(it), far = Math.max(far, o[1]);
        }), S.set++, S.next += far + 640 + S.v * 0.35;
      }
  }
  var hands = () => S.mode === "warm" ? 0 : Math.min(GOAL, Math.floor((S.x - S.o) / HAND));
  function knock() {
    S.safe > 0 || (S.hitFrom = S.rings, S.rings--, S.safe = 1.7, S.hitT = T, sockAnim(S.rings, "socket_ring_out"), audio.tone(150, 0.3, "square", 0.05, 60), audio.noise(0.25, 0.08, 700), S.rings <= 0 ? (S.mode = "over", S.overT = T, S.best = Math.max(S.best, hands()), S.air = !1, S.y = 0) : fx.push({ id: S.hitFrom === 3 ? "hit_3to2" : "hit_2to1", t0: T, x: S.x, y: S.y, ringOnly: !0 }));
  }
  function sockAnim(i, id) {
    S.sockT[i] = T, S.sockA[i] = id;
  }
  function jump() {
    S.mode === "over" || S.mode === "home" || S.air || (S.vy = 16.6, S.air = !0, S.airT = 0, S.hold = 14, S.tucking = !1, audio.tone(220 + S.rings * 50, 0.2, "triangle", 0.06, 520));
  }
  function begin() {
    S.mode === "warm" && (S.mode = "run", S.o = S.x, S.next = S.x + 900);
  }
  var gapAt = (x) => S.items.find((i) => i.k === "gap" && x > i.x + 14 && x < i.x + i.n - 14);
  function step() {
    S.mode === "over" || S.mode === "home" ? S.v *= 0.965 : S.v = S.mode === "warm" ? 300 : Math.min(560, S.v + 0.065), S.x += S.v / 60, S.phase += S.v / 300 / 60, spawn(), S.mode === "run" && !S.air && Math.floor(T * 60) % 7 === 0 && S.dust.push({ x: S.x - 10, t0: T, k: 0.35 + Math.random() * 0.2 }), S.dust = S.dust.filter((d) => T - d.t0 < 0.6), S.safe > 0 && (S.safe -= 1 / 60);
    let tk = !!(down.ArrowDown || down.KeyS), held = !!(down.Space || down.ArrowUp || down.KeyW);
    if (S.mode === "over") return;
    tk && !S.air && !S.tucking && (S.tucking = !0, S.tuckT = T), !tk && S.tucking && (S.tucking = !1, S.untuckT = T), S.air ? (S.airT += 1 / 60, S.hold > 0 && held ? (S.hold--, S.vy += 0.3) : S.hold = 0, S.vy -= tk ? 1.35 : 0.78, S.y += S.vy, S.y <= 0 && !gapAt(S.x) && (S.y = 0, S.air = !1, S.vy = 0, S.landT = T, audio.tone(110, 0.07, "sine", 0.06), audio.noise(0.08, 0.05, 1200)), S.y < -170 && (knock(), S.rings > 0 && (S.vy = 21, S.y = -120))) : gapAt(S.x) && (S.air = !0, S.vy = -2, S.airT = 0.3, S.falling = !0);
    let tuck = S.tucking ? 1 : 0, top = S.y + (138 - tuck * 62) * MK;
    S.items.forEach((i) => {
      if (i.done) return;
      let dx = i.x - S.x;
      i.k === "chisel" && Math.abs(dx) < 30 && S.y < 104 || i.k === "clamp" && Math.abs(dx) < 52 && S.y < 112 || i.k === "plane" && Math.abs(dx) < 62 && top > GROUND - PLANE_BOTTOM && S.y < 150 ? (i.done = !0, i.hitT = T, knock()) : (i.k === "curl" || i.k === "ring") && Math.abs(dx) < 46 && Math.abs(S.y + 70 - i.n) < 66 && (i.done = !0, i.k === "curl" ? (S.curls++, S.bumpT = T, fx.push({ id: "shaving_collect", t0: T, x: i.x, y: i.n, world: !0 }), audio.tone(700 + S.curls % 5 * 110, 0.16, "sine", 0.05)) : S.rings < 3 ? (S.regainFrom = S.rings, S.rings++, S.regainT = T, sockAnim(S.rings - 1, "socket_ring_in"), audio.tone(330, 0.4, "triangle", 0.08, 660)) : audio.tone(500, 0.2, "sine", 0.04));
    }), S.items = S.items.filter((i) => i.x > S.x - 800);
    let h = hands();
    S.mode === "run" && Math.floor(h / 100) > S.ruleShown && (S.ruleShown = Math.floor(h / 100), S.ruleT = T, audio.tone(880, 0.12, "sine", 0.03)), S.mode === "run" && S.x >= S.o + GOAL * HAND && (S.mode = "home", S.homeT = T, S.best = GOAL, [330, 415, 494, 660].forEach((f, i) => audio.tone(f, 0.5, "triangle", 0.07, 0, i * 0.14)));
  }
  var PLANE_BOTTOM = 112, USED = { Space: 1, ArrowUp: 1, ArrowDown: 1, KeyW: 1, KeyS: 1, Enter: 1, KeyM: 1 };
  addEventListener("keydown", (e) => {
    if (!(e.target.closest && e.target.closest("a")) && !(!USED[e.code] || e.ctrlKey || e.metaKey || e.altKey) && (e.preventDefault(), !e.repeat)) {
      if (audio.wake(), inputs++, down[e.code] = !0, e.code === "KeyM") {
        audio.mute = !audio.mute, S.soundT = T;
        return;
      }
      if (S.mode === "over" || S.mode === "home") {
        e.code === "Enter" && T - (S.overT || S.homeT) > 0.8 && reset();
        return;
      }
      begin(), (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") && jump();
    }
  });
  addEventListener("keyup", (e) => {
    down[e.code] = !1;
  });
  addEventListener("blur", () => {
    down = {};
  });
  cv.addEventListener("pointerdown", () => {
    audio.wake(), inputs++, S.mode === "over" || S.mode === "home" ? reset() : (begin(), down.Space = !0, jump());
  });
  addEventListener("pointerup", () => {
    down.Space = !1;
  });
  function swapRings(d) {
    return d.sprite.startsWith("mullen_spin") && (d.sprite = "mullen_spin" + Math.max(1, S.rings)), d;
  }
  var baked = {}, GR = {};
  function grad(key, make) {
    return GR[key] || (GR[key] = make());
  }
  var stops = (gr, list) => (list.forEach(([o, c]) => gr.addColorStop(o, c)), gr), BAKE = [
    ["bg_far", "blur(3px) brightness(.42) saturate(.7)"],
    ["bg_mid", "blur(1.6px) brightness(.5) saturate(.62)"],
    ["bg_mid", "blur(1.6px) brightness(.55) saturate(.62)"],
    ["bg_mid", "blur(2px) brightness(.4) saturate(.6)"],
    ["bench_tile", "brightness(.62) blur(.8px)"]
  ];
  function bakeCanvas(id, filter) {
    let im = kit.img[id], c = document.createElement("canvas");
    c.width = im.width, c.height = im.height;
    let x = c.getContext("2d");
    return x.filter = filter, x.drawImage(im, 0, 0), c;
  }
  var bakeAll = () => Promise.all(BAKE.map(([id, f]) => createImageBitmap(bakeCanvas(id, f)).then((b) => {
    baked[id + "|" + f] = b;
  })));
  function bakedImg(id, filter) {
    let key = id + "|" + filter;
    return baked[key] || (baked[key] = bakeCanvas(id, filter));
  }
  function tileF(id, filter, period, speed, y, cam) {
    let im = bakedImg(id, filter), off = cam * speed, first = Math.floor(off / period) - 1;
    for (let i = first; i < first + Math.ceil(1280 / period) + 3; i++) g.drawImage(im, i * period - off, y);
  }
  function tile(id, period, speed, y, cam) {
    let off = cam * speed, first = Math.floor(off / period) - 1;
    for (let i = first; i < first + Math.ceil(1280 / period) + 3; i++) sprite(g, kit, id, i * period - off, y, 1, { ax: 0, ay: 0 });
  }
  function pit(cam, gaps) {
    for (let q of gaps) {
      let x0 = q.lb - cam, x1 = q.rb - cam;
      g.save(), g.beginPath(), g.rect(x0, BENCH_Y - 2, x1 - x0, 720), g.clip(), tileF("bg_far", "blur(3px) brightness(.42) saturate(.7)", 1174, 0.2, 60, cam), tileF("bg_mid", "blur(1.6px) brightness(.55) saturate(.62)", 1207, 0.42, BENCH_Y - 110, cam);
      let gr = grad("pit", () => g.createLinearGradient(0, BENCH_Y, 0, BENCH_Y + 150));
      gr.done || (gr.addColorStop(0, "rgba(26,12,5,.4)"), gr.addColorStop(0.2, "rgba(26,12,5,.05)"), gr.addColorStop(1, "rgba(8,4,2,.45)"), gr.done = !0), g.fillStyle = gr, g.fillRect(x0, BENCH_Y - 2, x1 - x0, 720), tileF("bench_tile", "brightness(.62) blur(.8px)", 392, 0.9, BENCH_Y + 100, cam);
      for (let k = 0; k < 4; k++) {
        let sx = (q.x - cam) * 0.9 + 34 + k * (q.n - 30) / 4 + (q.lb / 392 + k * 5) % 3 * 6;
        sprite(g, kit, ["shaving_a", "shaving_b", "shaving_c"][k % 3], sx, BENCH_Y + 112 + k % 2 * 8, 0.7, { rot: k * 1.3, a: 0.8 });
      }
      let fl = grad("floor", () => stops(g.createLinearGradient(0, BENCH_Y + 96, 0, BENCH_Y + 150), [[0, "rgba(255,200,130,.22)"], [1, "rgba(0,0,0,.35)"]]));
      g.fillStyle = fl, g.fillRect(x0, BENCH_Y + 96, x1 - x0, 60);
      let o = q.x - cam, e = q.x + q.n - cam, s2 = grad("end", () => stops(g.createLinearGradient(0, 0, 22, 0), [[0, "rgba(0,0,0,.5)"], [1, "rgba(0,0,0,0)"]]));
      for (let [a, d] of [[o, 1], [e, -1]])
        g.save(), g.translate(a, 0), g.scale(d, 1), g.fillStyle = s2, g.fillRect(0, BENCH_Y - 2, 22, 720), g.restore();
      g.restore();
    }
  }
  function bench(cam) {
    let gaps = S.items.filter((i) => i.k === "gap" && i.x + i.n > cam - 700 && i.x < cam + 1280 + 700).sort((a2, b) => a2.x - b.x);
    pit(cam, gaps), g.save(), g.beginPath();
    let a = cam - 40;
    for (let q of gaps)
      g.rect(a - cam, 0, Math.max(0, q.lb - a), 720), a = q.rb;
    g.rect(a - cam, 0, 1360, 720), g.clip(), tile("bench_tile", 392, 1, BENCH_Y, cam), g.restore();
    for (let q of gaps)
      sprite(g, kit, "bench_end_left", q.lb - 69 - cam, BENCH_Y - 3, 1, { ax: 0 }), sprite(g, kit, "bench_end_right", q.rb - 507.5 - cam, BENCH_Y - 3, 1, { ax: 0 });
  }
  function item(i, cam) {
    let x = i.x - cam;
    if (!(x < -300 || x > 1580)) {
      if (i.k === "chisel") sprite(g, kit, "chisel", x, GROUND + 4, 1, i.done ? { rot: Math.min(1.3, (T - i.hitT) * 6), a: Math.max(0.35, 1 - (T - i.hitT)) } : {});
      else if (i.k === "clamp") sprite(g, kit, "clamp", x, GROUND + 4, 1, i.done ? { a: 0.5 } : {});
      else if (i.k === "plane") {
        let top = GROUND - PLANE_BOTTOM - 165 + 20, list = kit.sample("plane_swing", T + i.x * 1e-3);
        drawList(g, kit, list, x, top - (i.done, 0), 1, (d) => (i.done && (d.rot += Math.sin((T - i.hitT) * 14) * 12 * Math.max(0, 1 - (T - i.hitT))), d));
      } else if ((i.k === "curl" || i.k === "ring") && !i.done) {
        {
          let hl = grad("pick", () => stops(g.createRadialGradient(0, 0, 4, 0, 0, 52), [[0, "rgba(255,214,120,.75)"], [1, "rgba(255,214,120,0)"]]));
          g.save(), g.translate(x, GROUND - i.n), g.fillStyle = hl, g.fillRect(-52, -52, 104, 104), g.restore();
        }
        kit.draw(g, i.k === "curl" ? "shaving_idle" : "spare_ring_idle", T - i.t0, x, GROUND - i.n, 1.35);
      }
    }
  }
  function mullenPose() {
    if (S.mode === "over") return { id: "spun_out", t: T - S.overT };
    if (S.mode === "home") return { id: "home_arrive", t: T - S.homeT };
    if (S.mode === "warm") return { id: "warm_roll", t: T };
    if (T - S.regainT < 0.9) return { id: S.regainFrom === 1 ? "ring_regain_1to2" : "ring_regain_2to3", t: T - S.regainT };
    if (S.air) {
      let up = clamp(1 - S.vy / 16.6, 0, 2) / 2;
      return { id: "jump", t: S.airT < 0.1 ? S.airT * 1.2 : 0.12 + 0.58 * up };
    }
    return T - S.landT < 0.25 ? { id: "jump", t: 0.7 + (T - S.landT) } : S.tucking ? { id: "tuck", t: Math.min(0.6, 0.15 + Math.max(0, T - S.tuckT - 0.1) * 0 + Math.min(0.15, T - S.tuckT)) } : T - (S.untuckT || -9) < 0.3 ? { id: "tuck", t: 0.6 + (T - S.untuckT) } : { id: "run_" + Math.max(1, S.rings), t: S.phase };
  }
  function drawMullen(cam) {
    let x = PX + (S.mode === "home" ? Math.min(140, (T - S.homeT) * 100) : 0), y = GROUND - S.y;
    if (S.safe > 0 && S.mode === "run" && Math.floor(S.safe * 9) % 2) return;
    let p = mullenPose(), list = kit.sample(p.id, p.t), gy = gapAt(S.x) ? null : GROUND + 4;
    if (gy != null) {
      let k = clamp(1 - S.y / 260, 0.25, 1);
      g.save(), g.globalAlpha = 0.6 * k, g.translate(x, gy), g.scale(1, 0.2), g.scale(k, k), g.fillStyle = grad("contact", () => stops(g.createRadialGradient(0, 0, 0, 0, 0, 52), [[0, "rgba(26,12,4,1)"], [1, "rgba(26,12,4,0)"]])), g.fillRect(-60, -60, 120, 120), g.restore();
    }
    for (let d of S.dust) {
      let u = T - d.t0;
      sprite(g, kit, "land_dust", x - 30 - (S.x - d.x) - u * 60, GROUND - 4 - u * 18, d.k * (1 + u), { a: 0.55 * (1 - u / 0.6) });
    }
    let sw = p.id.startsWith("run") || p.id === "jump" || p.id === "tuck" || p.id === "warm_roll" ? swapRings : null, dp = cv.width / 1280;
    {
      let hl = grad("halo", () => stops(g.createRadialGradient(0, 0, 10, 0, 0, 150), [[0, "rgba(255,226,170,.5)"], [1, "rgba(255,226,170,0)"]]));
      g.save(), g.translate(x, y - 95 * MK), g.fillStyle = hl, g.fillRect(-150, -150, 300, 300), g.restore();
    }
    drawList(g, kit, list, x, y, MK, sw);
  }
  function drawFx(cam) {
    for (let i = fx.length - 1; i >= 0; i--) {
      let f = fx[i], u = T - f.t0;
      if (u > kit.duration(f.id)) {
        fx.splice(i, 1);
        continue;
      }
      let list = kit.sample(f.id, u);
      f.ringOnly ? drawList(g, kit, list, PX, GROUND - f.y, MK, (d) => d.sprite.startsWith("mullen") ? null : d) : drawList(g, kit, list, f.x - cam, GROUND - f.y, 1);
    }
  }
  function rule() {
    let k = S.ruleShown, list;
    k === 0 ? list = kit.sample("rule_open_1", 0) : list = kit.sample("rule_open_" + k, T - S.ruleT), drawList(g, kit, list, RULE.x, RULE.y, RULE.k);
  }
  function hud() {
    sprite(g, kit, "hud_rail", RAIL.x, RAIL.y, RAIL.k);
    for (let i = 0; i < 3; i++) {
      let u = T - S.sockT[i];
      S.sockA[i] && u < kit.duration(S.sockA[i]) ? kit.draw(g, S.sockA[i], u, SOCK[i], RAIL.y + 1, RAIL.k * 0.98) : sprite(g, kit, i < S.rings ? "socket_ring" : "socket_empty", SOCK[i], RAIL.y + 1, RAIL.k * 0.98);
    }
    rule(), T - S.bumpT < 0.4 && kit.draw(g, "shavings_bump", T - S.bumpT, SHAV.x, SHAV.y, RAIL.k);
    let n = S.curls, bump = T - S.bumpT < 0.3 ? 1 + (0.3 - (T - S.bumpT)) : 1;
    g.save(), g.translate(PLATE.x, PLATE.y + 9), g.scale(bump, bump), text(g, n + (n === 1 ? " shaving" : " shavings"), 0, 0, "700 29px " + SER, "#2a1606", "center", "rgba(255,236,170,.7)", 2), g.restore();
    let h = hands();
    plate(g, RULE.x + 128, RAIL.y + 2, 300, 44, 10, "rgba(20,10,4,.88)", "rgba(230,180,100,.7)"), otext(g, h + " / 600 hands", RULE.x + 278, RAIL.y + 35, "700 31px " + SER, "#fff1d0", "center"), T - S.soundT < 1.6 && (plate(g, 1080, 18, 180, 40, 8), otext(g, audio.mute ? "Sound off (M)" : "Sound on (M)", 1170, 45, "600 21px " + SER, "#fff1d0", "center"));
  }
  function title(a, b, k) {
    g.save(), g.globalAlpha = k, g.font = "700 58px " + SER;
    let w = Math.max(g.measureText(a).width, g.measureText(b).width * 1.1, 560) + 90;
    plate(g, 640 - w / 2, 84, w, 140, 16, "rgba(255,244,222,.92)", "rgba(120,70,30,.6)"), text(g, a, 640, 152, "700 58px " + SER, "#3a2210", "center", null), text(g, b, 640, 196, "italic 600 25px " + SER, "#5a3420", "center", null), g.restore();
  }
  function draw() {
    g.setTransform(cv.width / 1280, 0, 0, cv.height / 720, 0, 0), g.fillStyle = "#3b2416", g.fillRect(0, 0, 1280, 720);
    let cam = S.x - PX, shake = S.mode === "run" && T - S.hitT < 0.35 ? (1 - (T - S.hitT) / 0.35) * 7 : 0;
    g.save(), g.translate(PX + Math.sin(T * 90) * shake, BENCH_Y + Math.cos(T * 70) * shake * 0.6), g.scale(Z, Z), g.translate(-PX, -BENCH_Y + camLift), tileF("bg_far", "blur(3px) brightness(.42) saturate(.7)", 1174, 0.2, -150, cam), tileF("bg_mid", "blur(1.6px) brightness(.5) saturate(.62)", 1207, 0.42, 190, cam);
    {
      let lp = grad("lamp", () => stops(g.createRadialGradient(PX + 160, BENCH_Y - 120, 30, PX + 160, BENCH_Y - 80, 760), [[0, "rgba(255,200,130,.16)"], [0.45, "rgba(255,190,120,.04)"], [1, "rgba(10,5,2,.4)"]]));
      g.fillStyle = lp, g.fillRect(-200, -300, 1680, BENCH_Y + 300);
    }
    if (S.mode !== "warm") {
      let dx = S.o + GOAL * HAND + 260 - cam;
      if (dx > -400 && dx < 1480) {
        let u = S.mode === "home" ? T - S.homeT : 0;
        kit.draw(g, "door_open", u, dx - 77, BENCH_Y + 6, 1);
      }
    }
    g.save(), g.beginPath(), g.rect(-400, BENCH_Y + 8, 2080, 720), g.clip(), tileF("bg_mid", "blur(2px) brightness(.4) saturate(.6)", 1207, 0.42, BENCH_Y - 60, cam);
    {
      let ug = grad("under", () => stops(g.createLinearGradient(0, BENCH_Y, 0, BENCH_Y + 220), [[0, "rgba(12,6,2,.55)"], [0.5, "rgba(12,6,2,.2)"], [1, "rgba(12,6,2,.5)"]]));
      g.fillStyle = ug, g.fillRect(-400, BENCH_Y, 2080, 720);
    }
    g.restore(), bench(cam), S.items.forEach((i) => {
      i.k !== "plane" && item(i, cam);
    }), drawMullen(cam), S.items.forEach((i) => {
      i.k === "plane" && item(i, cam);
    }), drawFx(cam), g.restore(), hud();
    let k = (m) => clamp((T - m) / 0.5, 0, 1);
    S.mode === "warm" && title("Carry the thimble home", "Space jumps (hold for higher). Down tucks. Esc: all demos.", 1), S.mode === "over" && title("Spun out", "Enter fits three new rings. Best: " + S.best + " hands.", k(S.overT + 1.2)), S.mode === "home" && title("Thimble delivered", "With " + S.rings + (S.rings === 1 ? " ring" : " rings") + " and " + S.curls + " shavings. Enter runs again.", k(S.homeT + 1.6));
  }
  var acc = 0, last = 0, camLift = 0;
  function frame(dt, drawIt = !0) {
    for (acc += dt; acc >= 1 / 60; )
      step(), camLift += (Math.max(0, S.y - 150) - camLift) * 0.12, T += 1 / 60, acc -= 1 / 60;
    drawIt && (draw(), status.frames++);
  }
  function loop(n) {
    frame(Math.min(0.1, Math.max(0, (n - last) / 1e3))), last = n, requestAnimationFrame(loop);
  }
  kit.loadImages().then(bakeAll).then(() => {
    status.ready = !0, cv.focus(), P.get("step") ? (window.__step = (dt, d) => frame(dt, d !== !1), frame(0)) : requestAnimationFrame((n) => {
      last = n, loop(n);
    });
  }).catch((e) => status.errors.push(String(e.message || e)));
  window.__game = () => ({
    t: +T.toFixed(2),
    mode: S.mode,
    x: Math.round(S.x),
    y: Math.round(S.y),
    air: S.air,
    tuck: S.tucking,
    rings: S.rings,
    hands: hands(),
    shavings: S.curls,
    v: Math.round(S.v),
    ahead: S.items.filter((i) => i.x > S.x - 100 && i.x < S.x + 600 && !i.done && i.k !== "curl" && i.k !== "ring").map((i) => [i.k, Math.round(i.x - S.x), i.n]),
    inputs
  });
})();
