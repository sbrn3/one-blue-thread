# Third-party notices

## Tyndale Open Study Notes

Copyright (C) 2022 by Tyndale House Publishers.

Adapted from Tyndale Open Study Notes. The original work by Tyndale House
Publishers is available for free at http://www.tyndaleopenresources.com.

## Tyndale Open Bible Dictionary

Copyright (C) 2023 by Tyndale House Publishers.

Adapted from Tyndale Open Bible Dictionary. The original work by Tyndale House
Publishers is available for free at http://www.tyndaleopenresources.com.

Both adapted datasets are licensed under the [Creative Commons
Attribution-ShareAlike 4.0 International
License](https://creativecommons.org/licenses/by-sa/4.0/). XML markup was
converted to partitioned JSON; Scripture references and search keys were
normalized; maps, pictures, charts, and supplemental textboxes were omitted.

## Bundled typefaces

Three font families are bundled and rendered throughout the app, each under
the [SIL Open Font License 1.1](https://openfontlicense.org/):

- **Schibsted Grotesk** — Copyright (C) The Schibsted Grotesk Project Authors
  (https://github.com/schibsted/schibsted-grotesk)
- **Newsreader** — Copyright (C) The Newsreader Project Authors
  (https://github.com/productiontype/Newsreader)
- **JetBrains Mono** — Copyright (C) The JetBrains Mono Project Authors
  (https://github.com/JetBrains/JetBrainsMono)

`assets/fonts/*.ttf` are the unmodified upstream variable builds from Google
Fonts; only the filenames were shortened. The app ships static instances cut
from them (`assets/fonts/static/`, made by `scripts/fonts/instance.py` with
fontTools): fixed weights and optical sizes, with the name table rewritten to
the app's family names and the copyright and licence records kept. None of
these fonts declares a Reserved Font Name. The OFL permits bundling and
redistributing them and their modified versions, including inside the released
APK, and requires that these copyright and licence notices travel with them.

## Icons

The knot's settings gear (`src/knot/KnotIcon.tsx`) is the "settings" glyph from
[Feather](https://github.com/feathericons/feather), Copyright (c) 2013-2017 Cole
Bemis, used under the MIT License.

## Spaced-repetition scheduler

Memory-verse review scheduling uses
[ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 6.0.1 (MIT) and its
dependency `@open-spaced-repetition/srs-kit` 1.0.1 (BSD 3-Clause), both from Open
Spaced Repetition and bundled unmodified in the released APK. Their licence
texts, exactly as shipped in each package, follow.

### ts-fsrs

```text
MIT License

Copyright (c) 2026 Open Spaced Repetition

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

### @open-spaced-repetition/srs-kit

```text
BSD 3-Clause License

Copyright (c) 2026, Open Spaced Repetition contributors

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
