// Entry for assets/3d/zelyte-3d.js. main.js (1d) injects it as a module and
// waits for `zelyte:3d`. The product page then calls ZELYTE_3D.mount(stage,
// opts), its gallery (13f); the homepage ZELYTE_3D.float(tins, opts) (6e).
import {mount} from './stage.js';
import {float} from './float.js';

window.ZELYTE_3D = {mount, float};
document.dispatchEvent(new CustomEvent('zelyte:3d'));
