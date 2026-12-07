import { CanvasTexture, RepeatWrapping, type Texture } from 'three'

export interface ProceduralTextureSet {
  plasterBump: CanvasTexture
  woodBump: CanvasTexture
  stoneTileBump: CanvasTexture
  asphaltBump: CanvasTexture
  grassBump: CanvasTexture
  waterBump: CanvasTexture
  dispose: () => void
}

function makeRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), s | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function createCanvasTexture(
  size: number,
  repeat: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, size)
  const tex = new CanvasTexture(canvas)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function fillGrain(ctx: CanvasRenderingContext2D, size: number, seed: number, base: number, amp: number): void {
  const img = ctx.createImageData(size, size)
  const data = img.data
  const rand = makeRng(seed)
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.max(0, Math.min(255, Math.round(base + (rand() - 0.5) * amp)))
    data[i] = v
    data[i + 1] = v
    data[i + 2] = v
    data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
}

/**
 * Harici görsel dosyası gerektirmeyen, tekrarlanabilir (tileable) mimari PBR mikro-kabartma dokuları.
 * Düz plastik yüzey hissini kaldırarak güneş altında gerçek taş, sıva, ahşap ve su derinliği verir.
 */
export function createProceduralTextures(): ProceduralTextureSet {
  // 1) İnce mineral traverten / dış cephe sıvası
  const plasterBump = createCanvasTexture(128, 2.5, (ctx, s) => {
    fillGrain(ctx, s, 101, 132, 46)
    ctx.strokeStyle = 'rgba(110,110,110,0.14)'
    ctx.lineWidth = 1
    for (let y = 0; y < s; y += 32) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(s, y)
      ctx.stroke()
    }
  })

  // 2) Sedir ahşap damarları & deck tahtası derzleri
  const woodBump = createCanvasTexture(128, 2, (ctx, s) => {
    fillGrain(ctx, s, 202, 134, 24)
    const rand = makeRng(203)
    for (let x = 0; x < s; x += 2) {
      const shade = 112 + Math.floor(rand() * 44)
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`
      ctx.fillRect(x, 0, 2, s)
    }
    ctx.fillStyle = 'rgba(40,40,40,0.55)'
    for (let x = 0; x < s; x += 32) ctx.fillRect(x, 0, 2, s)
  })

  // 3) Traverten / kilit taşı döşeme derzleri
  const stoneTileBump = createCanvasTexture(256, 3, (ctx, s) => {
    fillGrain(ctx, s, 303, 146, 30)
    ctx.strokeStyle = 'rgba(55,55,55,0.62)'
    ctx.lineWidth = 2
    const rows = 4
    const rowH = s / rows
    for (let r = 0; r < rows; r++) {
      const y = r * rowH
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(s, y)
      ctx.stroke()
      const offset = (r % 2) * (s / 4)
      for (let c = 0; c < 2; c++) {
        const x = (c * (s / 2) + offset) % s
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + rowH)
        ctx.stroke()
      }
    }
  })

  // 4) Agrega dokulu asfalt
  const asphaltBump = createCanvasTexture(128, 8, (ctx, s) => {
    fillGrain(ctx, s, 404, 126, 92)
  })

  // 5) Doğal çim dokusu
  const grassBump = createCanvasTexture(128, 6, (ctx, s) => {
    fillGrain(ctx, s, 505, 128, 88)
  })

  // 6) Havuz suyu dalga kabartması (useFrame içinde yavaşça kaydırılır)
  const waterBump = createCanvasTexture(256, 4, (ctx, s) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, s, s)
    const img = ctx.getImageData(0, 0, s, s)
    const data = img.data
    const tau = Math.PI * 2
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const u = (x / s) * tau
        const v = (y / s) * tau
        const w =
          Math.sin(u * 3 + Math.cos(v * 2) * 0.8) * 0.45 +
          Math.cos(v * 4 + Math.sin(u * 3) * 0.6) * 0.35 +
          Math.sin((u + v) * 5) * 0.2
        const val = Math.round(128 + w * 95)
        const idx = (y * s + x) * 4
        data[idx] = val
        data[idx + 1] = val
        data[idx + 2] = val
        data[idx + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
  })

  const all: Texture[] = [plasterBump, woodBump, stoneTileBump, asphaltBump, grassBump, waterBump]
  return {
    plasterBump,
    woodBump,
    stoneTileBump,
    asphaltBump,
    grassBump,
    waterBump,
    dispose: () => {
      for (const t of all) t.dispose()
    },
  }
}

export interface InteriorTextureSet {
  oakMap: CanvasTexture
  oakBump: CanvasTexture
  wallPlasterBump: CanvasTexture
  marbleMap: CanvasTexture
  ceramicMap: CanvasTexture
  deckMap: CanvasTexture
  rugMap: CanvasTexture
  dispose: () => void
}

/** Daire içi gezinti için meşe parke, mermer, seramik, deck ve dokuma halı PBR dokuları. */
export function createInteriorTextures(): InteriorTextureSet {
  // 1) Sıcak Avrupa meşe lamine parke
  const oakMap = createCanvasTexture(256, 3.2, (ctx, s) => {
    const rand = makeRng(701)
    const rows = 8
    const rowH = s / rows
    for (let r = 0; r < rows; r++) {
      const y = r * rowH
      const offset = ((r * 83) % s)
      const tones = ['#c9a67d', '#c19c71', '#cfa981', '#b99368']
      ctx.fillStyle = tones[r % tones.length]
      ctx.fillRect(0, y, s, rowH)
      // İnce ahşap damarları
      for (let g = 0; g < 10; g++) {
        const gy = y + rand() * rowH
        ctx.fillStyle = `rgba(92, 62, 34, ${0.06 + rand() * 0.08})`
        ctx.fillRect(0, gy, s, 1 + rand())
      }
      // Yatay ve şaşırtmalı dikey parke derzi
      ctx.fillStyle = 'rgba(72, 48, 26, 0.34)'
      ctx.fillRect(0, y, s, 1.5)
      ctx.fillRect(offset, y, 1.5, rowH)
    }
  })
  oakMap.colorSpace = 'srgb'

  const oakBump = createCanvasTexture(256, 3.2, (ctx, s) => {
    fillGrain(ctx, s, 702, 145, 22)
    const rows = 8
    const rowH = s / rows
    ctx.fillStyle = '#3a3a3a'
    for (let r = 0; r < rows; r++) {
      const y = r * rowH
      ctx.fillRect(0, y, s, 2)
      ctx.fillRect((r * 83) % s, y, 2, rowH)
    }
  })

  // 2) Calacatta sıcak mermer karo
  const marbleMap = createCanvasTexture(256, 2.5, (ctx, s) => {
    ctx.fillStyle = '#f2eee7'
    ctx.fillRect(0, 0, s, s)
    const rand = makeRng(801)
    ctx.strokeStyle = 'rgba(176, 166, 152, 0.30)'
    for (let i = 0; i < 14; i++) {
      ctx.lineWidth = 0.8 + rand() * 1.8
      ctx.beginPath()
      const sx = rand() * s
      const sy = rand() * s
      ctx.moveTo(sx, sy)
      ctx.bezierCurveTo(sx + 40, sy + 20, sx + 70, sy - 25, sx + 120, sy + 30)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(155, 148, 138, 0.42)'
    ctx.lineWidth = 1.5
    for (let i = 0; i < s; i += 128) {
      ctx.beginPath()
      ctx.moveTo(0, i)
      ctx.lineTo(s, i)
      ctx.moveTo(i, 0)
      ctx.lineTo(i, s)
      ctx.stroke()
    }
  })
  marbleMap.colorSpace = 'srgb'

  // 3) Banyo mat sıcak grej seramik
  const ceramicMap = createCanvasTexture(256, 2.2, (ctx, s) => {
    fillGrain(ctx, s, 901, 218, 10)
    ctx.fillStyle = 'rgba(198, 192, 182, 0.25)'
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = 'rgba(130, 124, 116, 0.45)'
    ctx.lineWidth = 2
    for (let i = 0; i < s; i += 64) {
      ctx.beginPath()
      ctx.moveTo(0, i)
      ctx.lineTo(s, i)
      ctx.moveTo(i, 0)
      ctx.lineTo(i, s)
      ctx.stroke()
    }
  })
  ceramicMap.colorSpace = 'srgb'

  // 4) Balkon sedir ahşap deck
  const deckMap = createCanvasTexture(256, 3.0, (ctx, s) => {
    const rows = 10
    const rowH = s / rows
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#9c6e46' : '#90643f'
      ctx.fillRect(0, r * rowH, s, rowH - 2)
      ctx.fillStyle = '#47301d'
      ctx.fillRect(0, (r + 1) * rowH - 2, s, 2)
    }
  })
  deckMap.colorSpace = 'srgb'

  // 5) Dokuma bukle krem salon halısı
  const rugMap = createCanvasTexture(128, 6, (ctx, s) => {
    fillGrain(ctx, s, 951, 224, 24)
    ctx.fillStyle = 'rgba(218, 208, 194, 0.35)'
    ctx.fillRect(0, 0, s, s)
  })
  rugMap.colorSpace = 'srgb'

  // 6) İnce Venedik kireç sıva duvar mikro kabartması (limewash)
  const wallPlasterBump = createCanvasTexture(128, 4.0, (ctx, s) => {
    fillGrain(ctx, s, 981, 134, 34)
    const rand = makeRng(982)
    for (let i = 0; i < 18; i++) {
      const rx = rand() * s
      const ry = rand() * s
      const rad = 16 + rand() * 30
      const shade = 115 + Math.floor(rand() * 35)
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.16)`
      ctx.beginPath()
      ctx.arc(rx, ry, rad, 0, Math.PI * 2)
      ctx.fill()
    }
  })

  const all: Texture[] = [oakMap, oakBump, wallPlasterBump, marbleMap, ceramicMap, deckMap, rugMap]
  return {
    oakMap,
    oakBump,
    wallPlasterBump,
    marbleMap,
    ceramicMap,
    deckMap,
    rugMap,
    dispose: () => {
      for (const t of all) t.dispose()
    },
  }
}
