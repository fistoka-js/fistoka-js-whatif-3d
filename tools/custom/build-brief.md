# Common brief: custom scene Short in the house style

The owner saw shows/pupils-custom/out/pupils-custom-final.mp4 and called its quality "impeccable". Match or beat it. Look at its frames first: shows/pupils-custom/out/review/sheet1.jpg and sheet2.jpg. What made it work, and what you must repeat:
- One real, richly detailed subject fills the phone screen from the first frame. Never small objects on an empty background.
- The camera goes INTO the subject to show the cause, in one connected world: outside, inside, the mechanism, back outside.
- Each spoken sentence causes a visible change at the moment it is said, and the picture never contradicts the words.
- Something new to look at every 2 to 3 seconds: a cut, a new object, or a clear change or action. A camera that only drifts does not count. A long sentence needs more than one change, each on the word that names it. This holds for the ending too, after the last word.
- Strong variety between shots (wide, macro, cutaway, x-ray, comparison) while the subject stays the same and its colours keep their meaning.
- Few, short, large labels. Light, shadow, depth and texture that look rich, not like plain grey shapes.
- The last frame matches the first, so a replay loops.

Rules
- Repo: E:\Youtube Project\whatif-3d . Work ONLY in your show folder. script.txt, voice.mp3, words.json, timing.txt and SOURCES.md are fixed. Do not change shows/_scene-starter/, another show or anything else: other helpers are building other shows right now. If the starter has a fault, work around it in your scene and report it.
- No downloads, paid calls, uploads or commits. Never read keys or tokens. Everything is made in code (three.js 0.160 and its add-ons in node_modules).
- Look in shows/_parts/README.md first: ready-made pieces (eye, chameleon, volcano, lava, bubbles, cloud, hailstone, light ray, DNA, sea, arm) to copy into your scene folder.
- Start with shows/_scene-starter/README.md, and run everything through shows/_scene-starter/render.mjs. Your code is shows/<slug>/scene/scene.js. You may read parts of shows/pupils-custom/scene/scene.js, shows/hail-custom/scene/scene.js and shows/chameleon-custom/scene/scene.js for techniques (skin, light, liquid, crystals); do not read them whole.
- Take every time from the words: at('word'), end('word'), atPhrase('...'), END. No typed-in seconds for anything tied to speech, so the scene survives a new voice recording. A change starts ON the word that names it, not before and not after.
- The renderer waits up to 8 minutes in all for its turn at Chrome (one at a time in the project) and for 2 GB of free memory, then stops (exit 4 for no turn, exit 3 for memory), so give its commands the longest time limit you can. Several helpers share this computer: retry once after exit 3 or 4, never lower the limit, never close anyone's programs. One Chrome of yours at a time.
- Video length = END + 2.5 s.
- Only facts and numbers from script.txt may appear on screen. Physics and sizes must be honest, but never put a disclaimer on screen: no "not to scale", "greatly enlarged", "simplified" or similar labels (owner, 22 Dec). Nothing gory or creepy.
- Real things must be built the way they really are. Before you model a body, organ, machine or building, check its true shape in SOURCES.md or by a web search, and note the source in a comment. Joints bend the right way (a lizard's elbow points to the tail, its knee to the head), left and right are right, parts connect where they really connect, and counts are true.
- Keep subject and labels out of the caption band (centre y about 1500), the top 150 px, the bottom 300 px and 40 px at the sides. Keep important things away from the right edge below y 900.
- Put the main quantities in keyed tables near the top of scene.js, and use selfCheck to assert they agree with the words at the times that matter. Use expect for every label and grows() for anything that must only increase.

Mistakes found in earlier videos. Check each one before you say you are done:
- Something appears, vanishes or jumps in one frame. Everything enters, leaves and moves with easing, and stays the same object across a cut.
- Something called "the same" changes shape, size or colour. Something that should only grow shrinks for a moment.
- The state on screen is ahead of or behind the words (still orange when the voice says green).
- Two things touch or cross in the picture that are apart in the story. A label's line ends in empty space. A label sits on a face or on another label.
- A joint, limb or organ is the wrong way round.
- Plain, evenly lit, smooth plastic-looking surfaces; one flat background colour; a dark or empty top half.
- A fixed shot was not looked at again together with the cuts before and after it.

How to work, economically: every call re-reads your whole history, so cost comes from the number of steps. Plan the shots first, write the whole scene in one go, then look at ONE sheet of 12 to 15 stills per round and fix everything you see in one batch. Aim for four to six look-and-fix rounds. Spend them on the opening, the key mechanism shot and anything that looks cheap. Run `check` before every full render and fix what it reports.
Then: full video, `check` clean, frame count right within 1, 1080x1920, 0 page errors. Run the `frames` mode for the 24 review frames and two sheets, and look at both sheets. Do NOT run the sound mix; do include sound events (names in assets/sfx) for it. `purr` is a real recording of a cat purring: use it only when a cat is purring in the picture.

Report under 300 words: what each shot shows with times, real output of check and the render, number of look-and-fix rounds, and an honest list of the weakest shots.

Helpers share one scratchpad: put your show name in every scratch file name, so nobody overwrites or runs yours.
