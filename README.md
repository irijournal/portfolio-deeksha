# The Museum of Deeksha Tyagi

A portfolio arranged as a museum: nine rooms joined by doorways that open as you scroll.

| Room | What hangs there |
| --- | --- |
| Foyer | Name, curator’s statement, museum facts |
| I. The Hall of Learning | Degrees, fellowships and certificates on plinths |
| II. The Long Gallery | Every internship, job and leadership role, framed (a horizontal walk) |
| III. The Reading Room | Two books under glass, the clippings wall (with links), the screening room |
| IV. The Hall of Voices | Conference papers as audio-guide stops, debate and poetry wins |
| V. The Field Room | Dholpur and Braj field notes beside a Bhadon painting |
| VI. The Treasury | Honours in glass cases |
| VII. Tongues & Tools | Languages as stone tablets, skills in trays |
| VIII. The Salon | The painting wall (public-domain works, click to enlarge) |
| IX. The Visitor Book | Partners, email and LinkedIn |

Built with Astro, GSAP and Lenis. Fonts: Cinzel, Inter Tight, Gluten, Caveat and IBM Plex Mono (Google Fonts).

## Run it

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
```

Content lives in `src/data.ts` (CV entries, article links) and `src/art.json` (paintings).

## Publish

Every push to `main` or `claude/clever-hopper-6qhgfd` builds and deploys to GitHub Pages
(`.github/workflows/deploy.yml`). In the repository settings, Pages must use **GitHub Actions** as its source.

Image credits: paintings in the Salon are public domain (Wikimedia Commons). Head of Aphrodite,
Ma Lin’s scholar and the Bhadon painting are from The Cleveland Museum of Art Open Access (CC0).
Logos belong to their institutions.
