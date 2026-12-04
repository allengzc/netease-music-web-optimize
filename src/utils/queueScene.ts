import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { browser } from 'wxt/browser'

export const TRACKS_PER_COLUMN = 12

const COLUMN_PITCH = 5.2
const SLOT_PITCH = .625
const CASE_WIDTH = 5
const CASE_HEIGHT = 3.7
const LANES = 7
const ROWS = TRACKS_PER_COLUMN + 11
const MATERIALS = ['Ivory_Edges', 'Optical_Diffuser', 'Index_Inlay'] as const
const LOCAL_ENGRAVINGS = 19
const DISC_RADIUS = 1.51

export interface QueueSceneTrack {
  id: number
  name: string
  artists: string
  cover: string
}

interface BoxPart {
  name: string
  geometry: THREE.BufferGeometry
  material: THREE.MeshStandardMaterial
}

let model: Promise<BoxPart[]> | undefined
let idleRenderer: THREE.WebGLRenderer | undefined

function loadOpticalCase(): Promise<BoxPart[]> {
  return model ??= new GLTFLoader().loadAsync(browser.runtime.getURL('/rhine/archive-cassette.glb')).then((asset) => {
    const parts: BoxPart[] = []
    asset.scene.updateMatrixWorld(true)
    asset.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial))
        return
      const name = object.name.replace(/[._]?\d+$/, '')
      parts.push({ name, geometry: object.geometry, material: object.material })
    })
    if (![...MATERIALS, 'Case_Engraving_Highlight'].every(name => parts.some(part => part.name === name)))
      throw new Error('Incomplete optical case model')
    return parts
  }).catch((error: unknown) => {
    model = undefined
    throw error
  })
}

function makeFinish(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const brush = canvas.getContext('2d')!
  const finish = brush.createImageData(128, 128)
  let state = 84291
  for (let index = 0; index < finish.data.length; index += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const grain = 128 + (state >>> 27) - 15 + (index % 28 === 0 ? 5 : 0)
    finish.data.set([grain, grain, grain, 255], index)
  }
  brush.putImageData(finish, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(2.5, 2.5)
  return texture
}

function makeDiffuser(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color('#292e2e')
  const square = new THREE.PlaneGeometry(1, 1)
  const panels = [
    { size: [12, 7], position: [0, 7, -3], color: '#dce4ed', gain: 1.32 },
    { size: [3.4, 10], position: [-7, 2, 2], color: '#f6ddb2', gain: 1.81 },
    { size: [8, 1.3], position: [2, 3.5, 7], color: '#d5e0d9', gain: 1.24 },
  ]
  for (const panel of panels) {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(panel.color).multiplyScalar(panel.gain), side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(square, material)
    mesh.scale.set(panel.size[0], panel.size[1], 1)
    mesh.position.fromArray(panel.position)
    mesh.lookAt(0, 0, 0)
    studio.add(mesh)
  }
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(studio, .14, .1, 60, { size: 64 })
  generator.dispose()
  square.dispose()
  studio.children.forEach(child => (child as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material.dispose())
  return target
}

function fillLabel(canvas: HTMLCanvasElement, track: QueueSceneTrack | undefined, number: number): void {
  const ink = canvas.getContext('2d')!
  ink.fillStyle = '#222925'
  ink.fillRect(0, 0, canvas.width, canvas.height)
  ink.strokeStyle = '#a59f82'
  ink.strokeRect(5, 5, canvas.width - 10, canvas.height - 10)
  ink.fillStyle = '#f2eadd'
  ink.font = '600 29px system-ui'
  ink.fillText(track?.name ?? 'SIGNAL ARCHIVE', 17, 42, 349)
  ink.fillStyle = '#b4b7a6'
  ink.font = '20px system-ui'
  ink.fillText(track?.artists ?? '音频档案', 17, 71, 349)
  ink.fillStyle = '#dec697'
  ink.font = '16px monospace'
  ink.fillText(track ? `${String(number).padStart(3, '0')} / ${track.id}` : 'NETEASE SESSION', 17, 99, 233)
  for (let line = 0, place = 253; line < 22; line++, place += (line % 3) + 4)
    ink.fillRect(place, 85, (line % 3) + 1, 15)
}

function lightLeak(material: THREE.MeshStandardMaterial, origin: THREE.Vector3, power: { value: number }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.archiveReader = { value: origin }
    shader.uniforms.archivePower = power
    shader.vertexShader = `varying vec3 archivePoint;\n${shader.vertexShader}`.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 archiveWorld = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        archiveWorld = instanceMatrix * archiveWorld;
      #endif
      archivePoint = (modelMatrix * archiveWorld).xyz;
    `)
    shader.fragmentShader = `varying vec3 archivePoint;
      uniform vec3 archiveReader;
      uniform float archivePower;
      ${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        vec3 readerSpace = (archivePoint - archiveReader) * vec3(0.48, 0.65, 0.77);
        float scatter = exp(-dot(readerSpace, readerSpace));
        totalEmissiveRadiance += vec3(1.0, 0.58, 0.235) * scatter * archivePower;
      `)
  }
}

export async function createQueueScene(host: HTMLElement, inspect = false) {
  const parts = await loadOpticalCase()
  if (!host.isConnected)
    return undefined

  const laneRadius = inspect ? 0 : (LANES - 1) / 2
  const firstSlot = inspect ? 0 : -5
  const lastSlot = inspect ? 6 : ROWS + firstSlot
  const meshCount = (laneRadius * 2 + 1) * (lastSlot - firstSlot)
  if (idleRenderer?.getContext().isContextLost()) {
    idleRenderer.dispose()
    idleRenderer = undefined
  }
  const renderer = idleRenderer ?? new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  idleRenderer = undefined
  const context = renderer.getContext()
  const rendererInfo = context.getExtension('WEBGL_debug_renderer_info')
  const software = rendererInfo ? /SwiftShader|llvmpipe|software/i.test(String(context.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL))) : false
  renderer.setPixelRatio(software ? .72 : Math.min(window.devicePixelRatio || 1, 1.6))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = .98
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = !software
  renderer.transmissionResolutionScale = software ? .5 : inspect ? .8 : .66
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.append(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-8, 8, 5, -5, .1, 68)
  const cameraOffset = inspect ? new THREE.Vector3(-4.5, 2.75, 16.1) : new THREE.Vector3(-14.3, 5.43, 9.05)
  const goal = new THREE.Vector3()
  const look = new THREE.Vector3()
  const tilt = new THREE.Vector2()
  const tiltTarget = new THREE.Vector2()
  const pointer = new THREE.Vector2()
  const ray = new THREE.Raycaster()
  const neutral = new THREE.Color()
  const transform = new THREE.Matrix4()
  const loader = new THREE.ImageLoader().setCrossOrigin('anonymous')
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const finish = makeFinish()
  const environment = makeDiffuser(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = .41

  const ambient = new THREE.HemisphereLight('#d4e0e3', '#504438', .72)
  const key = new THREE.DirectionalLight('#e3e4d8', 1.3)
  key.castShadow = true
  key.shadow.mapSize.setScalar(software ? 512 : 1024)
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: .4, far: 31 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = .036
  key.shadow.bias = -.00015
  key.shadow.radius = 2.3
  const reader = new THREE.PointLight('#ffd08e', 43, 7.8, 2)
  const reflection = new THREE.PointLight('#d5e0e7', 6.1, 7, 2)
  const lampOrigin = new THREE.Vector3()
  const lampPower = { value: .21 }
  scene.add(ambient, key, key.target, reader, reflection)

  const floorGeometry = new THREE.PlaneGeometry(340, 340)
  const floorMaterial = new THREE.MeshStandardMaterial({ color: '#20292b', roughness: .87, metalness: .19 })
  const floor = new THREE.Mesh(floorGeometry, floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -.14
  floor.receiveShadow = true
  scene.add(floor)
  const railGeometry = new THREE.BoxGeometry(.097, .14, 57)
  const railMaterial = new THREE.MeshStandardMaterial({ color: '#485051', roughness: .48, metalness: .4 })
  const rails = new THREE.InstancedMesh(railGeometry, railMaterial, LANES * 2)
  rails.frustumCulled = false
  rails.receiveShadow = true
  if (!inspect)
    scene.add(rails)
  const batches = MATERIALS.map((name, index) => {
    const part = parts.find(entry => entry.name === name)!
    const colors = ['#b6a78a', '#a39c8a', '#917859']
    const material = new THREE.MeshStandardMaterial({ color: colors[index], roughness: index === 0 ? .59 : .76, metalness: index === 0 ? .12 : .02, side: THREE.FrontSide })
    lightLeak(material, lampOrigin, lampPower)
    const mesh = new THREE.InstancedMesh(part.geometry, material, meshCount)
    mesh.frustumCulled = false
    mesh.castShadow = index === 0
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  })
  const engravingMaterial = new THREE.MeshStandardMaterial({ color: '#99947e', roughness: .59, metalness: .25 })
  const engravings = new THREE.InstancedMesh(parts.find(part => part.name === 'Case_Engraving_Highlight')!.geometry, engravingMaterial, LOCAL_ENGRAVINGS)
  engravings.frustumCulled = false
  engravings.receiveShadow = true
  scene.add(engravings)

  const detail = new THREE.Group()
  const detailMaterials: THREE.Material[] = []
  for (const part of parts) {
    if (part.name === 'Printed_Label' || part.name === 'Carbon_Ink')
      continue
    const face = part.name === 'Frosted_Polymer'
    const material = part.material.clone()
    material.side = THREE.FrontSide
    material.envMapIntensity = face ? .56 : .68
    if (material instanceof THREE.MeshPhysicalMaterial) {
      material.transmission = face ? (inspect ? .92 : .86) : 0
      material.roughness = face ? (inspect ? .14 : .24) : .41
      material.ior = 1.435
      material.thickness = face ? .053 : .035
      material.clearcoat = .16
      material.clearcoatRoughness = .29
      material.attenuationColor = new THREE.Color('#efdbbe')
      material.attenuationDistance = 1.5
      if (face) {
        material.roughnessMap = finish
        material.bumpMap = finish
        material.bumpScale = .007
      }
    }
    if (part.name === 'Ivory_Edges')
      material.color.set('#c1b396')
    if (part.name === 'Optical_Diffuser')
      material.color.set('#aaa18b')
    if (!face)
      lightLeak(material, lampOrigin, lampPower)
    const mesh = new THREE.Mesh(part.geometry, material)
    mesh.castShadow = part.name === 'Ivory_Edges'
    mesh.receiveShadow = !face
    detail.add(mesh)
    detailMaterials.push(material)
  }

  const discGeometry = new THREE.RingGeometry(.105, DISC_RADIUS, 96)
  const glazing = new THREE.MeshStandardMaterial({ color: '#f7f0e2', roughness: .66, metalness: .03, emissive: '#e0d4c0', emissiveIntensity: inspect ? .55 : .32 })
  const disc = new THREE.Mesh(discGeometry, glazing)
  disc.position.set(.26, 1.9, .169)
  disc.visible = false
  detail.add(disc)
  const rimGeometry = new THREE.RingGeometry(DISC_RADIUS, DISC_RADIUS + .061, 96)
  const hubGeometry = new THREE.RingGeometry(.105, .21, 48)
  const hubMaterial = new THREE.MeshStandardMaterial({ color: '#bcbaa5', roughness: .39, metalness: .49 })
  const rim = new THREE.Mesh(rimGeometry, hubMaterial)
  const hub = new THREE.Mesh(hubGeometry, hubMaterial)
  rim.position.copy(disc.position)
  hub.position.copy(disc.position)
  hub.position.z += .004
  rim.visible = hub.visible = false
  detail.add(rim, hub)
  const labelCanvas = document.createElement('canvas')
  labelCanvas.width = 384
  labelCanvas.height = 116
  const labelTexture = new THREE.CanvasTexture(labelCanvas)
  labelTexture.colorSpace = THREE.SRGBColorSpace
  const labelGeometry = new THREE.PlaneGeometry(1.12, .34)
  const labelMaterial = new THREE.MeshBasicMaterial({ map: labelTexture, toneMapped: false })
  const label = new THREE.Mesh(labelGeometry, labelMaterial)
  label.position.set(-1.35, 3.023, .242)
  detail.add(label)
  scene.add(detail)

  const pickGeometry = new THREE.BoxGeometry(CASE_WIDTH, CASE_HEIGHT, .38).translate(0, CASE_HEIGHT / 2, .024)
  const pickMaterial = new THREE.MeshBasicMaterial({ visible: false })
  const hitboxes = new THREE.InstancedMesh(pickGeometry, pickMaterial, meshCount)
  hitboxes.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const fog = new THREE.Fog('#1b2428', 15.3, 28.3)
  scene.fog = fog
  const lifts = new Map<number, number>()
  const slotIds = new Array<number>(meshCount).fill(-1)
  let artwork: THREE.Texture | undefined
  let source = ''
  let selected = 0
  let hovered = -1
  let column = 0
  let row = 0
  let count = 0
  let first = true
  let stopped = false
  let frame = 0
  let previousFrame = 0
  let animatingUntil = 0
  let shadowAt = 0
  let pulseAt = -1000

  function invalidate(): void {
    if (!frame && !stopped)
      frame = requestAnimationFrame(render)
  }

  function render(time: number): void {
    frame = 0
    const elapsed = previousFrame ? Math.min(.25, (time - previousFrame) / 1000) : .029
    const instant = reducedMotion.matches || first || time >= animatingUntil
    const ease = instant ? 1 : 1 - Math.exp(-12 * elapsed)
    previousFrame = time
    first = false
    look.lerp(goal, instant ? 1 : 1 - Math.exp(-8.2 * elapsed))
    tilt.lerp(tiltTarget, ease)
    camera.position.copy(look).add(cameraOffset)
    if (inspect) {
      camera.position.x += tilt.x * 6
      camera.position.y += tilt.y * 5
    }
    camera.lookAt(look)
    key.position.set(look.x - 6.2, 10.5, look.z + 4.1)
    key.target.position.set(look.x, .4, look.z)
    lampOrigin.set(look.x - 1.45, inspect ? 3.02 : 2.7, look.z + .76)
    reader.position.copy(lampOrigin)
    reader.position.x -= .73
    reflection.position.set(look.x + 1.9, 5.4, look.z + 2.1)
    const age = (time - pulseAt) / 1000
    const rippleActive = !inspect && !reducedMotion.matches && age < .62
    let moving = look.distanceToSquared(goal) > .000025 || tilt.distanceToSquared(tiltTarget) > .00002 || rippleActive
    let index = 0
    let etched = 0
    for (let lane = column - laneRadius; lane <= column + laneRadius; lane++) {
      if (!inspect) {
        const railIndex = (lane - column + laneRadius) * 2
        rails.setMatrixAt(railIndex, transform.makeTranslation(lane * COLUMN_PITCH - CASE_WIDTH / 2 + .065, -.049, look.z))
        rails.setMatrixAt(railIndex + 1, transform.makeTranslation(lane * COLUMN_PITCH + CASE_WIDTH / 2 - .065, -.049, look.z))
      }
      for (let position = firstSlot; position < lastSlot; position++, index++) {
        const id = lane * TRACKS_PER_COLUMN + position
        const real = lane >= 0 && position >= 0 && position < TRACKS_PER_COLUMN && id < count && (!inspect || position === 0)
        const delta = position - row
        const active = real && id === selected
        const lift = active ? (inspect ? 1.68 : 1.16) : real && id === hovered ? .18 : 0
        const previous = real ? lifts.get(id) ?? 0 : 0
        const next = THREE.MathUtils.lerp(previous, lift, ease)
        if (real && next > .003)
          lifts.set(id, next)
        else if (real)
          lifts.delete(id)
        moving ||= Math.abs(next - lift) > .004
        const groove = lane === column ? -.36 * Math.exp(-((delta - 1.2) ** 2) / 4.8) : 0
        const uneven = .13 * Math.sin(position * .79 + lane * 2.2) + .043 * Math.sin(position * 2.02 + lane * 4.67)
        const wave = Math.hypot(delta, (lane - column) * 4) - age * 11
        const ripple = rippleActive && !active ? .14 * Math.exp(-age * 5 - wave ** 2 / 5) * Math.cos(wave * 1.45) : 0
        const x = lane * COLUMN_PITCH
        const y = inspect ? (active ? next : -2.07 - position * .16) : next + groove + uneven + ripple
        const z = position * SLOT_PITCH + (active ? .052 * next : inspect ? .32 : 0)
        slotIds[index] = real ? id : -1
        hitboxes.setMatrixAt(index, transform.makeTranslation(x, y, z))
        const distance = ((lane - column) * 1.21) ** 2 + (delta * .26) ** 2
        const illumination = .17 + .39 * Math.exp(-distance)
        neutral.setRGB(illumination, illumination * 1.02, illumination * 1.055)
        if (active) {
          detail.position.set(x, y, z)
          detail.rotation.x = -.027 * next
          transform.makeTranslation(x, -35, z)
        }
        else if (etched < LOCAL_ENGRAVINGS && Math.abs(lane - column) <= 1 && Math.abs(delta) <= (lane === column ? 6 : 2)) {
          engravings.setMatrixAt(etched, transform)
          engravings.setColorAt(etched++, neutral)
        }
        for (const instance of batches) {
          instance.setMatrixAt(index, transform)
          instance.setColorAt(index, neutral)
        }
      }
    }
    engravings.count = etched
    engravings.instanceMatrix.needsUpdate = true
    if (engravings.instanceColor)
      engravings.instanceColor.needsUpdate = true
    for (const instance of batches) {
      instance.instanceMatrix.needsUpdate = true
      if (instance.instanceColor)
        instance.instanceColor.needsUpdate = true
    }
    rails.instanceMatrix.needsUpdate = true
    if (software && (!moving || time - shadowAt > 110)) {
      renderer.shadowMap.needsUpdate = true
      shadowAt = time
    }
    renderer.render(scene, camera)
    if (moving)
      invalidate()
    else
      previousFrame = 0
  }

  function size(): void {
    const width = Math.max(1, host.clientWidth)
    const height = Math.max(1, host.clientHeight)
    const span = inspect ? Math.max(4.88, 5.55 * height / width) : Math.max(7.24, 11.5 * height / width)
    const wide = span * width / height
    const shift = inspect ? 0 : wide * .212
    camera.left = -wide / 2 + shift
    camera.right = wide / 2 + shift
    camera.top = span * (inspect ? .5 : .59)
    camera.bottom = camera.top - span
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
    invalidate()
  }

  function setCover(cover: string): void {
    if (cover === source)
      return
    artwork?.dispose()
    artwork = undefined
    source = cover
    glazing.map = glazing.emissiveMap = null
    glazing.needsUpdate = true
    disc.visible = rim.visible = hub.visible = false
    if (!cover)
      return
    let url: URL
    try {
      url = new URL(cover)
      if (url.protocol !== 'https:')
        return
      if (url.hostname.endsWith('.music.126.net'))
        url.searchParams.set('param', '400y400')
    }
    catch { return }
    loader.load(url.href, (image) => {
      if (stopped || source !== cover || !image.naturalWidth || !image.naturalHeight)
        return
      const sheet = document.createElement('canvas')
      sheet.width = sheet.height = 384
      const crop = Math.min(image.naturalWidth, image.naturalHeight)
      sheet.getContext('2d')?.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2, crop, crop, 0, 0, sheet.width, sheet.height)
      const texture = new THREE.CanvasTexture(sheet)
      artwork?.dispose()
      artwork = texture
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
      glazing.map = glazing.emissiveMap = texture
      glazing.needsUpdate = true
      disc.visible = rim.visible = hub.visible = true
      invalidate()
    }, undefined, () => {})
  }

  function update(tracks: QueueSceneTrack[], position: number, dark: boolean): void {
    if (!first && selected !== position)
      pulseAt = performance.now()
    selected = position
    hovered = -1
    count = tracks.length
    column = Math.floor(selected / TRACKS_PER_COLUMN)
    row = selected % TRACKS_PER_COLUMN
    if (inspect)
      goal.set(0, 3.43, .06)
    else
      goal.set(column * COLUMN_PITCH - .15, 3.04, row * SLOT_PITCH + .05)
    detail.visible = Boolean(tracks[selected])
    for (const id of lifts.keys()) {
      if (Math.abs(Math.floor(id / TRACKS_PER_COLUMN) - column) > laneRadius || id >= count)
        lifts.delete(id)
    }
    floorMaterial.color.set(dark ? '#202c30' : '#d5ccbd')
    railMaterial.color.set(dark ? '#42474a' : '#a49885')
    fog.color.set(dark ? '#182429' : '#e5ded3')
    ambient.intensity = dark ? .86 : 2.28
    key.intensity = dark ? .92 : 1.42
    reader.intensity = dark ? (inspect ? 23 : 50) : 12
    lampPower.value = dark ? (inspect ? .105 : .265) : .095
    scene.environmentIntensity = dark ? .38 : .58
    fillLabel(labelCanvas, tracks[selected], selected + 1)
    labelTexture.needsUpdate = true
    setCover(tracks[selected]?.cover ?? '')
    animatingUntil = performance.now() + (software ? 240 : 500)
    invalidate()
  }

  function pick(clientX: number, clientY: number): number {
    const bounds = renderer.domElement.getBoundingClientRect()
    if (inspect || !count || !bounds.width || !bounds.height)
      return -1
    pointer.set((clientX - bounds.left) / bounds.width * 2 - 1, -(clientY - bounds.top) / bounds.height * 2 + 1)
    ray.setFromCamera(pointer, camera)
    const match = ray.intersectObject(hitboxes, false)[0]?.instanceId
    return match === undefined ? -1 : slotIds[match]
  }

  function hover(position: number): void {
    if (hovered !== position) {
      hovered = position
      animatingUntil = Math.max(animatingUntil, performance.now() + (software ? 85 : 220))
      invalidate()
    }
  }

  function turn(horizontal: number, vertical: number): void {
    if (!inspect || reducedMotion.matches)
      return
    tiltTarget.set(THREE.MathUtils.clamp(horizontal, -.85, .85), THREE.MathUtils.clamp(vertical, -.62, .62))
    animatingUntil = performance.now() + 460
    invalidate()
  }

  const observer = new ResizeObserver(size)
  observer.observe(host)
  size()
  return {
    update, pick, hover, turn,
    destroy() {
      stopped = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      artwork?.dispose()
      for (const instance of batches) {
        instance.material.dispose()
        instance.dispose()
      }
      for (const resource of [finish, environment, floorGeometry, floorMaterial, railGeometry, railMaterial, rails, engravings, engravingMaterial, labelGeometry, labelMaterial, labelTexture, discGeometry, glazing, rimGeometry, hubGeometry, hubMaterial, pickGeometry, pickMaterial, hitboxes, ...detailMaterials])
        resource.dispose()
      key.dispose()
      reader.dispose()
      reflection.dispose()
      renderer.domElement.remove()
      if (!renderer.getContext().isContextLost() && !idleRenderer) {
        renderer.renderLists.dispose()
        idleRenderer = renderer
      }
      else {
        renderer.dispose()
      }
    },
  }
}
