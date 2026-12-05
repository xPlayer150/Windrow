import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { WindrowLogo } from '../components/dashboard/WindrowMark'

/**
 * Opening scene, shown once before sign-in: a plow drives down a snow-covered street at night,
 * clears the lane and leaves a windrow of snow along the curb, then the logo comes up.
 *
 * The truck is Kenney's Car Kit "garbage truck" (CC0 1.0, https://kenney.nl/assets/car-kit). The blade,
 * beacon and lights are simple attachments; the vehicle itself is not modelled here.
 * Any failure (no WebGL, model missing) ends the intro at once so sign-in is never blocked.
 */

const MODEL_URL = '/models/kenney-garbage-truck.glb'
const DURATION = 6.2 // seconds
const LOGO_AT = 3.4
const FADE_OUT = 0.7
const START_X = -18
const END_X = 9
const ROAD_HALF = 2.2
const NAVY = 0x0a1628

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

export default function SnowplowIntro({ onDone }: { onDone: () => void }) {
  const mount = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'loading' | 'playing' | 'logo' | 'leaving'>('loading')
  const done = useRef(false)
  const finish = useRef(onDone)
  useEffect(() => {
    finish.current = onDone
  }, [onDone])

  useEffect(() => {
    const host = mount.current
    if (!host) return
    const end = () => {
      if (done.current) return
      done.current = true
      finish.current()
    }

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    } catch {
      end()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(host.clientWidth, host.clientHeight)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(NAVY)
    scene.fog = new THREE.Fog(NAVY, 12, 40)

    const camera = new THREE.PerspectiveCamera(38, host.clientWidth / host.clientHeight, 0.1, 120)

    // Light: cold moonlight and sky, warm headlights, an amber beacon.
    scene.add(new THREE.HemisphereLight(0xa9c2e0, 0x0a1628, 0.9))
    const moon = new THREE.DirectionalLight(0xc9dbf2, 1.1)
    moon.position.set(-6, 14, 9)
    moon.castShadow = true
    moon.shadow.mapSize.set(1024, 1024)
    Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 40 })
    scene.add(moon)

    // Ground: snow everywhere, an asphalt street under a snow layer the plow removes.
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe9eff6, roughness: 0.95 })
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), snowMat)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)

    const road = new THREE.Mesh(new THREE.PlaneGeometry(220, ROAD_HALF * 2), new THREE.MeshStandardMaterial({ color: 0x2a323d, roughness: 0.85 }))
    road.rotation.x = -Math.PI / 2
    road.position.y = 0.01
    road.receiveShadow = true
    scene.add(road)

    const lineMat = new THREE.MeshStandardMaterial({ color: 0xd9a92b, roughness: 0.6 })
    for (let x = -60; x < 60; x += 3) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.01, 0.12), lineMat)
      dash.position.set(x, 0.016, 0)
      scene.add(dash)
    }

    // Uncleared snow ahead of the blade; stretched each frame so it starts at the blade.
    const coverEnd = 70
    const cover = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, ROAD_HALF * 2 + 0.05), snowMat)
    cover.receiveShadow = true
    scene.add(cover)

    // The windrow: snow the blade rolls off to the curb side, growing behind the plow.
    const ridgeGeo = new THREE.CylinderGeometry(0.36, 0.36, 1, 16, 1)
    ridgeGeo.rotateZ(Math.PI / 2)
    ridgeGeo.translate(0.5, 0, 0)
    const ridge = new THREE.Mesh(ridgeGeo, snowMat)
    ridge.scale.set(0.001, 0.42, 1)
    ridge.position.set(START_X - 40, 0.06, ROAD_HALF - 0.05)
    ridge.castShadow = true
    ridge.receiveShadow = true
    scene.add(ridge)
    const ridgeStart = START_X - 40

    // Falling snow around the camera.
    const flakes = 2200
    const flakePos = new Float32Array(flakes * 3)
    const flakeVel = new Float32Array(flakes)
    for (let i = 0; i < flakes; i++) {
      flakePos[i * 3] = (Math.random() - 0.5) * 50
      flakePos[i * 3 + 1] = Math.random() * 14
      flakePos[i * 3 + 2] = (Math.random() - 0.5) * 30
      flakeVel[i] = 0.6 + Math.random() * 0.9
    }
    const dot = document.createElement('canvas')
    dot.width = dot.height = 32
    const g = dot.getContext('2d')
    if (g) {
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16)
      grad.addColorStop(0, 'rgba(255,255,255,1)')
      grad.addColorStop(0.5, 'rgba(255,255,255,0.7)')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grad
      g.fillRect(0, 0, 32, 32)
    }
    const flakeTex = new THREE.CanvasTexture(dot)
    const flakeGeo = new THREE.BufferGeometry()
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3))
    const snow = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: flakeTex, transparent: true, opacity: 0.9, depthWrite: false }))
    scene.add(snow)

    // Spray thrown off the end of the blade.
    const sprayCount = 420
    const sprayPos = new Float32Array(sprayCount * 3)
    const sprayVel = new Float32Array(sprayCount * 3)
    const sprayAge = new Float32Array(sprayCount).fill(99)
    const sprayGeo = new THREE.BufferGeometry()
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3))
    const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: 0xf4f8fc, size: 0.17, map: flakeTex, transparent: true, opacity: 0.95, depthWrite: false }))
    scene.add(spray)
    let sprayNext = 0

    // The plow: the CC0 truck plus a blade, beacon and headlights.
    const plow = new THREE.Group()
    scene.add(plow)
    const wheels: THREE.Object3D[] = []
    let beaconLight: THREE.PointLight | null = null
    let beaconMat: THREE.MeshStandardMaterial | null = null
    let bladeTipLocal = new THREE.Vector3()

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    let raf = 0
    let disposed = false

    loader.load(
      MODEL_URL,
      (gltf) => {
        if (disposed) return
        const truck = gltf.scene
        truck.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true
            o.receiveShadow = true
          }
          if (o.name.startsWith('wheel')) wheels.push(o)
        })
        // Kenney vehicles face +Z; turn to drive along +X and scale to about 4.6 m long.
        const box = new THREE.Box3().setFromObject(truck)
        const size = box.getSize(new THREE.Vector3())
        const scale = 4.6 / Math.max(size.x, size.z)
        truck.scale.setScalar(scale)
        truck.rotation.y = Math.PI / 2
        const fitted = new THREE.Box3().setFromObject(truck)
        truck.position.y -= fitted.min.y
        truck.position.x -= (fitted.max.x + fitted.min.x) / 2
        truck.position.z -= (fitted.max.z + fitted.min.z) / 2
        plow.add(truck)
        const body = new THREE.Box3().setFromObject(truck)
        const front = body.max.x
        const roof = body.max.y
        const width = body.max.z - body.min.z

        // Curved blade, angled so the snow rolls off toward the curb (+Z).
        const blade = new THREE.Mesh(
          new THREE.CylinderGeometry(1.7, 1.7, 0.62, 28, 1, true, Math.PI / 2 - 0.62, 1.24),
          new THREE.MeshStandardMaterial({ color: 0xf08a1c, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }),
        )
        blade.castShadow = true
        const bladeArm = new THREE.Group()
        blade.position.set(-1.45, 0.34, 0)
        bladeArm.add(blade)
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, width * 1.45), new THREE.MeshStandardMaterial({ color: 0x1b2430, metalness: 0.6, roughness: 0.4 }))
        edge.position.set(0.27, 0.04, 0)
        bladeArm.add(edge)
        bladeArm.position.set(front + 0.15, 0, 0)
        bladeArm.rotation.y = -0.38
        plow.add(bladeArm)
        const mount = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.6), new THREE.MeshStandardMaterial({ color: 0x1b2430, metalness: 0.5, roughness: 0.5 }))
        mount.position.set(front - 0.05, 0.42, 0)
        plow.add(mount)
        bladeTipLocal = new THREE.Vector3(front + 0.2, 0.3, width * 0.8)

        // Amber beacon on the cab roof.
        beaconMat = new THREE.MeshStandardMaterial({ color: 0xffa31a, emissive: 0xff8a00, emissiveIntensity: 2 })
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 12), beaconMat)
        const cabX = body.min.x + (body.max.x - body.min.x) * 0.78
        beacon.position.set(cabX, roof + 0.07, 0)
        plow.add(beacon)
        beaconLight = new THREE.PointLight(0xff9a1f, 6, 9, 2)
        beaconLight.position.set(cabX, roof + 0.3, 0)
        plow.add(beaconLight)

        // Headlights.
        for (const side of [-1, 1]) {
          const head = new THREE.SpotLight(0xfff2d6, 28, 22, 0.42, 0.55, 1.4)
          head.position.set(front - 0.1, 0.75, side * width * 0.32)
          head.target.position.set(front + 8, 0, side * 0.6)
          plow.add(head, head.target)
        }

        setPhase('playing')
        start = performance.now()
        raf = requestAnimationFrame(frame)
      },
      undefined,
      () => end(),
    )

    let start = 0
    let last = 0
    const tmp = new THREE.Vector3()
    const frame = (now: number) => {
      if (disposed) return
      const t = (now - start) / 1000
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
      last = now

      // Drive: ease in from a crawl, hold speed, ease out past the camera.
      const p = smooth(clamp01(t / DURATION))
      const x = START_X + (END_X - START_X) * p
      const prevX = plow.position.x
      plow.position.set(x, 0, -0.35)
      const speed = (x - prevX) / Math.max(dt, 1e-3)
      for (const w of wheels) w.rotation.x += (speed * dt) / 0.42

      // Cleared road behind the blade, windrow along the curb.
      const bladeX = x + 2.45
      cover.scale.x = Math.max(0.001, coverEnd - bladeX)
      cover.position.set((coverEnd + bladeX) / 2, 0.035, 0)
      ridge.scale.x = Math.max(0.001, bladeX - 0.2 - ridgeStart)

      // Beacon pulse.
      const pulse = 0.5 + 0.5 * Math.sin(t * 9)
      if (beaconLight) beaconLight.intensity = 2 + pulse * 8
      if (beaconMat) beaconMat.emissiveIntensity = 0.8 + pulse * 2.4

      // Spray off the blade end while moving.
      if (speed > 0.5) {
        for (let k = 0; k < 9; k++) {
          const i = sprayNext
          sprayNext = (sprayNext + 1) % sprayCount
          tmp.copy(bladeTipLocal).add(plow.position)
          sprayPos[i * 3] = tmp.x + (Math.random() - 0.5) * 0.4
          sprayPos[i * 3 + 1] = tmp.y
          sprayPos[i * 3 + 2] = tmp.z
          sprayVel[i * 3] = speed * 0.35 + (Math.random() - 0.5)
          sprayVel[i * 3 + 1] = 1.6 + Math.random() * 1.8
          sprayVel[i * 3 + 2] = 1.4 + Math.random() * 1.6
          sprayAge[i] = 0
        }
      }
      for (let i = 0; i < sprayCount; i++) {
        if (sprayAge[i] > 2) {
          sprayPos[i * 3 + 1] = -5
          continue
        }
        sprayAge[i] += dt
        sprayVel[i * 3 + 1] -= 9.8 * dt
        sprayPos[i * 3] += sprayVel[i * 3] * dt
        sprayPos[i * 3 + 1] = Math.max(0.05, sprayPos[i * 3 + 1] + sprayVel[i * 3 + 1] * dt)
        sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt
      }
      sprayGeo.attributes.position.needsUpdate = true

      // Snowfall drifts with a light wind and wraps around the camera.
      for (let i = 0; i < flakes; i++) {
        flakePos[i * 3 + 1] -= flakeVel[i] * dt
        flakePos[i * 3] += 0.5 * dt
        if (flakePos[i * 3 + 1] < 0) {
          flakePos[i * 3 + 1] = 14
          flakePos[i * 3] = camera.position.x + (Math.random() - 0.5) * 50
        }
      }
      flakeGeo.attributes.position.needsUpdate = true

      // Camera: low at the roadside, holding ahead of the plow, then letting it pass.
      const c = smooth(clamp01(t / DURATION))
      // Narrow (portrait) screens pull the camera back so the whole truck stays in frame.
      const k = Math.min(2.6, Math.max(1, 1.5 / camera.aspect))
      const look = tmp.set(x + 1.2 - 1.2 * c, 0.9, 0.3)
      camera.position.set(look.x + (7.3 - 5.8 * c) * k, 1.5 + 0.9 * c + (k - 1) * 0.9, look.z + (6.9 + 1.6 * c) * k)
      camera.lookAt(look)
      moon.position.set(x - 6, 14, 9)
      moon.target.position.set(x, 0, 0)
      moon.target.updateMatrixWorld()

      renderer.render(scene, camera)

      if (t > LOGO_AT) setPhase((ph) => (ph === 'playing' ? 'logo' : ph))
      if (t > DURATION) setPhase((ph) => (ph === 'leaving' ? ph : 'leaving'))
      if (t > DURATION + FADE_OUT) {
        end()
        return
      }
      raf = requestAnimationFrame(frame)
    }

    const onResize = () => {
      renderer.setSize(host.clientWidth, host.clientHeight)
      camera.aspect = host.clientWidth / host.clientHeight
      camera.updateProjectionMatrix()
    }
    window.addEventListener('resize', onResize)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && end()
    window.addEventListener('keydown', onKey)
    // Never hold sign-in hostage to a slow model download.
    const watchdog = window.setTimeout(() => !start && end(), 6000)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      window.clearTimeout(watchdog)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKey)
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose()
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  const skip = () => {
    if (done.current) return
    done.current = true
    finish.current()
  }

  return (
    <div className="fixed inset-0 z-[2000] bg-navy-deep" role="region" aria-label="Windrow opening animation">
      <div ref={mount} className="absolute inset-0" />
      <div
        className={`pointer-events-none absolute inset-x-0 top-[14%] flex flex-col items-center gap-4 px-6 text-center transition-all duration-1000 ease-out ${
          phase === 'logo' || phase === 'leaving' ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
      >
        <WindrowLogo className="h-9 w-auto drop-shadow-[0_2px_12px_rgba(10,22,40,0.6)] sm:h-12" />
        <p className="text-base text-white/85 drop-shadow-[0_1px_8px_rgba(10,22,40,0.8)] sm:text-lg">Every street cleared in the right order.</p>
      </div>
      <div className={`pointer-events-none absolute inset-0 bg-navy-deep transition-opacity duration-700 ${phase === 'leaving' || phase === 'loading' ? 'opacity-100' : 'opacity-0'}`} />
      <button
        type="button"
        onClick={skip}
        className="absolute bottom-5 right-5 rounded-md border border-white/25 bg-white/10 px-3.5 py-2 text-sm font-medium text-white backdrop-blur hover:bg-white/20"
      >
        Skip intro
      </button>
      <p className="absolute bottom-5 left-5 text-[11px] text-white/45">Truck model: Kenney Car Kit (CC0)</p>
    </div>
  )
}
