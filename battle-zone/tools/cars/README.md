# The five vehicles

`public/models/cars.bin` holds light copies (about 20,000 to 30,000 triangles with the wheels, and a far copy of about 4,000) for phones; `car_<kind>.webp` holds the detail that the light copies lost: surface directions and daylight.

- jeep, pickup, motorbike and amphibious truck: our own models, `samples/vehicles/models/*.glb` (made by the scripts beside them).
- sports car: "Car Concept" by Eric Chadwick (after a public-domain model by Unity Fan), Khronos glTF Sample Assets, licensed CC BY 4.0. Changed: thinned out, mirrored, repainted, logos removed. The credit has to stay in the game (settings).

For each kind: `python bake.py <samples/vehicles/models> <CarConcept.gltf> <work folder> <kind>`, then `python bake.py join <work folder> <public/models>`. The first needs Python with the `bpy` module and
https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept.

Engine sounds (`public/audio/engine_*.mp3`), cut to seamless loops from CC0 recordings on freesound.org: 181161 (motorbike), 457560 (sports car), 450222 (diesel).
