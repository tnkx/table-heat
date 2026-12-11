# Avatars — how to plug them in

Each relative has **four moods**. The table recomputes the mood after **every turn** from the live score:

| Mood | When it shows |
| --- | --- |
| `happy` | The last reply was warm and firm (needle in the green zone, heat 70+), or Christmas is saved |
| `neutral` | Start of the scene, or nothing special happened |
| `unhappy` | The last reply was tense or cold (needle drifting right), heat below 45, or two pepper strikes |
| `angry` | The last reply was sharp (a pepper strike), or Christmas is spoiled |

## Drop the files here

```
src/client/public/avatars/<personaId>/happy.webp
src/client/public/avatars/<personaId>/neutral.webp
src/client/public/avatars/<personaId>/unhappy.webp
src/client/public/avatars/<personaId>/angry.webp
```

- Formats: `.webp`, `.png` or `.jpg` (tried in that order).
- Square images, at least **512×512**, face centred. They are shown in a circle, so leave a little margin.
- Keep each file under ~300 KB.
- No code change needed: refresh the page and the image replaces the emoji (👵 for Mamie Jeanne, 🍷 for Tatie Colette).
- Missing mood → the app uses `neutral`. Missing `neutral` → the emoji.
- **Replacing an image that is already live?** Bump `AVATAR_VERSION` in `src/client/Game.tsx` so browsers and the CDN fetch the new file.
- Current sets: `mamie_jeanne`, `maman_sylvie`, `oncle_marc` (4 moods each). Spare sets waiting for a persona: `_spare_girl`, `_spare_grandpa`.

## Persona ids

| Persona | Folder |
| --- | --- |
| Mamie Jeanne (hero) | `mamie_jeanne` |
| Tatie Colette | `tatie_colette` |
| Oncle Marc | `oncle_marc` |
| Maman Sylvie | `maman_sylvie` |
| Cousin Léa | `cousin_lea` |
| Refund call | `refund` |
| Cancellation call | `cancellation` |
| Deposit call | `deposit` |

New persona? Add it in `src/shared/personas.ts` (and its prompt in `docs/PERSONAS.md`), then use its `id` as the folder name.

## Check it

```sh
npm run dev
# open http://localhost:5173/?preview=table      (happy-ish mid-scene)
# open http://localhost:5173/?preview=spoiled    (angry)
# open http://localhost:5173/?preview=lovely     (happy)
```

Only use images you made or have the rights to. No photos of real people.


## Register the files in the manifest

`src/client/public/avatars/manifest.json` lists what exists, so the app never asks for files that are not there:

```json
{
  "mamie_jeanne": { "image": "webp", "video": "mp4", "videoMoods": ["angry", "unhappy", "neutral", "happy"] },
  "papi_gerard": { "image": "webp" }
}
```

- `image`: the extension of the four still pictures (`<mood>.webp`). Used on the persona card and as the video poster.
- `video` + `videoMoods`: moods that have a clip (`<mood>.mp4`). When the mood changes, the clip plays once (muted, inline) and **stops on its last frame**.
- A persona that is not listed shows its emoji.

## Videos

Square, silent, short (about 5 s), web-optimised H.264. From any source clip:

```sh
ffmpeg -y -i IN.mp4 -vf "crop='min(iw,ih)':'min(iw,ih)',scale=512:512:flags=lanczos,fps=24" \
  -an -c:v libx264 -profile:v main -pix_fmt yuv420p -crf 27 -preset slow -movflags +faststart OUT.mp4
```

That turns a 1–4 MB clip into about 100 KB. After replacing live files, bump `AVATAR_VERSION` in `src/client/Game.tsx`.
