/** The registry of the Temple's windows, in map order. */
import type { TempleScene, TempleSceneId } from '../types'
import { ALTAR } from './altar'
import { CHASHAIM } from './chashaim'
import { DEVIR } from './devir'
import { GAZIT } from './gazit'
import { GOLAH } from './golah'
import { HEICHAL } from './heichal'
import { MOKED } from './moked'
import { NAZIR } from './nazir'
import { OIL } from './oil'
import { WOOD } from './wood'

export const TEMPLE_SCENES: TempleScene[] = [HEICHAL, DEVIR, ALTAR, GAZIT, GOLAH, MOKED, WOOD, NAZIR, OIL, CHASHAIM]

export const templeScene = (id: TempleSceneId): TempleScene | undefined => TEMPLE_SCENES.find(s => s.id === id)
