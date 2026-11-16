# quick brainstorming for building the mvp (joshua)

just some quick notes on how to build the visual prototype in here using mocked json data before plugging in the real backend. we should keep it super simple with plain html/js + cdn links (jsdelivr / esm.sh / tailwind cdn) so we don't have to install node/npm stuff on any pc (for now).

## stack ideas (js-first, all via cdn)
- **plain html/js + tailwind cdn**: zero build step, just open in the browser or use a quick local server
- **d3.js**: for the narrative drift timeline (primary source -> press -> social media + semeval/disarm tags), the $R_t$ velocity curve, and ecosystem divergence bars
- **three.js (3js)**: for the 3d propagation/spread network showing how a narrative jumps across communities, highlighting coordinated clusters and viginum-flagged nodes (rrn, portal kombat, etc.) this is more for a wow effect rather than practical but we can try to use it
- **leaflet** or **d3-geo**: for the france departments map (*météo narrative*) showing local narrative temperature + edge reports
- **qrcode.js** + print css: for the 1-click *cellule locale* bulletin export with a qr code
- **lucide**: quick icons

## main screens to mock (modify later)
1. **météo narrative**: france map by department + list of rising narratives with $R_t$ and sovereignty flags
2. **drift timeline**: d3 branching timeline with technique tags & confidence scores
3. **3d spread graph**: three.js network showing organic vs coordinated spread
4. **sentinel micro-probes**: quick 60s modal/panel for *origin hunt* and *diff-check* (no voting on truth, just structural checks)
5. **cellule locale kit**: 1-click printable brief with qr traceability

idea is to keep everything self-contained in `prototype/` with 2-3 realistic sample scenarios so the demo works smoothly offline.
