# License and third-party notices

## License

SPDX-License-Identifier: GPL-3.0-or-later

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

The complete license is supplied in [LICENSE](../LICENSE). See also https://www.gnu.org/licenses/gpl-3.0.html.

When conveying covered binaries or generated PHP containing GPL-covered runtime code, preserve notices, supply the GPL text, and provide Corresponding Source using a method permitted by GPLv3. No additional linking or output exception is granted here.

## Third-party notices

| Component | Upstream licensing | Role |
|---|---|---|
| QuickJS | MIT (upstream) | JavaScript engine supplied by the `wasm-php/quickjs` dependency |
| Emscripten | MIT and University of Illinois/NCSA licensing in upstream project; individual components may differ | Possible compiled support code in the QuickJS WebAssembly binary |

The Node-compatible runtime uses the bundled QuickJS WebAssembly binary from [`wasm-php/quickjs`](https://github.com/wasm-php/quickjs). See that package's `docs/LEGAL.md` for its binary fingerprint and notices.

Upstream references: [QuickJS](https://bellard.org/quickjs/), [Emscripten](https://github.com/emscripten-core/emscripten).

This inventory is not a substitute for upstream notices. Verify provenance and include verbatim notices when redistributing covered binaries.
