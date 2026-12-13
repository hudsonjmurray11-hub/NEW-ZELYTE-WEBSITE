// Entry for assets/3d/zelyte-3d.js. main.js (13f) injects it as a module
// and waits for `zelyte:3d`; it then calls ZELYTE_3D.mount(stage, opts).
import {mount} from './stage.js';

window.ZELYTE_3D = {mount};
document.dispatchEvent(new CustomEvent('zelyte:3d'));
