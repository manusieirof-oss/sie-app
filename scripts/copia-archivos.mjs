#!/usr/bin/env node
// COPIA DE LOS ARCHIVOS DE SIE (Storage de Supabase): fotos de pacientes, ilustraciones de
// los ejercicios, documentos… Todo lo que NO va en la copia de la base de datos.
//
// La clave NO se guarda aquí ni en el repositorio: se pasa al lanzarlo, solo en tu Terminal.
// Es la «service_role» (secreta): Supabase → Project Settings → API Keys.
//
//   SIE_SERVICE_KEY='...' node scripts/copia-archivos.mjs
//
// Deja todo en el Escritorio, en copias-sie/archivos-AAAA-MM-DD/<bucket>/<carpetas…>.
// Si una copia anterior de hoy ya tiene un archivo, no lo vuelve a bajar.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const URL_SIE = 'https://zlqoylbdgipbwnpsnsgr.supabase.co'
const CLAVE = process.env.SIE_SERVICE_KEY
if (!CLAVE) {
  console.log('Falta la clave. Lánzalo así (la clave entre comillas simples):\n')
  console.log("  SIE_SERVICE_KEY='...' node scripts/copia-archivos.mjs\n")
  console.log('La sacas de Supabase → Project Settings → API Keys → service_role (secret).')
  process.exit(1)
}
const H = { apikey: CLAVE, Authorization: `Bearer ${CLAVE}` }
const hoy = new Date().toISOString().slice(0, 10)
const DESTINO = process.env.SIE_DESTINO || path.join(os.homedir(), 'Desktop', 'copias-sie', `archivos-${hoy}`)

async function json(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { ...H, 'Content-Type': 'application/json', ...(opts.headers || {}) } })
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`)
  return r.json()
}

// Lista todo lo que hay en una carpeta, entrando en las subcarpetas.
async function listar(bucket, prefijo = '') {
  const out = []
  for (let offset = 0; ; offset += 1000) {
    const items = await json(`${URL_SIE}/storage/v1/object/list/${bucket}`, {
      method: 'POST', body: JSON.stringify({ prefix: prefijo, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
    })
    for (const it of items) {
      const ruta = prefijo ? `${prefijo}/${it.name}` : it.name
      if (it.id === null || it.id === undefined) out.push(...await listar(bucket, ruta))   // carpeta
      else out.push({ ruta, bytes: it.metadata?.size ?? null })
    }
    if (items.length < 1000) break
  }
  return out
}

let total = 0, bajados = 0, saltados = 0, fallos = 0, bytes = 0
const buckets = await json(`${URL_SIE}/storage/v1/bucket`)
console.log(`Buckets: ${buckets.map(b => b.name).join(', ')}`)
for (const b of buckets) {
  const archivos = await listar(b.name)
  console.log(`\n${b.name}: ${archivos.length} archivos`)
  for (const a of archivos) {
    total++
    const local = path.join(DESTINO, b.name, a.ruta)
    if (fs.existsSync(local) && (a.bytes == null || fs.statSync(local).size === a.bytes)) { saltados++; continue }
    try {
      const r = await fetch(`${URL_SIE}/storage/v1/object/${b.name}/${a.ruta.split('/').map(encodeURIComponent).join('/')}`, { headers: H })
      if (!r.ok) throw new Error(`${r.status}`)
      const buf = Buffer.from(await r.arrayBuffer())
      fs.mkdirSync(path.dirname(local), { recursive: true })
      fs.writeFileSync(local, buf)
      bajados++; bytes += buf.length
      if (bajados % 25 === 0) process.stdout.write(`  ${bajados} bajados…\n`)
    } catch (e) {
      fallos++; console.log(`  ✗ ${b.name}/${a.ruta}: ${e.message}`)
    }
  }
}
console.log(`\nHecho. ${total} archivos: ${bajados} bajados (${(bytes / 1048576).toFixed(1)} MB), ${saltados} ya estaban, ${fallos} con error.`)
console.log(`Están en: ${DESTINO}`)
if (fallos) { console.log('Vuelve a lanzarlo: solo intentará los que faltan.'); process.exit(1) }
