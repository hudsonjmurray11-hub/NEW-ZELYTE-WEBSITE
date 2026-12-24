# ZELYTE 3D

## Start here

Double-click **Zelyte-3D.html** in an extracted folder. Open it in a current WebGL 2 browser such as Chrome or Safari. It contains both flavors and runs offline. Drag to rotate, pinch or use + and − to zoom, and use the slider or scroll wheel to scrub the opening sequence. Select **Open lid** to stay on the exposed tin. Double-click the model to reset its angle and zoom.

## Files to use

| Goal | Files |
| --- | --- |
| Import a single product in a 3D tool | models/zelyte-mint.glb or models/zelyte-cherry.glb |
| Edit the mesh, lights or animation in Blender | Zelyte-mint.blend or Zelyte-cherry.blend |
| Put the interactive preview on a server | index.html, demo.min.js and models/ |
| Embed a transparent model in your own page | zelyte.min.js and models/ |
| Connect opening to normal page scrolling | scroll.html, zelyte.min.js, models/ and both closed PNG posters |
| Adjust camera angles, easing and timing | src/motion.js, src/viewer.js and src/demo.js |
| Change printing, colors or dimensions | maps/ and build.py |

The website files already bundle Three.js. No API keys, analytics or external network services are required. Retain THREE-LICENSE.txt when redistributing. Serve the multi-file examples over HTTP or HTTPS. Only the all-in-one HTML should be opened directly from disk. For a local web server run `python3 -m http.server 8000` from this folder and open http://localhost:8000/scroll.html.

## Add it to a page

Copy zelyte.min.js and the models directory into a public directory called zelyte. Use the following markup where the model should appear. In a theme or CMS replace both model URLs with your asset URLs. The server should allow model/gltf-binary files and allow cross-origin requests if the assets use a different origin.

```html
<canvas id="tin" style="display:block;width:100%;height:70vh;touch-action:pan-y"></canvas>
<script src="/zelyte/zelyte.min.js"></script>
<script>
(async function () {
  const tin = await Zelyte.createTin(document.getElementById('tin'), {
    flavor: 'mint',
    sources: {
      mint: '/zelyte/models/zelyte-mint.glb',
      cherry: '/zelyte/models/zelyte-cherry.glb'
    }
  });
  tin.seek(0.54); // open with the contents visible
  window.productTin = tin;
})();
</script>
```

### Control the model

| Example | Result |
| --- | --- |
| `tin.seek(0)` | Closed hero angle |
| `tin.seek(0.54)` | Lid lifted above the cup |
| `tin.seek(1)` | Isolated pouch close-up |
| `await tin.flavor('cherry')` | Switch to Black Cherry at the same progress |
| `tin.turn(20, -5)` | Rotate by degrees around the screen axes |
| `tin.magnify(1.15)` | Zoom in by 15% |
| `tin.reset()` | Reset drag angle and zoom, keep the current pose |
| `tin.setParts(1, 0.4)` | Set lid and pouch separately, each from 0 to 1 |
| `tin.frame(135)` | Fit 135 mm in the shorter side of the canvas |
| `tin.destroy()` | Release resources when removing the viewer |

For independent part control, first use `tin.seek(.54)` to frame the entire product. Then call `tin.setParts(lid, pouch)` on each update. Open the lid before lifting a pouch. The next seek restores the coordinated animation. To make a custom change, use `tin.parts.lid`, `tin.parts.hero`, `tin.parts.base` or `tin.parts.fill`, then call `tin.render()`. Local offsets inside the imported GLB use meters. A change of 0.01 means 10 mm. For instance, after seeking to the open pose, use `tin.parts.lid.position.x -= 0.015` to move the cap 15 mm farther left. The viewer only renders when something changes. The scene uses a transparent background so your page controls its color.

For a simple scroll effect use the sticky section and progress calculation in scroll.html. To end on the open tin, multiply the scroll fraction by 0.54 before calling seek and adjust the buttons accordingly. The examples support reduced motion. On slower devices try `dpr: 1.25, shadows: false` in createTin.

## Edit the assets

The GLBs are Y-up with the origin at the bottom. Each has a nominal 70 mm diameter and a 25 mm closed height. The outer printed film adds about 0.1 mm across the diameter. Each GLB includes two independent clips named **Open_Lid** and **Lift_Pouch**. They last 1.15 s and 1 s. Play once and hold the final pose, or sample each by normalized time as src/motion.js does. Face_label and Band_tear_strip are children of Lid. Base holds Cup, Band and Bottom_label. Pouches contains 17 regular meshes and one Hero_Pouch. Several instances share mesh data. Make a mesh single-user in Blender to edit only that copy.

The Blender 5.3 scenes have packed textures, studio lighting and a 100-frame animation. The lid starts moving at frame 15, reaches the open pose at 51, and the pouch reaches its lifted pose at 88. Use the camera view to render. These scenes keep the parts in view. The web timeline adds the final zoom and moves the tin outside the shot.

The artwork follows the supplied OEM proof. The front label is enlarged to 62.2 mm for this visualization, compared with the 60 mm print specification. The back label and side band keep their original size. The proof puts DIETARY SUPPLEMENT below the count, while the reference stills place it above the icon. The side artwork is fitted to the circumference and split at the cap. The plastic cross-section, snap geometry, fabric, pouch dimensions and relaxed pouch arrangement are visual approximations. This model is for visualization, not tooling or a packaging sign-off.

Edit layout.json to reposition individual pouches. Each row contains a shape index, an XYZ center in millimeters and a rotation quaternion in XYZW order. The final row is the pouch that lifts out. Run the rebuild and check clearance after repositioning.

Replace the lid, wrap and bottom images in maps/ at their current aspect ratios. The lid varnish map uses green for roughness and blue for metalness. Update the mask and normal map if you move the bolt. Run `python3 build.py` with NumPy installed to regenerate both GLBs. This does not rewrite the existing Blender scenes. To bring the changes into Blender, import the rebuilt GLB or replace the appropriate packed image there.

After editing the models or JavaScript, run `npm install` then `npm run build` with Node 22+ to rebuild both bundles and the offline HTML. Run `node check.mjs` for geometry and forward/reverse timeline checks. The test stubs bitmap decoding and does not render pixels. Keep the editable sources and deploy only the files your chosen integration uses.
