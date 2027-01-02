/* ============================================================================
   LUNA SPACE LANDING — WEBGL2 PROCEDURAL GOLD FIBRES ENGINE (2-BEAT INTRO)
   Ported from reference/stripped.html: hero right-edge fan (FAN_A),
   node-brush transition (FAN_B), terminal sparks, whisper-subtle bokeh,
   and 2-level separable Gaussian bloom. Fades cleanly to #0e0904 at tau=11.6.
   ============================================================================ */
;(function (global) {
  'use strict'

  var clamp = function (x, a, b) {
    if (a === undefined) a = 0
    if (b === undefined) b = 1
    return Math.min(b, Math.max(a, x))
  }
  var lerp = function (a, b, t) {
    return a + (b - a) * t
  }
  var seg = function (s, a, b) {
    return clamp((s - a) / (b - a))
  }
  var eo = function (t) {
    return 1 - Math.pow(1 - t, 3)
  }

  /* Monotone cubic Hermite tracks: smooth, zero overshoot, flat ends */
  function makeTrack(keys) {
    var n = keys.length
    var xs = keys.map(function (k) {
      return k[0]
    })
    var ys = keys.map(function (k) {
      return k[1]
    })
    var d = []
    var m = []
    var i
    for (i = 0; i < n - 1; i++) {
      d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
    }
    m[0] = d[0] || 0
    m[n - 1] = d[n - 2] || 0
    for (i = 1; i < n - 1; i++) {
      m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
    }
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) {
        m[i] = 0
        m[i + 1] = 0
        continue
      }
      var a = m[i] / d[i]
      var b = m[i + 1] / d[i]
      var h = a * a + b * b
      if (h > 9) {
        var t = 3 / Math.sqrt(h)
        m[i] = t * a * d[i]
        m[i + 1] = t * b * d[i]
      }
    }
    m[0] = 0
    m[n - 1] = 0

    return function (x) {
      if (x <= xs[0]) return ys[0]
      if (x >= xs[n - 1]) return ys[n - 1]
      var idx = 0
      while (x > xs[idx + 1]) idx++
      var h = xs[idx + 1] - xs[idx]
      var t = (x - xs[idx]) / h
      var t2 = t * t
      var t3 = t2 * t
      return (
        (2 * t3 - 3 * t2 + 1) * ys[idx] +
        (t3 - 2 * t2 + t) * h * m[idx] +
        (-2 * t3 + 3 * t2) * ys[idx + 1] +
        (t3 - t2) * h * m[idx + 1]
      )
    }
  }

  /* 4x4 column-major matrix math */
  var M = {
    persp: function (f, a, n, fa) {
      var t = 1 / Math.tan(f / 2)
      return [
        t / a,
        0,
        0,
        0,
        0,
        t,
        0,
        0,
        0,
        0,
        (fa + n) / (n - fa),
        -1,
        0,
        0,
        (2 * fa * n) / (n - fa),
        0,
      ]
    },
    mul: function (a, b) {
      var o = new Array(16)
      for (var c = 0; c < 4; c++) {
        for (var r = 0; r < 4; r++) {
          var s = 0
          for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]
          o[c * 4 + r] = s
        }
      }
      return o
    },
    tr: function (x, y, z) {
      return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
    },
    ry: function (a) {
      var c = Math.cos(a),
        s = Math.sin(a)
      return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
    },
    rz: function (a) {
      var c = Math.cos(a),
        s = Math.sin(a)
      return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    },
    chain: function () {
      var res = arguments[0]
      for (var i = 1; i < arguments.length; i++) res = M.mul(res, arguments[i])
      return res
    },
  }

  var CAMZ = 6
  var FOV = (30 * Math.PI) / 180
  var HH = CAMZ * Math.tan(FOV / 2)

  /* Fan strand shader (exact reference FAN curve math, mode 0 only) */
  var STRAND = [
    'uniform mat4 uVP, uM; uniform vec4 uP0,uP1,uP2; uniform float uRev, uTime;',
    '#define PI 3.14159265',
    'vec3 SP(float u, vec4 s1, vec4 s2){',
    '  float L=uP0.x, spr=uP0.y, droop=uP0.z, zs=uP0.w;',
    '  float stem0=uP1.z, kb=uP2.x>0.?uP2.x:1.;',
    '  float lf=stem0+(1.-stem0)*mix(0.5,1.0,s2.x);',
    '  float S=min(u*lf, uRev);',
    '  float stem=uP1.z;',
    '  float th0=s1.x*spr;',
    '  float s0=uP1.x*kb*mix(0.7,1.35,fract(s2.y*3.1));',
    '  float wav=uP1.y*(0.4+abs(s1.x));',
    '  vec2 p=vec2(0.); float ds=S/20.;',
    '  for(int i=0;i<20;i++){',
    '    float s=(float(i)+0.5)*ds; float sb=max(s-stem,0.);',
    '    float sn=sb/kb; float fr=mix(1.6,3.6,fract(s2.w*1.71))*(1.+uP2.y); float sp=0.35+0.55*fract(s2.x*9.13);',
    '    float th=th0*mix(1.-exp(-sb/s0),1.-exp(-pow(sb/s0,2.)),uP1.w)',
    '      + uP1.w*(1.-uP2.z)*th0*0.55*fract(s1.w*5.3+0.2)*sn',
    '      + (wav+uP1.w*mix(0.06,0.2,fract(s2.y*7.1)))*sin(sn*fr+s2.w-uTime*sp*1.4)*smoothstep(0.,0.35,sn)',
    '      - droop/kb*sb*(0.6+0.8*s2.y)*smoothstep(0.,0.1*kb,sb);',
    '    if(droop>0.) th=max(th,-1.62);',
    '    p+=vec2(cos(th),sin(th))*ds;',
    '  }',
    '  p*=L;',
    '  float az=(s2.z-0.5)*1.4;',
    '  vec3 q=vec3(p.x, p.y*cos(az), p.y*sin(az)*zs);',
    '  q.z+=step(0.965,s1.y)*1.7*smoothstep(0.,0.3,S);',
    '  return q;',
    '}',
  ].join('\n')

  var VS_STRAND = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 aB; in vec4 aS1; in vec4 aS2;',
    STRAND,
    'uniform vec2 uRes; uniform float uDpr, uFill, uAlpha, uWidth, uFocus, uDof;',
    'uniform vec4 uCut;',
    'uniform vec3 uHi,uMid,uDeep;',
    'out vec3 vCol; out float vA; out float vX; out float vCore;',
    'vec2 scr(vec4 c){ return c.xy/c.w*0.5*uRes; }',
    'void main(){',
    '  float u=aB.x; float e=0.006;',
    '  vec4 c0=uVP*uM*vec4(SP(u,aS1,aS2),1.);',
    '  vec4 ca=uVP*uM*vec4(SP(max(u-e,0.),aS1,aS2),1.);',
    '  vec4 cb=uVP*uM*vec4(SP(min(u+e,1.),aS1,aS2),1.);',
    '  if(c0.w<0.08){ gl_Position=vec4(2.,2.,2.,1.); vA=0.; return; }',
    '  vec2 s0=scr(c0), sa=scr(ca), sb=scr(cb);',
    '  vec2 dir=sb-sa; dir=length(dir)>1e-4?normalize(dir):vec2(1.,0.);',
    '  vec2 n=vec2(-dir.y,dir.x);',
    '  float persp=' + CAMZ.toFixed(1) + '/c0.w;',
    '  float base=uWidth*uDpr*persp*(0.55+0.9*aS1.y);',
    '  float coc=abs(c0.w-uFocus)*uDof*uDpr;',
    '  float wpx=base+coc;',
    '  vec2 sp=s0+n*aB.y*(wpx*0.5+uDpr*0.9);',
    '  gl_Position=vec4(sp/(0.5*uRes)*c0.w, c0.z, c0.w);',
    '  float vis=uAlpha*step(aS1.w,uFill);',
    '  float kb=uP2.x>0.?uP2.x:1.;',
    '  float lfv=uP1.z+(1.-uP1.z)*mix(0.5,1.0,aS2.x), S=u*lfv;',
    '  vis*=1.-smoothstep(uRev-0.06*kb,uRev+0.0001,S);',
    '  float ub=clamp((S-uP1.z)/(1.-uP1.z),0.,1.);',
    '  vis*=1.-smoothstep(0.55,1.0,ub)*0.9;',
    '  vis*= uP1.z>0. ? mix(0.012,1.,smoothstep(uP1.z,uP1.z+0.3*kb,S)) : mix(0.1,1.,smoothstep(0.,0.35,S));',
    '  vis*=clamp(base/wpx,0.,1.)*(0.3+0.9*aS1.z*aS1.z);',
    '  float xs=s0.x/uRes.x+0.5;',
    '  float side = uCut.y>0.5 ? xs-uCut.x : uCut.x-xs;',
    '  float roff=(fract(aS2.w*3.71+aS1.w*1.3)-0.3)*0.035;',
    '  float beyond=1.-smoothstep(-0.022,0.006,side+roff);',
    '  vis*=mix(1.,uCut.z,beyond);',
    '  float edge=exp(-pow(side*uRes.x/(10.*uDpr),2.))*uCut.w;',
    '  float m=abs(aS1.x)*0.9+u*0.45;',
    '  vec3 col=mix(uHi,uMid,smoothstep(0.05,0.55,m));',
    '  col=mix(col,uDeep,smoothstep(0.55,1.25,m));',
    '  col+=uHi*edge*0.35;',
    '  vCol=col; vA=vis; vX=aB.y; vCore=clamp(base/3.,0.,1.);',
    '}',
  ].join('\n')

  var FS_STRAND = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 vCol; in float vA; in float vX; in float vCore; out vec4 o;',
    'void main(){ float prof=exp(-vX*vX*2.4); float hl=exp(-vX*vX*14.)*vCore*0.6; float a=(prof+hl)*vA; o=vec4(vCol*a,a); }',
  ].join('\n')

  var VS_BEAD = [
    '#version 300 es',
    'precision highp float;',
    'in vec4 aS1; in vec4 aS2; in vec2 aBd;',
    STRAND,
    'uniform vec2 uRes; uniform float uDpr, uAlpha; uniform vec4 uCut;',
    'out float vA;',
    'void main(){',
    '  float u=aBd.x;',
    '  if(uCut.w>0.001 && aBd.y<0.45){',
    '    float wx0=uCut.x-(fract(aS2.w*3.71+aS1.w*1.3)-0.3)*0.035-0.008;',
    '    float up=0., xp=2., uc=-1.;',
    '    for(int i=1;i<=28;i++){ float uu=float(i)/28.; vec4 cc=uVP*uM*vec4(SP(uu,aS1,aS2),1.);',
    '      if(cc.w<0.08){ up=uu; continue; }',
    '      float xx=cc.x/cc.w*0.5+0.5;',
    '      if(xx<wx0 && xp<1.9){ uc=mix(up,uu,clamp((xp-wx0)/max(xp-xx,1e-4),0.,1.)); break; }',
    '      up=uu; xp=xx; }',
    '    if(uc<0.){ gl_Position=vec4(2.,2.,2.,1.); vA=0.; return; }',
    '    vec4 cw=uVP*uM*vec4(SP(uc,aS1,aS2),1.);',
    '    float r1=fract(aS2.w*7.31+aBd.y*3.7), r2=fract(aS2.w*13.7+aBd.x*5.3);',
    '    cw.x+=(r1-0.5)*0.006*2.*cw.w;',
    '    vA=uAlpha*uCut.w*mix(0.7,1.9,r2)*(0.55+0.45*aS1.z);',
    '    float wsz=min(uRes.x,uRes.y*1.6)/(1440.*uDpr);',
    '    gl_PointSize=min((3.0+r2*r2*10.)*(' +
      CAMZ.toFixed(1) +
      '/cw.w)*mix(0.6,1.,clamp(wsz,0.,1.)),13.)*uDpr;',
    '    vA*=mix(0.55,1.,clamp(wsz*1.6,0.,1.));',
    '    if(r1>0.93){ gl_PointSize=min(gl_PointSize*7.,110.*uDpr); vA*=0.16; }',
    '    gl_Position=cw; return;',
    '  }',
    '  vec4 c=uVP*uM*vec4(SP(u,aS1,aS2),1.);',
    '  if(c.w<0.08){gl_Position=vec4(2.,2.,2.,1.);vA=0.;return;}',
    '  float xs=c.x/c.w*0.5+0.5;',
    '  float side = uCut.y>0.5 ? xs-uCut.x : uCut.x-xs;',
    '  float vis=uAlpha*smoothstep(-0.002,0.01,side);',
    '  float edge=exp(-pow(side*uRes.x/(16.*uDpr),2.));',
    '  vis*=mix(0.35,1.6,edge)*(1.-smoothstep(uRev-0.04,uRev,u))*smoothstep(0.2,0.45,u);',
    '  vA=vis; gl_PointSize=(1.4+aBd.y*2.4)*uDpr*(' + CAMZ.toFixed(1) + '/c.w);',
    '  gl_Position=c;',
    '}',
  ].join('\n')

  var FS_BEAD = [
    '#version 300 es',
    'precision highp float; in float vA; out vec4 o; uniform vec3 uHi;',
    'void main(){ vec2 d=gl_PointCoord-0.5; float a=smoothstep(0.5,0.0,length(d))*vA; o=vec4(uHi*a*1.8,a); }',
  ].join('\n')

  /* Whisper-subtle bokeh (reduced alpha to 0.16 so fibres & typography remain the focal point) */
  var VS_BOKEH = [
    '#version 300 es',
    'precision highp float;',
    'in vec4 aP; uniform vec2 uRes; uniform float uTime, uAlpha, uDpr, uShift;',
    'out float vA;',
    'void main(){',
    '  float sp=0.35+aP.w;',
    '  vec2 p=vec2(fract(aP.x - uTime*0.010*sp - uShift*0.04*sp), fract(aP.y + sin(uTime*0.26+aP.w*9.)*0.008 - uShift*0.025*sp));',
    '  vA=uAlpha*(0.28+0.72*aP.w);',
    '  gl_PointSize=(10.+aP.z*aP.z*125.)*uDpr*uRes.y/(900.*uDpr);',
    '  gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);',
    '}',
  ].join('\n')

  var FS_BOKEH = [
    '#version 300 es',
    'precision highp float; in float vA; out vec4 o; uniform vec3 uMid;',
    'void main(){ float d=length(gl_PointCoord-0.5)*2.; float a=(smoothstep(1.,0.55,d)*0.45+smoothstep(1.,0.85,d)*0.15)*vA*0.16; o=vec4(uMid*a,a); }',
  ].join('\n')

  var VS_Q =
    '#version 300 es\nin vec2 aQ; out vec2 vUv; void main(){vUv=aQ*0.5+0.5; gl_Position=vec4(aQ,0.,1.);}'

  var FS_BLUR = [
    '#version 300 es',
    'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uD;',
    'void main(){ vec4 c=texture(uT,vUv)*0.227027;',
    '  c+=(texture(uT,vUv+uD*1.3846)+texture(uT,vUv-uD*1.3846))*0.316216;',
    '  c+=(texture(uT,vUv+uD*3.2308)+texture(uT,vUv-uD*3.2308))*0.070270; o=c; }',
  ].join('\n')

  var FS_COMP = [
    '#version 300 es',
    'precision highp float; in vec2 vUv; out vec4 o;',
    'uniform sampler2D uS,uB1,uB2; uniform vec3 uBg,uHi; uniform vec4 uGlow; uniform vec2 uRes;',
    'void main(){',
    '  vec3 s=texture(uS,vUv).rgb, b1=texture(uB1,vUv).rgb, b2=texture(uB2,vUv).rgb;',
    '  vec3 c=s+b1*0.26+b2*0.34;',
    '  vec2 px=vec2(vUv.x,1.-vUv.y)*uRes;',
    '  float d=length(px-uGlow.xy)/(uGlow.w*uRes.y+1.);',
    '  c+=uHi*(exp(-d*d)*0.9+exp(-d*d*0.08)*0.08)*uGlow.z;',
    '  c=vec3(1.)-exp(-c*0.95);',
    '  o=vec4(uBg+c*(1.-uBg),1.);',
    '}',
  ].join('\n')

  /* Tracks for Beat 1 (hero fan) and Beat 2 (node brush), fading fully to #0e0904 by tau=11.6 */
  var TR = {
    aGrow: makeTrack([
      [0.2, 0],
      [0.4, 0.26],
      [0.6, 0.43],
      [1.0, 0.72],
      [1.5, 0.9],
      [2.1, 1],
    ]),
    /* Keep cut edge cleanly to the right of left-aligned hero text so fibres never collide with copy */
    aCut: makeTrack([
      [3.2, 0.52],
      [3.6, 0.53],
      [4.6, 0.56],
      [7.0, 0.57],
      [8.6, 0.52],
      [9.2, 0.54],
      [9.6, 0.6],
    ]),
    aBeyond: makeTrack([
      [3.2, 0.08],
      [3.45, 0.03],
      [3.7, 0],
    ]),
    aDolly: makeTrack([
      [3.2, 0],
      [3.6, 0.5],
      [4.0, 2.4],
      [4.4, 3.2],
      [5.4, 3.5],
    ]),
    aYaw: makeTrack([
      [3.2, 0],
      [4.6, 0.18],
      [8.6, 0.3],
    ]),
    aShift: makeTrack([
      [9.6, 0],
      [10.1, 0.04],
      [10.8, 0.12],
      [11.55, 0.34],
    ]),
    aAlpha: makeTrack([
      [10.1, 1],
      [11.55, 0],
    ]),
    w2X: makeTrack([
      [8.5, 0.42],
      [9.1, 0.5],
      [9.25, 0.54],
      [9.8, 0.6],
      [10.5, 0.66],
      [11.5, 0.76],
    ]),
    aOx: makeTrack([
      [7.0, 0],
      [9.2, 0],
    ]),

    nX: makeTrack([
      [4.6, 0.56],
      [5.3, 0.58],
      [7.0, 0.62],
      [7.4, 0.67],
      [7.8, 0.74],
      [8.2, 0.8],
      [8.6, 0.87],
      [8.9, 0.93],
      [9.2, 0.99],
      [9.6, 1.08],
    ]),
    nY: makeTrack([
      [4.6, 0.49],
      [8.2, 0.5],
      [8.6, 0.42],
      [8.9, 0.33],
      [9.2, 0.25],
      [9.6, 0.18],
    ]),
    bTip: makeTrack([
      [4.15, 0],
      [4.4, 0.6],
      [4.6, 1],
    ]),
    bRev: makeTrack([
      [4.6, 0],
      [4.7, 0.2],
      [4.85, 0.38],
      [5.0, 0.52],
      [5.2, 0.68],
      [5.5, 0.86],
      [5.9, 1],
    ]),
    bLen: makeTrack([
      [4.6, 1.3],
      [7.0, 1.3],
      [7.8, 1.12],
      [8.2, 1.15],
      [9.2, 1.3],
    ]),
    bSpr: makeTrack([
      [4.6, 1.0],
      [7.0, 1.1],
      [7.8, 1.8],
      [8.2, 2.2],
      [9.2, 2.2],
    ]),
    bDroop: makeTrack([
      [4.6, 2.2],
      [7.0, 2.0],
      [7.6, 0.9],
      [8.2, 0.2],
      [9.2, 0.1],
    ]),
    bAlpha: makeTrack([
      [9.6, 1],
      [10.75, 0.52],
      [11.55, 0],
    ]),
  }

  function hexToRgb(h) {
    return [
      parseInt(h.slice(1, 3), 16) / 255,
      parseInt(h.slice(3, 5), 16) / 255,
      parseInt(h.slice(5, 7), 16) / 255,
    ]
  }
  function lin(c) {
    return [Math.pow(c[0], 2.0), Math.pow(c[1], 2.0), Math.pow(c[2], 2.0)]
  }

  var C_HI = lin(hexToRgb('#f7e6c4'))
  var C_MID = lin(hexToRgb('#e7bd64'))
  var C_DEEP = lin(hexToRgb('#a56e36'))
  var C_BG = hexToRgb('#0e0904')

  var SEG = 96
  var rndF = function (seed) {
    var a = seed
    return function () {
      a |= 0
      a = (a + 0x6d2b79f5) | 0
      var t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  function createEngine(canvas) {
    var gl = null
    try {
      gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        premultipliedAlpha: false,
      })
    } catch (e) {
      return null
    }
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) {
      return null
    }

    var DPR = 1,
      W = 1,
      H = 1,
      cssW = 1440,
      cssH = 900,
      HW = HH,
      gTime = 0,
      VP = null
    var wx = function (sx) {
      return (sx - 0.5) * 2 * HW
    }
    var wy = function (sy) {
      return (0.5 - sy) * 2 * HH
    }
    var isPortrait = function () {
      return (
        cssW / cssH < 1 || cssW <= 820 || document.documentElement.classList.contains('lp-mobile')
      )
    }

    function shd(type, src) {
      var s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s) || 'Shader error')
      return s
    }

    function prog(v, f) {
      var p = gl.createProgram()
      gl.attachShader(p, shd(gl.VERTEX_SHADER, v))
      gl.attachShader(p, shd(gl.FRAGMENT_SHADER, f))
      gl.bindAttribLocation(p, 0, 'aQ')
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(p) || 'Link error')
      p.u = {}
      var count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
      for (var i = 0; i < count; i++) {
        var info = gl.getActiveUniform(p, i)
        p.u[info.name] = gl.getUniformLocation(p, info.name)
      }
      return p
    }

    function buf(data, loc, size, div) {
      var b = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
      if (loc < 0) return
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
      if (div) gl.vertexAttribDivisor(loc, div)
    }

    var pS, pB, pK, pBl, pC, vaoK, vaoQ, FAN_A, FAN_B

    function makeSet(n, seed, kfn, nb) {
      var rnd = rndF(seed)
      var randn = function () {
        var u = 0,
          v = 0
        while (!u) u = rnd()
        while (!v) v = rnd()
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v)
      }
      var s1 = new Float32Array(n * 4)
      var s2 = new Float32Array(n * 4)
      var i
      for (i = 0; i < n; i++) {
        s1.set([kfn(rnd, randn), rnd(), rnd(), rnd()], i * 4)
        s2.set([rnd(), 0.8 + rnd() * 0.45, rnd(), rnd() * 6.2832], i * 4)
      }
      var base = new Float32Array((SEG + 1) * 4)
      for (i = 0; i <= SEG; i++) base.set([i / SEG, -1, i / SEG, 1], i * 4)
      var vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      buf(base, gl.getAttribLocation(pS, 'aB'), 2, 0)
      buf(s1, gl.getAttribLocation(pS, 'aS1'), 4, 1)
      buf(s2, gl.getAttribLocation(pS, 'aS2'), 4, 1)

      var vaoB = null
      if (nb) {
        var b1 = new Float32Array(nb * 4)
        var b2 = new Float32Array(nb * 4)
        var bd = new Float32Array(nb * 2)
        for (i = 0; i < nb; i++) {
          var k = Math.floor(rnd() * n)
          b1.set(s1.subarray(k * 4, k * 4 + 4), i * 4)
          b2.set(s2.subarray(k * 4, k * 4 + 4), i * 4)
          bd.set([0.15 + 0.85 * Math.pow(rnd(), 0.6), rnd()], i * 2)
        }
        vaoB = gl.createVertexArray()
        gl.bindVertexArray(vaoB)
        buf(b1, gl.getAttribLocation(pB, 'aS1'), 4, 1)
        buf(b2, gl.getAttribLocation(pB, 'aS2'), 4, 1)
        buf(bd, gl.getAttribLocation(pB, 'aBd'), 2, 1)
      }
      gl.bindVertexArray(null)
      return { n: n, vao: vao, vaoB: vaoB, nb: nb }
    }

    try {
      pS = prog(VS_STRAND, FS_STRAND)
      pB = prog(VS_BEAD, FS_BEAD)
      pK = prog(VS_BOKEH, FS_BOKEH)
      pBl = prog(VS_Q, FS_BLUR)
      pC = prog(VS_Q, FS_COMP)

      var heroK = function (r, rn) {
        var sg = r() < 0.5 ? -1 : 1
        var a = Math.pow(r(), 0.55)
        if (r() < 0.55) a = Math.round(a * 7) / 7 + rn() * 0.03
        return clamp(sg * (0.04 + 0.7 * a), -0.8, 0.8)
      }

      FAN_A = makeSet(300, 11, heroK, 700)
      FAN_B = makeSet(
        460,
        23,
        function (r) {
          var sg = r() < 0.5 ? -1 : 1
          return sg * (0.03 + 0.72 * Math.pow(r(), 0.85))
        },
        260,
      )

      var NK = 18
      var kp = new Float32Array(NK * 4)
      var rnd = rndF(77)
      for (var i = 0; i < NK; i++) kp.set([rnd(), rnd(), rnd(), rnd()], i * 4)
      vaoK = gl.createVertexArray()
      gl.bindVertexArray(vaoK)
      buf(kp, gl.getAttribLocation(pK, 'aP'), 4, 1)
      vaoK.n = NK

      vaoQ = gl.createVertexArray()
      gl.bindVertexArray(vaoQ)
      buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 0, 2, 0)
      gl.bindVertexArray(null)
    } catch (err) {
      return null
    }

    var fS, fA, fB, fC, fD
    function delFbo(obj) {
      if (!obj) return
      gl.deleteTexture(obj.t)
      gl.deleteFramebuffer(obj.f)
    }
    function mkFbo(w, h) {
      w = Math.max(2, w)
      h = Math.max(2, h)
      var t = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      var f = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      return { f: f, t: t, w: w, h: h }
    }

    function resize(viewW, viewH) {
      if (gl.isContextLost()) return
      cssW = Math.max(1, viewW || window.innerWidth)
      cssH = Math.max(1, viewH || window.innerHeight)
      DPR = Math.min(window.devicePixelRatio || 1, 1.6)
      W = Math.round(cssW * DPR)
      H = Math.round(cssH * DPR)
      canvas.width = W
      canvas.height = H
      HW = (HH * cssW) / cssH
      delFbo(fS)
      delFbo(fA)
      delFbo(fB)
      delFbo(fC)
      delFbo(fD)
      fS = mkFbo(W, H)
      fA = mkFbo(W >> 2, H >> 2)
      fB = mkFbo(W >> 2, H >> 2)
      fC = mkFbo(W >> 3, H >> 3)
      fD = mkFbo(W >> 3, H >> 3)
    }

    function fanM(ox, oy, ang, yaw, z) {
      return M.chain(
        M.tr(wx(ox), wy(oy), z),
        [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        M.rz(ang),
        M.ry(yaw),
      )
    }

    function scene(tau, introT, RM) {
      var P = isPortrait()
      var out = []
      var grow = RM ? 1 : TR.aGrow(introT)
      var fill = RM ? 1 : lerp(0.3, 1, eo(clamp((introT - 0.3) / 1.7)))
      var settle = RM ? 1 : seg(introT, 1.9, 3.0)
      var glow = [0, 0, 0, 0.02]

      if (tau < 11.55) {
        var beyond = tau <= 3.2 ? lerp(0.5, 0.08, settle) : TR.aBeyond(tau)
        var sh = TR.aShift(tau)
        var cutX = (tau <= 3.2 ? (P ? 0.42 : 0.52) : TR.aCut(tau)) + sh
        var oy = (P ? 0.32 : 0.54) + 0.25 * seg(tau, 3.4, 4.4) * (1 - seg(tau, 7.0, 8.4))
        out.push({
          set: FAN_A,
          M: fanM(1.0 + sh + TR.aOx(tau), oy, 0, TR.aYaw(tau), TR.aDolly(tau)),
          p0: [
            2.1 * HW * (P ? 1.45 : 1),
            (P ? 1.9 : 2.05) * lerp(1, 0.38, seg(tau, 7.0, 8.4)),
            0.35 * seg(tau, 3.4, 4.4) * (1 - seg(tau, 7.0, 8.4)),
            0.45,
          ],
          p1: [0.3, 0.012 + 0.22 * seg(tau, 3.4, 4.4) - 0.17 * seg(tau, 7.0, 8.4), 0, 1],
          p2: [0, 2.2 * seg(tau, 3.4, 4.4) - 1.6 * seg(tau, 7.0, 8.4), 0, 0],
          rev: grow,
          fill: fill * lerp(1, 0.3, seg(tau, 7.0, 8.0)),
          alpha:
            TR.aAlpha(tau) * lerp(1, 0.8, seg(tau, 3.4, 4.2)) * lerp(1, 0.75, seg(tau, 7.0, 8.0)),
          focus: CAMZ - TR.aDolly(tau) * 0.9,
          cut: [
            cutX,
            1,
            beyond,
            tau > 3.2 ? seg(tau, 3.2, 3.4) * (1 - seg(tau, 7.2, 8.2)) : settle * 0.6,
          ],
          width: 2.1,
          beads: tau > 3.2 ? 0.9 : settle * 0.6,
        })
      }

      if (tau > 4.1 && tau < 11.55) {
        var L = TR.bLen(tau) * HW * (P ? 1.45 : 1)
        var nx = TR.nX(tau)
        var ny = P ? lerp(0.36, TR.nY(tau), seg(tau, 8.2, 9.2)) : TR.nY(tau)
        var ox = Math.max(1.06, nx + 0.03)
        var stemW = (ox - nx) * 2 * HW
        var Lt = L + stemW
        var st = stemW / Lt
        out.push({
          set: FAN_B,
          M: fanM(ox, ny, 0, 0.15 * seg(tau, 5.2, 7.0), 0),
          p0: [Lt, TR.bSpr(tau) * (P ? 0.85 : 1), TR.bDroop(tau), 0.55],
          p1: [0.3, 0.03, st, 1],
          p2: [L / Lt, 0, 0.85 * seg(tau, 7.2, 8.2), 0],
          rev: st * TR.bTip(tau) + (1 - st) * TR.bRev(tau),
          fill: lerp(0.55, 0.9, seg(tau, 7.0, 8.2)),
          alpha: TR.bAlpha(tau) * lerp(0.75, 0.8, seg(tau, 7.0, 8.0)),
          cut:
            tau > 8.45
              ? [
                  TR.w2X(tau),
                  1,
                  1 - seg(tau, 8.5, 9.05),
                  seg(tau, 8.55, 9.0) * (1 - seg(tau, 10.2, 11.1)),
                ]
              : [-1, 1, 1, 0],
          width: lerp(2.8, 1.9, seg(tau, 7.0, 8.2)),
          beads: tau > 8.45 ? 0.9 : 0.6,
          focus: CAMZ + 2.8 * (1 - seg(tau, 7.0, 8.0)),
        })
        glow = [(nx + 0.06) * W, ny * H, 0.45 * seg(TR.bTip(tau), 0.85, 1) * TR.bAlpha(tau), 0.012]
      }

      return {
        objs: out,
        glow: glow,
        bokeh: (RM ? 1 : seg(introT, 0.9, 1.8)) * (1 - seg(tau, 3.3, 4.6)),
      }
    }

    function setCommon(p, o) {
      gl.uniformMatrix4fv(p.u.uVP, false, VP)
      gl.uniformMatrix4fv(p.u.uM, false, o.M)
      gl.uniform4fv(p.u.uP0, o.p0)
      gl.uniform4fv(p.u.uP1, o.p1)
      gl.uniform4fv(p.u.uP2, o.p2 || [0, 0, 0, 0])
      gl.uniform1f(p.u.uRev, o.rev)
      gl.uniform1f(p.u.uTime, gTime)
      gl.uniform2f(p.u.uRes, W, H)
      gl.uniform1f(p.u.uDpr, DPR)
      gl.uniform4fv(p.u.uCut, o.cut)
    }

    function drawObj(o) {
      if (o.alpha <= 0.003) return
      gl.useProgram(pS)
      setCommon(pS, o)
      gl.uniform1f(pS.u.uFill, o.fill)
      gl.uniform1f(pS.u.uAlpha, o.alpha)
      gl.uniform1f(pS.u.uWidth, o.width)
      gl.uniform1f(pS.u.uFocus, o.focus || CAMZ)
      gl.uniform1f(pS.u.uDof, 2.2)
      gl.uniform3fv(pS.u.uHi, C_HI)
      gl.uniform3fv(pS.u.uMid, C_MID)
      gl.uniform3fv(pS.u.uDeep, C_DEEP)
      gl.bindVertexArray(o.set.vao)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, o.set.n)

      if (o.beads > 0.01 && o.set.vaoB) {
        gl.useProgram(pB)
        setCommon(pB, o)
        gl.uniform1f(pB.u.uAlpha, o.beads * o.alpha)
        gl.uniform3fv(pB.u.uHi, C_HI)
        gl.bindVertexArray(o.set.vaoB)
        gl.drawArraysInstanced(gl.POINTS, 0, 1, o.set.nb)
      }
    }

    function blur(src, dst, dx, dy) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f)
      gl.viewport(0, 0, dst.w, dst.h)
      gl.useProgram(pBl)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, src.t)
      gl.uniform1i(pBl.u.uT, 0)
      gl.uniform2f(pBl.u.uD, dx / src.w, dy / src.h)
      gl.bindVertexArray(vaoQ)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    function render(tau, introT, timeSec, storyPos, RM) {
      if (gl.isContextLost() || !fS) return
      var st = scene(tau, introT, RM)
      gTime = timeSec
      VP = M.mul(M.persp(FOV, W / H, 0.05, 60), M.tr(0, 0, -CAMZ))

      gl.bindFramebuffer(gl.FRAMEBUFFER, fS.f)
      gl.viewport(0, 0, W, H)
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)

      for (var i = 0; i < st.objs.length; i++) drawObj(st.objs[i])

      if (st.bokeh > 0.01) {
        gl.useProgram(pK)
        gl.uniform2f(pK.u.uRes, W, H)
        gl.uniform1f(pK.u.uTime, timeSec)
        gl.uniform1f(pK.u.uAlpha, st.bokeh)
        gl.uniform1f(pK.u.uDpr, DPR)
        gl.uniform1f(pK.u.uShift, storyPos)
        gl.uniform3fv(pK.u.uMid, C_MID)
        gl.bindVertexArray(vaoK)
        gl.drawArraysInstanced(gl.POINTS, 0, 1, vaoK.n)
      }

      gl.disable(gl.BLEND)
      blur(fS, fA, 1, 0)
      blur(fA, fB, 0, 1)
      blur(fB, fA, 2, 0)
      blur(fA, fB, 0, 2)
      blur(fB, fC, 1, 0)
      blur(fC, fD, 0, 1)
      blur(fD, fC, 2, 0)
      blur(fC, fD, 0, 2)

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, W, H)
      gl.useProgram(pC)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fS.t)
      gl.uniform1i(pC.u.uS, 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, fB.t)
      gl.uniform1i(pC.u.uB1, 1)
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, fD.t)
      gl.uniform1i(pC.u.uB2, 2)
      gl.uniform3fv(pC.u.uBg, C_BG)
      gl.uniform3fv(pC.u.uHi, C_HI)
      gl.uniform4f(pC.u.uGlow, st.glow[0], st.glow[1], st.glow[2], st.glow[3])
      gl.uniform2f(pC.u.uRes, W, H)
      gl.bindVertexArray(vaoQ)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    resize(window.innerWidth, window.innerHeight)

    function isSoftwareRenderer() {
      try {
        var dbg = gl.getExtension('WEBGL_debug_renderer_info')
        if (!dbg) return false
        var rend = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        return /swiftshader|llvmpipe|softpipe|software|mesa offscreen|basic render driver/i.test(
          rend,
        )
      } catch (e) {
        return false
      }
    }

    function dispose() {
      if (!gl.isContextLost()) {
        delFbo(fS)
        delFbo(fA)
        delFbo(fB)
        delFbo(fC)
        delFbo(fD)
      }
      fS = fA = fB = fC = fD = null
      canvas.width = 1
      canvas.height = 1
    }

    return {
      resize: resize,
      render: render,
      dispose: dispose,
      isPortrait: isPortrait,
      isContextLost: function () {
        return gl.isContextLost()
      },
      isSoftwareRenderer: isSoftwareRenderer,
    }
  }

  global.LUNA_FIBRES = {
    create: createEngine,
    track: makeTrack,
    clamp: clamp,
    lerp: lerp,
    seg: seg,
    eo: eo,
  }
})(window)
