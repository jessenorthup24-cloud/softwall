// What people call the places of the Calloway Works, and what the chief says about it. A sentence nobody has recorded stays silent: tools/voice/lines.mjs
import { num, Num } from '../../brief/num.js';
void num;
void Num;
export const words = {
  WHERE: ['at the front gate', 'on the rail siding', 'in the scrap yard, to the west', 'in the car park'],
  DOOR: {},
  MARK: {},
  STAIR: { main: 'main stairs', lower: 'lower stairs', crane: 'crane stairs', coal: 'coal steps', drain: 'tunnel steps', escape: 'fire escape' },
  ON: /stairs|steps|escape|siding|landing|gantry|dock/i,
  outside: p => (p.z > 11 ? 'front yard' : p.z < -11 ? 'rail siding' : p.x < -16 ? 'scrap yard' : 'car park'),
  WAY: ['the front gate', 'the rail siding', 'the scrap yard', 'the car park'],
  LEVEL: { '-1': 'Cellar', 0: 'Ground', 1: 'Upstairs' },
  it: 'works',
  inside: 'They are in the building!',
  FROM: [[], [], [], []],
  GOAL: { attack: {}, defend: {} },
  COUNT: { attack: [], defend: [] },
  WAYS: { attack: {}, defend: {} },
  LIGHT: { attack: [], defend: [] },
};
