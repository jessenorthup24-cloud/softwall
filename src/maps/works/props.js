// What stands in the works.
import { furnisher, TONE } from '../../house/props.js';
export function furnish({ rooms, stairs, panels }) {
  const { finish, hang } = furnisher({ rooms, stairs, panels });
  for (const r of rooms) if (!r.bare && r.id !== 'walk_n' && r.id !== 'walk_e') hang(r.id, (r.min[0] + r.max[0]) / 2, (r.min[2] + r.max[2]) / 2, 'bulb', 'l_' + r.id, TONE.BULB, 1);
  return finish({ leaf: () => 'door_white', signs: {}, skirt: () => null });
}
