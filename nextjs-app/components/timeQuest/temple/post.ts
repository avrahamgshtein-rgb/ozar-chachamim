/**
 * The finishing of the picture on a strong screen: soft shade where things meet, a restrained glow around what
 * shines, smoothed edges, and the tone mapping at the end. three's own passes, loaded only when this is asked for.
 */
import type * as T from 'three'

type Three = typeof import('three')

export interface Post {
  render(): void
  setSize(width: number, height: number, pixelRatio: number): void
  dispose(): void
}

export async function createPost(THREE: Three, renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, roofed: boolean): Promise<Post> {
  const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
    import('three/examples/jsm/postprocessing/EffectComposer.js'),
    import('three/examples/jsm/postprocessing/RenderPass.js'),
    import('three/examples/jsm/postprocessing/GTAOPass.js'),
    import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
    import('three/examples/jsm/postprocessing/OutputPass.js'),
  ])
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer as unknown as ConstructorParameters<typeof EffectComposer>[0], target as never)
  const base = new RenderPass(scene, camera)
  const shade = new GTAOPass(scene, camera, 1, 1)
  // a small reach: the shade of a foot, a base, a fold, not a grey wash
  shade.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.5, thickness: 1, scale: 1.1, samples: 12 })
  shade.blendIntensity = 0.85
  // flames and smoke are flat pictures that face the eyes: they must cast no contact shade
  const hidden: T.Object3D[] = []
  const inner = shade as unknown as { _overrideVisibility(): void; _restoreVisibility(): void }
  const override = inner._overrideVisibility.bind(shade), restore = inner._restoreVisibility.bind(shade)
  inner._overrideVisibility = () => {
    override()
    scene.traverseVisible(o => { if ((o as T.Sprite).isSprite) hidden.push(o) })
    for (const o of hidden) o.visible = false
  }
  inner._restoreVisibility = () => {
    restore()
    for (const o of hidden) o.visible = true
    hidden.length = 0
  }
  // in the sun white stone is brighter than a flame in a dim hall, so outdoors only what is far brighter glows
  const glow = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.45, roofed ? 1.15 : 2.2)
  const out = new OutputPass()
  for (const pass of [base, shade, glow, out]) composer.addPass(pass)
  return {
    render: () => composer.render(),
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio)
      composer.setSize(width, height)
    },
    dispose() {
      for (const pass of [base, shade, glow, out]) (pass as { dispose?(): void }).dispose?.()
      composer.dispose()
    },
  }
}
