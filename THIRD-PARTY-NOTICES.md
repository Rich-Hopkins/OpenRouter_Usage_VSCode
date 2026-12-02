# Third-party notices

OpenRouter Key Usage is licensed under GPL-3.0-only. See [LICENSE](LICENSE).

This file lists the third-party components involved in building and running the extension, and
reproduces the notices their licenses require.

## Runtime dependencies

The extension has **no runtime npm dependencies**. Everything it needs at runtime is either part of
the Node.js standard library, provided by the VS Code extension host, or bundled from this
repository's own source.

## Build- and test-only dependencies

These are used to build and test the extension. They are **not** redistributed in the VSIX.

| Package | License | Purpose |
| --- | --- | --- |
| `esbuild` | MIT | Bundles the TypeScript source into `dist/extension.js` |
| `typescript` | Apache-2.0 | Type checking |
| `vitest` | MIT | Test runner |
| `@types/node` | MIT | Node.js type definitions |
| `@types/vscode` | MIT | VS Code API type definitions |
| `@vscode/vsce` | MIT | Packages the VSIX |

## Visual Studio Code

The extension runs inside Visual Studio Code and uses its extension API. Visual Studio Code is
distributed by Microsoft under its own license; this extension does not redistribute it.

## MIT License (applies to the MIT-licensed packages above)

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Apache License 2.0 (applies to TypeScript)

TypeScript is licensed under the Apache License, Version 2.0. A copy of the license is available at
<https://www.apache.org/licenses/LICENSE-2.0>.
