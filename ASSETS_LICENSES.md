# External 3D Asset Licenses

Every external 3D model bundled in `public/models/` has been verified as **CC0 1.0 Universal (Public Domain Dedication)**.

## 1. Kenney Car Kit (3.1)
- **Author**: Kenney (`https://kenney.nl/assets/car-kit`)
- **License**: Creative Commons Zero (`CC0 1.0`) — `https://creativecommons.org/publicdomain/zero/1.0/`
- **Files Used** (`public/models/vehicles/`):
  - `sedan.glb`
  - `hatchback-sports.glb`
  - `taxi.glb`
  - `van.glb`
  - `delivery.glb`
  - `suv.glb`

## 2. Quaternius CC0 Packs
- **Author**: Quaternius (`https://quaternius.com`) via verified CC0-1.0 archive (`trebeljahr/quaternius-showcase`, commit archive from Dec 2022 CC0 releases)
- **License**: Creative Commons Zero (`CC0 1.0`) — `https://creativecommons.org/publicdomain/zero/1.0/`
- **Files Used**:
  - `public/models/animals/Horse.glb` (`Ultimate Animated Animal Pack`, `CC0-1.0`)
  - `public/models/street/StreetLight.glb` (`Modular Streets Pack`, `CC0-1.0`)
  - `public/models/street/Sign_NoParking.glb` (`Modular Streets Pack`, `CC0-1.0`)
  - `public/models/street/Sign_Stop.glb` (`Modular Streets Pack`, `CC0-1.0`)
  - `public/models/nature/Tree_1.glb` (`Simple Nature Pack`, `CC0-1.0`)
  - `public/models/nature/Bush_1.glb` (`Simple Nature Pack`, `CC0-1.0`)
  - `public/models/characters/BaseMan.glb` (`Ultimate Modular Men Pack`, `CC0-1.0`)
  - `public/models/characters/BaseWoman.glb` (`Ultimate Modular Women Pack`, `CC0-1.0`)

All imported models are harmonized at runtime through `src/assets/AssetRegistry.ts` and `src/data/artDirection.ts` to match the Mediterranean Mayhem palette and shared material roughness/lighting conventions.
