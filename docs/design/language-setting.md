# Language setting

Spec: [language-setting](../specs/language-setting.md). Extends the settings panel of [barless-office](barless-office.md).

The row stays where the `EN`/`ZH` button was, after the Boss mode rows and before View.

```
| Character style  [Classic|Pixel] |
| Boss mode                  [Off] |
| Language         [Automatic   v] |
| View                        [..] |

open:
                   +---------------+
                   | Automatic     |
                   | Tiếng Việt    |
                   | English       |
                   +---------------+
```

- It is a native `select` with a visible label. The browser supplies the arrow keys, type-ahead and the screen reader output, and the row keeps its height when more languages are added.
- "Automatic" is translated. Languages use their native name and carry a `lang` attribute, so a screen reader pronounces them correctly.
- 繁體中文 is a fourth option only for someone who already uses it.
- Choosing applies at once. The panel stays open and the focus stays on the setting.
- `L` goes to the next listed language, without Automatic. With two languages it switches between them.
- Keys pressed in the setting belong to it: `L` jumps to an option, and the arrow keys do not move the Boss.
- Help reads "L: next language".
